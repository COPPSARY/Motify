import { createGeneratedAdapterSource } from "../composition/generated-adapter";
import { formatEnvelope } from "../composition/audio-envelope";
import type { ProjectSourceFiles } from "../cloud/projects-api";
import type { SceneDefinition } from "../composition/types";
import {
  FORMAT_SIZE,
  adjustFilter,
  cleanFill,
  maskClipPath,
  chartGeometry,
  cutawayFrame,
  editDuration,
  placeCues,
  placeCutaways,
  placeSegments,
  placeSounds,
  type FootageBox,
  type FootageCard,
  type FootageFormat,
  captionSize,
  cleanCaptionDesign,
  cssColor,
  type FootageEdit,
  type FootageTitle,
  TITLE_FONTS,
} from "./edit";

/**
 * A footage edit as project files. composition.html places every clip,
 * caption and title as an element; timeline.js carries the edit itself and
 * hands it to `footageTimeline` (composition/footage-runtime.ts), which moves
 * them. The editor reads the edit back out of timeline.js with `readFootageEdit`.
 *
 * Clips are named by `motify-footage://<asset>/<file>` tokens, which the
 * editor swaps for local copies of the files the backend made from each clip.
 */

export const FOOTAGE_MARKER = "// motify:footage-edit v1";
const EDIT_LINE = /^const FOOTAGE_EDIT = (.*);$/m;

export function isFootageTimeline(timelineJs: string): boolean {
  return timelineJs.trimStart().startsWith(FOOTAGE_MARKER);
}

export function readFootageEdit(timelineJs: string): FootageEdit | null {
  if (!isFootageTimeline(timelineJs)) return null;
  const line = EDIT_LINE.exec(timelineJs)?.[1];
  if (!line) return null;
  try {
    const edit = JSON.parse(line) as FootageEdit;
    return edit?.kind === "motify-footage-edit" ? edit : null;
  } catch {
    return null;
  }
}

export function footageToken(assetId: string, file: string): string {
  return `motify-footage://${assetId}/${file}`;
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const n = (value: number) => String(Math.round(value * 1000) / 1000);

/** A box as an element's place in the frame; its radius scales with the frame's short side. */
function boxStyle(box: FootageBox): string {
  const radius = box.radius
    ? `border-radius:calc(${n(box.radius * 1080)}px * var(--fx-unit));`
    : "";
  return `left:${n(box.x * 100)}%;top:${n(box.y * 100)}%;width:${n(box.w * 100)}%;height:${n(box.h * 100)}%;${radius}`;
}

/** Where speech plays, on the video's clock, for music to dip under it. */
function speechSpans(edit: FootageEdit): Array<{ start: number; end: number }> {
  const spans = placeCues({
    ...edit,
    captions: { ...edit.captions, enabled: true },
  })
    .map(({ start, end }) => ({ start, end }))
    .sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.start - last.end < 0.6)
      last.end = Math.max(last.end, span.end);
    else merged.push({ ...span });
  }
  return merged;
}

function musicEnvelope(edit: FootageEdit, total: number): string {
  const duck = edit.music?.duck ? 0.35 : 1;
  const points = [
    { time: 0, gain: 0 },
    { time: Math.min(0.4, total / 4), gain: 1 },
  ];
  if (duck < 1) {
    for (const span of speechSpans(edit)) {
      const from = Math.max(
        points[points.length - 1]!.time + 0.01,
        span.start - 0.25,
      );
      if (from >= total - 1.5) break;
      points.push({ time: from, gain: 1 });
      points.push({ time: from + 0.25, gain: duck });
      const to = Math.min(total - 1.5, span.end + 0.1);
      points.push({ time: Math.max(from + 0.26, to), gain: duck });
      points.push({ time: Math.max(from + 0.27, to + 0.35), gain: 1 });
    }
  }
  const fade = Math.max(points[points.length - 1]!.time + 0.01, total - 1.5);
  points.push({ time: fade, gain: points[points.length - 1]!.gain });
  points.push({ time: total, gain: 0 });
  return formatEnvelope(points);
}

/** Words as pieces the runtime can bring in one by one; spaces stay between them. */
function wordSpans(text: string): string {
  return text
    .split(/(\s+)/)
    .filter(Boolean)
    .map((piece) =>
      /^\s+$/.test(piece)
        ? " "
        : `<span class="fx-k-w">${escapeHtml(piece)}</span>`,
    )
    .join("");
}

/**
 * A card's title, its words one piece each, with the words it marks wrapped
 * in a highlighter the runtime sweeps across as they are said.
 */
function titleWords(title: string, mark: string | undefined): string {
  const at = mark ? title.toLowerCase().indexOf(mark.toLowerCase()) : -1;
  if (!mark || at < 0) return wordSpans(title);
  const before = title.slice(0, at);
  const marked = title.slice(at, at + mark.length);
  const after = title.slice(at + mark.length);
  return `${wordSpans(before)}<span class="fx-k-mark" style="background-size:0% 100%">${wordSpans(marked)}</span>${wordSpans(after)}`;
}

/**
 * A chart: a line through the card's points in the frame's own pixels, the
 * area under it, a dot at its head and its notes pinned on their points. The
 * runtime draws it on as the card plays.
 */
function chartMarkup(
  id: string,
  card: FootageCard,
  format: FootageFormat,
): string {
  const values = card.points ?? [];
  if (values.length < 2) return "";
  const { width, height } = FORMAT_SIZE[format];
  const { area, points, path } = chartGeometry(format, values);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const floor = n(area.y + area.h);
  const key = `fx-k-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const grid = [0, 0.5, 1]
    .map(
      (at) =>
        `<line class="fx-k-grid" x1="${n(area.x)}" x2="${n(area.x + area.w)}" y1="${n(area.y + area.h * at)}" y2="${n(area.y + area.h * at)}"/>`,
    )
    .join("");
  const notes = (card.notes ?? [])
    .filter((note) => points[note.at])
    .map((note) => {
      const point = points[note.at]!;
      return `<div class="fx-k-note${/[ក-៿]/.test(note.text) ? " fx-k-km" : ""}" data-at="${note.at}" style="left:${n((point.x / width) * 100)}%;top:${n((point.y / height) * 100)}%"><span>${escapeHtml(note.text)}</span></div>`;
    })
    .join("");
  return `<svg class="fx-k-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${key}-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="${key}-clip"><rect class="fx-k-reveal" x="${n(area.x)}" y="0" width="0" height="${height}"/></clipPath></defs>${grid}<path class="fx-k-area" d="${path} L${last.x} ${floor} L${first.x} ${floor} Z" fill="url(#${key}-fill)" clip-path="url(#${key}-clip)"/><path class="fx-k-line" d="${path}"/><circle class="fx-k-tip" cx="${first.x}" cy="${first.y}" r="11"/></svg>${notes}`;
}

/** A card: a panel with its words, on a backdrop with a few marks so it is never flat. */
function cardMarkup(
  id: string,
  card: FootageCard,
  format: FootageFormat,
): string {
  // Letter-spacing pulls Khmer clusters apart (a subscript lands beside its consonant),
  // so a line with Khmer in it is set without it.
  const khmer = (text: string) => (/[ក-៿᧠-᧿]/.test(text) ? " fx-k-km" : "");
  const line = (cls: string, text: string | undefined) =>
    text
      ? `<div class="fx-k-anim ${cls}${khmer(text)}">${escapeHtml(text)}</div>`
      : "";
  // The studio and paper looks and a highlight bring the title in word by word.
  // A paper title is highlighted: its marked words, or all of it.
  const paper = card.theme === "paper";
  const worded = card.theme === "studio" || paper || Boolean(card.mark);
  const marked = paper ? (card.mark ?? card.title) : card.mark;
  const title = worded
    ? card.title
      ? `<div class="fx-k-title fx-k-worded${khmer(card.title)}">${titleWords(card.title, marked)}</div>`
      : ""
    : line("fx-k-title", card.title);
  const items = (card.items ?? []).filter(Boolean);
  const chart = card.template === "chart" ? chartMarkup(id, card, format) : "";
  return `<div class="fx-shot fx-cardshot fx-k--${card.template} fx-kt--${card.theme}" id="fx-shot-${id}"><span class="fx-k-plus" style="left:7%;top:9%">+</span><span class="fx-k-plus" style="right:8%;top:30%">+</span><span class="fx-k-plus" style="left:5%;bottom:22%">+</span><span class="fx-k-plus" style="right:6%;bottom:8%">+</span>${chart}<div class="fx-k-panel"><div class="fx-k-dots"><i></i><i></i><i></i></div><div class="fx-k-rule"></div>${line("fx-k-eyebrow", card.eyebrow)}${title}${line("fx-k-label", card.label)}${line("fx-k-big", card.big)}${items.length > 0 ? `<ol class="fx-k-items">${items.map((item) => `<li class="fx-k-anim">${escapeHtml(item)}</li>`).join("")}</ol>` : ""}<div class="fx-k-rule fx-k-rule--end"><span></span></div><div class="fx-k-pager"><i></i><i class="fx-on"></i><i></i></div></div></div>`;
}

/**
 * Light sound design, only where the edit asks for it: a whoosh under the few
 * transitions marked to be heard, and a pop as a full-frame card cuts in. A
 * card over talk lands silently under the voice. The sounds are made in the
 * browser (footage/api.ts), so there is no sound library to license.
 */
export function soundEffects(edit: FootageEdit): string {
  const cues: string[] = [];
  for (const { segment, start, index } of placeSegments(edit)) {
    if (index > 0 && segment.whoosh && segment.transition !== "cut")
      cues.push(
        `<audio data-motify-audio src="motify-sfx://whoosh" data-start="${n(Math.max(0, start - 0.18))}" data-volume="0.32"></audio>`,
      );
    if (segment.card)
      cues.push(
        `<audio data-motify-audio src="motify-sfx://pop" data-start="${n(start + 0.1)}" data-volume="0.4"></audio>`,
      );
  }
  return cues.join("\n  ");
}

/**
 * Each checklist point's row: points still on screen when it arrives are
 * above it, so a few said in a row stack into a list.
 */
export function pointRows(
  edit: Pick<FootageEdit, "titles">,
): Map<string, number> {
  const points = edit.titles
    .filter((title) => title.style === "point")
    .sort((a, b) => a.start - b.start);
  const rows = new Map<string, number>();
  points.forEach((title, index) => {
    const taken = new Set(
      points
        .slice(0, index)
        .filter((other) => other.start + other.duration > title.start + 0.05)
        .map((other) => rows.get(other.id) ?? 0),
    );
    let row = 0;
    while (taken.has(row)) row += 1;
    rows.set(title.id, row);
  });
  return rows;
}

/** A title's own typography, as CSS variables and the classes that use them. */
function titleTypeVars(title: FootageTitle): { vars: string; classes: string } {
  let vars = "";
  let classes = "";
  if (title.font && (TITLE_FONTS as readonly string[]).includes(title.font)) {
    vars += `--fx-tfont:'${title.font}';`;
    classes += " fx-tfont";
  }
  if (typeof title.weight === "number" && Number.isFinite(title.weight)) {
    vars += `--fx-tweight:${Math.round(Math.min(900, Math.max(100, title.weight)))};`;
    classes += " fx-tweight";
  }
  if (
    title.align === "left" ||
    title.align === "right" ||
    title.align === "center"
  )
    classes += ` fx-talign--${title.align}`;
  if (
    typeof title.spacing === "number" &&
    Number.isFinite(title.spacing) &&
    title.spacing !== 0
  ) {
    vars += `--fx-tspacing:${Math.min(0.5, Math.max(-0.1, title.spacing))}em;`;
    classes += " fx-tspacing";
  }
  return { vars, classes };
}

function titleMarkup(edit: FootageEdit): string {
  const rows = pointRows(edit);
  return edit.titles
    .map((title) => {
      const point = title.style === "point";
      const row = point ? ` style="--fx-row:${rows.get(title.id) ?? 0}"` : "";
      const icon = point ? '<span class="fx-title-icon"></span>' : "";
      const effect = title.effect ? ` fx-tfx--${title.effect}` : "";
      const size =
        title.size && title.size !== 1
          ? `--fx-tscale:${Math.min(2, Math.max(0.5, title.size))};`
          : "";
      const type = titleTypeVars(title);
      const vars = size + type.vars;
      const styled = vars
        ? row
          ? row.replace(' style="', ` style="${vars}`)
          : ` style="${vars}"`
        : row;
      return `<div class="fx-title fx-title--${title.style}${effect}${type.classes} fx-at-${title.position}" id="fx-title-${escapeHtml(title.id)}"${styled}><div class="fx-title-box">${icon}<span class="fx-title-text"${title.color ? ` style="color:${escapeHtml(title.color)}"` : ""}>${escapeHtml(title.text)}</span>${title.sub ? `<span class="fx-title-sub">${escapeHtml(title.sub)}</span>` : ""}</div></div>`;
    })
    .join("\n    ");
}

/**
 * The captions' colour, size and design as CSS variables and attributes on
 * their layer: a style sets the same variables, and these win over it.
 */
function captionVars(edit: FootageEdit): string {
  const design = cleanCaptionDesign(edit.captions.design);
  const color = cssColor(edit.captions.color);
  const vars = [
    color ? `--fx-caption-color:${color}` : "",
    edit.captions.size && edit.captions.size !== 1
      ? `--fx-caption-size:${captionSize(edit.captions.size)}`
      : "",
    design?.font
      ? `--fx-cap-font:'${design.font}','${design.font} Variable','Kantumruy Pro',sans-serif`
      : "",
    design?.weight ? `--fx-cap-weight:${design.weight}` : "",
    design?.italic !== undefined
      ? `--fx-cap-italic:${design.italic ? "italic" : "normal"}`
      : "",
    design?.case
      ? `--fx-cap-case:${design.case === "upper" ? "uppercase" : design.case === "lower" ? "lowercase" : "none"}`
      : "",
    design?.stroke !== undefined ? `--fx-cap-stroke:${design.stroke}px` : "",
    design?.strokeColor ? `--fx-cap-stroke-color:${design.strokeColor}` : "",
    design?.background ? `--fx-cap-bg:${design.background}` : "",
    design?.highlight ? `--fx-cap-hl:${design.highlight}` : "",
  ].filter(Boolean);
  const attributes = [
    vars.length > 0 ? ` style="${escapeHtml(vars.join(";"))}"` : "",
    design?.shadow ? ` data-shadow="${design.shadow}"` : "",
    design?.background ? " data-bg" : "",
  ];
  return attributes.join("");
}

const KHMER_TEXT = /[\u1780-\u17FF\u19E0-\u19FF]/;

/**
 * A torn paper edge as a clip-path: each side a run of small bites, the same
 * for the same seed so preview and export match.
 */
export function tornEdge(seed: number, steps = 18, depth = 2.4): string {
  let state = (Math.abs(Math.round(seed)) * 7919 + 104729) % 233280 || 1;
  const bite = () => {
    state = (state * 9301 + 49297) % 233280;
    return (state / 233280) * depth;
  };
  const at = (value: number) => `${value.toFixed(2)}%`;
  const points: string[] = [];
  for (let step = 0; step < steps; step += 1)
    points.push(`${at((step / steps) * 100)} ${at(bite())}`);
  for (let step = 0; step < steps; step += 1)
    points.push(`${at(100 - bite())} ${at((step / steps) * 100)}`);
  for (let step = 0; step < steps; step += 1)
    points.push(`${at(100 - (step / steps) * 100)} ${at(100 - bite())}`);
  for (let step = 0; step < steps; step += 1)
    points.push(`${at(bite())} ${at(100 - (step / steps) * 100)}`);
  return `polygon(${points.join(", ")})`;
}

function captionMarkup(edit: FootageEdit): string {
  return placeCues(edit)
    .map(
      (placed, index) =>
        `<div class="fx-cue" id="fx-cue-${index}"${KHMER_TEXT.test(placed.cue.text) ? " data-km" : ""}><span class="fx-line">${escapeHtml(placed.cue.text)}</span>${placed.cue.alt ? `<span class="fx-alt">${escapeHtml(placed.cue.alt)}</span>` : ""}</div>`,
    )
    .join("\n    ");
}

/** What stands where a motion graphic will be while Motify's generator makes it. */
const PENDING_CARD = `<div class="fx-pending" data-motify-pending><span class="fx-pending-dot"></span><span>Generating motion graphic</span></div>`;

export const FOOTAGE_CSS = `
.fx { position: absolute; inset: 0; overflow: hidden; background: #000; font-family: var(--fx-font), "Kantumruy Pro", "Inter", sans-serif; --fx-unit: calc(var(--fx-short) / 1080); }
.fx-shot { position: absolute; inset: 0; overflow: hidden; visibility: hidden; opacity: 0; }
.fx-shot video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform-origin: 50% 45%; }
.fx-xf { position: absolute; inset: 0; transform-origin: 50% 50%; will-change: transform; }
.fx-shot video.fx-fillvid { inset: -8%; width: 116%; height: 116%; filter: blur(calc(36px * var(--fx-unit))) brightness(0.72) saturate(1.15); transform: none; }
.fx-filmshot { background: #000; }
.fx-card-film { position: absolute; inset: 0; }
.fx-card-film iframe { position: absolute; left: 0; top: 0; width: 100%; height: 100%; border: 0; pointer-events: none; }
.fx-card-pending { display: grid; place-items: center; background: radial-gradient(circle at 50% 45%, #26232f, #0d0c10 70%); }
.fx-card-pending--over { background: none; place-items: end center; padding-bottom: calc(var(--fx-unit) * 300); }
.fx-pending { display: inline-flex; align-items: center; gap: calc(var(--fx-unit) * 18); padding: calc(var(--fx-unit) * 20) calc(var(--fx-unit) * 34); border-radius: 999px; background: rgba(12, 11, 16, 0.78); border: calc(var(--fx-unit) * 2) solid rgba(255, 255, 255, 0.14); color: #f4f4f5; font: 600 calc(var(--fx-unit) * 34) / 1.2 "Inter", sans-serif; letter-spacing: 0.01em; }
.fx-pending-dot { width: calc(var(--fx-unit) * 22); height: calc(var(--fx-unit) * 22); border-radius: 50%; border: calc(var(--fx-unit) * 4) solid rgba(255, 255, 255, 0.25); border-top-color: #a48bff; animation: fx-pending-spin 0.9s linear infinite; }
@keyframes fx-pending-spin { to { transform: rotate(360deg); } }
.fx-cutaways { position: absolute; inset: 0; pointer-events: none; isolation: isolate; }
.fx-track { position: absolute; inset: 0; }
.fx-cutaway { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; visibility: hidden; opacity: 0; transform-origin: 50% 50%; }
.fx-shots { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: hidden; will-change: transform; }
.fx-cut--box { right: auto; bottom: auto; transform-origin: 50% 50%; }
.fx-cut-shot { position: absolute; inset: 0; overflow: hidden; visibility: hidden; opacity: 0; }
.fx-cut-shot > video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform-origin: 50% 50%; }
.fx-cut--top { bottom: auto; height: 50%; -webkit-mask-image: linear-gradient(to bottom, #000 86%, transparent); mask-image: linear-gradient(to bottom, #000 86%, transparent); }
.fx--wide .fx-cut--top { right: auto; width: 50%; height: 100%; bottom: 0; -webkit-mask-image: linear-gradient(to right, #000 86%, transparent); mask-image: linear-gradient(to right, #000 86%, transparent); }
.fx-cut-shot.fx-cardshot { visibility: hidden; }
.fx-pic { background: #0d0d0f; }
.fx-pic-fill { position: absolute; inset: -6%; width: 112%; height: 112%; object-fit: cover; filter: blur(calc(48px * var(--fx-unit))) saturate(1.2) brightness(.7); }
.fx-pic-main { position: absolute; inset: 7%; width: 86%; height: 86%; object-fit: contain; transform-origin: 50% 50%; filter: drop-shadow(0 calc(24px * var(--fx-unit)) calc(48px * var(--fx-unit)) rgba(0,0,0,.45)); }
.fx-flash { position: absolute; inset: 0; background: #fff; opacity: 0; visibility: hidden; pointer-events: none; }
.fx-titles, .fx-captions { position: absolute; inset: 0; pointer-events: none; }
.fx-title { position: absolute; left: 0; right: 0; display: flex; justify-content: center; padding: 0 calc(70px * var(--fx-unit)); visibility: hidden; }
.fx-title.fx-at-top { top: 9%; }
.fx-title.fx-at-center { top: 50%; transform: translateY(-50%); }
.fx-title.fx-at-bottom { bottom: 11%; }
.fx-title-box { display: flex; flex-direction: column; align-items: center; gap: calc(14px * var(--fx-unit)); text-align: center; max-width: 100%; }
.fx-title-text { font-weight: 800; line-height: 1.45; color: #fff; text-wrap: balance; }
.fx-title-sub { font-weight: 800; line-height: 1.35; color: var(--fx-accent); font-size: calc(60px * var(--fx-unit)); text-shadow: 0 calc(3px * var(--fx-unit)) calc(14px * var(--fx-unit)) rgba(0,0,0,.6); }
.fx-title-box { scale: var(--fx-tscale, 1); }
.fx-tfx--outline .fx-title-text, .fx-tfx--outline .fx-title-sub { -webkit-text-stroke: calc(5px * var(--fx-unit)) #000; paint-order: stroke fill; text-shadow: none; }
.fx-tfx--shadow .fx-title-text, .fx-tfx--shadow .fx-title-sub { text-shadow: calc(6px * var(--fx-unit)) calc(8px * var(--fx-unit)) 0 rgba(0,0,0,.85); }
.fx-tfx--glow .fx-title-text, .fx-tfx--glow .fx-title-sub { text-shadow: 0 0 calc(18px * var(--fx-unit)) currentColor, 0 0 calc(46px * var(--fx-unit)) currentColor; }
.fx-tfx--box .fx-title-box { background: rgba(0,0,0,.72); border-radius: calc(22px * var(--fx-unit)); padding: calc(26px * var(--fx-unit)) calc(40px * var(--fx-unit)); }
.fx-tfx--box .fx-title-text, .fx-tfx--box .fx-title-sub { text-shadow: none; }
.fx-tfx--neon .fx-title-text, .fx-tfx--neon .fx-title-sub { color: #fff !important; text-shadow: 0 0 calc(6px * var(--fx-unit)) #fff, 0 0 calc(20px * var(--fx-unit)) var(--fx-accent), 0 0 calc(44px * var(--fx-unit)) var(--fx-accent), 0 0 calc(80px * var(--fx-unit)) var(--fx-accent); }
.fx-title--headline .fx-title-box { gap: calc(18px * var(--fx-unit)); }
.fx-title--headline .fx-title-text { font-size: calc(100px * var(--fx-unit)); font-weight: 800; line-height: 1.12; letter-spacing: -0.02em; color: #fff; text-shadow: 0 calc(4px * var(--fx-unit)) calc(18px * var(--fx-unit)) rgba(0,0,0,.45), 0 0 calc(2px * var(--fx-unit)) rgba(0,0,0,.35); }
.fx-title--headline .fx-title-sub { display: inline-block; padding: calc(6px * var(--fx-unit)) calc(22px * var(--fx-unit)); border-radius: calc(12px * var(--fx-unit)); background: var(--fx-accent); color: var(--fx-ink); font-size: calc(52px * var(--fx-unit)); font-weight: 700; line-height: 1.3; letter-spacing: -0.005em; text-shadow: none; }
.fx-title--kinetic .fx-title-box { gap: calc(10px * var(--fx-unit)); }
.fx-title--kinetic .fx-title-text { font-family: "Oswald", "Kantumruy Pro", sans-serif; font-size: calc(150px * var(--fx-unit)); font-weight: 700; line-height: 1.02; letter-spacing: -0.01em; text-transform: uppercase; color: #fff; text-shadow: 0 calc(8px * var(--fx-unit)) calc(30px * var(--fx-unit)) rgba(0,0,0,.45); }
.fx-title--kinetic .fx-title-sub { font-size: calc(40px * var(--fx-unit)); font-weight: 600; letter-spacing: .18em; text-transform: uppercase; color: rgba(255,255,255,.82); text-shadow: 0 calc(2px * var(--fx-unit)) calc(12px * var(--fx-unit)) rgba(0,0,0,.6); }
.fx-title--badge .fx-title-box { background: var(--fx-accent); color: var(--fx-ink); border-radius: 50%; min-width: calc(340px * var(--fx-unit)); min-height: calc(340px * var(--fx-unit)); aspect-ratio: 1; max-width: 80%; justify-content: center; gap: calc(4px * var(--fx-unit)); padding: calc(36px * var(--fx-unit)); rotate: -8deg; box-shadow: 0 0 0 calc(8px * var(--fx-unit)) #fff, 0 calc(20px * var(--fx-unit)) calc(50px * var(--fx-unit)) rgba(0,0,0,.4); }
.fx-title--badge .fx-title-text { color: var(--fx-ink); font-size: calc(100px * var(--fx-unit)); font-weight: 900; line-height: 1; letter-spacing: -0.03em; text-shadow: none; }
.fx-title--badge .fx-title-sub { color: var(--fx-ink); font-size: calc(32px * var(--fx-unit)); font-weight: 700; letter-spacing: .06em; text-transform: uppercase; text-shadow: none; }
.fx-title--lower-third { justify-content: flex-start; }
.fx-title--lower-third .fx-title-box { position: relative; align-items: flex-start; gap: calc(4px * var(--fx-unit)); text-align: left; background: rgba(14,14,16,.82); -webkit-backdrop-filter: blur(calc(14px * var(--fx-unit))); backdrop-filter: blur(calc(14px * var(--fx-unit))); border-radius: calc(18px * var(--fx-unit)); padding: calc(22px * var(--fx-unit)) calc(36px * var(--fx-unit)) calc(22px * var(--fx-unit)) calc(46px * var(--fx-unit)); box-shadow: 0 calc(14px * var(--fx-unit)) calc(40px * var(--fx-unit)) rgba(0,0,0,.35); }
.fx-title--lower-third .fx-title-box::before { content: ""; position: absolute; left: calc(18px * var(--fx-unit)); top: calc(22px * var(--fx-unit)); bottom: calc(22px * var(--fx-unit)); width: calc(8px * var(--fx-unit)); border-radius: calc(4px * var(--fx-unit)); background: var(--fx-accent); }
.fx-title--lower-third .fx-title-text { font-size: calc(56px * var(--fx-unit)); font-weight: 700; line-height: 1.25; letter-spacing: -0.01em; color: #fff; text-shadow: none; }
.fx-title--lower-third .fx-title-sub { font-size: calc(36px * var(--fx-unit)); font-weight: 500; line-height: 1.3; color: rgba(255,255,255,.66); text-shadow: none; }
.fx-title--cta .fx-title-box { flex-direction: row; align-items: center; gap: calc(22px * var(--fx-unit)); background: var(--fx-accent); border-radius: 999px; padding: calc(26px * var(--fx-unit)) calc(30px * var(--fx-unit)) calc(26px * var(--fx-unit)) calc(56px * var(--fx-unit)); box-shadow: 0 calc(16px * var(--fx-unit)) calc(44px * var(--fx-unit)) rgba(0,0,0,.4); }
.fx-title--cta .fx-title-box::after { content: "→"; display: grid; place-items: center; flex: none; width: calc(76px * var(--fx-unit)); height: calc(76px * var(--fx-unit)); border-radius: 50%; background: var(--fx-ink); color: var(--fx-accent); font-family: "Inter", sans-serif; font-size: calc(42px * var(--fx-unit)); font-weight: 700; }
.fx-title--cta .fx-title-text { color: var(--fx-ink); font-size: calc(64px * var(--fx-unit)); font-weight: 800; line-height: 1.2; letter-spacing: -0.01em; text-shadow: none; }
.fx-title--cta .fx-title-sub { color: var(--fx-ink); font-size: calc(40px * var(--fx-unit)); font-weight: 600; opacity: .75; text-shadow: none; }
.fx-cue { position: absolute; left: calc(60px * var(--fx-unit)); right: calc(60px * var(--fx-unit)); display: flex; flex-direction: column; align-items: center; gap: calc(6px * var(--fx-unit)); text-align: center; visibility: hidden; }
.fx-captions--bottom .fx-cue { bottom: 22%; }
.fx-shot--split { display: flex; flex-direction: column; }
.fx--wide .fx-shot--split { flex-direction: row; }
.fx-half { position: relative; flex: 1 1 50%; overflow: hidden; }
.fx-half video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.fx-half--a { border-bottom: calc(4px * var(--fx-unit)) solid #000; }
.fx--wide .fx-half--a { border-bottom: 0; border-right: calc(4px * var(--fx-unit)) solid #000; }
.fx-captions--center .fx-cue { top: 50%; transform: translateY(-50%); }
.fx-captions--top .fx-cue { top: 13%; }
.fx-captions { --fx-cap: calc(var(--fx-unit) * var(--fx-caption-size, 1)); --fx-cap-size: 60px; --fx-cap-weight: 700; --fx-cap-italic: normal; --fx-cap-case: none; --fx-cap-stroke: 0px; --fx-cap-stroke-color: #000; --fx-cap-spacing: 0em; --fx-cap-hl: var(--fx-accent); --fx-cap-shadow: 0 calc(2px * var(--fx-cap)) calc(4px * var(--fx-cap)) rgba(0,0,0,.55), 0 0 calc(18px * var(--fx-cap)) rgba(0,0,0,.45); }
.fx-line, .fx-alt { font-family: var(--fx-cap-font, var(--fx-font), "Kantumruy Pro", "Inter", sans-serif); font-weight: var(--fx-cap-weight); font-style: var(--fx-cap-italic); text-transform: var(--fx-cap-case); letter-spacing: var(--fx-cap-spacing); color: var(--fx-caption-color, #fff); -webkit-text-stroke: calc(var(--fx-cap-stroke) * var(--fx-cap)) var(--fx-cap-stroke-color); paint-order: stroke fill; text-shadow: var(--fx-cap-shadow); }
.fx-line { line-height: 1.5; font-size: calc(var(--fx-cap-size) * var(--fx-cap)); text-wrap: balance; }
.fx-alt { line-height: 1.4; font-size: calc(var(--fx-cap-size) * .93 * var(--fx-cap)); }
.fx-cue[data-km] .fx-line, .fx-cue[data-km] .fx-alt { font-style: normal; text-transform: none; letter-spacing: 0; }
.fx-line .motionly-split-item { transform-origin: 50% 70%; }
.fx-captions--pop { --fx-cap-hl: #fff; }
.fx-captions--pop .fx-line, .fx-captions--pop .fx-alt { color: var(--fx-caption-color, var(--fx-accent)); }
.fx-captions--box { --fx-cap-hl: #fff; --fx-cap-shadow: none; }
.fx-captions--box .fx-line { background: var(--fx-accent); color: var(--fx-caption-color, var(--fx-ink)); padding: calc(4px * var(--fx-cap)) calc(24px * var(--fx-cap)); border-radius: calc(16px * var(--fx-cap)); -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.fx-captions--outline { --fx-cap-weight: 800; --fx-cap-stroke: 7px; --fx-cap-shadow: 0 calc(5px * var(--fx-cap)) 0 #000; }
.fx-captions--glow { --fx-cap-shadow: 0 0 calc(10px * var(--fx-cap)) var(--fx-accent), 0 0 calc(28px * var(--fx-cap)) var(--fx-accent), 0 calc(2px * var(--fx-cap)) calc(4px * var(--fx-cap)) rgba(0,0,0,.6); }
.fx-captions--bold { --fx-cap-font: "Inter Variable", "Inter", "Kantumruy Pro", sans-serif; --fx-cap-size: 72px; --fx-cap-weight: 900; --fx-cap-italic: italic; --fx-cap-case: uppercase; --fx-cap-spacing: -.02em; --fx-cap-stroke: 8px; --fx-cap-shadow: 0 calc(7px * var(--fx-cap)) 0 #000; }
.fx-captions--bold .fx-line { line-height: 1.15; }
.fx-captions--serif { --fx-cap-font: "Fraunces Variable", "Fraunces", "Kantumruy Pro", serif; --fx-cap-size: 66px; --fx-cap-weight: 500; --fx-cap-spacing: -.01em; --fx-cap-hl: var(--fx-caption-color, #fff); --fx-cap-shadow: 0 calc(3px * var(--fx-cap)) calc(16px * var(--fx-cap)) rgba(0,0,0,.55); }
.fx-captions--serif .fx-line { line-height: 1.25; }
.fx-captions--serif .fx-line [data-on="1"] { font-style: italic; }
.fx-captions--minimal { --fx-cap-font: "Inter Variable", "Inter", "Kantumruy Pro", sans-serif; --fx-cap-size: 40px; --fx-cap-weight: 400; --fx-cap-case: lowercase; --fx-cap-spacing: -.01em; --fx-cap-shadow: 0 calc(1px * var(--fx-cap)) calc(10px * var(--fx-cap)) rgba(0,0,0,.6); }
.fx-captions--stack { --fx-cap-font: "Inter Variable", "Inter", "Kantumruy Pro", sans-serif; --fx-cap-size: 116px; --fx-cap-weight: 900; --fx-cap-italic: italic; --fx-cap-spacing: -.055em; --fx-cap-shadow: 0 calc(4px * var(--fx-cap)) calc(22px * var(--fx-cap)) rgba(0,0,0,.4); }
.fx-captions--stack .fx-cue { left: calc(70px * var(--fx-unit)); right: calc(70px * var(--fx-unit)); }
.fx-captions--stack .fx-line { display: flex; flex-wrap: wrap; justify-content: center; align-items: baseline; column-gap: calc(14px * var(--fx-cap)); row-gap: calc(4px * var(--fx-cap)); line-height: .92; font-size: calc(50px * var(--fx-cap)); }
.fx-captions--stack .fx-line .fx-small { font-family: "Fraunces Variable", "Fraunces", "Kantumruy Pro", serif; font-weight: 450; font-style: italic; letter-spacing: -.005em; font-size: calc(52px * var(--fx-cap)); line-height: 1.1; color: var(--fx-caption-color, #fff); text-shadow: 0 calc(2px * var(--fx-cap)) calc(10px * var(--fx-cap)) rgba(0,0,0,.75), 0 0 calc(2px * var(--fx-cap)) rgba(0,0,0,.5); }
.fx-captions--stack .fx-line .fx-key { font-size: calc(clamp(78px, 1250px / var(--fx-len, 1), var(--fx-cap-size)) * var(--fx-cap)); padding-right: .06em; }
.fx-captions--stack .fx-line .fx-stress { text-shadow: 0 0 calc(26px * var(--fx-cap)) color-mix(in srgb, var(--fx-key) 45%, transparent), var(--fx-cap-shadow); }
.fx-cue[data-km] .fx-line .fx-key { font-size: calc(clamp(60px, 900px / var(--fx-len, 1), var(--fx-cap-size) * .7) * var(--fx-cap)); line-height: 1.3; }
.fx-cue[data-km] .fx-line .fx-small { font-style: normal; }
.fx-captions--stack .fx-alt { font-size: calc(40px * var(--fx-cap)); font-style: normal; font-weight: 600; letter-spacing: 0; }
.fx-break { flex-basis: 100%; height: 0; }
.fx-captions--stack .fx-space { display: none; }
.fx-captions[data-shadow="none"] { --fx-cap-shadow: none; }
.fx-captions[data-shadow="soft"] { --fx-cap-shadow: 0 calc(3px * var(--fx-cap)) calc(14px * var(--fx-cap)) rgba(0,0,0,.6); }
.fx-captions[data-shadow="hard"] { --fx-cap-shadow: calc(4px * var(--fx-cap)) calc(6px * var(--fx-cap)) 0 rgba(0,0,0,.9); }
.fx-captions[data-shadow="glow"] { --fx-cap-shadow: 0 0 calc(12px * var(--fx-cap)) var(--fx-cap-hl), 0 0 calc(30px * var(--fx-cap)) var(--fx-cap-hl); }
.fx-captions[data-bg] .fx-line { background: var(--fx-cap-bg); padding: calc(4px * var(--fx-cap)) calc(24px * var(--fx-cap)); border-radius: calc(16px * var(--fx-cap)); -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.fx-line .fx-key { color: var(--fx-key, inherit); }
.fx-line [data-on="1"] { color: var(--fx-cap-hl); }
.fx-captions--stack .fx-line [data-on="1"] { color: var(--fx-key, var(--fx-caption-color, #fff)); }
.fx-captions--highlight .fx-line .motionly-split-item { padding: 0 calc(10px * var(--fx-cap)); border-radius: calc(12px * var(--fx-cap)); }
.fx-captions--highlight .fx-line [data-on="1"] { background: var(--fx-cap-hl); color: var(--fx-ink); text-shadow: none; -webkit-text-stroke: 0; }
.fx .motionly-split-item { display: inline-block; }
.fx-cardshot { display: flex; align-items: center; justify-content: center; background: var(--k-bg); --k-bg: #ebe4d6; --k-panel: #f8f4ec; --k-ink: #26221d; --k-soft: rgba(38,34,29,.38); --k-accent: #c96442; }
.fx-kt--white { --k-bg: #ffffff; --k-panel: transparent; --k-ink: #15130f; --k-soft: rgba(21,19,15,.18); --k-accent: #e8322b; }
.fx-kt--white .fx-k-panel { box-shadow: none; }
.fx-kt--white .fx-k-label { padding: calc(8px * var(--fx-unit)) calc(28px * var(--fx-unit)); border-radius: calc(10px * var(--fx-unit)); background: var(--k-accent); color: #fff; letter-spacing: .12em; }
.fx-kt--dark { --k-bg: #0d0d0f; --k-panel: #17171a; --k-ink: #f4f1ea; --k-soft: rgba(244,241,234,.3); --k-accent: var(--fx-accent); }
.fx-kt--accent { --k-bg: var(--fx-accent); --k-panel: #fffdf6; --k-ink: #15130f; --k-soft: rgba(21,19,15,.3); --k-accent: #15130f; }
.fx-k-km { font-family: "Kantumruy Pro", "Inter", sans-serif !important; letter-spacing: 0 !important; text-transform: none !important; }
.fx-k-plus { position: absolute; color: var(--k-soft); font: 300 calc(46px * var(--fx-unit)) "Inter", sans-serif; }
.fx-k-panel { position: relative; display: flex; flex-direction: column; align-items: center; gap: calc(30px * var(--fx-unit)); width: 82%; box-sizing: border-box; padding: calc(64px * var(--fx-unit)) calc(56px * var(--fx-unit)) calc(54px * var(--fx-unit)); border-radius: calc(56px * var(--fx-unit)); background: var(--k-panel); color: var(--k-ink); text-align: center; box-shadow: 0 calc(30px * var(--fx-unit)) calc(80px * var(--fx-unit)) rgba(40,30,20,.18); }
.fx--wide .fx-k-panel { width: 46%; }
.fx-k-dots { align-self: flex-start; display: flex; gap: calc(10px * var(--fx-unit)); }
.fx-k-dots i { width: calc(13px * var(--fx-unit)); height: calc(13px * var(--fx-unit)); border-radius: 50%; background: var(--k-accent); opacity: .85; }
.fx-k-dots i + i { opacity: .35; }
.fx-k-rule { width: 100%; height: 1px; background: var(--k-soft); position: relative; }
.fx-k-rule--end { width: 72%; margin-top: calc(20px * var(--fx-unit)); }
.fx-k-rule--end span { position: absolute; left: 22%; top: 50%; width: calc(12px * var(--fx-unit)); height: calc(12px * var(--fx-unit)); border-radius: 50%; background: var(--k-accent); transform: translate(-50%, -50%); }
.fx-k-pager { display: flex; gap: calc(12px * var(--fx-unit)); }
.fx-k-pager i { width: calc(12px * var(--fx-unit)); height: calc(12px * var(--fx-unit)); border-radius: 50%; background: var(--k-soft); }
.fx-k-pager i.fx-on { background: var(--k-accent); }
.fx-k-eyebrow { font: 600 calc(64px * var(--fx-unit)) / 1.4 "Kantumruy Pro", "Inter", sans-serif; }
.fx-k-title { font-family: "Fraunces", "Kantumruy Pro", serif; font-weight: 500; font-size: calc(150px * var(--fx-unit)); line-height: 1.12; letter-spacing: -0.01em; overflow-wrap: anywhere; }
.fx-k--statement .fx-k-title, .fx-k--list .fx-k-title { font-family: "Kantumruy Pro", "Inter", sans-serif; font-weight: 700; font-size: calc(96px * var(--fx-unit)); line-height: 1.35; }
.fx-k-label { font: 600 calc(42px * var(--fx-unit)) / 1.4 "Inter", "Kantumruy Pro", sans-serif; letter-spacing: .3em; text-transform: uppercase; color: var(--k-accent); }
.fx-k--end .fx-k-label { letter-spacing: .04em; text-transform: none; font-size: calc(58px * var(--fx-unit)); padding: calc(14px * var(--fx-unit)) calc(40px * var(--fx-unit)); border-radius: 999px; background: var(--k-accent); color: var(--k-panel); }
.fx-k-big { font: 400 calc(300px * var(--fx-unit)) / 1 "Inter", sans-serif; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
.fx-k-items { display: flex; flex-direction: column; gap: calc(22px * var(--fx-unit)); width: 100%; margin: 0; padding: 0; list-style: none; counter-reset: fx-k; text-align: left; }
.fx-k-items li { counter-increment: fx-k; display: flex; align-items: baseline; gap: calc(24px * var(--fx-unit)); font: 600 calc(56px * var(--fx-unit)) / 1.4 "Kantumruy Pro", "Inter", sans-serif; }
.fx-k-items li::before { content: counter(fx-k, decimal-leading-zero); color: var(--k-accent); font: 600 calc(36px * var(--fx-unit)) "Inter", sans-serif; letter-spacing: .1em; }
.fx-cardshot { --k-mark: color-mix(in srgb, var(--k-accent) 32%, transparent); }
.fx-k-worded { display: block; }
.fx-k-w { display: inline-block; }
.fx-k-mark { background-image: linear-gradient(var(--k-mark), var(--k-mark)); background-repeat: no-repeat; background-position: 0 55%; background-size: 0% 100%; border-radius: .14em; padding: 0 .12em; margin: 0 -.06em; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.fx-kt--studio { --k-bg: color-mix(in srgb, var(--fx-accent) 60%, #000); --k-panel: transparent; --k-ink: #fff; --k-soft: rgba(255,255,255,.22); --k-accent: #fff; --k-mark: color-mix(in srgb, var(--fx-accent) 45%, #fff); background: radial-gradient(130% 75% at 50% 32%, color-mix(in srgb, var(--fx-accent) 82%, #fff) 0%, var(--fx-accent) 40%, color-mix(in srgb, var(--fx-accent) 52%, #000) 100%); }
.fx-kt--studio::before { content: ""; position: absolute; inset: 0; background-image: linear-gradient(rgba(255,255,255,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.07) 1px, transparent 1px); background-size: 25% calc(25% * var(--fx-grid-y, .5625)); pointer-events: none; }
.fx--wide .fx-kt--studio::before { --fx-grid-y: 1.778; }
.fx-kt--studio .fx-k-plus { color: rgba(255,255,255,.4); }
.fx-kt--studio .fx-k-panel { background: transparent; box-shadow: none; padding: 0; gap: calc(26px * var(--fx-unit)); }
.fx-kt--studio .fx-k-dots, .fx-kt--studio .fx-k-rule, .fx-kt--studio .fx-k-pager { display: none; }
.fx-kt--studio .fx-k-title { font-family: "Inter Variable", "Inter", "Kantumruy Pro", sans-serif; font-weight: 650; font-size: calc(92px * var(--fx-unit)); line-height: 1.22; letter-spacing: -.025em; color: #fff; text-wrap: balance; text-shadow: 0 calc(4px * var(--fx-unit)) calc(24px * var(--fx-unit)) rgba(0,0,0,.18); }
.fx-kt--studio .fx-k-mark { color: #fff; }
.fx-pic--paper { background-color: #ebe3cf; background-image: radial-gradient(circle at 18% 74%, transparent calc(150px * var(--fx-unit)), rgba(48,66,104,.16) calc(151px * var(--fx-unit)), rgba(48,66,104,.16) calc(153px * var(--fx-unit)), transparent calc(154px * var(--fx-unit))), radial-gradient(circle at 18% 74%, transparent calc(236px * var(--fx-unit)), rgba(48,66,104,.11) calc(237px * var(--fx-unit)), rgba(48,66,104,.11) calc(238.5px * var(--fx-unit)), transparent calc(239.5px * var(--fx-unit))), radial-gradient(circle at 86% 16%, transparent calc(118px * var(--fx-unit)), rgba(48,66,104,.13) calc(119px * var(--fx-unit)), rgba(48,66,104,.13) calc(121px * var(--fx-unit)), transparent calc(122px * var(--fx-unit))), linear-gradient(115deg, transparent 49.9%, rgba(48,66,104,.1) 50%, transparent 50.15%), linear-gradient(rgba(48,66,104,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(48,66,104,.06) 1px, transparent 1px), radial-gradient(ellipse at 50% 45%, #f5efe0 0%, #e4d9c0 100%); background-size: auto, auto, auto, auto, calc(54px * var(--fx-unit)) calc(54px * var(--fx-unit)), calc(54px * var(--fx-unit)) calc(54px * var(--fx-unit)), auto; }
.fx-pic--paper::after { content: ""; position: absolute; inset: 1.6%; z-index: 4; pointer-events: none; border-radius: calc(46px * var(--fx-unit)); background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.1'/%3E%3C/svg%3E"), repeating-linear-gradient(0deg, rgba(18,16,24,.07) 0 calc(1.2px * var(--fx-unit)), transparent calc(1.2px * var(--fx-unit)) calc(4px * var(--fx-unit))), radial-gradient(ellipse 78% 72% at 50% 50%, transparent 58%, rgba(14,10,6,.5) 100%); box-shadow: 0 0 0 calc(400px * var(--fx-unit)) #0d0b09, inset 0 0 calc(70px * var(--fx-unit)) calc(14px * var(--fx-unit)) rgba(0,0,0,.55); }
.fx-pic--paper .fx-pic-fill { display: none; }
.fx-pic-tear { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; filter: drop-shadow(calc(2px * var(--fx-unit)) 0 0 rgba(255,40,70,.35)) drop-shadow(-calc(2px * var(--fx-unit)) 0 0 rgba(0,190,255,.35)) drop-shadow(0 calc(16px * var(--fx-unit)) calc(22px * var(--fx-unit)) rgba(40,28,10,.4)); }
.fx-pic--paper .fx-pic-main { position: relative; inset: auto; width: auto; height: auto; padding: calc(16px * var(--fx-unit)); background: #f6f0e2; rotate: -1.8deg; filter: none; transform-origin: 50% 50%; }
.fx-pic--paper .fx-pic-main::after { content: ""; position: absolute; inset: calc(16px * var(--fx-unit)); pointer-events: none; background-image: radial-gradient(rgba(25,25,40,.55) 28%, transparent 31%); background-size: calc(6px * var(--fx-unit)) calc(6px * var(--fx-unit)); mix-blend-mode: multiply; opacity: .32; }
.fx-pic-img { display: block; width: calc(840px * var(--fx-unit)); height: auto; max-height: calc(1080px * var(--fx-unit)); object-fit: cover; filter: grayscale(.28) sepia(.16) contrast(1.1) brightness(1.03); }
.fx--wide .fx-pic-img { width: auto; height: calc(700px * var(--fx-unit)); max-width: calc(1240px * var(--fx-unit)); max-height: none; }
.fx-kt--paper { background-color: #ebe3cf; background-image: radial-gradient(circle at 18% 74%, transparent calc(150px * var(--fx-unit)), rgba(48,66,104,.16) calc(151px * var(--fx-unit)), rgba(48,66,104,.16) calc(153px * var(--fx-unit)), transparent calc(154px * var(--fx-unit))), radial-gradient(circle at 18% 74%, transparent calc(236px * var(--fx-unit)), rgba(48,66,104,.11) calc(237px * var(--fx-unit)), rgba(48,66,104,.11) calc(238.5px * var(--fx-unit)), transparent calc(239.5px * var(--fx-unit))), radial-gradient(circle at 86% 16%, transparent calc(118px * var(--fx-unit)), rgba(48,66,104,.13) calc(119px * var(--fx-unit)), rgba(48,66,104,.13) calc(121px * var(--fx-unit)), transparent calc(122px * var(--fx-unit))), linear-gradient(115deg, transparent 49.9%, rgba(48,66,104,.1) 50%, transparent 50.15%), linear-gradient(rgba(48,66,104,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(48,66,104,.06) 1px, transparent 1px), radial-gradient(ellipse at 50% 45%, #f5efe0 0%, #e4d9c0 100%); background-size: auto, auto, auto, auto, calc(54px * var(--fx-unit)) calc(54px * var(--fx-unit)), calc(54px * var(--fx-unit)) calc(54px * var(--fx-unit)), auto; --k-panel: transparent; --k-ink: #1d2a4a; --k-soft: rgba(48,66,104,.3); --k-accent: #cf3a2c; --k-mark: #f4e13b; }
.fx-kt--paper::after { content: ""; position: absolute; inset: 1.6%; z-index: 4; pointer-events: none; border-radius: calc(46px * var(--fx-unit)); background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.1'/%3E%3C/svg%3E"), repeating-linear-gradient(0deg, rgba(18,16,24,.07) 0 calc(1.2px * var(--fx-unit)), transparent calc(1.2px * var(--fx-unit)) calc(4px * var(--fx-unit))), radial-gradient(ellipse 78% 72% at 50% 50%, transparent 58%, rgba(14,10,6,.5) 100%); box-shadow: 0 0 0 calc(400px * var(--fx-unit)) #0d0b09, inset 0 0 calc(70px * var(--fx-unit)) calc(14px * var(--fx-unit)) rgba(0,0,0,.55); }
.fx-kt--paper::before { content: ""; position: absolute; left: -2%; bottom: -2%; width: 40%; height: 17%; z-index: 0; background: #1e2c4f; clip-path: polygon(0.0% 36.4%, 2.0% 36.5%, 4.1% 36.3%, 6.1% 36.5%, 8.2% 35.6%, 10.2% 35.8%, 12.3% 32.7%, 14.3% 33.8%, 16.3% 35.0%, 18.4% 33.7%, 20.4% 34.2%, 22.5% 31.4%, 24.5% 32.2%, 26.6% 31.2%, 28.6% 31.9%, 30.7% 31.7%, 32.7% 29.6%, 34.7% 29.9%, 36.8% 29.8%, 38.8% 31.5%, 40.9% 30.8%, 42.9% 28.5%, 45.0% 30.3%, 47.0% 27.8%, 49.0% 29.1%, 51.1% 27.2%, 53.1% 26.5%, 55.2% 29.0%, 57.2% 26.5%, 59.3% 26.3%, 61.3% 28.4%, 63.3% 27.8%, 65.4% 25.6%, 67.4% 27.4%, 69.5% 25.8%, 71.5% 25.9%, 73.6% 24.1%, 75.6% 26.2%, 77.7% 25.0%, 79.7% 25.6%, 81.7% 25.1%, 83.8% 22.9%, 85.8% 22.8%, 87.9% 21.8%, 89.9% 21.5%, 92.0% 20.9%, 94.0% 21.4%, 94.3% 28.5%, 92.6% 35.0%, 94.5% 41.5%, 93.5% 48.0%, 93.5% 54.5%, 94.9% 61.0%, 93.9% 67.5%, 93.5% 74.0%, 93.9% 80.5%, 94.6% 87.0%, 92.8% 93.5%, 95.3% 100.0%, 0% 100%); }
.fx-kt--paper .fx-k-plus, .fx-kt--paper .fx-k-dots, .fx-kt--paper .fx-k-rule, .fx-kt--paper .fx-k-pager { display: none; }
.fx-kt--paper .fx-k-panel { z-index: 1; background: transparent; box-shadow: none; gap: calc(26px * var(--fx-unit)); }
.fx-kt--paper .fx-k-panel::after { content: ""; width: 22%; height: calc(10px * var(--fx-unit)); background: var(--k-accent); }
.fx-kt--paper .fx-k-title, .fx-kt--paper.fx-k--statement .fx-k-title, .fx-kt--paper.fx-k--list .fx-k-title { font-family: "Oswald", "Kantumruy Pro", sans-serif; font-weight: 700; font-size: calc(124px * var(--fx-unit)); line-height: 1.08; letter-spacing: .005em; text-transform: uppercase; color: var(--k-ink); text-wrap: balance; }
.fx-kt--paper .fx-k-mark { background-image: linear-gradient(transparent 22%, var(--k-mark) 22%, var(--k-mark) 88%, transparent 88%); border-radius: 0; padding: 0 .1em; }
.fx-kt--paper .fx-k-eyebrow, .fx-kt--paper .fx-k-label { font-family: "Oswald", "Inter", sans-serif; letter-spacing: .14em; color: var(--k-accent); }
.fx-kt--paper .fx-k-big { font-family: "Oswald", "Inter", sans-serif; font-weight: 700; color: var(--k-ink); }
.fx-kt--paper .fx-k-items { font-family: "Oswald", "Kantumruy Pro", sans-serif; color: var(--k-ink); }
.fx-kt--studio .fx-k-items li { color: #fff; }
.fx-k--chart .fx-k-panel { position: absolute; left: 8%; right: 8%; top: 24%; width: auto; padding: 0; }
.fx-k--chart .fx-k-title { font-size: calc(80px * var(--fx-unit)); }
.fx--wide .fx-k--chart .fx-k-panel { left: 8%; right: 26%; top: 9%; width: auto; align-items: flex-start; text-align: left; }
.fx-k--chart .fx-k-plus { display: none; }
.fx-k-chart { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.fx-k-grid { stroke: var(--k-soft); stroke-width: 1.5; stroke-dasharray: 4 10; }
.fx-k-line { fill: none; stroke: var(--k-ink); stroke-width: 7; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 0 10px rgba(255,255,255,.45)); }
.fx-kt--paper .fx-k-line, .fx-kt--white .fx-k-line, .fx-kt--accent .fx-k-line { stroke: var(--k-accent); filter: none; }
.fx-k-tip { fill: var(--k-ink); filter: drop-shadow(0 0 12px rgba(255,255,255,.8)); }
.fx-kt--paper .fx-k-tip, .fx-kt--white .fx-k-tip, .fx-kt--accent .fx-k-tip { fill: var(--k-accent); filter: none; }
.fx-k-note { position: absolute; transform: translate(-50%, calc(-100% - 30px * var(--fx-unit))); white-space: nowrap; }
.fx-k-note > span { display: inline-block; padding: calc(8px * var(--fx-unit)) calc(20px * var(--fx-unit)); border-radius: 999px; background: #fff; color: #11131a; font: 600 calc(30px * var(--fx-unit)) / 1.3 "Inter", "Kantumruy Pro", sans-serif; box-shadow: 0 calc(8px * var(--fx-unit)) calc(24px * var(--fx-unit)) rgba(0,0,0,.18); visibility: hidden; transform-origin: 50% 100%; }
.fx-title--point { top: calc(var(--fx-point-top, 12%) + var(--fx-row, 0) * 92px * var(--fx-unit)) !important; bottom: auto !important; transform: none !important; justify-content: flex-start; padding: 0 calc(60px * var(--fx-unit)); }
.fx--tall .fx-title--point { --fx-point-top: 15%; }
.fx-title--point .fx-title-box { flex-direction: row; align-items: center; gap: calc(16px * var(--fx-unit)); text-align: left; }
.fx-title--point .fx-title-text { font-size: calc(50px * var(--fx-unit)); font-weight: 650; line-height: 1.3; color: #fff; background: color-mix(in srgb, var(--fx-accent) 82%, #fff); padding: calc(6px * var(--fx-unit)) calc(20px * var(--fx-unit)); border-radius: calc(10px * var(--fx-unit)); box-shadow: 0 calc(8px * var(--fx-unit)) calc(24px * var(--fx-unit)) rgba(0,0,0,.25); }
.fx-title-icon { position: relative; flex: none; width: calc(46px * var(--fx-unit)); height: calc(46px * var(--fx-unit)); border-radius: 50%; background: rgba(12,14,20,.72); box-shadow: 0 0 0 calc(2px * var(--fx-unit)) rgba(255,255,255,.35); }
.fx-title-icon::after { content: ""; position: absolute; left: 34%; top: 22%; width: 22%; height: 40%; border: solid #fff; border-width: 0 calc(5px * var(--fx-unit)) calc(5px * var(--fx-unit)) 0; transform: rotate(40deg); }
/* A title's own typography (font, boldness, alignment, letter spacing), after every style rule so it wins. */
.fx-tfont .fx-title-text, .fx-tfont .fx-title-sub { font-family: var(--fx-tfont), "Kantumruy Pro", "Inter", sans-serif; }
.fx-tweight .fx-title-text, .fx-tweight .fx-title-sub { font-weight: var(--fx-tweight); }
.fx-tspacing .fx-title-text, .fx-tspacing .fx-title-sub { letter-spacing: var(--fx-tspacing); }
.fx-talign--left .fx-title-box { align-items: flex-start; text-align: left; }
.fx-talign--center .fx-title-box { align-items: center; text-align: center; }
.fx-talign--right .fx-title-box { align-items: flex-end; text-align: right; }
`;

export interface FootageFiles {
  files: ProjectSourceFiles;
  width: number;
  height: number;
  fps: number;
  duration: number;
}

/** The project files for an edit; `duration` is never 0, so an empty edit still mounts. */
export function footageFiles(
  edit: FootageEdit,
  projectId = "footage",
): FootageFiles {
  const { width, height } = FORMAT_SIZE[edit.format];
  const total = Math.max(0.5, editDuration(edit));
  const clipVideo = (
    assetId: string,
    start: number,
    trim: number,
    end: number,
    main: boolean,
  ) =>
    `<video${main ? ' class="fx-main"' : ""} data-motify-video src="${footageToken(assetId, "video.mp4")}" data-start="${n(start)}" data-trim="${n(trim)}" data-end="${n(end)}" muted playsinline preload="metadata"></video>`;
  const shots = placeSegments(edit)
    .map(({ segment, start, end }) => {
      const id = escapeHtml(segment.id);
      if (segment.card?.film?.state === "ready")
        // Motify's generated card, mounted by the runtime in this holder.
        return `<div class="fx-shot fx-cardshot fx-filmshot" id="fx-shot-${id}"><div class="fx-card-film" data-card-film="${escapeHtml(segment.card.film.projectId)}"></div></div>`;
      // Still being made: a placeholder that says so, never a stand-in card that changes later.
      if (segment.card?.film?.state === "generating")
        return `<div class="fx-shot fx-cardshot fx-card-pending" id="fx-shot-${id}">${PENDING_CARD}</div>`;
      if (segment.card) return cardMarkup(id, segment.card, edit.format);
      const main = clipVideo(segment.assetId, start, segment.in, end, true);
      const overlay = segment.layout === "split" ? segment.overlay : undefined;
      const split =
        overlay && edit.clips.some((clip) => clip.assetId === overlay.assetId);
      // The other clip takes the top half (left in landscape); the speaker stays below.
      const inner = split
        ? `<div class="fx-half fx-half--a">${clipVideo(overlay.assetId, start, overlay.in, end, false)}</div><div class="fx-half fx-half--b">${main}</div>`
        : main;
      // The picture sits in a frame of its own that the timeline animates (and
      // the editor drags), over what fills the rest: black, a colour, or itself blurred.
      const fill = cleanFill(segment.fill);
      const filter = adjustFilter(segment.adjust);
      const clip = maskClipPath(segment.mask);
      const look = [
        filter ? `filter:${filter}` : "",
        clip ? `clip-path:${clip}` : "",
      ]
        .filter(Boolean)
        .join(";");
      const behind =
        fill === "blur"
          ? `<video class="fx-fillvid" data-motify-video src="${footageToken(segment.assetId, "video.mp4")}" data-start="${n(start)}" data-trim="${n(segment.in)}" data-end="${n(end)}" muted playsinline preload="metadata"></video>`
          : "";
      const colour =
        fill && fill !== "blur" ? ` style="background:${fill}"` : "";
      return `<div class="fx-shot" id="fx-shot-${id}"${colour}>${behind}<div class="fx-xf${split ? " fx-shot--split" : ""}" id="fx-xf-${id}"${look ? ` style="${escapeHtml(look)}"` : ""}>${inner}</div></div>`;
    })
    .join("\n    ");
  // Overlays over talk: their own layer above the shots; the talk's sound plays on below.
  // One the speaker stands in front of (in a window of their own) goes under the shots instead.
  const overlays = placeCutaways(edit).map((placed, index) => {
    const { cutaway } = placed;
    const frame = cutawayFrame(cutaway);
    const under = Boolean(frame.speaker?.front);
    if (cutaway.kind === "card" && cutaway.card) {
      if (cutaway.card.film?.state === "ready")
        return {
          under,
          html: `<div class="fx-cut-shot fx-cardshot fx-filmshot" id="fx-cut-${index}"><div class="fx-card-film" data-card-film="${escapeHtml(cutaway.card.film.projectId)}"></div></div>`,
        };
      // Over talk, the speaker stays in view and a small note marks where the graphic will go.
      if (cutaway.card.film?.state === "generating")
        return {
          under: false,
          html: `<div class="fx-cut-shot fx-card-pending fx-card-pending--over" id="fx-cut-${index}">${PENDING_CARD}</div>`,
        };
      return {
        under,
        html: cardMarkup(`cut-${index}`, cutaway.card, edit.format)
          .replace('class="fx-shot ', 'class="fx-cut-shot ')
          .replace(`id="fx-shot-cut-${index}"`, `id="fx-cut-${index}"`),
      };
    }
    const top = frame.top ? " fx-cut--top" : "";
    // In a box of its own it fills that box, cropped to its shape.
    const boxed = frame.box
      ? ` fx-cut--box" style="${boxStyle(frame.box)}`
      : "";
    if (cutaway.kind === "image") {
      const src = `motify-asset://${escapeHtml(cutaway.assetId)}`;
      // The picture whole, on a blurred copy of itself: a logo or a product photo of any shape.
      // As paper (the Vox look): a torn-edged print, halftoned, on blueprint paper seen through an old screen.
      if (cutaway.look === "paper")
        return {
          under,
          html: `<div class="fx-cut-shot fx-pic fx-pic--paper${top}${boxed}" id="fx-cut-${index}"><div class="fx-pic-tear"><div class="fx-pic-main" style="clip-path:${tornEdge(index + 1)}"><img class="fx-pic-img" src="${src}" alt=""></div></div></div>`,
        };
      return {
        under,
        html: `<div class="fx-cut-shot fx-pic${top}${boxed}" id="fx-cut-${index}"><img class="fx-pic-fill" src="${src}" alt=""><img class="fx-pic-main" src="${src}" alt=""></div>`,
      };
    }
    const video = `data-motify-video src="${footageToken(cutaway.assetId, "video.mp4")}" data-start="${n(placed.start)}" data-trim="${n(placed.trim)}" data-end="${n(placed.end)}" muted playsinline preload="metadata"`;
    // In the top half or a box the clip sits in a frame of its own.
    if (top || boxed)
      return {
        under,
        html: `<div class="fx-cut-shot${top}${boxed}" id="fx-cut-${index}"><video ${video}></video></div>`,
      };
    return {
      under,
      html: `<video class="fx-cutaway" id="fx-cut-${index}" ${video}></video>`,
    };
  });
  // A higher overlay track draws over the lower ones.
  const placedCuts = placeCutaways(edit);
  const layer = (under: boolean) =>
    overlays
      .map((overlay, index) => {
        const track = placedCuts[index]?.cutaway.layer ?? 0;
        return track > 0
          ? {
              ...overlay,
              html: `<div class="fx-track" style="z-index:${track}">${overlay.html}</div>`,
            }
          : overlay;
      })
      .filter((overlay) => overlay.under === under)
      .map((overlay) => overlay.html)
      .join("\n    ");
  const cutaways = layer(false);
  const cutawaysUnder = layer(true);
  // The voice-over: each line Kiri read, at its place.
  const voice = (edit.voiceover?.lines ?? [])
    .filter((line) => line.start < total)
    .map(
      (line) =>
        `<audio data-motify-audio src="motify-audio://${escapeHtml(line.trackId)}" data-start="${n(line.start)}" data-duration="${n(Math.min(line.duration, total - line.start))}" data-volume="${n(Math.min(1, edit.voiceover?.volume ?? 1))}"></audio>`,
    )
    .join("\n  ");
  const effects = edit.sfx === false ? "" : soundEffects(edit);
  const sounds = placeSounds(edit)
    .map(
      (sound) =>
        `<audio data-motify-audio src="${footageToken(sound.assetId, "audio.m4a")}" data-start="${n(sound.start)}" data-trim="${n(sound.trim)}" data-duration="${n(sound.duration)}" data-volume="${n(Math.min(1, sound.volume))}" data-envelope="${formatEnvelope(
          [
            { time: 0, gain: 0 },
            { time: Math.min(0.04, sound.duration / 3), gain: 1 },
            {
              time: Math.max(sound.duration - 0.04, (sound.duration * 2) / 3),
              gain: 1,
            },
            { time: sound.duration, gain: 0 },
          ],
        )}"></audio>`,
    )
    .join("\n  ");
  const music = edit.music
    ? `<audio data-motify-audio src="motify-audio://${edit.music.trackId}" data-start="0" data-duration="${n(total)}" data-volume="${n(edit.music.volume)}" data-envelope="${musicEnvelope(edit, total)}"></audio>`
    : "";
  const html = `<template data-footage>
<div class="fx fx--${edit.format === "16:9" ? "wide" : "tall"}" style="--fx-accent:${escapeHtml(edit.theme.accent)};--fx-ink:${escapeHtml(edit.theme.ink)};--fx-font:'${escapeHtml(edit.theme.font)}';--fx-short:${Math.min(width, height)}">
  <div class="fx-cutaways fx-cutaways--under">
    ${cutawaysUnder}
  </div>
  <div class="fx-shots">
    ${shots}
  </div>
  <div class="fx-cutaways">
    ${cutaways}
  </div>
  <div class="fx-flash"></div>
  <div class="fx-captions fx-captions--${edit.captions.style} fx-captions--${edit.captions.position}"${captionVars(edit)}>
    ${captionMarkup(edit)}
  </div>
  <div class="fx-titles">
    ${titleMarkup(edit)}
  </div>
  ${sounds}
  ${voice}
  ${effects}
  ${music}
</div>
</template>`;
  const timeline = `${FOOTAGE_MARKER}
// A video cut from the person's own clips. The editor writes this file from the edit below;
// footageTimeline (composition/footage-runtime.ts) places every clip, caption and title on the clock.
const FOOTAGE_EDIT = ${JSON.stringify(edit)};

function buildTimeline(context) {
  footageTimeline(context, FOOTAGE_EDIT);
}
`;
  const scenes: SceneDefinition[] = placeSegments(edit).map(
    ({ segment, start, end }, index) => ({
      id: `scene-${index + 1}`,
      label: `${String(index + 1).padStart(2, "0")} · ${edit.clips.find((clip) => clip.assetId === segment.assetId)?.name ?? "Clip"}`,
      start,
      duration: Math.max(0.01, end - start),
      accent: "#FFD400",
    }),
  );
  return {
    files: {
      "composition.html": html,
      "styles.css": FOOTAGE_CSS.trim(),
      "timeline.js": timeline,
      "index.ts": createGeneratedAdapterSource({
        id: projectId,
        title: edit.title ?? "Footage edit",
        duration: total,
        scenes,
        width,
        height,
        fps: edit.fps,
      }),
    },
    width,
    height,
    fps: edit.fps,
    duration: total,
  };
}
