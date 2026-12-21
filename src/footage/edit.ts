/**
 * A footage edit: a video cut from the person's own clips (the backend's
 * packages/footage/edit.ts has the same shape).
 *
 * It is an ordinary project. `render.ts` writes it into the project's files:
 * composition.html holds the clips, captions and titles as elements, and
 * timeline.js carries this object and moves them. Preview, versions and export
 * are therefore the ones every film uses; nothing here plays or renders video.
 *
 * Times are seconds. A segment's `in`/`out` and a caption's `start`/`end` are
 * times in the source clip, so a caption follows its words wherever the
 * segment is trimmed or moved; titles sit on the finished video's own clock.
 */

export type FootageFormat = "9:16" | "16:9" | "1:1";
/**
 * How a shot arrives. swipe: the next shot pushes the last one up and away
 * with a motion blur, the vertical move short-form video is cut with.
 */
export type FootageTransition =
  "cut" | "slide" | "blur" | "zoom" | "whip" | "flash" | "swipe";
/** "split": another clip fills the top half (left in 16:9) while this one plays below. */
export type FootageLayout = "full" | "split";
/**
 * "point": a checklist point over the speaker, top left. Points on screen at the
 * same time stack, so a few in a row build a list as each is said.
 */
export type FootageTitleStyle =
  "headline" | "kinetic" | "badge" | "lower-third" | "cta" | "point";
/**
 * How captions look: pop (accent text), box, clean (white), outline, glow,
 * highlight (a box on the word being said), stack (the phrase builds up in
 * stacked lines, its key words big, heavy and coloured, the small words in a
 * serif between them), bold (heavy capitals with an outline), serif (an
 * elegant serif), minimal (small, light and lower case).
 */
export type FootageCaptionStyle =
  | "pop"
  | "box"
  | "clean"
  | "outline"
  | "glow"
  | "highlight"
  | "stack"
  | "bold"
  | "serif"
  | "minimal";
/**
 * How captions move: a line that just appears, fades or pops in; words that
 * arrive (words), blur into focus (blur), rise into place (rise), type on
 * (typewriter) or slam down (slam) as they are said; or the word being said
 * lights up (karaoke) or jumps (bounce).
 */
export type FootageCaptionAnimation =
  | "none"
  | "fade"
  | "pop"
  | "words"
  | "karaoke"
  | "bounce"
  | "blur"
  | "rise"
  | "typewriter"
  | "slam";
export type FootageCaptionPosition = "top" | "center" | "bottom";

export const FOOTAGE_CAPTION_STYLES: readonly FootageCaptionStyle[] = [
  "clean",
  "pop",
  "box",
  "outline",
  "glow",
  "highlight",
  "stack",
  "bold",
  "serif",
  "minimal",
];
export const FOOTAGE_CAPTION_ANIMATIONS: readonly FootageCaptionAnimation[] = [
  "none",
  "fade",
  "pop",
  "words",
  "karaoke",
  "bounce",
  "blur",
  "rise",
  "typewriter",
  "slam",
];
export const FOOTAGE_CAPTION_POSITIONS: readonly FootageCaptionPosition[] = [
  "top",
  "center",
  "bottom",
];
/** Animations in which each word arrives as it is said. */
export const CAPTION_ARRIVALS: readonly FootageCaptionAnimation[] = [
  "words",
  "blur",
  "rise",
  "typewriter",
  "slam",
];
/** The families a caption may be set in (all bundled film fonts). */
export const CAPTION_FONTS = [
  "Inter",
  "Plus Jakarta Sans",
  "Space Grotesk",
  "Oswald",
  "Fraunces",
  "JetBrains Mono",
  "Kantumruy Pro",
] as const;
export type CaptionFont = (typeof CAPTION_FONTS)[number];
export const CAPTION_SHADOWS = ["none", "soft", "hard", "glow"] as const;
export type CaptionShadow = (typeof CAPTION_SHADOWS)[number];

/**
 * A look of the person's own on top of the style: whatever is set here wins
 * over the style's own choice, whatever is absent is the style's.
 */
export interface CaptionDesign {
  font?: CaptionFont;
  /** 100 to 900. */
  weight?: number;
  italic?: boolean;
  case?: "upper" | "lower" | "none";
  /** Outline width in px at 1080 px; 0 takes the style's outline away. */
  stroke?: number;
  strokeColor?: string;
  shadow?: CaptionShadow;
  /** A box behind each line. */
  background?: string;
  /** The colour of the word being said. */
  highlight?: string;
  /** Key words coloured in turn with these colours. */
  keywords?: string[];
}

/** A CSS colour that cannot carry anything else: #hex, rgb()/hsl() or a plain name. */
export function cssColor(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const color = value.trim().toLowerCase();
  return /^#[0-9a-f]{3,8}$/.test(color) ||
    /^(rgb|rgba|hsl|hsla)\([0-9.,%\s/deg]+\)$/.test(color) ||
    /^[a-z]{3,20}$/.test(color)
    ? color
    : undefined;
}

/** The design with anything unusable dropped; undefined when nothing is left. */
export function cleanCaptionDesign(
  design: CaptionDesign | undefined,
): CaptionDesign | undefined {
  if (!design || typeof design !== "object") return undefined;
  const out: CaptionDesign = {};
  if (design.font && CAPTION_FONTS.includes(design.font))
    out.font = design.font;
  if (typeof design.weight === "number" && Number.isFinite(design.weight))
    out.weight =
      Math.round(Math.min(900, Math.max(100, design.weight)) / 100) * 100;
  if (typeof design.italic === "boolean") out.italic = design.italic;
  if (design.case && ["upper", "lower", "none"].includes(design.case))
    out.case = design.case;
  if (typeof design.stroke === "number" && Number.isFinite(design.stroke))
    out.stroke = Math.round(Math.min(16, Math.max(0, design.stroke)) * 10) / 10;
  if (design.shadow && CAPTION_SHADOWS.includes(design.shadow))
    out.shadow = design.shadow;
  for (const key of ["strokeColor", "background", "highlight"] as const) {
    const color = cssColor(design[key]);
    if (color) out[key] = color;
  }
  const keywords = (design.keywords ?? [])
    .map(cssColor)
    .filter((color): color is string => Boolean(color))
    .slice(0, 6);
  if (keywords.length > 0) out.keywords = keywords;
  return Object.keys(out).length > 0 ? out : undefined;
}

/** The accent a new edit starts with; one still wearing it has no colour of its own. */
export const DEFAULT_ACCENT = "#FFD400";

function hexRgb(color: string): [number, number, number] | null {
  const hex = color.trim().toLowerCase();
  const full = /^#[0-9a-f]{3}$/.test(hex)
    ? `#${[...hex.slice(1)].map((c) => c + c).join("")}`
    : hex;
  if (!/^#[0-9a-f]{6}/.test(full)) return null;
  return [1, 3, 5].map((at) => Number.parseInt(full.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];
}

const toHex = (rgb: readonly number[]) =>
  `#${rgb
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/**
 * The video's accent as caption key words wear it: bright enough to read over
 * footage (a dark brand colour is lifted toward white), so a navy brand still
 * gets a legible blue. Anything unreadable falls back to the default.
 */
export function captionAccent(accent: string | undefined): string {
  const rgb = hexRgb(accent ?? "") ?? hexRgb(DEFAULT_ACCENT)!;
  const luminance = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  if (luminance >= 0.45) return toHex(rgb);
  // Mix toward white until it reads as a light tint of the same hue.
  const mix = Math.min(0.75, (0.45 - luminance) / (1 - luminance) + 0.12);
  return toHex(rgb.map((v) => v + (255 - v) * mix));
}

/**
 * Key-word colours for the caption design panel's "Colour key words": the
 * video's accent first, then two companions turned around the colour wheel,
 * so a video's captions always come from its own colour, not a stock list.
 */
export function captionPalette(accent: string | undefined): string[] {
  const base = captionAccent(accent);
  const [r, g, b] = hexRgb(base)!.map((v) => v / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0)
    h =
      max === r
        ? ((g - b) / d) % 6
        : max === g
          ? (b - r) / d + 2
          : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const hsl = (hue: number) => {
    const c = (1 - Math.abs(2 * l - 1)) * Math.max(s, 0.6);
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = l - c / 2;
    const [rr, gg, bb] =
      hue < 60
        ? [c, x, 0]
        : hue < 120
          ? [x, c, 0]
          : hue < 180
            ? [0, c, x]
            : hue < 240
              ? [0, x, c]
              : hue < 300
                ? [x, 0, c]
                : [c, 0, x];
    return toHex([(rr + m) * 255, (gg + m) * 255, (bb + m) * 255]);
  };
  return [base, hsl((h + 40) % 360), hsl((h + 320) % 360)];
}

const SMALL_WORDS = new Set(
  (
    "a an the and or but nor so yet if then than that this these those to of in on at by for from with as into onto over under " +
    "up out off about is am are was were be been being do does did have has had will would can could should shall may might must " +
    "i me my mine you your yours he him his she her hers it its we us our they them their what which who whom whose when where " +
    "how why not no just very too also all any some each every more most much many such own same only there here let lets " +
    "i'm you're we're they're it's that's don't can't won't im youre dont cant gonna wanna got get really still"
  ).split(" "),
);
const KHMER_SMALL = new Set(
  "និង ជា នៅ ដែល ក្នុង ពី ទៅ របស់ នេះ នោះ ក៏ បាន គឺ ថា ឲ្យ អោយ ហើយ មួយ ទេ ណាស់ ផង ដល់ ដូច ពេល ខ្ញុំ យើង គាត់ វា បង អ្នក ឬ តែ ដើម្បី នឹង កំពុង ត្រូវ មាន ទាំង".split(
    " ",
  ),
);
const KHMER_LETTER = /[\u1780-\u17FF\u19E0-\u19FF]/;

const bareWord = (piece: string) =>
  piece
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, "")
    .trim();

/** The AI's stressed words as the lookup a caption checks its words against. */
export function emphasisSet(
  emphasis: readonly string[] | undefined,
): ReadonlySet<string> {
  return new Set((emphasis ?? []).map(bareWord).filter(Boolean));
}

/** How much a word carries a line: stressed by the AI, then a number, then its length. */
function weight(word: string, emphasis: ReadonlySet<string>): number {
  return (
    (emphasis.has(word) ? 1000 : 0) +
    (/\d/.test(word) ? 100 : 0) +
    Array.from(word).length
  );
}

/**
 * Which word pieces carry a caption: the words the AI stressed, then numbers,
 * then the longest words that are not small words; about one in three and at
 * most two, never none. Two key words a line keeps stacked captions even:
 * three huge words in one line was what made some lines tower over others.
 */
export function captionKeywords(
  pieces: readonly string[],
  emphasis: ReadonlySet<string> = new Set(),
): boolean[] {
  const bare = pieces.map(bareWord);
  const listed = bare.map((word, index) => ({ word, index }));
  const candidates = listed.filter(
    ({ word }) =>
      word.length > 0 &&
      !SMALL_WORDS.has(word) &&
      !KHMER_SMALL.has(word) &&
      (KHMER_LETTER.test(word)
        ? word.length >= 2
        : word.length >= 3 || /\d/.test(word)),
  );
  const limit = Math.max(1, Math.min(2, Math.round(pieces.length / 3)));
  const chosen = new Set(
    (candidates.length > 0
      ? candidates
      : listed.filter(({ word }) => word.length > 0)
    )
      .sort(
        (a, b) =>
          weight(b.word, emphasis) - weight(a.word, emphasis) ||
          a.index - b.index,
      )
      .slice(0, limit)
      .map(({ index }) => index),
  );
  return pieces.map((_, index) => chosen.has(index));
}

/**
 * The one key word a caption line lands on, which wears the accent: a word
 * the AI stressed or a number. A line with neither has none, so the accent
 * stays rare and means something; -1 for none. Captions cut before the AI
 * stressed words have no stress list, so their heaviest key word stands in.
 */
export function captionStress(
  pieces: readonly string[],
  keys: readonly boolean[],
  emphasis: ReadonlySet<string> = new Set(),
): number {
  let best = -1;
  let bestWeight = 0;
  pieces.forEach((piece, index) => {
    if (!keys[index]) return;
    const word = bareWord(piece);
    if (emphasis.size > 0 && !emphasis.has(word) && !/\d/.test(word)) return;
    const score = weight(word, emphasis);
    if (score > bestWeight) {
      best = index;
      bestWeight = score;
    }
  });
  return best;
}

/**
 * Where a stacked caption starts a new line: before each key word and before
 * a run of small words of its own. A single small word sits beside the key
 * word after it; one or two at the very end sit beside the last.
 */
export function stackBreaks(keys: readonly boolean[]): boolean[] {
  return keys.map((key, index) => {
    if (index === 0) return false;
    if (key) {
      // A lone small word just before it shares its line.
      const lone =
        keys[index - 1] === false && (index === 1 || keys[index - 2] === true);
      return !lone;
    }
    if (!keys[index - 1]) return false;
    let end = index;
    while (end < keys.length && !keys[end]) end += 1;
    const length = end - index;
    if (end === keys.length) return length > 2;
    // A lone small word goes down to the next key word's line.
    return true;
  });
}

/** Caption size as a multiple of the default (60 px on a 1080 px short side). */
export const CAPTION_SIZE_MIN = 0.6;
export const CAPTION_SIZE_MAX = 2;

/** A caption size inside the allowed range; 1 for anything unreadable. */
export function captionSize(size: number | undefined): number {
  if (typeof size !== "number" || !Number.isFinite(size)) return 1;
  return (
    Math.round(
      Math.min(CAPTION_SIZE_MAX, Math.max(CAPTION_SIZE_MIN, size)) * 100,
    ) / 100
  );
}

export const FOOTAGE_FORMATS: readonly FootageFormat[] = [
  "9:16",
  "16:9",
  "1:1",
];
export const FOOTAGE_TRANSITIONS: readonly FootageTransition[] = [
  "cut",
  "blur",
  "zoom",
  "whip",
  "flash",
  "slide",
  "swipe",
];
export const FOOTAGE_TITLE_STYLES: readonly FootageTitleStyle[] = [
  "headline",
  "kinetic",
  "badge",
  "lower-third",
  "cta",
  "point",
];

/** "chart": a line that draws itself through `points`, with `notes` pinned on it, under the title. */
export type FootageCardTemplate =
  "spotlight" | "statement" | "list" | "end" | "chart";
/** "studio": the brand colour as a deep gradient with a faint grid and white type. */
export type FootageCardTheme = "paper" | "white" | "dark" | "accent" | "studio";
export const FOOTAGE_CARD_TEMPLATES: readonly FootageCardTemplate[] = [
  "spotlight",
  "statement",
  "list",
  "end",
  "chart",
];
export const FOOTAGE_CARD_THEMES: readonly FootageCardTheme[] = [
  "paper",
  "white",
  "dark",
  "accent",
  "studio",
];

/** A label pinned on a chart, on the point numbered `at` (from 0). */
export interface FootageChartNote {
  at: number;
  text: string;
}

/**
 * Cards Motify draws itself rather than sending to its motion-graphics
 * generator: a chart, whose line has to follow the speaker's numbers. Every
 * other card, studio ones too, is made by the generator from its treatment.
 */
export function drawnCard(
  card: Pick<FootageCard, "template" | "theme">,
): boolean {
  return card.template === "chart";
}

/** Where a chart sits in the frame, as fractions of it, by the video's shape. */
const CHART_AREA: Record<
  FootageFormat,
  { x: number; y: number; w: number; h: number }
> = {
  "9:16": { x: 0.09, y: 0.44, w: 0.82, h: 0.24 },
  "1:1": { x: 0.09, y: 0.42, w: 0.82, h: 0.38 },
  "16:9": { x: 0.08, y: 0.36, w: 0.84, h: 0.46 },
};

/**
 * A chart's line in the frame's own pixels: each point placed across the
 * chart's area (the lowest value at its foot, the highest at its top, with a
 * margin), and a smooth path through them.
 */
export function chartGeometry(
  format: FootageFormat,
  values: readonly number[],
): {
  area: { x: number; y: number; w: number; h: number };
  points: Array<{ x: number; y: number }>;
  path: string;
} {
  const frame = FORMAT_SIZE[format];
  const box = CHART_AREA[format];
  const area = {
    x: box.x * frame.width,
    y: box.y * frame.height,
    w: box.w * frame.width,
    h: box.h * frame.height,
  };
  const usable = values.filter((value) => Number.isFinite(value));
  const low = Math.min(...usable);
  const high = Math.max(...usable);
  const range = high - low || 1;
  const step = usable.length > 1 ? area.w / (usable.length - 1) : 0;
  const points = usable.map((value, index) => ({
    x: Math.round((area.x + index * step) * 10) / 10,
    // A flat line sits in the middle; otherwise the values span 85% of the height.
    y:
      Math.round(
        (high === low
          ? area.y + area.h / 2
          : area.y + area.h * (0.075 + 0.85 * (1 - (value - low) / range))) *
          10,
      ) / 10,
  }));
  // Catmull-Rom through the points, as cubic Béziers: smooth, and through every point.
  let path = points[0] ? `M${points[0].x} ${points[0].y}` : "";
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index]!;
    const p1 = points[index]!;
    const p2 = points[index + 1]!;
    const p3 = points[index + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    const r = (value: number) => Math.round(value * 10) / 10;
    path += ` C${r(c1.x)} ${r(c1.y)} ${r(c2.x)} ${r(c2.y)} ${p2.x} ${p2.y}`;
  }
  return { area, points, path };
}

/** A chart that ends on its highest point: a win, which the speaker's bubble rides up. */
export function chartRises(values: readonly number[] | undefined): boolean {
  if (!values || values.length < 2) return false;
  const last = values[values.length - 1]!;
  return last > values[0]! && values.every((value) => value <= last);
}

/**
 * A motion graphic cut between shots: a full-frame animated card the footage
 * runtime draws on the film's own timeline. Its segment has no clip.
 */
export interface FootageCard {
  template: FootageCardTemplate;
  theme: FootageCardTheme;
  /** A small line above the title, e.g. "ប្រើប្រាស់". */
  eyebrow?: string;
  /** The big words: a name, a statement. */
  title: string;
  /** A small spaced-out word under it, e.g. "OPUS". */
  label?: string;
  /** A huge number or price, e.g. "5.5" or "$2.50". */
  big?: string;
  /** For a list: up to four short lines. */
  items?: string[];
  /** For a chart: the line's values in order, any scale; 2 to 12 of them. */
  points?: number[];
  /** For a chart: short labels pinned on its points. */
  notes?: FootageChartNote[];
  /** Words of the title that get a highlighter swept across them as they are said. */
  mark?: string;
  /**
   * The creative director's treatment for this card: its one visual idea,
   * what is biggest, how it moves. Motify's generator makes the card to it.
   */
  treatment?: string;
  /**
   * The card made by Motify's motion-graphics generator, in a project of its
   * own; played in the card's place once ready. Until then the preview shows
   * that it is being made; the simple template stands in only if it failed.
   */
  film?: {
    projectId: string;
    state: "generating" | "ready" | "failed";
    duration?: number;
  };
}

export interface FootageClip {
  assetId: string;
  name: string;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export interface FootageSegment {
  id: string;
  assetId: string;
  in: number;
  out: number;
  volume: number;
  transition: FootageTransition;
  /** A whoosh under the transition: only on the few moves the edit wants heard. */
  whoosh?: boolean;
  /** J-cut: the sound starts this long before the picture. */
  audioLead: number;
  /** L-cut: the sound runs on this long under the next picture. */
  audioTail: number;
  /** A slow push-in to this scale over the segment; 1 is none. */
  zoom: number;
  /** A zoom reveal: the shot opens close and pulls back to show the whole frame. */
  reveal?: boolean;
  /** Full frame (the default), or split with `overlay` on top. */
  layout?: FootageLayout;
  /** The clip shown in the other half of a split, from `in` seconds. */
  overlay?: { assetId: string; in: number };
  /** A steady closer framing for the whole segment (a jump cut's punch-in); 1 is none. */
  punch?: number;
  /** A card instead of a clip; `assetId` is then "" and `in`..`out` its length. */
  card?: FootageCard;
}

/** The longest a card may run, in seconds. */
export const MAX_CARD_SECONDS = 8;

export interface CaptionWord {
  text: string;
  start: number;
  end: number;
}

export interface CaptionCue {
  id: string;
  assetId: string;
  start: number;
  end: number;
  text: string;
  alt?: string;
  words?: CaptionWord[];
}

export interface FootageTitle {
  id: string;
  /** Text colour; the video's default when absent. */
  color?: string;
  text: string;
  sub?: string;
  start: number;
  duration: number;
  style: FootageTitleStyle;
  position: "top" | "center" | "bottom";
}

export interface FootageMusic {
  trackId: string;
  title: string;
  volume: number;
  duck: boolean;
}

/** What an overlay shows: another clip (B-roll), a picture, or a card. */
export type FootageCutawayKind = "clip" | "image" | "card";
/**
 * "full" covers the frame; "top" fills the top half (the left in 16:9) while the
 * speaker zooms out and moves down to stay in view below, the talking-head split.
 */
export type FootageCutawayLayout = "full" | "top";

/**
 * A box in the frame: `x`, `y`, `w` and `h` are fractions of the frame's width
 * and height, `radius` a fraction of its short side. Whatever is put in it
 * fills it, cropped to its shape.
 */
export interface FootageBox {
  x: number;
  y: number;
  w: number;
  h: number;
  radius?: number;
}

/** Where the speaker goes while an overlay is on; `front` draws them above it. */
export interface FootageSpeakerBox extends FootageBox {
  front?: boolean;
}

export type FootageCorner =
  "top-left" | "top-right" | "bottom-left" | "bottom-right";
export type FootageWindowSize = "small" | "medium" | "large";
export const FOOTAGE_CORNERS: readonly FootageCorner[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];
export const FOOTAGE_WINDOW_SIZES: readonly FootageWindowSize[] = [
  "small",
  "medium",
  "large",
];

/**
 * The named placements: the two layouts, an overlay in a small window over the
 * speaker, the speaker in a small window over a full-frame overlay, or in a
 * round bubble over it. Any other pair of boxes is "custom", the person's own.
 */
export type FootagePlacementName =
  "full" | "top" | "window" | "speaker-window" | "speaker-bubble" | "custom";
export interface FootagePlacement {
  name: FootagePlacementName;
  corner?: FootageCorner;
  size?: FootageWindowSize;
}

/** A window's width, as a fraction of the frame's. */
const WINDOW_WIDTH: Record<
  "overlay" | "speaker",
  Record<FootageFormat, Record<FootageWindowSize, number>>
> = {
  overlay: {
    "9:16": { small: 0.34, medium: 0.44, large: 0.58 },
    "1:1": { small: 0.3, medium: 0.4, large: 0.52 },
    "16:9": { small: 0.24, medium: 0.32, large: 0.42 },
  },
  speaker: {
    "9:16": { small: 0.3, medium: 0.38, large: 0.48 },
    "1:1": { small: 0.26, medium: 0.34, large: 0.44 },
    "16:9": { small: 0.16, medium: 0.2, large: 0.26 },
  },
};
/** A window's width over its height. */
const WINDOW_ASPECT: Record<
  "overlay" | "speaker",
  Record<FootageFormat, number>
> = {
  overlay: { "9:16": 4 / 5, "1:1": 1, "16:9": 16 / 9 },
  speaker: { "9:16": 4 / 5, "1:1": 1, "16:9": 1 },
};
const WINDOW_RADIUS = 0.03;
export const DEFAULT_WINDOW_CORNER: Record<
  "overlay" | "speaker",
  FootageCorner
> = { overlay: "top-right", speaker: "top-left" };

const fraction = (value: number) => Math.round(value * 10_000) / 10_000;

/**
 * A small rounded window in a corner of the frame, a margin in from the edges
 * (further from the top of a vertical video, where the apps put their own
 * buttons). `who` is what goes in it: an overlay, or the speaker.
 */
export function windowBox(
  format: FootageFormat,
  who: "overlay" | "speaker",
  corner: FootageCorner = DEFAULT_WINDOW_CORNER[who],
  size: FootageWindowSize = "medium",
): FootageBox {
  const frame = FORMAT_SIZE[format];
  const margin = 0.05 * Math.min(frame.width, frame.height);
  const w = WINDOW_WIDTH[who][format][size];
  const h = (w * frame.width) / WINDOW_ASPECT[who][format] / frame.height;
  const marginX = margin / frame.width;
  const marginBottom = margin / frame.height;
  const marginTop = format === "9:16" ? 0.08 : marginBottom;
  return {
    x: fraction(corner.endsWith("left") ? marginX : 1 - marginX - w),
    y: fraction(corner.startsWith("top") ? marginTop : 1 - marginBottom - h),
    w: fraction(w),
    h: fraction(h),
    radius: WINDOW_RADIUS,
  };
}

/** A bubble's width, as a fraction of the frame's short side. */
const BUBBLE_SIZE: Record<FootageWindowSize, number> = {
  small: 0.24,
  medium: 0.3,
  large: 0.38,
};
export const DEFAULT_BUBBLE_CORNER: FootageCorner = "top-right";

/** The speaker in a round bubble: a square box in a corner, as round as it can be. */
export function bubbleBox(
  format: FootageFormat,
  corner: FootageCorner = DEFAULT_BUBBLE_CORNER,
  size: FootageWindowSize = "small",
): FootageBox {
  const frame = FORMAT_SIZE[format];
  const short = Math.min(frame.width, frame.height);
  const side = BUBBLE_SIZE[size] * short;
  const margin = 0.05 * short;
  const w = side / frame.width;
  const h = side / frame.height;
  const marginX = margin / frame.width;
  const marginBottom = margin / frame.height;
  const marginTop = format === "9:16" ? 0.08 : marginBottom;
  return {
    x: fraction(corner.endsWith("left") ? marginX : 1 - marginX - w),
    y: fraction(corner.startsWith("top") ? marginTop : 1 - marginBottom - h),
    w: fraction(w),
    h: fraction(h),
    radius: 0.5,
  };
}

/** A box kept inside the frame, at least a twentieth of it each way. */
export function cleanBox<T extends FootageBox>(box: T): T {
  const within = (value: number, min: number, max: number) =>
    Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
  const w = within(box.w, 0.05, 1);
  const h = within(box.h, 0.05, 1);
  const radius = within(box.radius ?? 0, 0, 0.5);
  const { radius: _radius, ...rest } = box;
  return {
    ...rest,
    x: fraction(within(box.x, 0, 1 - w)),
    y: fraction(within(box.y, 0, 1 - h)),
    w: fraction(w),
    h: fraction(h),
    ...(radius > 0 ? { radius: fraction(radius) } : {}),
  } as T;
}

export function sameBox(a: FootageBox, b: FootageBox): boolean {
  return (
    Math.abs(a.x - b.x) < 0.004 &&
    Math.abs(a.y - b.y) < 0.004 &&
    Math.abs(a.w - b.w) < 0.004 &&
    Math.abs(a.h - b.h) < 0.004
  );
}

/** The boxes a named placement stands for; "full", "top" and "custom" have none of their own. */
export function placementBoxes(
  format: FootageFormat,
  placement: FootagePlacement,
): Pick<FootageCutaway, "layout" | "box" | "speaker"> {
  if (placement.name === "top") return { layout: "top" };
  if (placement.name === "window")
    return {
      box: windowBox(format, "overlay", placement.corner, placement.size),
    };
  if (placement.name === "speaker-window")
    return {
      speaker: {
        ...windowBox(format, "speaker", placement.corner, placement.size),
        front: true,
      },
    };
  if (placement.name === "speaker-bubble")
    return {
      speaker: {
        ...bubbleBox(format, placement.corner, placement.size),
        front: true,
      },
    };
  return {};
}

/** The name of an overlay's placement: one of the named ones when its boxes are exactly theirs. */
export function placementOf(
  format: FootageFormat,
  cutaway: Pick<FootageCutaway, "layout" | "box" | "speaker">,
): FootagePlacement {
  if (!cutaway.box && !cutaway.speaker)
    return { name: cutaway.layout === "top" ? "top" : "full" };
  const who =
    cutaway.box && !cutaway.speaker
      ? ("overlay" as const)
      : !cutaway.box && cutaway.speaker?.front
        ? ("speaker" as const)
        : null;
  const box = who === "overlay" ? cutaway.box : cutaway.speaker;
  if (who && box)
    for (const corner of FOOTAGE_CORNERS)
      for (const size of FOOTAGE_WINDOW_SIZES) {
        if (sameBox(box, windowBox(format, who, corner, size)))
          return {
            name: who === "overlay" ? "window" : "speaker-window",
            corner,
            size,
          };
        if (who === "speaker" && sameBox(box, bubbleBox(format, corner, size)))
          return { name: "speaker-bubble", corner, size };
      }
  return { name: "custom" };
}

/**
 * How an overlay is drawn: in the top half with the speaker slid below (`top`),
 * in a box of its own, and with the speaker moved into a box of theirs. A card
 * always fills the frame, and may keep the speaker in front of it.
 */
export function cutawayFrame(
  cutaway: Pick<FootageCutaway, "kind" | "layout" | "box" | "speaker">,
): { top: boolean; box?: FootageBox; speaker?: FootageSpeakerBox } {
  if (cutaway.kind === "card")
    return {
      top: false,
      ...(cutaway.speaker?.front ? { speaker: cutaway.speaker } : {}),
    };
  if (cutaway.box || cutaway.speaker)
    return {
      top: false,
      ...(cutaway.box ? { box: cutaway.box } : {}),
      ...(cutaway.speaker ? { speaker: cutaway.speaker } : {}),
    };
  return { top: cutaway.layout === "top" };
}

/**
 * An overlay over talk: B-roll, a picture or a card covers the video while the
 * clip underneath keeps its sound and captions. Pinned to the moment it
 * illustrates, in the covered clip's own time, so trims, splits and cut pauses
 * keep it there.
 */
export interface FootageCutaway {
  id: string;
  /** The clip it covers, and where in that clip it starts. */
  over: string;
  from: number;
  duration: number;
  /** A clip (the default), a picture or a card. */
  kind?: FootageCutawayKind;
  /** Full frame (the default), or the top half with the speaker below; not for cards. */
  layout?: FootageCutawayLayout;
  /** Where it sits instead, anywhere in the frame; `layout` is then not used. Not for cards. */
  box?: FootageBox;
  /**
   * Where the speaker goes while it is on; absent, they stay where they are,
   * under it. A card fills the frame and may have the speaker in front of it.
   */
  speaker?: FootageSpeakerBox;
  /** The clip shown, from `in` seconds; the picture's asset for an image; "" for a card. */
  assetId: string;
  in: number;
  /** For a card: what it says (and its generated film). */
  card?: FootageCard;
  /** "paper": a picture shown as a print on textured paper, the documentary style's look. */
  look?: "paper";
}

/** One line of a voice-over: Kiri's reading of `text`, on the video's clock. */
export interface FootageVoiceLine {
  id: string;
  /** The narration's audio track (motify-audio://). */
  trackId: string;
  text: string;
  start: number;
  duration: number;
}

/**
 * A voice-over read by Kiri TTS. Its lines are the captions while it is on,
 * and the clips' own sound plays quietly under it.
 */
export interface FootageVoiceover {
  voice: string;
  volume: number;
  lines: FootageVoiceLine[];
}

export interface FootageEdit {
  kind: "motify-footage-edit";
  version: 1;
  format: FootageFormat;
  fps: number;
  title?: string;
  brief?: string;
  /** The business's name from its Brand Kit, spelled exactly so on cards and titles. */
  business?: string;
  /**
   * The creative director's call when the video was first cut: its idea,
   * whether it gets motion graphic cards, and how those should look.
   */
  direction?: {
    idea: string;
    motion: "none" | "ending" | "some";
    look?: string;
    /**
     * "studio": a talk to camera cut like a studio explainer. Graphics take the
     * frame while the speaker talks on in a bubble, charts draw as numbers are
     * said, points build as a checklist, and the framing pushes in on emphasis.
     * "documentary": the paper documentary (Vox style). Pictures carry the talk
     * as prints on textured paper; cards are paper graphics. Absent: clean.
     */
    style?: "studio" | "documentary";
  };
  theme: { accent: string; ink: string; font: string };
  clips: FootageClip[];
  segments: FootageSegment[];
  captions: {
    enabled: boolean;
    style: FootageCaptionStyle;
    position: FootageCaptionPosition;
    /** Caption colour; white (or the accent, for the yellow style) when absent. */
    color?: string;
    /** Size as a multiple of the default; 1 when absent. */
    size?: number;
    /** How the captions move; "none" (a line that just appears) when absent. */
    animation?: FootageCaptionAnimation;
    /** A look of the person's own over the style's; see CaptionDesign. */
    design?: CaptionDesign;
    /**
     * The words the AI singled out as carrying the message (numbers, names,
     * the word a line turns on): key words and the accent land on these first.
     */
    emphasis?: string[];
    language: string;
    cues: CaptionCue[];
  };
  titles: FootageTitle[];
  music: FootageMusic | null;
  /** Overlays over talk: B-roll, pictures and cards. */
  cutaways?: FootageCutaway[];
  /** A voice-over; see FootageVoiceover. */
  voiceover?: FootageVoiceover | null;
  /** The sound effects the edit marks (a whoosh on a few transitions, a pop as a full-frame card lands); on unless false. */
  sfx?: boolean;
}

export interface PlacedCutaway {
  cutaway: FootageCutaway;
  /** On the video's clock. */
  start: number;
  end: number;
  /** Where in the shown clip it starts here. */
  trim: number;
}

/**
 * Overlays on the video's clock. Each starts at the moment of the talk it is
 * pinned to (or, when that moment was cut, where the talk picks up again) and
 * then runs its length on the video's clock, across cuts into later scenes. It
 * stops early only at a card cut in, which already fills the frame, at the end
 * of the video, or when the clip it shows runs out.
 */
/**
 * When the captions step aside: while a motion graphic covers the frame over
 * the talk, its words are the ones to read, and a caption on top would cover
 * them. The voice goes on under it; the captions come back when it ends.
 */
export function captionFreeWindows(
  edit: FootageEdit,
): Array<{ start: number; end: number }> {
  return placeCutaways(edit)
    .filter((placed) => placed.cutaway.kind === "card")
    .map(({ start, end }) => ({ start, end }));
}

export function placeCutaways(edit: FootageEdit): PlacedCutaway[] {
  const shots = placeSegments(edit);
  const total = shots.length > 0 ? shots[shots.length - 1]!.end : 0;
  const placed: PlacedCutaway[] = [];
  for (const cutaway of edit.cutaways ?? []) {
    const talk = shots.filter(
      ({ segment }) => !segment.card && segment.assetId === cutaway.over,
    );
    let start: number | undefined;
    let skipped = 0;
    const holding = talk.find(
      ({ segment }) =>
        cutaway.from >= segment.in && cutaway.from < segment.out - 0.15,
    );
    if (holding) start = holding.start + (cutaway.from - holding.segment.in);
    else {
      const next = talk.find(
        ({ segment }) =>
          segment.in > cutaway.from &&
          segment.in < cutaway.from + cutaway.duration - 0.15,
      );
      if (next) {
        start = next.start;
        skipped = next.segment.in - cutaway.from;
      }
    }
    if (start === undefined) continue;
    let end = Math.min(total, start + cutaway.duration - skipped);
    const card = shots.find(
      (shot) => shot.segment.card && shot.start >= start! - 0.001,
    );
    if (card) end = Math.min(end, card.start);
    const trim = cutaway.in + skipped;
    if (!cutaway.kind || cutaway.kind === "clip") {
      const shown = clipOf(edit, cutaway.assetId);
      if (shown) end = Math.min(end, start + shown.duration - trim);
    }
    if (end - start < 0.15) continue;
    placed.push({
      cutaway,
      start: round(start),
      end: round(end),
      trim: round(trim),
    });
  }
  return placed.sort((a, b) => a.start - b.start);
}

/** The longest `cutaway` may run: its clip's rest, a card's limit, or the video. */
export function cutawayMaxLength(
  edit: FootageEdit,
  cutaway: Pick<FootageCutaway, "kind" | "assetId" | "in">,
): number {
  if (cutaway.kind === "card") return MAX_CARD_SECONDS;
  const total = editDuration(edit);
  if (cutaway.kind === "image") return Math.max(0.3, total);
  const shown = clipOf(edit, cutaway.assetId);
  return Math.max(
    0.3,
    Math.min(total, (shown?.duration ?? total) - cutaway.in),
  );
}

/**
 * An overlay over whatever is playing at `at` (B-roll by default; a picture or
 * a card with `extra`); the talk underneath keeps going.
 */
export function addCutaway(
  edit: FootageEdit,
  at: number,
  assetId: string,
  clipIn = 0,
  seconds = 2.5,
  extra: Pick<
    FootageCutaway,
    "kind" | "card" | "layout" | "box" | "speaker"
  > = {},
): FootageEdit {
  const placed = placeSegments(edit).find(
    (item) => !item.segment.card && at >= item.start && at < item.end,
  );
  if (!placed || placed.segment.assetId === assetId) return edit;
  const clipShown = !extra.kind || extra.kind === "clip";
  const from = round(placed.segment.in + (at - placed.start));
  const shown = clipShown ? clipOf(edit, assetId) : undefined;
  // It may run on past this scene into the next ones, up to the video's end.
  const duration = round(
    Math.max(
      0.3,
      Math.min(
        seconds,
        editDuration(edit) - at,
        (shown?.duration ?? seconds) - clipIn,
      ),
    ),
  );
  return {
    ...edit,
    cutaways: [
      ...(edit.cutaways ?? []),
      {
        id: newId("c"),
        over: placed.segment.assetId,
        from,
        duration,
        ...(extra.kind && extra.kind !== "clip" ? { kind: extra.kind } : {}),
        ...(extra.layout === "top" && extra.kind !== "card"
          ? { layout: "top" as const }
          : {}),
        ...(extra.box && extra.kind !== "card" ? { box: extra.box } : {}),
        ...(extra.speaker && extra.kind !== "card"
          ? { speaker: extra.speaker }
          : {}),
        assetId,
        in: round(Math.max(0, clipIn)),
        ...(extra.card ? { card: extra.card } : {}),
      },
    ],
  };
}

/** The time of the nearest moment a clip (not a card) plays, for an overlay. */
export function overlayTime(edit: FootageEdit, at: number): number | null {
  let best: number | null = null;
  for (const { segment, start, end } of placeSegments(edit)) {
    if (segment.card || end - start < 0.4) continue;
    const time = Math.min(Math.max(at, start), end - 0.35);
    if (best === null || Math.abs(time - at) < Math.abs(best - at)) best = time;
  }
  return best === null ? null : round(best);
}

/**
 * A picture (a logo, a product photo, a screenshot) over the talk at `at`: in
 * the top half above the speaker in a vertical or square video, full frame in a
 * wide one.
 */
export function addPicture(
  edit: FootageEdit,
  at: number,
  assetId: string,
  seconds = 3,
): FootageEdit {
  const time = overlayTime(edit, at);
  return time === null
    ? edit
    : addCutaway(edit, time, assetId, 0, seconds, {
        kind: "image",
        ...(edit.format === "16:9" ? {} : { layout: "top" as const }),
      });
}

export function updateCutaway(
  edit: FootageEdit,
  id: string,
  patch: Partial<Omit<FootageCutaway, "id">>,
): FootageEdit {
  return {
    ...edit,
    cutaways: (edit.cutaways ?? []).map((cut) =>
      cut.id === id ? { ...cut, ...patch } : cut,
    ),
  };
}

export function removeCutaway(edit: FootageEdit, id: string): FootageEdit {
  return {
    ...edit,
    cutaways: (edit.cutaways ?? []).filter((cut) => cut.id !== id),
  };
}

/** Moves B-roll to start at `at` on the video's clock, over whatever plays there. */
export function moveCutaway(
  edit: FootageEdit,
  id: string,
  at: number,
): FootageEdit {
  const cut = (edit.cutaways ?? []).find((item) => item.id === id);
  if (!cut) return edit;
  const without = removeCutaway(edit, id);
  const moved = addCutaway(without, at, cut.assetId, cut.in, cut.duration, {
    ...(cut.kind ? { kind: cut.kind } : {}),
    ...(cut.card ? { card: cut.card } : {}),
    ...(cut.layout ? { layout: cut.layout } : {}),
    ...(cut.box ? { box: cut.box } : {}),
    ...(cut.speaker ? { speaker: cut.speaker } : {}),
  });
  if (moved === without) return edit;
  const added = moved.cutaways![moved.cutaways!.length - 1]!;
  return {
    ...moved,
    cutaways: [...without.cutaways!, { ...added, id: cut.id }],
  };
}

/**
 * Pulls an overlay's start to `at` on the video's clock while its end stays
 * put: earlier shows more of its clip from before, later less. It cannot start
 * on a card, before its clip's first frame, or within 0.3 s of its end.
 */
export function trimCutawayStart(
  edit: FootageEdit,
  id: string,
  at: number,
): FootageEdit {
  const placed = placeCutaways(edit).find((item) => item.cutaway.id === id);
  if (!placed) return edit;
  const cut = placed.cutaway;
  const clipShown = !cut.kind || cut.kind === "clip";
  let start = Math.min(at, placed.end - 0.3);
  if (clipShown) start = Math.max(start, placed.start - placed.trim);
  const snapped = overlayTime(edit, Math.max(0, start));
  if (snapped === null || snapped >= placed.end - 0.3) return edit;
  const shift = snapped - placed.start;
  const without = removeCutaway(edit, id);
  const moved = addCutaway(
    without,
    snapped,
    cut.assetId,
    clipShown ? placed.trim + shift : cut.in,
    Math.min(
      placed.end - snapped,
      cut.kind === "card" ? MAX_CARD_SECONDS : Number.POSITIVE_INFINITY,
    ),
    {
      ...(cut.kind ? { kind: cut.kind } : {}),
      ...(cut.card ? { card: cut.card } : {}),
      ...(cut.layout ? { layout: cut.layout } : {}),
      ...(cut.box ? { box: cut.box } : {}),
      ...(cut.speaker ? { speaker: cut.speaker } : {}),
    },
  );
  if (moved === without) return edit;
  const added = moved.cutaways![moved.cutaways!.length - 1]!;
  return {
    ...moved,
    cutaways: (edit.cutaways ?? []).map((item) =>
      item.id === id ? { ...added, id } : item,
    ),
  };
}

/** Words that are only hesitation, in Khmer and English. */
const FILLERS = new Set([
  "អឺ",
  "អ៊ឺ",
  "អឹម",
  "អ៊ឹម",
  "ហឹម",
  "អឺម",
  "um",
  "umm",
  "uh",
  "uhh",
  "uhm",
  "erm",
  "er",
  "ah",
  "hmm",
  "mm",
]);

export function isFiller(word: string): boolean {
  return FILLERS.has(
    word
      .toLowerCase()
      .replace(/[.,!?…។៕]+$/u, "")
      .trim(),
  );
}

/**
 * Cuts hesitation words ("um", "អឺ") out of the talking segments, splitting
 * each around them; the closer framing on alternate pieces hides the jumps.
 */
export function removeFillers(
  edit: FootageEdit,
  transcripts: Readonly<Record<string, readonly CaptionWord[]>>,
): FootageEdit {
  let changed = false;
  const segments = edit.segments.flatMap((segment) => {
    if (segment.card || segment.volume <= 0) return [segment];
    const fillers = (transcripts[segment.assetId] ?? []).filter(
      (word) =>
        isFiller(word.text) &&
        word.start > segment.in + 0.05 &&
        word.end < segment.out - 0.05,
    );
    if (fillers.length === 0) return [segment];
    changed = true;
    const pieces: FootageSegment[] = [];
    let cursor = segment.in;
    for (const filler of fillers) {
      const gap = Math.max(cursor, filler.start - 0.02);
      if (gap - cursor >= 0.3)
        pieces.push({
          ...segment,
          id: pieces.length === 0 ? segment.id : newId("s"),
          in: round(cursor),
          out: round(gap),
          transition: pieces.length === 0 ? segment.transition : "cut",
          ...(pieces.length % 2 === 1 ? { punch: 1.08 } : {}),
        });
      cursor = Math.max(cursor, filler.end + 0.02);
    }
    if (segment.out - cursor >= 0.3)
      pieces.push({
        ...segment,
        id: pieces.length === 0 ? segment.id : newId("s"),
        in: round(cursor),
        transition: pieces.length === 0 ? segment.transition : "cut",
        ...(pieces.length % 2 === 1 ? { punch: 1.08 } : {}),
      });
    return pieces;
  });
  return changed ? withSegments(edit, segments) : edit;
}

export const FORMAT_SIZE: Record<
  FootageFormat,
  { width: number; height: number }
> = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
};

/** The shortest a segment may be trimmed to, in seconds. */
export const MIN_SEGMENT = 0.3;

export function emptyEdit(format: FootageFormat = "9:16"): FootageEdit {
  return {
    kind: "motify-footage-edit",
    version: 1,
    format,
    fps: 30,
    theme: { accent: DEFAULT_ACCENT, ink: "#111111", font: "Kantumruy Pro" },
    clips: [],
    segments: [],
    captions: {
      enabled: true,
      style: "clean",
      position: "bottom",
      language: "km",
      cues: [],
    },
    titles: [],
    music: null,
  };
}

let counter = 0;
export function newId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}${Date.now().toString(36).slice(-5)}${counter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

export function segmentLength(segment: Pick<FootageSegment, "in" | "out">) {
  return Math.max(0, segment.out - segment.in);
}

export function editDuration(edit: Pick<FootageEdit, "segments">): number {
  return round(
    edit.segments.reduce((total, segment) => total + segmentLength(segment), 0),
  );
}

export function clipOf(
  edit: FootageEdit,
  assetId: string,
): FootageClip | undefined {
  return edit.clips.find((clip) => clip.assetId === assetId);
}

// ---- where everything plays -----------------------------------------------------------

export interface PlacedSegment {
  segment: FootageSegment;
  index: number;
  /** On the video's clock. */
  start: number;
  end: number;
}

export interface PlacedSound {
  segmentId: string;
  assetId: string;
  /** On the video's clock. */
  start: number;
  /** Where in the clip's sound it begins. */
  trim: number;
  duration: number;
  volume: number;
}

export interface PlacedCue {
  cue: CaptionCue;
  start: number;
  end: number;
  /** Word timings on the video's clock, for the word being said to light up. */
  words: CaptionWord[];
}

export function placeSegments(edit: FootageEdit): PlacedSegment[] {
  let at = 0;
  return edit.segments.map((segment, index) => {
    const start = at;
    at += segmentLength(segment);
    return { segment, index, start: round(start), end: round(at) };
  });
}

/**
 * Each segment's sound. A J-cut starts it early, over the end of the previous
 * picture, and that picture's own sound stops there; an L-cut runs it on under
 * the next picture, whose sound waits. Both stay inside the clip.
 */
export function placeSounds(edit: FootageEdit): PlacedSound[] {
  const placed = placeSegments(edit);
  const audible = placed.map(({ segment }) => {
    const clip = clipOf(edit, segment.assetId);
    return Boolean(clip?.hasAudio) && segment.volume > 0;
  });
  // How far each sound really reaches past its picture, after its clip's limits.
  const leads = placed.map(({ segment }, index) =>
    index === 0 || !audible[index]
      ? 0
      : Math.min(
          segment.audioLead,
          segment.in,
          segmentLength(placed[index - 1]!.segment) / 2,
        ),
  );
  const tails = placed.map(({ segment }, index) => {
    const next = placed[index + 1]?.segment;
    const duration = clipOf(edit, segment.assetId)?.duration ?? segment.out;
    return !next || !audible[index]
      ? 0
      : Math.min(
          segment.audioTail,
          Math.max(0, duration - segment.out),
          segmentLength(next) / 2,
        );
  });
  return placed.flatMap(({ segment, start, end }, index): PlacedSound[] => {
    if (!audible[index]) return [];
    const lead = leads[index]!;
    const tail = tails[index]!;
    // A neighbour's J/L-cut takes over this segment's sound at its edges.
    const cutIn = lead > 0 ? 0 : (tails[index - 1] ?? 0);
    const cutOut = tail > 0 ? 0 : (leads[index + 1] ?? 0);
    const soundStart = start - lead + cutIn;
    const soundEnd = end + tail - cutOut;
    if (soundEnd - soundStart <= 0.05) return [];
    return [
      {
        segmentId: segment.id,
        assetId: segment.assetId,
        start: round(soundStart),
        trim: round(segment.in - (start - soundStart)),
        duration: round(soundEnd - soundStart),
        volume: segment.volume,
      },
    ];
  });
}

const KHMER = /[\u1780-\u17FF\u19E0-\u19FF]/;

/** A voice-over line as caption lines short enough to read at a glance, timed by their length. */
function voiceCues(line: FootageVoiceLine): PlacedCue[] {
  const khmer = KHMER.test(line.text);
  const limit = khmer ? 26 : 36;
  const words =
    typeof Intl.Segmenter === "function"
      ? Array.from(
          new Intl.Segmenter(khmer ? "km" : undefined, {
            granularity: "word",
          }).segment(line.text),
          (piece) => piece.segment,
        )
      : line.text.split(/(\s+)/);
  const chunks: string[] = [];
  let current = "";
  for (const word of words) {
    if (current && (current + word).trim().length > limit && word.trim()) {
      chunks.push(current.trim());
      current = word;
    } else current += word;
  }
  if (current.trim()) chunks.push(current.trim());
  const size = chunks.reduce((sum, chunk) => sum + chunk.length, 0) || 1;
  let at = line.start;
  return chunks.map((text, index) => {
    const length = (line.duration * text.length) / size;
    const placed: PlacedCue = {
      cue: {
        id: `${line.id}-${index}`,
        assetId: "",
        start: at,
        end: at + length,
        text,
      },
      start: round(at),
      end: round(at + length),
      words: [],
    };
    at += length;
    return placed;
  });
}

/**
 * When each word piece of a placed cue is said, on the video's clock: by the
 * transcript's word timings where the cue has them (matched by characters, so
 * a Khmer cue split into other words than the transcript's still lines up),
 * otherwise spread over the cue by length.
 */
export function cueWordTimes(
  placed: PlacedCue,
  pieces: readonly string[],
): Array<{ start: number; end: number }> {
  const compact = (text: string) => text.replace(/\s+/g, "");
  const sizes = pieces.map((piece) => Math.max(1, compact(piece).length));
  const total = sizes.reduce((sum, size) => sum + size, 0) || 1;
  const span = Math.max(0.01, placed.end - placed.start);
  const said = placed.words.filter((word) => word.end > word.start);
  const saidChars = said.map((word) => Math.max(1, compact(word.text).length));
  const saidTotal = saidChars.reduce((sum, size) => sum + size, 0);
  /** The moment a fraction of the cue's characters has been said. */
  const at = (fraction: number): number => {
    if (said.length === 0 || saidTotal === 0)
      return placed.start + fraction * span;
    let position = fraction * saidTotal;
    for (let index = 0; index < said.length; index += 1) {
      const size = saidChars[index]!;
      const word = said[index]!;
      if (position <= size || index === said.length - 1) {
        const share = Math.min(1, position / size);
        return word.start + share * (word.end - word.start);
      }
      position -= size;
    }
    return placed.end;
  };
  let done = 0;
  return sizes.map((size) => {
    const from = at(done / total);
    done += size;
    const to = at(done / total);
    const start = Math.min(Math.max(from, placed.start), placed.end);
    const end = Math.min(Math.max(to, start + 0.05), placed.end);
    return { start: round(start), end: round(Math.max(end, start)) };
  });
}

/**
 * Captions on the video's clock: each cue shown inside every segment that plays
 * its words, or the voice-over's lines while there is one.
 */
export function placeCues(edit: FootageEdit): PlacedCue[] {
  if (!edit.captions.enabled) return [];
  if (edit.voiceover && edit.voiceover.lines.length > 0)
    return edit.voiceover.lines.flatMap(voiceCues);
  const result: PlacedCue[] = [];
  for (const { segment, start } of placeSegments(edit)) {
    // Captions are what is heard: a muted shot's words are not shown.
    if (segment.volume <= 0) continue;
    for (const cue of edit.captions.cues) {
      if (cue.assetId !== segment.assetId) continue;
      const from = Math.max(cue.start, segment.in);
      const to = Math.min(cue.end, segment.out);
      // A cue barely inside the segment is a word cut off at its edge; leave it out.
      if (to - from < Math.min(0.35, (cue.end - cue.start) * 0.5)) continue;
      const offset = start - segment.in;
      result.push({
        cue,
        start: round(from + offset),
        end: round(to + offset),
        words: (cue.words ?? [])
          .filter((word) => word.end > segment.in && word.start < segment.out)
          .map((word) => ({
            text: word.text,
            start: round(Math.max(word.start, segment.in) + offset),
            end: round(Math.min(word.end, segment.out) + offset),
          })),
      });
    }
  }
  return result.sort((a, b) => a.start - b.start);
}

/** The segment playing at `time`, and where in it. */
export function segmentAt(
  edit: FootageEdit,
  time: number,
): PlacedSegment | undefined {
  const placed = placeSegments(edit);
  return (
    placed.find((item) => time >= item.start && time < item.end) ??
    placed[placed.length - 1]
  );
}

// ---- edits ----------------------------------------------------------------------------

function withSegments(
  edit: FootageEdit,
  segments: FootageSegment[],
): FootageEdit {
  const total = editDuration({ segments });
  return {
    ...edit,
    segments,
    // A title past the new end would never show; it moves back inside.
    titles: edit.titles.map((title) =>
      title.start >= total
        ? { ...title, start: round(Math.max(0, total - title.duration)) }
        : title,
    ),
  };
}

export function addClip(edit: FootageEdit, clip: FootageClip): FootageEdit {
  if (edit.clips.some((existing) => existing.assetId === clip.assetId))
    return edit;
  return { ...edit, clips: [...edit.clips, clip] };
}

/** A clip from the bin, whole, at the end of the video (or after `afterIndex`). */
export function appendClip(
  edit: FootageEdit,
  assetId: string,
  afterIndex = edit.segments.length - 1,
): FootageEdit {
  const clip = clipOf(edit, assetId);
  if (!clip) return edit;
  const segment: FootageSegment = {
    id: newId("s"),
    assetId,
    in: 0,
    out: round(clip.duration),
    volume: 1,
    transition: "cut",
    audioLead: 0,
    audioTail: 0,
    zoom: 1,
  };
  const segments = [...edit.segments];
  segments.splice(afterIndex + 1, 0, segment);
  return withSegments(edit, segments);
}

export function removeClip(edit: FootageEdit, assetId: string): FootageEdit {
  return withSegments(
    {
      ...edit,
      clips: edit.clips.filter((clip) => clip.assetId !== assetId),
      captions: {
        ...edit.captions,
        cues: edit.captions.cues.filter((cue) => cue.assetId !== assetId),
      },
      cutaways: (edit.cutaways ?? []).filter(
        (cut) => cut.assetId !== assetId && cut.over !== assetId,
      ),
    },
    edit.segments.filter((segment) => segment.assetId !== assetId),
  );
}

/** Splits the segment playing at `time` in two, at that frame. */
export function splitAt(edit: FootageEdit, time: number): FootageEdit {
  const placed = placeSegments(edit).find(
    (item) => time > item.start + MIN_SEGMENT && time < item.end - MIN_SEGMENT,
  );
  // A card is one graphic; it is trimmed, not split.
  if (!placed || placed.segment.card) return edit;
  const cut = round(placed.segment.in + (time - placed.start));
  const first = { ...placed.segment, out: cut, audioTail: 0 };
  // The second half arrives on a plain cut, so it has no whoosh of its own.
  const { whoosh: _whoosh, ...rest } = placed.segment;
  const second = {
    ...rest,
    id: newId("s"),
    in: cut,
    transition: "cut" as const,
    audioLead: 0,
  };
  const segments = [...edit.segments];
  segments.splice(placed.index, 1, first, second);
  return withSegments(edit, segments);
}

export function removeSegment(edit: FootageEdit, id: string): FootageEdit {
  return withSegments(
    edit,
    edit.segments.filter((segment) => segment.id !== id),
  );
}

export function moveSegment(
  edit: FootageEdit,
  id: string,
  toIndex: number,
): FootageEdit {
  const from = edit.segments.findIndex((segment) => segment.id === id);
  if (from === -1) return edit;
  const segments = [...edit.segments];
  const [moved] = segments.splice(from, 1);
  segments.splice(Math.max(0, Math.min(segments.length, toIndex)), 0, moved!);
  return withSegments(edit, segments);
}

/** Sets a segment's source range, kept inside its clip and at least MIN_SEGMENT long. */
export function trimSegment(
  edit: FootageEdit,
  id: string,
  range: { in?: number; out?: number },
): FootageEdit {
  return withSegments(
    edit,
    edit.segments.map((segment) => {
      if (segment.id !== id) return segment;
      const duration = segment.card
        ? MAX_CARD_SECONDS
        : (clipOf(edit, segment.assetId)?.duration ?? segment.out);
      let start = range.in ?? segment.in;
      let end = range.out ?? segment.out;
      start = Math.max(0, Math.min(start, end - MIN_SEGMENT));
      end = Math.min(duration, Math.max(end, start + MIN_SEGMENT));
      return { ...segment, in: round(start), out: round(end) };
    }),
  );
}

export function updateSegment(
  edit: FootageEdit,
  id: string,
  patch: Partial<Omit<FootageSegment, "id" | "assetId">>,
): FootageEdit {
  return withSegments(
    edit,
    edit.segments.map((segment) =>
      segment.id === id ? { ...segment, ...patch } : segment,
    ),
  );
}

export interface Silence {
  start: number;
  end: number;
}

/**
 * Cuts the silences out of every segment: each is split around any pause
 * longer than `minimum`, keeping `pad` of breath on either side of the words.
 */
export function removeSilences(
  edit: FootageEdit,
  silences: Readonly<Record<string, readonly Silence[]>>,
  minimum = 0.7,
  pad = 0.12,
): FootageEdit {
  const segments = edit.segments.flatMap((segment) => {
    const gaps = (silences[segment.assetId] ?? [])
      .map((gap) => ({ start: gap.start + pad, end: gap.end - pad }))
      .filter(
        (gap) =>
          gap.end - gap.start >= minimum - pad * 2 &&
          gap.end > segment.in &&
          gap.start < segment.out,
      );
    if (gaps.length === 0) return [segment];
    const pieces: FootageSegment[] = [];
    let cursor = segment.in;
    for (const gap of gaps) {
      if (gap.start - cursor >= MIN_SEGMENT)
        pieces.push({
          ...segment,
          id: pieces.length === 0 ? segment.id : newId("s"),
          in: round(cursor),
          out: round(Math.min(gap.start, segment.out)),
          transition: pieces.length === 0 ? segment.transition : "cut",
        });
      cursor = Math.max(cursor, gap.end);
    }
    if (segment.out - cursor >= MIN_SEGMENT)
      pieces.push({
        ...segment,
        id: pieces.length === 0 ? segment.id : newId("s"),
        in: round(cursor),
        transition: pieces.length === 0 ? segment.transition : "cut",
      });
    return pieces;
  });
  return withSegments(edit, segments);
}

/**
 * A card at `at`. Over a clip that plays its sound it goes over the talk, so
 * the voice never stops for it; elsewhere it is cut in after the segment
 * playing at `at` (first when `at` is before everything).
 */
export function addCard(
  edit: FootageEdit,
  at: number,
  card: FootageCard,
  seconds = 2.5,
): FootageEdit {
  const playing = placeSegments(edit).find(
    (item) => at >= item.start && at < item.end,
  );
  if (
    playing &&
    !playing.segment.card &&
    playing.segment.volume > 0 &&
    clipOf(edit, playing.segment.assetId)?.hasAudio
  ) {
    const over = addCutaway(edit, at, "", 0, seconds, { kind: "card", card });
    if (over !== edit) return over;
  }
  const segment: FootageSegment = {
    id: newId("k"),
    assetId: "",
    in: 0,
    out: round(Math.min(MAX_CARD_SECONDS, Math.max(0.6, seconds))),
    volume: 0,
    transition: edit.segments.length === 0 ? "cut" : "slide",
    audioLead: 0,
    audioTail: 0,
    zoom: 1,
    card,
  };
  const placed = placeSegments(edit);
  const current = placed.find((item) => at >= item.start && at < item.end);
  const index =
    at <= 0 ? 0 : current ? current.index + 1 : edit.segments.length;
  const segments = [...edit.segments];
  segments.splice(index, 0, segment);
  return withSegments(edit, segments);
}

/** Changes a card, cut in (a segment) or over talk (an overlay). */
export function updateCard(
  edit: FootageEdit,
  id: string,
  patch: Partial<FootageCard>,
): FootageEdit {
  const next = withSegments(
    edit,
    edit.segments.map((segment) =>
      segment.id === id && segment.card
        ? { ...segment, card: { ...segment.card, ...patch } }
        : segment,
    ),
  );
  if (!(edit.cutaways ?? []).some((cut) => cut.id === id && cut.card))
    return next;
  return {
    ...next,
    cutaways: (edit.cutaways ?? []).map((cut) =>
      cut.id === id && cut.card
        ? { ...cut, card: { ...cut.card, ...patch } }
        : cut,
    ),
  };
}

export function updateCue(
  edit: FootageEdit,
  id: string,
  patch: Partial<Pick<CaptionCue, "text" | "alt" | "start" | "end">>,
): FootageEdit {
  return {
    ...edit,
    captions: {
      ...edit.captions,
      cues: edit.captions.cues.map((cue) => {
        if (cue.id !== id) return cue;
        const next = { ...cue, ...patch };
        // Typed-over words no longer match their timings; the line lights up as a whole.
        if (patch.text !== undefined && patch.text !== cue.text)
          delete next.words;
        return next;
      }),
    },
  };
}

export function addTitle(
  edit: FootageEdit,
  at: number,
  style: FootageTitleStyle = "headline",
): FootageEdit {
  const total = editDuration(edit);
  const start = round(Math.max(0, Math.min(at, total - 1)));
  return {
    ...edit,
    titles: [
      ...edit.titles,
      {
        id: newId("t"),
        text: style === "badge" ? "-20%" : "ចំណងជើង",
        start,
        duration: round(Math.min(3, Math.max(1, total - start))),
        style,
        position:
          style === "lower-third" || style === "cta"
            ? "bottom"
            : style === "headline"
              ? "top"
              : "center",
      },
    ],
  };
}

export function updateTitle(
  edit: FootageEdit,
  id: string,
  patch: Partial<Omit<FootageTitle, "id">>,
): FootageEdit {
  return {
    ...edit,
    titles: edit.titles.map((title) =>
      title.id === id ? { ...title, ...patch } : title,
    ),
  };
}

export function removeTitle(edit: FootageEdit, id: string): FootageEdit {
  return { ...edit, titles: edit.titles.filter((title) => title.id !== id) };
}

export function setFormat(
  edit: FootageEdit,
  format: FootageFormat,
): FootageEdit {
  return { ...edit, format };
}

/** Every word said in the video, on its clock, whether or not captions are shown. */
export function spokenWords(edit: FootageEdit): CaptionWord[] {
  return placeCues({ ...edit, captions: { ...edit.captions, enabled: true } })
    .flatMap((placed) => placed.words)
    .sort((a, b) => a.start - b.start);
}

const bare = (text: string) =>
  text
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, "")
    .trim();

/**
 * When a card's highlighted words are said while it is on: from the first
 * one's start to the last one's end. Null when the speaker never says them
 * then (or says them in words the transcript splits differently).
 */
export function markTime(
  words: readonly CaptionWord[],
  mark: string,
  from: number,
  to: number,
): { start: number; end: number } | null {
  const wanted = mark.split(/\s+/).map(bare).filter(Boolean);
  if (wanted.length === 0) return null;
  const said = words.filter(
    (word) => word.end > from - 0.3 && word.start < to && bare(word.text),
  );
  for (let index = 0; index + wanted.length <= said.length; index += 1) {
    if (wanted.every((token, at) => bare(said[index + at]!.text) === token))
      return {
        start: said[index]!.start,
        end: said[index + wanted.length - 1]!.end,
      };
  }
  return null;
}

/**
 * Captions from a clip's transcript, made here at no cost: the words the
 * server already heard, grouped into short lines on the clip's own clock. A
 * line breaks after `maxWords`, at the end of a sentence, or across a pause,
 * so it reads the way it is said. The AI cut writes richer ones; these are
 * what someone editing by hand gets with one click.
 */
export function transcriptCues(
  assetId: string,
  words: readonly CaptionWord[],
  maxWords = 4,
): CaptionCue[] {
  const said = words
    .map((word) => ({ ...word, text: word.text.trim() }))
    .filter((word) => word.text !== "" && word.end >= word.start);
  const cues: CaptionCue[] = [];
  let line: CaptionWord[] = [];
  const flush = () => {
    if (line.length === 0) return;
    const first = line[0]!;
    const last = line[line.length - 1]!;
    cues.push({
      id: newId("cue"),
      assetId,
      start: round(first.start),
      end: round(Math.max(last.end, first.start + 0.3)),
      text: line.map((word) => word.text).join(" "),
      words: line.map((word) => ({
        text: word.text,
        start: round(word.start),
        end: round(word.end),
      })),
    });
    line = [];
  };
  for (const word of said) {
    const previous = line[line.length - 1];
    if (previous && word.start - previous.end > 0.6) flush();
    line.push(word);
    if (line.length >= maxWords || /[.!?។៕]$/.test(word.text)) flush();
  }
  flush();
  return cues;
}

/**
 * Turns captions on with lines for every clip that has none yet, from the
 * transcripts given (keyed by asset id). Clips already captioned, by the AI or
 * by hand, are left exactly as they are.
 */
export function withTranscriptCaptions(
  edit: FootageEdit,
  transcripts: Readonly<
    Record<
      string,
      { language?: string; words: readonly CaptionWord[] } | null | undefined
    >
  >,
): FootageEdit {
  const captioned = new Set(edit.captions.cues.map((cue) => cue.assetId));
  const added: CaptionCue[] = [];
  let language = edit.captions.language;
  for (const clip of edit.clips) {
    if (captioned.has(clip.assetId)) continue;
    const transcript = transcripts[clip.assetId];
    if (!transcript || transcript.words.length === 0) continue;
    added.push(...transcriptCues(clip.assetId, transcript.words));
    if (transcript.language && captioned.size === 0 && added.length > 0)
      language = transcript.language;
  }
  if (added.length === 0) return edit;
  return {
    ...edit,
    captions: {
      ...edit.captions,
      enabled: true,
      language,
      cues: [...edit.captions.cues, ...added],
    },
  };
}
