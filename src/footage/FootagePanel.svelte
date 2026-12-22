<script lang="ts">
  import {
    AlertTriangle,
    Check,
    ChevronDown,
    Captions,
    Clapperboard,
    Settings2,
    Film,
    Loader2,
    Music,
    Plus,
    RefreshCw,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    Type,
    Upload,
  } from "lucide-svelte";
  import { tick } from "svelte";
  import PickMenu from "../ui/cloud/PickMenu.svelte";
  import FootageInspector from "./FootageInspector.svelte";
  import FootageTitleInspector from "./FootageTitleInspector.svelte";
  import { importStock, searchStock, type StockItem } from "../api/stock";
  import {
    VIDEO_ACCEPT,
    VIDEO_MAX_BYTES,
    isVideoFile,
    uploadAsset,
    withVideoType,
  } from "../api/assets";
  import { clipStatuses, retryClip, STAGE_LABEL, watchClips } from "./clips";
  import { footageFileUrl, seedLocalClip, translateCaptions } from "./api";
  import {
    FOOTAGE_CARD_TEMPLATES,
    FOOTAGE_CARD_THEMES,
    FOOTAGE_FORMATS,
    FOOTAGE_TRANSITIONS,
    addClip,
    addCard,
    addCutaway,
    addPicture,
    addTitleFrom,
    TEXT_TEMPLATES,
    type TextTemplate,
    appendClip,
    withTranscriptCaptions,
    clipOf,
    cleanBox,
    cutawayMaxLength,
    FOOTAGE_CORNERS,
    FOOTAGE_WINDOW_SIZES,
    placementBoxes,
    placementOf,
    newId,
    placeCues,
    removeClip,
    setFormat,
    updateCue,
    updateSegment,
    removeCutaway,
    updateCard,
    updateCutaway,
    CAPTION_FONTS,
    CAPTION_SIZE_MAX,
    CAPTION_SIZE_MIN,
    captionPalette,
    captionSize,
    cleanCaptionDesign,
    type CaptionDesign,
    type FootageCaptionAnimation,
    type FootageCaptionPosition,
    type FootageCaptionStyle,
    type FootageEdit,
    type FootageCard,
    type FootageCorner,
    type FootageCutaway,
    type FootagePlacement,
    type FootageWindowSize,
  } from "./edit";

  export let edit: FootageEdit;
  export let workspaceId: string;
  /** The largest video this account can upload (50 MB on Free); the server enforces it too. */
  export let maxVideoBytes: number = VIDEO_MAX_BYTES;
  $: maxMb = Math.round(maxVideoBytes / 1_000_000);
  /** The project stock footage is brought into. */
  export let projectId = "";
  /** Asks Motify's generator to make (or remake) a card. */
  export let onGenerateCard: (segmentId: string) => void = () => undefined;
  export let time = 0;
  /** What is selected; the inspector edits it when it is one thing. */
  export let selectedIds: string[] = [];
  export let onChange: (next: FootageEdit, label: string) => void;
  export let onSeek: (time: number) => void;
  export let onSelect: (id: string, additive: boolean) => void;
  export let onNotice: (message: string) => void;
  export let listSongs: () => Promise<
    Array<{
      id: string;
      title: string;
      durationMs: number;
      moodTags?: string[];
    }>
  >;

  /**
   * The left column of a footage project: the tools for editing by hand. The
   * chat on the right (FootageChat) is where the person asks the AI.
   */
  type Tab = "edit" | "clips" | "text" | "audio" | "look";

  const FRAME_RATES = [
    { fps: 24, hint: "Film look" },
    { fps: 25, hint: "PAL video" },
    { fps: 30, hint: "Most social video" },
    { fps: 50, hint: "Smooth, PAL" },
    { fps: 60, hint: "Smoothest motion" },
  ];

  const QUALITY_KEY = "motify.previewQuality";
  let previewQuality: "full" | "smooth" =
    typeof localStorage !== "undefined" &&
    localStorage.getItem(QUALITY_KEY) === "smooth"
      ? "smooth"
      : "full";
  $: if (typeof document !== "undefined")
    document.documentElement.classList.toggle(
      "fx-preview-smooth",
      previewQuality === "smooth",
    );
  function setPreviewQuality(next: "full" | "smooth"): void {
    previewQuality = next;
    try {
      localStorage.setItem(QUALITY_KEY, next);
    } catch {
      // Private mode: the choice lasts this session.
    }
  }
  /**
   * "library": the left column (footage, text, audio, format). "selection": the
   * right column's properties of what is selected, as in any editor.
   */
  export let view: "library" | "selection" = "library";
  let tab: Tab = "clips";
  $: if (view === "selection") tab = "edit";
  else if (tab === "edit") tab = "clips";
  const ALL_TOOLS = [
    {
      tab: "edit" as const,
      label: "Selected",
      title: "Selected",
      icon: SlidersHorizontal,
    },
    {
      tab: "clips" as const,
      label: "Clips",
      title: "Your footage",
      icon: Film,
    },
    {
      tab: "text" as const,
      label: "Text",
      title: "Titles & captions",
      icon: Type,
    },
    {
      tab: "audio" as const,
      label: "Audio",
      title: "Music & sound",
      icon: Music,
    },
    {
      tab: "look" as const,
      label: "Settings",
      title: "Settings",
      icon: Settings2,
    },
  ];

  const FORMAT_NOTE: Record<
    (typeof FOOTAGE_FORMATS)[number],
    { hint: string; shape: string }
  > = {
    "9:16": { hint: "TikTok, Reels", shape: "tall" },
    "16:9": { hint: "YouTube", shape: "wide" },
    "1:1": { hint: "Feed", shape: "square" },
  };

  $: RAIL = ALL_TOOLS.filter((item) => item.tab !== "edit");

  /** Opens the file picker for more clips (the top bar's Upload button). */
  export async function upload(): Promise<void> {
    tab = "clips";
    await tick();
    fileInput?.click();
  }

  $: selectedId = selectedIds.length === 1 ? selectedIds[0]! : "";
  $: segment = edit.segments.find((item) => item.id === selectedId);
  $: cutaway = (edit.cutaways ?? []).find((item) => item.id === selectedId);
  /** The selected card: cut in (a segment) or over talk (an overlay). */
  $: cardHost = segment?.card
    ? { id: segment.id, card: segment.card, overlay: false }
    : cutaway?.kind === "card" && cutaway.card
      ? { id: cutaway.id, card: cutaway.card, overlay: true }
      : null;
  $: title = edit.titles.find((item) => item.id === selectedId);
  $: cue = edit.captions.cues.find((item) => item.id === selectedId);
  $: watchClips(edit.clips.map((clip) => clip.assetId));
  // What each clip says, for free captions.
  $: spoken = Object.fromEntries(
    edit.clips.map((clip) => [
      clip.assetId,
      $clipStatuses[clip.assetId]?.transcript,
    ]),
  );
  $: spokenWords = Object.values(spoken).some(
    (words) => (words?.words.length ?? 0) > 0,
  );
  $: readyCount = edit.clips.filter(
    (clip) => $clipStatuses[clip.assetId]?.status === "ready",
  ).length;

  // ---- clips ------------------------------------------------------------------------------

  // ---- cards ----------------------------------------------------------------------------

  /** Text over the video, each tile drawn in the look it adds. */

  const CARD_PRESETS: Array<{ label: string; card: FootageCard }> = [
    {
      label: "Spotlight",
      card: {
        template: "spotlight",
        theme: "paper",
        eyebrow: "ថ្មី",
        title: "Motify",
        label: "AI VIDEO",
        big: "2.0",
      },
    },
    {
      label: "Statement",
      card: { template: "statement", theme: "dark", title: "កាត់វីដេអូដោយ AI" },
    },
    {
      label: "List",
      card: {
        template: "list",
        theme: "paper",
        title: "ហេតុអ្វីជ្រើសរើសយើង",
        items: ["លឿន", "ងាយស្រួល", "តម្លៃសមរម្យ"],
      },
    },
    {
      label: "Ending",
      card: {
        template: "end",
        theme: "accent",
        title: "Motify",
        label: "សាកល្បងឥតគិតថ្លៃ",
        eyebrow: "motify.app",
      },
    },
  ];

  function newCard(card: FootageCard): void {
    const next = addCard(edit, time, { ...card });
    const added = next.segments.find(
      (item) => !edit.segments.some((old) => old.id === item.id),
    );
    onChange(next, "Add card");
    // Over talk, it is an overlay at the playhead; select it there.
    const overlay = (next.cutaways ?? []).find(
      (item) => !(edit.cutaways ?? []).some((old) => old.id === item.id),
    );
    if (overlay) {
      onSelect(overlay.id, false);
      onSeek(time + 0.6);
    } else if (added) {
      onSelect(added.id, false);
      let at = 0;
      for (const item of next.segments) {
        if (item.id === added.id) break;
        at += item.out - item.in;
      }
      onSeek(at + 0.6);
    }
  }

  // ---- stock footage --------------------------------------------------------------------

  let stockQuery = "";
  let stockItems: StockItem[] = [];
  let stockSearching = false;
  let stockError = "";
  let stockImporting = 0;

  async function findStock(): Promise<void> {
    const query = stockQuery.trim();
    if (!query || stockSearching) return;
    stockSearching = true;
    stockError = "";
    try {
      const result = await searchStock({
        kind: "video",
        query,
        orientation: edit.format === "16:9" ? "horizontal" : "vertical",
      });
      stockItems = result.items.slice(0, 12);
      if (stockItems.length === 0)
        stockError = "Nothing found. Try other words, in English.";
    } catch (error) {
      stockError =
        error instanceof Error ? error.message : "Stock search failed.";
    } finally {
      stockSearching = false;
    }
  }

  /** Brings a stock clip into the project and cuts it in, muted, at the end. */
  async function useStock(item: StockItem): Promise<void> {
    if (!projectId || stockImporting) return;
    stockImporting = item.id;
    try {
      const imported = await importStock(projectId, "video", item.id);
      const assetId = imported.asset.id;
      let next = addClip(edit, {
        assetId,
        name: `Stock · ${stockQuery.trim() || item.tags[0] || "B-roll"}`.slice(
          0,
          120,
        ),
        duration: item.durationSeconds ?? 8,
        width: item.width,
        height: item.height,
        hasAudio: false,
      });
      // Over the talk at the playhead when there is talk there; otherwise at the end.
      const over = addCutaway(
        next,
        time,
        assetId,
        Math.min(1, Math.max(0, (item.durationSeconds ?? 4) - 3)),
        2.5,
      );
      if (over !== next) {
        onChange(over, "Add B-roll");
      } else {
        next = appendClip(next, assetId);
        const added = next.segments[next.segments.length - 1]!;
        next = updateSegment(next, added.id, {
          volume: 0,
          out: Math.min(added.out, 3),
        });
        onChange(next, "Add stock clip");
      }
    } catch (error) {
      onNotice(
        error instanceof Error
          ? error.message
          : "That stock clip could not be added.",
      );
    } finally {
      stockImporting = 0;
    }
  }

  let uploads: Array<{ name: string; progress: number; error?: string }> = [];
  let dragOver = false;
  /** The clip whose details are open. */
  let openClip = "";
  /** 16.4 -> "0:16". */
  const clock = (seconds: number) => {
    const whole = Math.max(0, Math.round(seconds));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
  };
  let fileInput: HTMLInputElement;
  let posters: Record<string, string> = {};
  $: for (const clip of edit.clips) {
    if (posters[clip.assetId] !== undefined) continue;
    if ($clipStatuses[clip.assetId]?.status !== "ready") continue;
    posters[clip.assetId] = "";
    void footageFileUrl(clip.assetId, "poster.jpg")
      .then((url) => (posters = { ...posters, [clip.assetId]: url }))
      .catch(() => undefined);
  }

  // A clip's real length and sound are known once the backend has read it.
  $: {
    let next = edit;
    for (const clip of edit.clips) {
      const media = $clipStatuses[clip.assetId]?.media;
      if (!media) continue;
      const duration = media.durationMs / 1000;
      if (
        Math.abs(duration - clip.duration) > 0.05 ||
        media.hasAudio !== clip.hasAudio
      )
        next = {
          ...next,
          clips: next.clips.map((item) =>
            item.assetId === clip.assetId
              ? {
                  ...item,
                  duration,
                  hasAudio: media.hasAudio,
                  width: media.width,
                  height: media.height,
                }
              : item,
          ),
          segments: next.segments.map((item) =>
            item.assetId === clip.assetId
              ? { ...item, out: Math.min(item.out, duration) }
              : item,
          ),
        };
    }
    if (next !== edit) onChange(next, "");
  }

  /** Adds dropped or picked videos and pictures; the editor's stage and window drops use it too. */
  export async function addFiles(
    files: FileList | File[] | null,
  ): Promise<void> {
    tab = "clips";
    const all = Array.from(files ?? []);
    const allVideos = all.filter(isVideoFile);
    // Too big for this plan: say so now, not after a long upload that fails.
    const tooBig = allVideos.filter((file) => file.size > maxVideoBytes);
    const videos = allVideos.filter((file) => file.size <= maxVideoBytes);
    if (tooBig.length > 0) {
      const names =
        tooBig.length === 1
          ? (tooBig[0]?.name ?? "A video")
          : `${tooBig.length} videos`;
      onNotice(
        maxVideoBytes < VIDEO_MAX_BYTES
          ? `${names}: over ${maxMb} MB. Free videos are up to ${maxMb} MB; Starter takes up to 500 MB.`
          : `${names}: over ${maxMb} MB, the most one video can be.`,
      );
    }
    const images = all.filter((file) =>
      /^image\/(png|jpeg|webp|gif)$/.test(file.type),
    );
    if (videos.length === 0 && images.length === 0) {
      if (tooBig.length > 0) return;
      onNotice(
        "Choose .mp4, .mov or .webm videos, or .png, .jpg or .webp pictures.",
      );
      return;
    }
    if (images.length > 0) await addPictures(images);
    if (videos.length === 0) {
      if (fileInput) fileInput.value = "";
      return;
    }
    let next = edit;
    // Uploads finish in any order; they go on the timeline in the order they were picked.
    const placed: Array<string | null> = videos.map(() => null);
    await Promise.all(
      videos.map(async (raw, index) => {
        const file = withVideoType(raw);
        const entry = { name: file.name, progress: 0 };
        uploads = [...uploads, entry];
        try {
          const meta = await localVideoInfo(file);
          const assetId = await uploadAsset(workspaceId, file, (progress) => {
            entry.progress = progress;
            uploads = [...uploads];
          });
          if (meta.width > 0) seedLocalClip(assetId, file);
          next = addClip(next, {
            assetId,
            name: file.name,
            ...meta,
            hasAudio: true,
          });
          placed[index] = assetId;
          uploads = uploads.filter((item) => item !== entry);
        } catch (error) {
          entry.progress = 0;
          (entry as { error?: string }).error =
            error instanceof Error ? error.message : "Upload failed";
          uploads = [...uploads];
        }
      }),
    );
    // A clip someone adds by hand is one they want in the video: it goes on the end of the timeline.
    for (const assetId of placed) if (assetId) next = appendClip(next, assetId);
    if (next !== edit)
      onChange(next, placed.length > 1 ? "Add clips" : "Add clip");
    if (fileInput) fileInput.value = "";
  }

  /** Pictures (a logo, a product photo), each full frame over the talk at the playhead. */
  async function addPictures(images: File[]): Promise<void> {
    let next = edit;
    let at = time;
    for (const file of images.slice(0, 6)) {
      const entry = { name: file.name, progress: 0 };
      uploads = [...uploads, entry];
      try {
        const assetId = await uploadAsset(workspaceId, file, (progress) => {
          entry.progress = progress;
          uploads = [...uploads];
        });
        const added = addPicture(next, at, assetId);
        if (added === next) throw new Error("Add a clip first");
        next = added;
        at += 3;
        uploads = uploads.filter((item) => item !== entry);
      } catch (error) {
        (entry as { error?: string }).error =
          error instanceof Error ? error.message : "Upload failed";
        uploads = [...uploads];
      }
    }
    if (next !== edit) {
      onChange(next, images.length > 1 ? "Add pictures" : "Add picture");
      const added = next.cutaways?.[next.cutaways.length - 1];
      if (added) onSelect(added.id, false);
    }
  }

  function localVideoInfo(
    file: File,
  ): Promise<{ duration: number; width: number; height: number }> {
    return new Promise((resolve) => {
      const video = document.createElement("video");
      const url = URL.createObjectURL(file);
      const done = (value: {
        duration: number;
        width: number;
        height: number;
      }) => {
        URL.revokeObjectURL(url);
        resolve(value);
      };
      video.preload = "metadata";
      video.onloadedmetadata = () =>
        done({
          duration: Number.isFinite(video.duration) ? video.duration : 5,
          width: video.videoWidth,
          height: video.videoHeight,
        });
      // A format this browser cannot open (HEVC .mov) is read by the backend instead.
      video.onerror = () => done({ duration: 5, width: 0, height: 0 });
      video.src = url;
    });
  }

  function addMoment(assetId: string, start: number, end: number): void {
    const placedIndex = edit.segments.length - 1;
    const next = appendClip(edit, assetId, placedIndex);
    const added = next.segments[placedIndex + 1];
    if (!added) return;
    onChange(
      updateSegment(next, added.id, { in: start, out: end }),
      "Add moment",
    );
  }

  // ---- text -------------------------------------------------------------------------------

  $: shownCues = placeCues(edit);
  let translating = false;
  function setCaptions(
    patch: Partial<FootageEdit["captions"]>,
    label: string,
  ): void {
    onChange({ ...edit, captions: { ...edit.captions, ...patch } }, label);
  }

  /** One part of the captions' own design; an empty value gives it back to the style. */
  function setDesign(patch: Partial<CaptionDesign>, label: string): void {
    const merged: Record<string, unknown> = {
      ...(edit.captions.design ?? {}),
      ...patch,
    };
    for (const key of Object.keys(merged))
      if (merged[key] === undefined || merged[key] === "") delete merged[key];
    const design = cleanCaptionDesign(merged as CaptionDesign);
    const { design: _old, ...rest } = edit.captions;
    onChange({ ...edit, captions: design ? { ...rest, design } : rest }, label);
  }

  /** A new style starts from its own look; the stack style builds word by word. */
  function pickStyle(style: FootageCaptionStyle): void {
    const { design: _old, ...rest } = edit.captions;
    const animation =
      style === "stack" &&
      (!edit.captions.animation || edit.captions.animation === "none")
        ? "blur"
        : edit.captions.animation;
    onChange(
      {
        ...edit,
        captions: {
          ...rest,
          style,
          ...(animation ? { animation } : {}),
        },
      },
      "Caption style",
    );
  }

  $: captionDesign = edit.captions.design ?? {};

  async function translateAll(language: string): Promise<void> {
    if (translating || edit.captions.cues.length === 0) return;
    translating = true;
    try {
      const cues = await translateCaptions(
        edit.captions.cues.slice(0, 600),
        language,
      );
      const byId = new Map(cues.map((item) => [item.id, item]));
      onChange(
        {
          ...edit,
          captions: {
            ...edit.captions,
            language,
            cues: edit.captions.cues.map((item) => byId.get(item.id) ?? item),
          },
        },
        `Translate captions`,
      );
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Translation failed.");
    } finally {
      translating = false;
    }
  }

  function newTitle(template: TextTemplate): void {
    const next = addTitleFrom(edit, time, template);
    const added = next.titles[next.titles.length - 1]!;
    // A moment in, past its entrance, so the new words show in the preview.
    onSeek(added.start + Math.min(0.6, added.duration / 2));
    onChange(next, `Add ${template.label.toLowerCase()}`);
    onSelect(added.id, false);
  }

  // ---- audio ------------------------------------------------------------------------------

  let songs: Array<{
    id: string;
    title: string;
    durationMs: number;
    moodTags?: string[];
  }> = [];
  let songsLoaded = false;
  $: if (tab === "audio" && !songsLoaded) {
    songsLoaded = true;
    void listSongs()
      .then((list) => (songs = list))
      .catch(() => onNotice("The music library could not be loaded."));
  }

  const num = (event: Event) =>
    Number((event.currentTarget as HTMLInputElement).value);
  const text = (event: Event) =>
    (event.currentTarget as HTMLInputElement).value;
  const fmt = (value: number) => value.toFixed(1);

  /** An overlay moved to a named placement: its own boxes replace whatever it had. */
  function placePatch(placement: FootagePlacement): Partial<FootageCutaway> {
    return {
      layout: undefined,
      box: undefined,
      speaker: undefined,
      ...placementBoxes(edit.format, placement),
    };
  }

  /** One side of an overlay's box (or the speaker's) set by hand, in percent of the frame. */
  function boxPatch(
    cut: FootageCutaway,
    field: "x" | "y" | "w" | "h" | "radius",
    percent: number,
  ): Partial<FootageCutaway> {
    if (cut.box)
      return { box: cleanBox({ ...cut.box, [field]: percent / 100 }) };
    if (cut.speaker)
      return { speaker: cleanBox({ ...cut.speaker, [field]: percent / 100 }) };
    return {};
  }

  const CORNER_NAMES: Record<FootageCorner, string> = {
    "top-left": "Top left",
    "top-right": "Top right",
    "bottom-left": "Bottom left",
    "bottom-right": "Bottom right",
  };
  const BOX_FIELDS = [
    ["x", "Left"],
    ["y", "Top"],
    ["w", "Width"],
    ["h", "Height"],
  ] as const;
</script>

<aside
  class="fx-panel"
  class:fx-panel--props={view === "selection"}
  aria-label={view === "selection" ? "Properties" : "Footage editor"}
>
  {#if view === "library"}<nav class="fx-rail" aria-label="Footage tools">
      {#each RAIL as item (item.tab)}
        <button
          type="button"
          class:fx-on={tab === item.tab}
          aria-pressed={tab === item.tab}
          title={item.label}
          on:click={() => (tab = item.tab)}
          ><svelte:component this={item.icon} size={18} /><span
            >{item.label}</span
          ></button
        >
      {/each}
    </nav>{/if}
  <div class="fx-library">
    <header class="fx-library__head">
      <strong
        >{view === "selection"
          ? "Properties"
          : ALL_TOOLS.find((item) => item.tab === tab)?.title}</strong
      >
      <small
        >{tab === "edit"
          ? selectedIds.length > 1
            ? `${selectedIds.length} selected`
            : ""
          : tab === "clips"
            ? `${readyCount}/${edit.clips.length} ready`
            : tab === "text"
              ? `${edit.titles.length} titles`
              : ""}</small
      >
      {#if view === "library" && tab === "clips"}
        <button
          type="button"
          class="fx-import"
          title={`Import videos or pictures: MP4, MOV or WebM up to ${maxMb} MB each${maxVideoBytes < VIDEO_MAX_BYTES ? " on Free" : ""}. You can also drop files here.`}
          on:click={() => fileInput?.click()}
          ><Upload size={14} /> Import</button
        >
      {/if}
    </header>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="fx-panel__body"
      class:fx-dropzone={dragOver}
      on:dragover={(e) => {
        if (tab !== "clips" || !e.dataTransfer?.types.includes("Files")) return;
        e.preventDefault();
        dragOver = true;
      }}
      on:dragleave={(e) => {
        if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node))
          dragOver = false;
      }}
      on:drop={(e) => {
        if (tab !== "clips" || !e.dataTransfer?.files.length) return;
        e.preventDefault();
        dragOver = false;
        void addFiles(e.dataTransfer.files);
      }}
    >
      {#if tab === "edit"}
        {#if cutaway && !cardHost}
          {@const shown = clipOf(edit, cutaway.assetId)}
          {@const picture = cutaway.kind === "image"}
          {@const placement = placementOf(edit.format, cutaway)}
          {@const ownBox = cutaway.box ?? cutaway.speaker}
          <section class="fx-card fx-card--selected">
            <header>
              <strong
                >{picture
                  ? "Picture"
                  : `B-roll · ${shown?.name ?? "clip"}`}</strong
              ><small>{fmt(cutaway.duration)} s</small>
            </header>
            <p class="fx-hint">
              Covers the picture while {clipOf(edit, cutaway.over)?.name ??
                "the talk"} keeps playing its sound and captions underneath.
            </p>
            <label
              >Layout
              <PickMenu
                variant="field"
                label="Layout"
                value={placement.name}
                onSelect={(v) =>
                  cutaway &&
                  v !== "custom" &&
                  onChange(
                    updateCutaway(
                      edit,
                      cutaway.id,
                      placePatch({
                        name: v as FootagePlacement["name"],
                      }),
                    ),
                    "Overlay layout",
                  )}
                options={[
                  {
                    value: "top",
                    label:
                      edit.format === "16:9"
                        ? "Left half, speaker on the right"
                        : "Top half, speaker below",
                  },
                  { value: "full", label: "Full frame" },
                  { value: "window", label: "Small window over the speaker" },
                  {
                    value: "speaker-window",
                    label: "Full frame, speaker in a small window",
                  },
                  {
                    value: "speaker-bubble",
                    label: "Full frame, speaker in a round bubble",
                  },
                  ...(placement.name === "custom"
                    ? [{ value: "custom", label: "Custom" }]
                    : []),
                ]}
              />
            </label>
            {#if placement.name === "window" || placement.name === "speaker-window" || placement.name === "speaker-bubble"}
              <div class="fx-grid2">
                <label
                  >Corner
                  <PickMenu
                    variant="field"
                    label="Corner"
                    value={placement.corner ?? "top-left"}
                    onSelect={(v) =>
                      cutaway &&
                      onChange(
                        updateCutaway(
                          edit,
                          cutaway.id,
                          placePatch({
                            ...placement,
                            corner: v as FootageCorner,
                          }),
                        ),
                        "Overlay corner",
                      )}
                    options={FOOTAGE_CORNERS.map((corner) => ({
                      value: corner,
                      label: CORNER_NAMES[corner],
                    }))}
                  />
                </label>
                <label
                  >Size
                  <PickMenu
                    variant="field"
                    label="Size"
                    value={placement.size ?? "small"}
                    onSelect={(v) =>
                      cutaway &&
                      onChange(
                        updateCutaway(
                          edit,
                          cutaway.id,
                          placePatch({
                            ...placement,
                            size: v as FootageWindowSize,
                          }),
                        ),
                        "Overlay size",
                      )}
                    options={FOOTAGE_WINDOW_SIZES.map((size) => ({
                      value: size,
                      label: `${size[0]?.toUpperCase()}${size.slice(1)}`,
                    }))}
                  />
                </label>
              </div>
            {/if}
            {#if ownBox}
              <p class="fx-hint">
                {cutaway.box ? "The overlay's" : "The speaker's"} box, in percent
                of the frame. Change any side to place it yourself.
              </p>
              <div class="fx-grid2">
                {#each BOX_FIELDS as [field, label] (field)}
                  <label
                    >{label} (%)<input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={Math.round(ownBox[field] * 100)}
                      on:change={(e) =>
                        cutaway &&
                        onChange(
                          updateCutaway(
                            edit,
                            cutaway.id,
                            boxPatch(cutaway, field, num(e)),
                          ),
                          "Overlay box",
                        )}
                    /></label
                  >
                {/each}
                <label
                  >Round corners (%)<input
                    type="number"
                    step="1"
                    min="0"
                    max="50"
                    value={Math.round((ownBox.radius ?? 0) * 100)}
                    on:change={(e) =>
                      cutaway &&
                      onChange(
                        updateCutaway(
                          edit,
                          cutaway.id,
                          boxPatch(cutaway, "radius", num(e)),
                        ),
                        "Overlay corners",
                      )}
                  /></label
                >
              </div>
            {/if}
            <div class="fx-grid2">
              <label hidden={picture}
                >From (s) in the clip<input
                  type="number"
                  step="0.1"
                  min="0"
                  value={fmt(cutaway.in)}
                  on:change={(e) =>
                    onChange(
                      updateCutaway(edit, cutaway.id, {
                        in: Math.max(
                          0,
                          Math.min(
                            (shown?.duration ?? 60) - cutaway.duration,
                            num(e),
                          ),
                        ),
                      }),
                      "B-roll start",
                    )}
                /></label
              >
              <label
                >Length (s)<input
                  type="number"
                  step="0.1"
                  min="0.3"
                  max={fmt(cutawayMaxLength(edit, cutaway))}
                  value={fmt(cutaway.duration)}
                  on:change={(e) =>
                    onChange(
                      updateCutaway(edit, cutaway.id, {
                        duration: Math.max(
                          0.3,
                          Math.min(cutawayMaxLength(edit, cutaway), num(e)),
                        ),
                      }),
                      "B-roll length",
                    )}
                /></label
              >
            </div>
            <button
              type="button"
              class="fx-link fx-danger"
              on:click={() => {
                onChange(
                  removeCutaway(edit, cutaway.id),
                  picture ? "Delete picture" : "Delete B-roll",
                );
                onSelect("", false);
              }}
              ><Trash2 size={12} /> Remove this {picture
                ? "picture"
                : "B-roll"}</button
            >
          </section>
        {:else if cardHost}
          {@const card = cardHost.card}
          {@const cardId = cardHost.id}
          <section class="fx-card fx-card--selected">
            <header>
              <strong>{cardHost.overlay ? "Card over talk" : "Card"}</strong
              ><small
                >{fmt(
                  cutaway && cardHost.overlay
                    ? cutaway.duration
                    : segment
                      ? segment.out - segment.in
                      : 0,
                )} s</small
              >
            </header>
            <div class="fx-motion">
              {#if card.film?.state === "generating"}
                <span
                  ><Loader2 size={13} class="fx-spin" /> Motify is making this card…</span
                >
              {:else if card.film?.state === "ready"}
                <span
                  ><Sparkles size={13} /> Made by Motify’s motion generator</span
                >
                <button
                  type="button"
                  class="fx-link"
                  on:click={() => onGenerateCard(cardId)}
                  ><RefreshCw size={12} /> Make another</button
                >
              {:else}
                <span
                  >{card.film?.state === "failed"
                    ? "The motion card failed; this simple card stands in."
                    : "A simple card. Motify can make a full motion graphic of it."}</span
                >
                <button
                  type="button"
                  class="fx-primary"
                  on:click={() => onGenerateCard(cardId)}
                  ><Sparkles size={13} /> Make it with Motify AI</button
                >
              {/if}
              <small class="fx-hint"
                >Change the words first: the card is made from them. Priced like
                a short film.</small
              >
            </div>
            <div class="fx-grid2">
              <label
                >Layout
                <PickMenu
                  variant="field"
                  label="Layout"
                  value={card.template}
                  onSelect={(v) =>
                    onChange(
                      updateCard(edit, cardId, {
                        template: v as FootageCard["template"],
                      }),
                      "Card layout",
                    )}
                  options={FOOTAGE_CARD_TEMPLATES.map((option) => ({
                    value: option,
                    label: option,
                  }))}
                />
              </label>
              <label
                >Look
                <PickMenu
                  variant="field"
                  label="Look"
                  value={card.theme}
                  onSelect={(v) =>
                    onChange(
                      updateCard(edit, cardId, {
                        theme: v as FootageCard["theme"],
                      }),
                      "Card look",
                    )}
                  options={FOOTAGE_CARD_THEMES.map((option) => ({
                    value: option,
                    label: option,
                  }))}
                />
              </label>
            </div>
            <label
              >Small line on top<input
                type="text"
                lang="km"
                value={card.eyebrow ?? ""}
                on:change={(e) =>
                  onChange(
                    updateCard(edit, cardId, {
                      eyebrow: text(e) || undefined,
                    }),
                    "Card text",
                  )}
              /></label
            >
            <label
              >Title<input
                type="text"
                lang="km"
                value={card.title}
                on:change={(e) =>
                  onChange(
                    updateCard(edit, cardId, { title: text(e) }),
                    "Card text",
                  )}
              /></label
            >
            <label
              >{card.template === "end" ? "Call to action" : "Label"}<input
                type="text"
                lang="km"
                value={card.label ?? ""}
                on:change={(e) =>
                  onChange(
                    updateCard(edit, cardId, {
                      label: text(e) || undefined,
                    }),
                    "Card text",
                  )}
              /></label
            >
            {#if card.template === "spotlight"}
              <label
                >Big number or price<input
                  type="text"
                  value={card.big ?? ""}
                  on:change={(e) =>
                    onChange(
                      updateCard(edit, cardId, {
                        big: text(e) || undefined,
                      }),
                      "Card text",
                    )}
                /></label
              >
            {/if}
            {#if card.template === "list"}
              <label
                >Items, one per line<textarea
                  rows="4"
                  lang="km"
                  value={(card.items ?? []).join("\n")}
                  on:change={(e) =>
                    onChange(
                      updateCard(edit, cardId, {
                        items: (e.currentTarget as HTMLTextAreaElement).value
                          .split("\n")
                          .map((line) => line.trim())
                          .filter(Boolean)
                          .slice(0, 4),
                      }),
                      "Card text",
                    )}
                ></textarea></label
              >
            {/if}
            {#if cardHost.overlay && cutaway}
              <p class="fx-hint">
                Covers the picture while the talk underneath keeps playing its
                sound and captions.
              </p>
              <label
                >Length (s)<input
                  type="number"
                  step="0.1"
                  min="0.6"
                  max="8"
                  value={fmt(cutaway.duration)}
                  on:change={(e) =>
                    cutaway &&
                    onChange(
                      updateCutaway(edit, cutaway.id, {
                        duration: Math.max(0.6, Math.min(8, num(e))),
                      }),
                      "Card length",
                    )}
                /></label
              >
              <button
                type="button"
                class="fx-link fx-danger"
                on:click={() => {
                  if (cutaway)
                    onChange(removeCutaway(edit, cutaway.id), "Delete card");
                  onSelect("", false);
                }}><Trash2 size={12} /> Remove this card</button
              >
            {:else if segment}
              <div class="fx-grid2">
                <label
                  >Length (s)<input
                    type="number"
                    step="0.1"
                    min="0.6"
                    max="8"
                    value={fmt(segment.out - segment.in)}
                    on:change={(e) =>
                      onChange(
                        updateSegment(edit, segment.id, {
                          in: 0,
                          out: Math.min(8, Math.max(0.6, num(e))),
                        }),
                        "Card length",
                      )}
                  /></label
                >
                <label
                  >Transition in
                  <PickMenu
                    variant="field"
                    label="Transition in"
                    value={segment.transition}
                    onSelect={(v) =>
                      onChange(
                        updateSegment(edit, segment.id, {
                          transition: v as typeof segment.transition,
                        }),
                        "Transition",
                      )}
                    options={FOOTAGE_TRANSITIONS.map((option) => ({
                      value: option,
                      label: option,
                    }))}
                  />
                </label>
                {#if segment.transition !== "cut"}
                  <label class="fx-check"
                    ><input
                      type="checkbox"
                      checked={segment.whoosh === true}
                      on:change={(e) =>
                        onChange(
                          updateSegment(edit, segment.id, {
                            whoosh: (e.currentTarget as HTMLInputElement)
                              .checked,
                          }),
                          "Whoosh",
                        )}
                    /> Whoosh</label
                  >
                {/if}
              </div>
            {/if}
          </section>
        {:else if segment}
          {@const clip = clipOf(edit, segment.assetId)}
          <section class="fx-card fx-card--selected">
            <header>
              <strong>{clip?.name ?? "Clip"}</strong><small
                >{fmt(segment.out - segment.in)} s</small
              >
            </header>
            <FootageInspector {edit} {segment} {time} {onChange} {onSeek} />
          </section>
        {:else if title}
          <FootageTitleInspector {edit} {title} {onChange} />
        {:else if cue}
          <section class="fx-card fx-card--selected">
            <header><strong>Caption</strong></header>
            <label
              >Text<textarea
                rows="2"
                lang="km"
                value={cue.text}
                on:change={(e) =>
                  onChange(
                    updateCue(edit, cue.id, {
                      text: (e.currentTarget as HTMLTextAreaElement).value,
                    }),
                    "Edit caption",
                  )}
              ></textarea></label
            >
            <label
              >Second line<input
                type="text"
                value={cue.alt ?? ""}
                on:change={(e) =>
                  onChange(
                    updateCue(edit, cue.id, { alt: text(e) || undefined }),
                    "Edit caption",
                  )}
              /></label
            >
          </section>
        {/if}
        {#if !cutaway && !segment && !title && !cue}
          <div class="fx-empty-bin">
            <SlidersHorizontal size={22} />
            <strong
              >{selectedIds.length > 1
                ? `${selectedIds.length} things selected`
                : "Nothing selected"}</strong
            >
            <small
              >{selectedIds.length > 1
                ? "Ask the chat to change them together, or select one to edit it here."
                : "Click a clip, card, caption or overlay in the timeline or the preview to edit it here."}</small
            >
          </div>
        {/if}
      {:else if tab === "clips"}
        <input
          bind:this={fileInput}
          type="file"
          accept={`${VIDEO_ACCEPT},image/png,image/jpeg,image/webp,image/gif`}
          multiple
          hidden
          on:change={(e) =>
            addFiles((e.currentTarget as HTMLInputElement).files)}
        />
        {#each uploads as upload (upload.name)}
          <div class="fx-upload" class:fx-error={upload.error}>
            <span>{upload.name}</span>
            {#if upload.error}<small>{upload.error}</small>{:else}<progress
                max="100"
                value={upload.progress}
              ></progress>{/if}
          </div>
        {/each}

        <form class="fx-stock" on:submit|preventDefault={findStock}>
          <span class="fx-asset__label">Stock B-roll</span>
          <div class="fx-stock__row">
            <input
              type="search"
              placeholder="Search Pixabay, e.g. coffee shop"
              bind:value={stockQuery}
              aria-label="Search stock footage"
            />
            <button
              type="submit"
              disabled={stockSearching || !stockQuery.trim()}
              >{stockSearching ? "…" : "Search"}</button
            >
          </div>
          {#if stockError}<p class="fx-hint">{stockError}</p>{/if}
          {#if stockItems.length > 0}
            <div class="fx-stock__grid">
              {#each stockItems as item (item.id)}
                <button
                  type="button"
                  class="fx-stock__item"
                  title={`${item.tags.join(", ")} · by ${item.creator.name} on Pixabay`}
                  disabled={stockImporting !== 0 || !projectId}
                  on:click={() => useStock(item)}
                  style:background-image={`url(${item.thumbnailUrl})`}
                >
                  {#if stockImporting === item.id}<span class="fx-stock__busy"
                      ><Loader2 size={14} class="fx-spin" /></span
                    >{/if}
                  {#if item.durationSeconds}<span class="fx-asset__duration"
                      >{clock(item.durationSeconds)}</span
                    >{/if}
                </button>
              {/each}
            </div>
            <small class="fx-hint"
              >Videos from <a
                href="https://pixabay.com/"
                target="_blank"
                rel="noopener">Pixabay</a
              >. Click one to lay it over the talk at the playhead.</small
            >
          {/if}
        </form>
        {#if edit.clips.length === 0 && uploads.length === 0}
          <button
            type="button"
            class="fx-bin-empty"
            on:click={() => fileInput?.click()}
          >
            <Upload size={18} />
            <strong>No media yet</strong>
            <span>Import videos or pictures, or drop them here</span>
          </button>
        {/if}
        <ul class="fx-bin">
          {#each edit.clips as clip (clip.assetId)}
            {@const status = $clipStatuses[clip.assetId]}
            {@const uses = edit.segments.filter(
              (segment) => segment.assetId === clip.assetId,
            ).length}
            {@const open = openClip === clip.assetId}
            <li
              class="fx-asset"
              class:fx-asset--open={open}
              draggable={status?.status !== "failed" ? "true" : "false"}
              title={status?.status !== "failed"
                ? "Drag onto the timeline: the video track or an overlay track"
                : undefined}
              on:dragstart={(event) => {
                event.dataTransfer?.setData(
                  "application/x-motify-clip",
                  clip.assetId,
                );
                if (event.dataTransfer)
                  event.dataTransfer.effectAllowed = "copy";
              }}
            >
              <div
                class="fx-asset__thumb"
                style:background-image={posters[clip.assetId]
                  ? `url(${posters[clip.assetId]})`
                  : undefined}
              >
                {#if status?.status === "failed"}
                  <span class="fx-asset__state fx-asset__state--bad"
                    ><AlertTriangle size={12} /> Couldn’t read</span
                  >
                {:else if status?.status !== "ready"}
                  <span class="fx-asset__state"
                    ><Loader2 size={12} class="fx-spin" />
                    {STAGE_LABEL[status?.stage ?? "queued"]}…</span
                  >
                {/if}
                {#if uses > 0}<span
                    class="fx-asset__used"
                    title={`In the video${uses > 1 ? ` ${uses} times` : ""}`}
                    ><Check size={11} strokeWidth={3} />{uses > 1
                      ? uses
                      : ""}</span
                  >{/if}
                <span class="fx-asset__duration">{clock(clip.duration)}</span>
                <button
                  type="button"
                  class="fx-asset__add"
                  title="Add the whole clip to the end"
                  aria-label={`Add ${clip.name} to the end`}
                  on:click={() =>
                    onChange(appendClip(edit, clip.assetId), "Add clip")}
                  ><Plus size={14} strokeWidth={2.5} /></button
                >
              </div>
              <div class="fx-asset__meta">
                <span class="fx-asset__name" title={clip.name}>{clip.name}</span
                >
                <span class="fx-asset__tags">
                  {#if status?.transcript?.words.length}<span
                      >Speech · {status.transcript.language.toUpperCase()}</span
                    >{:else if status?.media && !status.media.hasAudio}<span
                      >No sound</span
                    >{/if}
                  {#if status?.analysis?.moments.length}<span
                      >{status.analysis.moments.length} moments</span
                    >{/if}
                </span>
                <button
                  type="button"
                  class="fx-asset__more"
                  aria-expanded={open}
                  title={open ? "Hide details" : "Details and best moments"}
                  on:click={() => (openClip = open ? "" : clip.assetId)}
                >
                  <ChevronDown size={13} />
                </button>
              </div>
              {#if open}
                <div class="fx-asset__details">
                  {#if status?.status === "failed"}
                    <p class="fx-warn">{status.error}</p>
                    <button
                      type="button"
                      class="fx-link"
                      on:click={() => retryClip(clip.assetId)}
                      ><RefreshCw size={12} /> Try again</button
                    >
                  {/if}
                  {#if status?.analysis?.summary}<p class="fx-asset__summary">
                      {status.analysis.summary}
                    </p>{/if}
                  {#if status?.analysis?.moments.length}
                    <span class="fx-asset__label">Best moments</span>
                    <ul class="fx-moment-list">
                      {#each status.analysis.moments as moment (`${moment.start}-${moment.end}`)}
                        <li>
                          <button
                            type="button"
                            title={`${moment.label} (add to the end of the video)`}
                            on:click={() =>
                              addMoment(clip.assetId, moment.start, moment.end)}
                          >
                            <span class="fx-moment-time"
                              >{clock(moment.start)}–{clock(moment.end)}</span
                            >
                            <span class="fx-moment-label">{moment.label}</span>
                            <Plus size={13} />
                          </button>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                  {#if status?.analysis?.issues.length}
                    <span class="fx-asset__label">Watch out for</span>
                    <p class="fx-asset__issues">
                      {status.analysis.issues.join(" · ")}
                    </p>
                  {/if}
                  <button
                    type="button"
                    class="fx-link"
                    title="Show this clip over the talk at the playhead; the speaker keeps talking underneath"
                    on:click={() => {
                      const next = addCutaway(
                        edit,
                        time,
                        clip.assetId,
                        status?.analysis?.moments[0]?.start ?? 0,
                        2.5,
                      );
                      if (next === edit)
                        onNotice(
                          "Move the playhead over talk to put B-roll on it.",
                        );
                      else onChange(next, "Add B-roll");
                    }}
                    ><Plus size={12} /> B-roll over the talk at the playhead</button
                  >
                  <button
                    type="button"
                    class="fx-link fx-danger"
                    on:click={() => {
                      openClip = "";
                      onChange(removeClip(edit, clip.assetId), "Remove clip");
                    }}><Trash2 size={12} /> Remove from this video</button
                  >
                </div>
              {/if}
            </li>
          {:else}
            <li class="fx-empty-bin">
              <Film size={22} />
              <strong>No clips yet</strong>
              <small
                >Upload your raw footage to start, up to {maxMb} MB a clip.</small
              >
            </li>
          {/each}
        </ul>
      {:else if tab === "text"}
        <section class="fx-card">
          <header>
            <strong><Type size={14} /> Add text</strong>
            <small class="fx-hint-key">Press T on the timeline</small>
          </header>
          <div class="fx-ttpls">
            {#each TEXT_TEMPLATES as template (template.id)}
              <button
                type="button"
                class="fx-ttpl"
                title={`Add “${template.label}” at the playhead`}
                on:click={() => newTitle(template)}
              >
                <span class={`fx-ttpl__art fx-ttpl__art--${template.id}`}
                  ><span>{template.sample}</span></span
                >
                <span class="fx-ttpl__name">{template.label}</span>
              </button>
            {/each}
          </div>
          <ul class="fx-list">
            {#each edit.titles as item (item.id)}
              <li>
                <button
                  type="button"
                  class:fx-on={selectedIds.includes(item.id)}
                  on:click={(e) => {
                    onSelect(item.id, e.ctrlKey || e.metaKey || e.shiftKey);
                    onSeek(item.start + 0.001);
                  }}
                  ><span>{item.text}</span><small
                    >{fmt(item.start)}s · {item.style}</small
                  ></button
                >
              </li>
            {/each}
          </ul>
        </section>
        <section class="fx-card">
          <header>
            <strong
              ><Captions size={14} /> Captions
              <span
                class="fx-lane-action__tag"
                title="Captions come from your clips' speech: no AI, no credits"
                >Free</span
              ></strong
            >
            <label class="fx-switch" title="Show or hide captions"
              ><input
                type="checkbox"
                role="switch"
                checked={edit.captions.enabled}
                on:change={(e) =>
                  onChange(
                    {
                      ...edit,
                      captions: {
                        ...edit.captions,
                        enabled: (e.currentTarget as HTMLInputElement).checked,
                      },
                    },
                    "Captions on/off",
                  )}
              /><span class="fx-switch__track" aria-hidden="true"></span>
              <span class="fx-sr">Show captions</span></label
            >
          </header>
          <div class="fx-grid2">
            <label
              >Style
              <PickMenu
                variant="field"
                label="Style"
                value={edit.captions.style}
                onSelect={(v) => pickStyle(v as FootageCaptionStyle)}
                options={[
                  { value: "clean", label: "White" },
                  { value: "pop", label: "Accent" },
                  { value: "box", label: "Box" },
                  { value: "outline", label: "Bold outline" },
                  { value: "glow", label: "Glow" },
                  { value: "highlight", label: "Word highlight" },
                  { value: "stack", label: "Stacked (key words big)" },
                  { value: "bold", label: "Bold caps" },
                  { value: "serif", label: "Serif" },
                  { value: "minimal", label: "Minimal" },
                ]}
              />
            </label>
            <label
              >Animation
              <PickMenu
                variant="field"
                label="Animation"
                value={edit.captions.animation ?? "none"}
                onSelect={(v) =>
                  setCaptions(
                    { animation: v as FootageCaptionAnimation },
                    "Caption animation",
                  )}
                options={[
                  { value: "none", label: "None" },
                  { value: "fade", label: "Fade up" },
                  { value: "pop", label: "Pop in" },
                  { value: "words", label: "Word by word" },
                  { value: "blur", label: "Blur in" },
                  { value: "rise", label: "Rise up" },
                  { value: "typewriter", label: "Typewriter" },
                  { value: "slam", label: "Slam" },
                  { value: "karaoke", label: "Karaoke" },
                  { value: "bounce", label: "Bounce" },
                ]}
              />
            </label>
            <label
              >Size {Math.round(captionSize(edit.captions.size) * 100)}%
              <input
                type="range"
                min={CAPTION_SIZE_MIN}
                max={CAPTION_SIZE_MAX}
                step="0.05"
                value={captionSize(edit.captions.size)}
                on:change={(e) =>
                  setCaptions(
                    { size: captionSize(Number(text(e))) },
                    "Caption size",
                  )}
              /></label
            >
            <label
              >Colour<input
                type="color"
                value={edit.captions.color ??
                  (edit.captions.style === "pop"
                    ? edit.theme.accent
                    : "#ffffff")}
                on:change={(e) =>
                  setCaptions({ color: text(e) }, "Caption colour")}
              /></label
            >
            <label
              >Position
              <PickMenu
                variant="field"
                label="Position"
                value={edit.captions.position}
                onSelect={(v) =>
                  setCaptions(
                    { position: v as FootageCaptionPosition },
                    "Caption position",
                  )}
                options={[
                  { value: "top", label: "top" },
                  { value: "center", label: "center" },
                  { value: "bottom", label: "bottom" },
                ]}
              />
            </label>
          </div>
          <details class="fx-more">
            <summary>More styling</summary>
            <div class="fx-grid2">
              <label
                >Font
                <PickMenu
                  variant="field"
                  label="Font"
                  value={captionDesign.font ?? ""}
                  onSelect={(v) =>
                    setDesign(
                      {
                        font: (v || undefined) as CaptionDesign["font"],
                      },
                      "Caption font",
                    )}
                  options={[
                    { value: "", label: "Default" },
                    ...CAPTION_FONTS.map((font) => ({
                      value: font,
                      label: font,
                    })),
                  ]}
                />
              </label>
              <label
                >Weight
                <PickMenu
                  variant="field"
                  label="Weight"
                  value={String(captionDesign.weight ?? "")}
                  onSelect={(v) =>
                    setDesign(
                      { weight: v ? Number(v) : undefined },
                      "Caption weight",
                    )}
                  options={[
                    { value: "", label: "Default" },
                    { value: "300", label: "Light" },
                    { value: "400", label: "Regular" },
                    { value: "600", label: "Semibold" },
                    { value: "700", label: "Bold" },
                    { value: "900", label: "Black" },
                  ]}
                />
              </label>
              <label
                >Slant
                <PickMenu
                  variant="field"
                  label="Slant"
                  value={captionDesign.italic === undefined
                    ? ""
                    : captionDesign.italic
                      ? "italic"
                      : "upright"}
                  onSelect={(v) =>
                    setDesign(
                      {
                        italic: v ? v === "italic" : undefined,
                      },
                      "Caption slant",
                    )}
                  options={[
                    { value: "", label: "Default" },
                    { value: "upright", label: "Upright" },
                    { value: "italic", label: "Italic" },
                  ]}
                />
              </label>
              <label
                >Case
                <PickMenu
                  variant="field"
                  label="Case"
                  value={captionDesign.case ?? ""}
                  onSelect={(v) =>
                    setDesign(
                      {
                        case: (v || undefined) as CaptionDesign["case"],
                      },
                      "Caption case",
                    )}
                  options={[
                    { value: "", label: "Default" },
                    { value: "none", label: "As said" },
                    { value: "upper", label: "ALL CAPS" },
                    { value: "lower", label: "lower case" },
                  ]}
                />
              </label>
              <label
                >Outline {captionDesign.stroke ?? 0}
                <input
                  type="range"
                  min="0"
                  max="16"
                  step="1"
                  value={captionDesign.stroke ?? 0}
                  on:change={(e) =>
                    setDesign({ stroke: Number(text(e)) }, "Caption outline")}
                /></label
              >
              <label
                >Shadow
                <PickMenu
                  variant="field"
                  label="Shadow"
                  value={captionDesign.shadow ?? ""}
                  onSelect={(v) =>
                    setDesign(
                      {
                        shadow: (v || undefined) as CaptionDesign["shadow"],
                      },
                      "Caption shadow",
                    )}
                  options={[
                    { value: "", label: "Default" },
                    { value: "none", label: "None" },
                    { value: "soft", label: "Soft" },
                    { value: "hard", label: "Hard" },
                    { value: "glow", label: "Glow" },
                  ]}
                />
              </label>
              <label
                >Word being said<input
                  type="color"
                  value={captionDesign.highlight ?? edit.theme.accent}
                  on:change={(e) =>
                    setDesign({ highlight: text(e) }, "Caption highlight")}
                /></label
              >
              <label class="fx-check"
                ><input
                  type="checkbox"
                  checked={Boolean(captionDesign.keywords)}
                  on:change={(e) =>
                    setDesign(
                      {
                        keywords: (e.currentTarget as HTMLInputElement).checked
                          ? captionPalette(edit.theme.accent)
                          : undefined,
                      },
                      "Caption key words",
                    )}
                /> Colour key words</label
              >
              {#if edit.captions.design}
                <button
                  type="button"
                  on:click={() =>
                    setDesign(
                      {
                        font: undefined,
                        weight: undefined,
                        italic: undefined,
                        case: undefined,
                        stroke: undefined,
                        strokeColor: undefined,
                        shadow: undefined,
                        background: undefined,
                        highlight: undefined,
                        keywords: undefined,
                      },
                      "Caption design reset",
                    )}>Reset to style</button
                >
              {/if}
            </div>
          </details>
          <div class="fx-grid2">
            <label
              >Translate to
              <PickMenu
                variant="field"
                label="Translate to"
                value=""
                sticky={false}
                disabled={translating || edit.captions.cues.length === 0}
                onSelect={(v) => {
                  const value = v;
                  if (value) void translateAll(value);
                }}
                options={[
                  {
                    value: "",
                    label: translating ? "Translating…" : "Choose…",
                  },
                  { value: "km", label: "Khmer" },
                  { value: "en", label: "English" },
                ]}
              />
            </label>
          </div>
          {#if edit.captions.cues.length === 0}
            <p class="fx-hint">
              Captions come from what is said in your clips. Adding and styling
              them is always free: no AI, no credits.
            </p>
            {#if spokenWords}
              <button
                type="button"
                class="fx-primary-quiet"
                on:click={() =>
                  onChange(
                    withTranscriptCaptions(edit, spoken),
                    "Add captions",
                  )}
                ><Captions size={12} /> Add captions from speech · Free</button
              >
            {/if}
            <button
              type="button"
              on:click={() =>
                onChange(
                  {
                    ...edit,
                    captions: {
                      ...edit.captions,
                      enabled: true,
                      cues: [
                        ...edit.captions.cues,
                        ...(edit.segments[0]
                          ? [
                              {
                                id: newId("c"),
                                assetId: edit.segments[0].assetId,
                                start: edit.segments[0].in,
                                end: Math.min(
                                  edit.segments[0].out,
                                  edit.segments[0].in + 2,
                                ),
                                text: "អត្ថបទ",
                              },
                            ]
                          : []),
                      ],
                    },
                  },
                  "Add caption",
                )}><Plus size={11} /> Add a caption by hand</button
            >
          {/if}
          <ul class="fx-cues">
            {#each shownCues as placed, index (`${placed.cue.id}-${index}`)}
              <li class:fx-on={selectedIds.includes(placed.cue.id)}>
                <button
                  type="button"
                  class="fx-cue-time"
                  on:click={(e) => {
                    onSelect(
                      placed.cue.id,
                      e.ctrlKey || e.metaKey || e.shiftKey,
                    );
                    onSeek(placed.start + 0.001);
                  }}>{fmt(placed.start)}</button
                >
                <input
                  type="text"
                  lang="km"
                  value={placed.cue.text}
                  on:focus={() => onSelect(placed.cue.id, false)}
                  on:change={(e) =>
                    onChange(
                      updateCue(edit, placed.cue.id, { text: text(e) }),
                      "Edit caption",
                    )}
                />
              </li>
            {/each}
          </ul>
        </section>
        <section class="fx-card">
          <header>
            <strong><Clapperboard size={14} /> Motion cards</strong>
          </header>
          <p class="fx-hint">
            Full-screen cards between your shots, added after the clip at the
            playhead.
          </p>
          <div class="fx-tiles">
            {#each CARD_PRESETS as preset (preset.label)}
              <button
                type="button"
                class="fx-tile"
                title={`Add a ${preset.label.toLowerCase()} card`}
                on:click={() => newCard(preset.card)}
              >
                <span
                  class="fx-tile__art fx-tile__art--card"
                  class:is-paper={preset.card.theme === "paper"}
                  >{preset.card.big ?? preset.card.title ?? preset.label}</span
                >
                <span class="fx-tile__name">{preset.label}</span>
              </button>
            {/each}
          </div>
        </section>
      {:else if tab === "audio"}
        <section class="fx-card">
          <header><strong><Music size={14} /> Music</strong></header>
          {#if edit.music}
            <p class="fx-now">♪ {edit.music.title}</p>
            <label
              >Volume<input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={edit.music.volume}
                on:change={(e) =>
                  onChange(
                    { ...edit, music: { ...edit.music!, volume: num(e) } },
                    "Music volume",
                  )}
              /></label
            >
            <label class="fx-check"
              ><input
                type="checkbox"
                checked={edit.music.duck}
                on:change={(e) =>
                  onChange(
                    {
                      ...edit,
                      music: {
                        ...edit.music!,
                        duck: (e.currentTarget as HTMLInputElement).checked,
                      },
                    },
                    "Music ducking",
                  )}
              /> Lower the music under speech</label
            >
            <button
              type="button"
              class="fx-danger"
              on:click={() =>
                onChange({ ...edit, music: null }, "Remove music")}
              ><Trash2 size={12} /> Remove music</button
            >
          {/if}
          <ul class="fx-list">
            {#each songs as song (song.id)}
              <li>
                <button
                  type="button"
                  class:fx-on={edit.music?.trackId === song.id}
                  on:click={() =>
                    onChange(
                      {
                        ...edit,
                        music: {
                          trackId: song.id,
                          title: song.title,
                          volume: edit.music?.volume ?? 0.25,
                          duck: edit.music?.duck ?? true,
                        },
                      },
                      "Change music",
                    )}
                  ><span>{song.title}</span><small
                    >{(song.moodTags ?? []).slice(0, 2).join(", ")} · {Math.round(
                      song.durationMs / 1000,
                    )}s</small
                  ></button
                >
              </li>
            {:else}
              <li class="fx-hint">
                {songsLoaded ? "No songs in the library." : "Loading…"}
              </li>
            {/each}
          </ul>
        </section>
        <section class="fx-card">
          <header><strong>Sound effects</strong></header>
          <label class="fx-check"
            ><input
              type="checkbox"
              checked={edit.sfx !== false}
              on:change={(e) =>
                onChange(
                  {
                    ...edit,
                    sfx: (e.currentTarget as HTMLInputElement).checked,
                  },
                  "Sound effects",
                )}
            /> Play sound effects</label
          >
          <p class="fx-hint">
            A whoosh only on the transitions marked for one, and a pop as a
            full-screen card lands. Mark a transition by selecting its clip.
          </p>
        </section>
        <section class="fx-card">
          <header><strong>Clip sound</strong></header>
          <p class="fx-hint">
            Select a clip in the timeline to set its volume or a J/L-cut.
            "Remove silences" in the timeline cuts out pauses.
          </p>
          <button
            type="button"
            on:click={() =>
              onChange(
                {
                  ...edit,
                  segments: edit.segments.map((item) => ({
                    ...item,
                    volume: 0,
                  })),
                },
                "Mute all clips",
              )}>Mute every clip (music only)</button
          >
        </section>
      {:else}
        <div class="fx-set">
          <section class="fx-set__sec">
            <h4>Canvas</h4>
            <div
              class="fx-set__canvas"
              role="radiogroup"
              aria-label="Canvas size"
            >
              {#each FOOTAGE_FORMATS as option (option)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={edit.format === option}
                  class:fx-on={edit.format === option}
                  title={`${option} · ${FORMAT_NOTE[option].hint}`}
                  on:click={() =>
                    edit.format !== option &&
                    onChange(setFormat(edit, option), `Canvas ${option}`)}
                >
                  <span
                    class="fx-set__frame fx-set__frame--{FORMAT_NOTE[option]
                      .shape}"
                  ></span>
                  <strong>{option}</strong>
                  <small>{FORMAT_NOTE[option].hint}</small>
                </button>
              {/each}
            </div>
          </section>

          <section class="fx-set__sec">
            <div class="fx-set__row">
              <h4>Frame rate</h4>
              <small>{edit.fps} fps · used by the export</small>
            </div>
            <div class="fx-set__seg" role="radiogroup" aria-label="Frame rate">
              {#each FRAME_RATES as rate (rate.fps)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={edit.fps === rate.fps}
                  class:fx-on={edit.fps === rate.fps}
                  title={rate.hint}
                  on:click={() =>
                    edit.fps !== rate.fps &&
                    onChange({ ...edit, fps: rate.fps }, `${rate.fps} fps`)}
                  >{rate.fps}</button
                >
              {/each}
            </div>
            <p class="fx-set__note">
              30 suits most social video. 24 looks like film. 60 is smoothest
              for fast motion.
            </p>
          </section>

          <section class="fx-set__sec">
            <div class="fx-set__row">
              <h4>Preview quality</h4>
              <small>editor only</small>
            </div>
            <div
              class="fx-set__seg fx-set__seg--two"
              role="radiogroup"
              aria-label="Preview quality"
            >
              <button
                type="button"
                role="radio"
                aria-checked={previewQuality === "full"}
                class:fx-on={previewQuality === "full"}
                title="Every effect, as it will export"
                on:click={() => setPreviewQuality("full")}>Full</button
              >
              <button
                type="button"
                role="radio"
                aria-checked={previewQuality === "smooth"}
                class:fx-on={previewQuality === "smooth"}
                title="Skips blurs while you edit, for smoother playback"
                on:click={() => setPreviewQuality("smooth")}>Smooth</button
              >
            </div>
            <p class="fx-set__note">
              Smooth skips blurs while you edit, for slower computers. The
              export always has every effect.
            </p>
          </section>

          <section class="fx-set__sec">
            <h4>Brand colours</h4>
            <label class="fx-set__colour">
              <span class="fx-set__chip" style:background={edit.theme.accent}
                ><input
                  type="color"
                  value={edit.theme.accent}
                  aria-label="Accent colour"
                  on:change={(e) =>
                    onChange(
                      { ...edit, theme: { ...edit.theme, accent: text(e) } },
                      "Accent colour",
                    )}
                /></span
              >
              <span class="fx-set__colour-text"
                ><strong>Accent</strong><small>Headlines, badges, buttons</small
                ></span
              >
              <code>{edit.theme.accent.toUpperCase()}</code>
            </label>
            <label class="fx-set__colour">
              <span class="fx-set__chip" style:background={edit.theme.ink}
                ><input
                  type="color"
                  value={edit.theme.ink}
                  aria-label="Text on accent colour"
                  on:change={(e) =>
                    onChange(
                      { ...edit, theme: { ...edit.theme, ink: text(e) } },
                      "Text colour",
                    )}
                /></span
              >
              <span class="fx-set__colour-text"
                ><strong>Text on accent</strong><small
                  >Words on badges and buttons</small
                ></span
              >
              <code>{edit.theme.ink.toUpperCase()}</code>
            </label>
          </section>
        </div>
      {/if}
    </div>
  </div>
</aside>
