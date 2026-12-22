<script lang="ts" context="module">
  import type { FootageSegment } from "./edit";
  /** Copied clips, kept across projects for the session, as in any editor. */
  let clipboard: FootageSegment[] = [];
</script>

<script lang="ts">
  import { afterUpdate, onMount, tick } from "svelte";
  import {
    ArrowLeftToLine,
    ArrowRightToLine,
    Bookmark,
    Captions,
    CopyPlus,
    Keyboard,
    Maximize2,
    Eraser,
    Film,
    Layers,
    Plus,
    Music,
    Redo2,
    Scissors,
    Trash2,
    Type,
    Undo2,
    VolumeX,
    ZoomIn,
    ZoomOut,
  } from "lucide-svelte";
  import { clipStatuses } from "./clips";
  import FootageContextMenu, {
    type MenuEntry,
  } from "./FootageContextMenu.svelte";
  import FootageShortcuts from "./FootageShortcuts.svelte";
  import { footageFileUrl } from "./api";
  import {
    clipOf,
    cutawayFrame,
    cutawayMaxLength,
    editDuration,
    trimCutawayStart,
    moveSegment,
    placeCues,
    placeCutaways,
    placeSegments,
    moveCutaway,
    removeCutaway,
    removeFillers,
    removeSegment,
    removeSilences,
    updateCutaway,
    removeTitle,
    splitAt,
    trimSegment,
    trimToPlayhead,
    duplicateSegments,
    insertSegmentsAt,
    toggleSegmentsMuted,
    toggleMarker,
    MARKER_REACH,
    addCutaway,
    addTitle,
    appendClip,
    overlayTime,
    OVERLAY_LAYERS,
    overlayLayerCount,
    setCutawayLayer,
    updateTitle,
    withTranscriptCaptions,
    MIN_SEGMENT,
    FOOTAGE_TRANSITIONS,
    keyTimes,
    moveKeyframes,
    updateSegment,
    type FootageEdit,
    type FootageTransition,
  } from "./edit";

  /** The edit on screen. */
  export let edit: FootageEdit;
  /** The playhead, in seconds. */
  export let time = 0;
  /** What is selected: segment, title and caption ids. */
  export let selectedIds: string[] = [];
  export let canUndo = false;
  export let canRedo = false;
  export let onChange: (next: FootageEdit, label: string) => void;
  export let onSeek: (time: number) => void;
  /** `additive` (Ctrl, Cmd or Shift held) adds to the selection or takes it out of it. */
  export let onSelect: (id: string, additive: boolean) => void;
  export let onUndo: () => void;
  export let onRedo: () => void;
  /** Space plays and pauses from anywhere in the editor. */
  export let onTogglePlay: () => void = () => undefined;
  /** Replaces the whole selection (Ctrl+A). */
  export let onSelectMany: (ids: string[]) => void = () => undefined;
  /** Markers are kept per project, in this browser. */
  export let projectId = "";
  /** Says what a command did when nothing on screen shows it (a copy). */
  export let onNotice: (message: string) => void = () => undefined;

  let scroller: HTMLDivElement;
  let width = 800;
  let zoom = 1;
  const LABEL = 92;

  $: total = Math.max(0.5, editDuration(edit));
  $: fitPps = Math.max(18, (width - LABEL - 24) / total);
  $: pps = fitPps * zoom;
  $: placed = placeSegments(edit);
  $: cues = placeCues(edit);
  $: cutaways = placeCutaways(edit);
  $: layerCount = overlayLayerCount(edit);
  $: draggingOverlay = drag?.kind === "cut-move";
  /** Overlay tracks drawn, top first; while one is dragged, an empty one above to make a new track. */
  $: tracks = Array.from(
    {
      length: draggingOverlay
        ? Math.min(OVERLAY_LAYERS, layerCount + 1)
        : layerCount,
    },
    (_, index) =>
      (draggingOverlay
        ? Math.min(OVERLAY_LAYERS, layerCount + 1)
        : layerCount) -
      1 -
      index,
  );
  /** The track an overlay shows on: where a drag would drop it, or its own. */
  function trackOf(id: string, current: Drag | null): number {
    const own = edit.cutaways?.find((item) => item.id === id)?.layer ?? 0;
    if (!current || current.kind !== "cut-move" || current.id !== id)
      return own;
    const shift = Math.round(-current.dy / Math.max(12, current.rowHeight));
    return Math.max(0, Math.min(OVERLAY_LAYERS - 1, layerCount, own + shift));
  }
  $: selectedCutaways = (edit.cutaways ?? []).filter((cut) =>
    selectedIds.includes(cut.id),
  );
  $: ticks = tickValues(total, pps);
  $: selectedSegments = edit.segments.filter((s) => selectedIds.includes(s.id));
  $: selectedTitles = edit.titles.filter((t) => selectedIds.includes(t.id));

  function tickValues(duration: number, pixelsPerSecond: number): number[] {
    const step =
      [0.5, 1, 2, 5, 10, 15, 30, 60].find(
        (candidate) => candidate * pixelsPerSecond >= 56,
      ) ?? 60;
    return Array.from(
      { length: Math.floor(duration / step) + 1 },
      (_, index) => Math.round(index * step * 100) / 100,
    );
  }

  const format = (seconds: number) => {
    const whole = Math.max(0, seconds);
    const minutes = Math.floor(whole / 60);
    const rest = whole - minutes * 60;
    return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
  };

  // Captions from what the clips say: free, no AI and no credits.
  $: spoken = Object.fromEntries(
    edit.clips.map((clip) => [
      clip.assetId,
      $clipStatuses[clip.assetId]?.transcript,
    ]),
  );
  $: canCaption =
    edit.segments.length > 0 &&
    Object.values(spoken).some((words) => (words?.words.length ?? 0) > 0);
  $: transcribing =
    edit.segments.length > 0 &&
    !canCaption &&
    edit.clips.some((clip) => $clipStatuses[clip.assetId]?.status !== "ready");

  function autoCaption(): void {
    const next = withTranscriptCaptions(edit, spoken);
    if (next !== edit) onChange(next, "Add captions");
  }

  // Filmstrips, one per clip, from the backend's strip.jpg.
  let strips: Record<string, string> = {};
  $: for (const clip of edit.clips) {
    if (strips[clip.assetId] !== undefined) continue;
    if ($clipStatuses[clip.assetId]?.status !== "ready") continue;
    strips[clip.assetId] = "";
    void footageFileUrl(clip.assetId, "strip.jpg")
      .then((url) => (strips = { ...strips, [clip.assetId]: url }))
      .catch(() => undefined);
  }

  // ---- dragging -----------------------------------------------------------------------

  type Drag =
    | { kind: "move"; id: string; x0: number; dx: number }
    | { kind: "trim-in" | "trim-out"; id: string; x0: number; dx: number }
    | {
        kind: "title-move" | "title-length";
        id: string;
        x0: number;
        dx: number;
      }
    | {
        kind: "cut-start" | "cut-length";
        id: string;
        x0: number;
        dx: number;
      }
    | {
        /** Dragged up or down, an overlay changes track. */
        kind: "cut-move";
        id: string;
        x0: number;
        dx: number;
        y0: number;
        dy: number;
        rowHeight: number;
      }
    | { kind: "seek"; x0: number; dx: number; lane: boolean };
  let drag: Drag | null = null;

  /**
   * Where the "Edit with AI" bubble floats: just above the first selected item,
   * kept inside the timeline's visible width. Fixed to the window, so the rows
   * above never clip it.
   */
  let askAt: { left: number; top: number } | null = null;
  function placeAsk(): void {
    if (!scroller || selectedIds.length === 0 || drag || keyDrag) {
      if (askAt) askAt = null;
      return;
    }
    const target = scroller.querySelector<HTMLElement>(".fx-selected");
    if (!target) {
      if (askAt) askAt = null;
      return;
    }
    const item = target.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    if (item.right < view.left + LABEL || item.left > view.right) {
      if (askAt) askAt = null;
      return;
    }
    const left = Math.round(
      Math.max(view.left + LABEL + 4, Math.min(view.right - 40, item.left)),
    );
    const top = Math.round(item.top - 6);
    if (!askAt || askAt.left !== left || askAt.top !== top)
      askAt = { left, top };
  }
  afterUpdate(placeAsk);

  /** A keyframe diamond being slid along its clip; a short press just seeks to it. */
  let keyDrag: {
    id: string;
    from: number;
    x0: number;
    dx: number;
    start: number;
    clipIn: number;
  } | null = null;
  function keyGrab(
    event: PointerEvent,
    id: string,
    from: number,
    start: number,
    clipIn: number,
  ): void {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    keyDrag = { id, from, x0: event.clientX, dx: 0, start, clipIn };
  }
  function keyMove(event: PointerEvent): void {
    if (!keyDrag) return;
    keyDrag = { ...keyDrag, dx: event.clientX - keyDrag.x0 };
  }
  function keyDrop(): void {
    const done = keyDrag;
    keyDrag = null;
    if (!done) return;
    if (Math.abs(done.dx) < 3) {
      onSeek(done.start + done.from - done.clipIn + 0.0005);
      return;
    }
    const next = moveKeyframes(
      edit,
      done.id,
      done.from,
      done.from + done.dx / pps,
    );
    if (next === edit) return;
    // Seek first: the preview rebuilds on the change and keeps the playhead it finds.
    const moved = next.segments.find((item) => item.id === done.id);
    const aim = done.from + done.dx / pps;
    const landed = moved
      ? keyTimes(moved).reduce(
          (best, t) => (Math.abs(t - aim) < Math.abs(best - aim) ? t : best),
          done.from,
        )
      : done.from;
    onSeek(done.start + landed - done.clipIn + 0.0005);
    onChange(next, "Move keyframe");
  }

  function timeFromPointer(event: MouseEvent): number {
    const rect = scroller.getBoundingClientRect();
    const x = event.clientX - rect.left + scroller.scrollLeft - LABEL;
    return Math.max(0, Math.min(total, x / pps));
  }

  function startSeek(event: PointerEvent): void {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    // The ruler only moves the playhead; a plain click on an empty track also deselects (see end()).
    const lane = !(event.currentTarget as HTMLElement).classList.contains(
      "fx-ruler",
    );
    drag = { kind: "seek", x0: event.clientX, dx: 0, lane };
    onSeek(timeFromPointer(event));
  }

  function start(
    event: PointerEvent,
    next: Exclude<Drag, { kind: "seek" }>,
  ): void {
    event.stopPropagation();
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = next;
  }

  // ---- snapping: edges pull to the playhead, cut points and each other -------------------

  /** How close, in pixels, an edge has to come before it snaps. */
  const SNAP_PX = 8;
  /** Where the dragged edge is snapped to, drawn as a guide line; null when free. */
  let snapLine: number | null = null;

  /** The times of the edges a drag moves, before the drag. */
  function movingEdges(current: Exclude<Drag, { kind: "seek" }>): number[] {
    const segment = placed.find((item) => item.segment.id === current.id);
    const title = edit.titles.find((item) => item.id === current.id);
    const cut = cutaways.find((item) => item.cutaway.id === current.id);
    switch (current.kind) {
      case "trim-in":
        return segment ? [segment.start] : [];
      case "trim-out":
        return segment ? [segment.end] : [];
      case "title-move":
        return title ? [title.start, title.start + title.duration] : [];
      case "title-length":
        return title ? [title.start + title.duration] : [];
      case "cut-move":
        return cut ? [cut.start, cut.end] : [];
      case "cut-start":
        return cut ? [cut.start] : [];
      case "cut-length":
        return cut ? [cut.end] : [];
      default:
        return [];
    }
  }

  /** Everything an edge may snap to, apart from the item being dragged. */
  function snapTargets(id: string): number[] {
    const targets = [0, total, time];
    for (const item of placed)
      if (item.segment.id !== id) targets.push(item.start, item.end);
    for (const title of edit.titles)
      if (title.id !== id)
        targets.push(title.start, title.start + title.duration);
    for (const item of cutaways)
      if (item.cutaway.id !== id) targets.push(item.start, item.end);
    return targets;
  }

  function snapped(
    current: Exclude<Drag, { kind: "seek" }>,
    dx: number,
    free: boolean,
  ): number {
    snapLine = null;
    if (free) return dx;
    const edges = movingEdges(current);
    if (edges.length === 0) return dx;
    const targets = snapTargets(current.id);
    let best: { dx: number; at: number; distance: number } | null = null;
    for (const edge of edges) {
      const at = edge + dx / pps;
      for (const target of targets) {
        const distance = Math.abs(target - at) * pps;
        if (distance <= SNAP_PX && (!best || distance < best.distance))
          best = { dx: (target - edge) * pps, at: target, distance };
      }
    }
    if (!best) return dx;
    snapLine = best.at;
    return best.dx;
  }

  function move(event: PointerEvent): void {
    if (!drag) return;
    if (drag.kind === "seek") {
      drag = { ...drag, dx: event.clientX - drag.x0 };
      onSeek(timeFromPointer(event));
      return;
    }
    // Alt drags freely, without snapping.
    drag = {
      ...drag,
      dx: snapped(drag, event.clientX - drag.x0, event.altKey),
      ...(drag.kind === "cut-move" ? { dy: event.clientY - drag.y0 } : {}),
    };
  }

  // ---- zoom: Ctrl/⌘ + scroll around the pointer, and to fit ------------------------------

  const ZOOM_MIN = 0.5;
  const ZOOM_MAX = 24;

  async function zoomTo(next: number, anchorX?: number): Promise<void> {
    if (!scroller) return;
    const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
    if (clamped === zoom) return;
    const rect = scroller.getBoundingClientRect();
    const x = anchorX ?? LABEL + time * pps - scroller.scrollLeft + rect.left;
    const at = (x - rect.left + scroller.scrollLeft - LABEL) / pps;
    zoom = clamped;
    await tick();
    scroller.scrollLeft = Math.max(0, LABEL + at * pps - (x - rect.left));
  }

  function wheel(event: WheelEvent): void {
    if (!(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    void zoomTo(zoom * Math.exp(-event.deltaY * 0.0018), event.clientX);
  }

  // The playhead stays in view as it plays or is moved off screen.
  $: if (scroller && !drag) followPlayhead(time, pps);
  function followPlayhead(at: number, scale: number): void {
    const x = LABEL + at * scale;
    const left = scroller.scrollLeft + LABEL;
    const right = scroller.scrollLeft + scroller.clientWidth - 24;
    if (x < left || x > right)
      scroller.scrollLeft = Math.max(0, x - LABEL - 40);
  }

  function end(event: PointerEvent): void {
    const finished = drag;
    drag = null;
    snapLine = null;
    if (!finished) return;
    if (finished.kind === "seek") {
      // A deliberate click on empty track deselects; dragging the playhead never does.
      const additive = event.ctrlKey || event.metaKey || event.shiftKey;
      if (
        finished.lane &&
        Math.abs(finished.dx) < 4 &&
        !additive &&
        selectedIds.length > 0
      )
        onSelect("", false);
      return;
    }
    const seconds = finished.dx / pps;
    const newLayer =
      finished.kind === "cut-move" ? trackOf(finished.id, finished) : null;
    const oldLayer =
      edit.cutaways?.find((item) => item.id === finished.id)?.layer ?? 0;
    if (
      newLayer !== null &&
      newLayer !== oldLayer &&
      Math.abs(finished.dx) < 4
    ) {
      onChange(
        setCutawayLayer(edit, finished.id, newLayer),
        `Overlay to track ${newLayer + 1}`,
      );
      onSelect(finished.id, false);
      return;
    }
    if (Math.abs(finished.dx) < 4) {
      // A click: select it and go to it.
      const additive = event.ctrlKey || event.metaKey || event.shiftKey;
      onSelect(finished.id, additive);
      if (additive) return;
      const segment = placed.find((item) => item.segment.id === finished.id);
      const title = edit.titles.find((item) => item.id === finished.id);
      const cutaway = cutaways.find((item) => item.cutaway.id === finished.id);
      if (segment) onSeek(segment.start + 0.001);
      else if (title) onSeek(title.start + 0.001);
      else if (cutaway) onSeek(cutaway.start + 0.001);
      return;
    }
    switch (finished.kind) {
      case "move": {
        const from = placed.find((item) => item.segment.id === finished.id);
        if (!from) return;
        const centre = (from.start + from.end) / 2 + seconds;
        const others = placed.filter((item) => item.segment.id !== finished.id);
        const index = others.filter(
          (item) => (item.start + item.end) / 2 < centre,
        ).length;
        onChange(moveSegment(edit, finished.id, index), "Move clip");
        break;
      }
      case "trim-in": {
        const segment = edit.segments.find((s) => s.id === finished.id);
        if (segment)
          onChange(
            trimSegment(edit, segment.id, { in: segment.in + seconds }),
            "Trim start",
          );
        break;
      }
      case "trim-out": {
        const segment = edit.segments.find((s) => s.id === finished.id);
        if (segment)
          onChange(
            trimSegment(edit, segment.id, { out: segment.out + seconds }),
            "Trim end",
          );
        break;
      }
      case "title-move": {
        const title = edit.titles.find((t) => t.id === finished.id);
        if (title)
          onChange(
            updateTitle(edit, title.id, {
              start:
                Math.round(
                  Math.max(0, Math.min(total - 0.3, title.start + seconds)) *
                    100,
                ) / 100,
            }),
            "Move title",
          );
        break;
      }
      case "cut-move": {
        const cutaway = cutaways.find(
          (item) => item.cutaway.id === finished.id,
        );
        if (cutaway) {
          let next = moveCutaway(
            edit,
            finished.id,
            Math.max(0, cutaway.start + seconds),
          );
          if (newLayer !== null)
            next = setCutawayLayer(next, finished.id, newLayer);
          if (next !== edit) onChange(next, "Move overlay");
        }
        break;
      }
      case "cut-start": {
        const cutaway = cutaways.find(
          (item) => item.cutaway.id === finished.id,
        );
        if (cutaway) {
          const next = trimCutawayStart(
            edit,
            finished.id,
            Math.max(0, cutaway.start + seconds),
          );
          if (next !== edit) onChange(next, "Overlay start");
        }
        break;
      }
      case "cut-length": {
        const cutaway = cutaways.find(
          (item) => item.cutaway.id === finished.id,
        );
        if (cutaway)
          onChange(
            updateCutaway(edit, finished.id, {
              // From what it shows now, so one cut short by a card grows from there.
              duration:
                Math.round(
                  Math.max(
                    0.3,
                    Math.min(
                      cutawayMaxLength(edit, cutaway.cutaway),
                      cutaway.end - cutaway.start + seconds,
                    ),
                  ) * 100,
                ) / 100,
            }),
            "Overlay length",
          );
        break;
      }
      case "title-length": {
        const title = edit.titles.find((t) => t.id === finished.id);
        if (title)
          onChange(
            updateTitle(edit, title.id, {
              duration:
                Math.round(
                  Math.max(
                    0.4,
                    Math.min(total - title.start, title.duration + seconds),
                  ) * 100,
                ) / 100,
            }),
            "Title length",
          );
        break;
      }
    }
    void event;
  }

  /** A segment's box while it is dragged: moved, or with an edge pulled. */
  function segmentBox(item: (typeof placed)[number], current: Drag | null) {
    let left = item.start * pps;
    let boxWidth = (item.end - item.start) * pps;
    if (
      current &&
      current.kind !== "seek" &&
      "id" in current &&
      current.id === item.segment.id
    ) {
      const clip = clipOf(edit, item.segment.assetId);
      if (current.kind === "move") left += current.dx;
      if (current.kind === "trim-in") {
        const shift = Math.max(
          -item.segment.in * pps,
          Math.min(current.dx, boxWidth - MIN_SEGMENT * pps),
        );
        left += shift;
        boxWidth -= shift;
      }
      if (current.kind === "trim-out") {
        const room =
          ((clip?.duration ?? item.segment.out) - item.segment.out) * pps;
        boxWidth = Math.max(
          MIN_SEGMENT * pps,
          boxWidth + Math.min(current.dx, room),
        );
      }
    }
    return { left, width: boxWidth };
  }

  function cutawayBox(item: (typeof cutaways)[number], current: Drag | null) {
    let left = item.start * pps;
    let boxWidth = (item.end - item.start) * pps;
    if (current && "id" in current && current.id === item.cutaway.id) {
      if (current.kind === "cut-move") left = Math.max(0, left + current.dx);
      if (current.kind === "cut-start") {
        const shift = Math.max(
          -left,
          Math.min(current.dx, boxWidth - 0.3 * pps),
        );
        left += shift;
        boxWidth -= shift;
      }
      if (current.kind === "cut-length")
        boxWidth = Math.max(0.3 * pps, boxWidth + current.dx);
    }
    return { left, width: boxWidth };
  }

  /** What an overlay is called in the lane: its clip, "Picture", or its card's words. */
  function cutawayName(item: (typeof cutaways)[number]): string {
    const { cutaway } = item;
    if (cutaway.kind === "card")
      return `◆ ${cutaway.card?.title || cutaway.card?.big || "Card"}`;
    const frame = cutawayFrame(cutaway);
    const half = frame.top
      ? " · split"
      : frame.speaker
        ? " · speaker window"
        : frame.box
          ? " · window"
          : "";
    if (cutaway.kind === "image") return `▣ Picture${half}`;
    return `${clipOf(edit, cutaway.assetId)?.name ?? "B-roll"}${half}`;
  }

  function titleBox(
    title: FootageEdit["titles"][number],
    current: Drag | null,
  ) {
    let left = title.start * pps;
    let boxWidth = title.duration * pps;
    if (current && "id" in current && current.id === title.id) {
      if (current.kind === "title-move") left = Math.max(0, left + current.dx);
      if (current.kind === "title-length")
        boxWidth = Math.max(0.4 * pps, boxWidth + current.dx);
    }
    return { left, width: boxWidth };
  }

  /**
   * A filmstrip drawn as frames at the clip's own shape, side by side, each
   * showing the moment under it, so nothing is stretched (as in pro editors).
   * Reactive, so it repaints once the strip loads and as the zoom changes.
   */
  $: filmstrip = (
    assetId: string,
    from: number,
    width: number,
    height: number,
  ): Array<{ x: number; style: string }> => {
    const url = strips[assetId];
    const clip = clipOf(edit, assetId);
    const count = $clipStatuses[assetId]?.stripFrames ?? 0;
    if (!url || !clip || count < 1 || width <= 0) return [];
    const aspect =
      clip.width > 0 && clip.height > 0 ? clip.width / clip.height : 16 / 9;
    const tile = Math.max(12, height * aspect);
    const tiles: Array<{ x: number; style: string }> = [];
    for (let x = 0; x < width && tiles.length < 400; x += tile) {
      const at = from + (x + tile / 2) / pps;
      const frame = Math.min(
        count - 1,
        Math.max(0, Math.floor((at / Math.max(0.01, clip.duration)) * count)),
      );
      tiles.push({
        x,
        style: `width:${tile}px;background-image:url(${url});background-size:${count * tile}px 100%;background-position:${-frame * tile}px 0`,
      });
    }
    return tiles;
  };

  // ---- commands -------------------------------------------------------------------------

  function split(): void {
    const next = splitAt(edit, time);
    if (next !== edit) onChange(next, "Split");
  }

  function remove(): void {
    if (
      selectedSegments.length === 0 &&
      selectedTitles.length === 0 &&
      selectedCutaways.length === 0
    )
      return;
    let next = edit;
    for (const cut of selectedCutaways) next = removeCutaway(next, cut.id);
    for (const segment of selectedSegments)
      next = removeSegment(next, segment.id);
    for (const title of selectedTitles) next = removeTitle(next, title.id);
    const count =
      selectedSegments.length + selectedTitles.length + selectedCutaways.length;
    onChange(
      next,
      count > 1
        ? `Delete ${count} items`
        : selectedSegments.length
          ? "Delete clip"
          : selectedCutaways.length
            ? "Delete B-roll"
            : "Delete title",
    );
    onSelect("", false);
  }

  function cutFillers(): void {
    const transcripts = Object.fromEntries(
      edit.clips.map((clip) => [
        clip.assetId,
        $clipStatuses[clip.assetId]?.transcript?.words ?? [],
      ]),
    );
    const next = removeFillers(edit, transcripts);
    const saved = editDuration(edit) - editDuration(next);
    if (next !== edit) onChange(next, `Remove fillers (−${saved.toFixed(1)}s)`);
  }

  function cutSilences(): void {
    const silences = Object.fromEntries(
      edit.clips.map((clip) => [
        clip.assetId,
        $clipStatuses[clip.assetId]?.silences ?? [],
      ]),
    );
    const next = removeSilences(edit, silences);
    const saved = editDuration(edit) - editDuration(next);
    if (saved > 0.05) onChange(next, `Remove silences (−${saved.toFixed(1)}s)`);
  }

  /** Q and W: trim the clip under the playhead up to it. */
  function trimTo(side: "start" | "end"): void {
    const next = trimToPlayhead(edit, time, side);
    if (next === edit) return;
    onChange(
      next,
      side === "start" ? "Trim start to playhead" : "Trim end to playhead",
    );
    // The playhead stays on the same frame of picture: after Q it is now the clip's start.
    if (side === "start") {
      const at = placed.find((item) => time > item.start && time < item.end);
      if (at) onSeek(at.start + 0.001);
    }
  }

  /** The selected clips, or the one under the playhead when none is selected. */
  function targetSegments(): FootageSegment[] {
    if (selectedSegments.length > 0) return selectedSegments;
    const under = placed.find((item) => time >= item.start && time < item.end);
    return under ? [under.segment] : [];
  }

  function duplicate(): void {
    const ids = targetSegments().map((segment) => segment.id);
    const next = duplicateSegments(edit, ids);
    if (next !== edit)
      onChange(
        next,
        ids.length > 1 ? `Duplicate ${ids.length} clips` : "Duplicate clip",
      );
  }

  function copy(): boolean {
    const chosen = targetSegments();
    if (chosen.length === 0) return false;
    clipboard = chosen.map((segment) => structuredClone(segment));
    onNotice(
      chosen.length > 1 ? `Copied ${chosen.length} clips` : "Copied the clip",
    );
    return true;
  }

  function cutSelection(): void {
    if (selectedSegments.length === 0) return;
    copy();
    remove();
  }

  function paste(): void {
    if (clipboard.length === 0) return;
    const next = insertSegmentsAt(edit, clipboard, time);
    if (next !== edit)
      onChange(
        next,
        clipboard.length > 1 ? `Paste ${clipboard.length} clips` : "Paste clip",
      );
    else onNotice("Those clips are no longer in this video.");
  }

  function toggleMute(): void {
    const ids = targetSegments().map((segment) => segment.id);
    const next = toggleSegmentsMuted(edit, ids);
    if (next === edit) return;
    const muted =
      next.segments.find((segment) => segment.id === ids[0])?.volume === 0;
    onChange(next, muted ? "Mute clip" : "Unmute clip");
  }

  function selectAll(): void {
    onSelectMany(edit.segments.map((segment) => segment.id));
  }

  // ---- markers: the editor's own notes on the ruler -------------------------------------

  let markers: number[] = [];
  $: markerKey = `motify.markers.${projectId || "draft"}`;
  $: markers = readMarkers(markerKey);
  function readMarkers(key: string): number[] {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
      return Array.isArray(saved)
        ? saved.filter((value): value is number => typeof value === "number")
        : [];
    } catch {
      return [];
    }
  }
  function marker(at = time): void {
    markers = toggleMarker(markers, at);
    try {
      if (markers.length > 0)
        localStorage.setItem(markerKey, JSON.stringify(markers));
      else localStorage.removeItem(markerKey);
    } catch {
      // Private mode: markers last for the session.
    }
  }
  $: markerHere = markers.some((m) => Math.abs(m - time) <= MARKER_REACH);

  // ---- the timeline's height: drag its top edge -----------------------------------------

  const HEIGHT_KEY = "motify.timelineHeight";
  const HEIGHT_MIN = 180;
  let height: number | null = null;
  onMount(() => {
    const saved = Number(localStorage.getItem(HEIGHT_KEY));
    if (saved >= HEIGHT_MIN) height = saved;
  });
  let resizing: { y0: number; h0: number } | null = null;
  let section: HTMLElement;
  function startResize(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    resizing = {
      y0: event.clientY,
      h0: section.getBoundingClientRect().height,
    };
  }
  function moveResize(event: PointerEvent): void {
    if (!resizing) return;
    const max = Math.max(HEIGHT_MIN, window.innerHeight * 0.6);
    height = Math.round(
      Math.min(
        max,
        Math.max(HEIGHT_MIN, resizing.h0 + resizing.y0 - event.clientY),
      ),
    );
  }
  function endResize(): void {
    if (!resizing) return;
    resizing = null;
    if (height) localStorage.setItem(HEIGHT_KEY, String(height));
  }
  function resizeKey(event: KeyboardEvent): void {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    event.stopPropagation();
    const now = height ?? section.getBoundingClientRect().height;
    height = Math.max(HEIGHT_MIN, now + (event.key === "ArrowUp" ? 24 : -24));
    localStorage.setItem(HEIGHT_KEY, String(height));
  }

  // ---- right-click menu and the shortcuts sheet -----------------------------------------

  let menuAt: { x: number; y: number } | null = null;
  let menuItems: MenuEntry[] = [];
  let shortcutsOpen = false;

  function segmentMenu(event: MouseEvent, id: string): void {
    event.preventDefault();
    event.stopPropagation();
    if (!selectedIds.includes(id)) onSelect(id, false);
    const at = timeFromPointer(event);
    const count = selectedIds.includes(id)
      ? Math.max(1, selectedSegments.length)
      : 1;
    const many = count > 1 ? ` ${count} clips` : "";
    const segment = edit.segments.find((item) => item.id === id);
    const muted = segment?.volume === 0;
    menuItems = [
      {
        label: "Split here",
        keys: "S",
        run: () => {
          onSeek(at);
          const next = splitAt(edit, at);
          if (next !== edit) onChange(next, "Split");
        },
      },
      {
        label: "Trim start to here",
        keys: "Q",
        run: () => {
          const next = trimToPlayhead(edit, at, "start");
          if (next !== edit) onChange(next, "Trim start to playhead");
        },
      },
      {
        label: "Trim end to here",
        keys: "W",
        run: () => {
          const next = trimToPlayhead(edit, at, "end");
          if (next !== edit) onChange(next, "Trim end to playhead");
        },
      },
      "separator",
      { label: `Duplicate${many}`, keys: "Ctrl+D", run: duplicate },
      { label: `Copy${many}`, keys: "Ctrl+C", run: () => void copy() },
      { label: `Cut${many}`, keys: "Ctrl+X", run: cutSelection },
      {
        label: "Paste here",
        keys: "Ctrl+V",
        disabled: clipboard.length === 0,
        run: () => {
          onSeek(at);
          const next = insertSegmentsAt(edit, clipboard, at);
          if (next !== edit) onChange(next, "Paste clip");
        },
      },
      "separator",
      { label: muted ? "Unmute" : "Mute", keys: "Shift+M", run: toggleMute },
      { label: "Add text here", keys: "T", run: () => addText(at) },
      { label: "Add marker here", keys: "M", run: () => marker(at) },
      "separator",
      { label: `Delete${many}`, keys: "Del", danger: true, run: remove },
    ];
    menuAt = { x: event.clientX, y: event.clientY };
  }

  const TRANSITION_NAMES: Record<FootageTransition, string> = {
    cut: "Cut (none)",
    blur: "Blur",
    zoom: "Zoom",
    whip: "Whip",
    flash: "Flash",
    slide: "Slide",
    swipe: "Swipe",
  };

  /** The transition into a clip, picked at its cut. */
  function setTransition(id: string, kind: FootageTransition): void {
    const segment = edit.segments.find((item) => item.id === id);
    if (!segment || segment.transition === kind) return;
    onChange(
      updateSegment(edit, id, { transition: kind }),
      `Transition: ${TRANSITION_NAMES[kind]}`,
    );
  }

  function joinMenu(event: MouseEvent, id: string): void {
    event.preventDefault();
    event.stopPropagation();
    const segment = edit.segments.find((item) => item.id === id);
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    menuItems = FOOTAGE_TRANSITIONS.map((kind) => ({
      label: TRANSITION_NAMES[kind],
      checked: segment?.transition === kind,
      run: () => setTransition(id, kind),
    }));
    menuAt = { x: rect.left, y: rect.bottom + 4 };
  }

  const TRANSITION_TYPE = "application/x-motify-transition";
  let dropAt: string | null = null;
  function joinDragOver(event: DragEvent, id: string): void {
    if (!event.dataTransfer?.types.includes(TRANSITION_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    dropAt = id;
  }
  function joinDrop(event: DragEvent, id: string): void {
    const kind = event.dataTransfer?.getData(
      TRANSITION_TYPE,
    ) as FootageTransition;
    dropAt = null;
    if (!FOOTAGE_TRANSITIONS.includes(kind)) return;
    event.preventDefault();
    setTransition(id, kind);
    onSelect(id, false);
  }

  // ---- clips dragged in from the bin --------------------------------------------------------

  const CLIP_TYPE = "application/x-motify-clip";
  /** Where a dragged clip would land: the video track's cut, or an overlay track's time. */
  let clipDrop: { track: "video" | number; at: number } | null = null;

  /** The cut nearest the pointer, where a clip dropped on the video track goes in. */
  function insertionAt(at: number): { index: number; time: number } {
    let index = 0;
    for (const item of placed)
      if ((item.start + item.end) / 2 < at) index = item.index + 1;
    const time = index === 0 ? 0 : (placed[index - 1]?.end ?? total);
    return { index, time };
  }

  function clipDragOver(event: DragEvent, track: "video" | number): void {
    if (!event.dataTransfer?.types.includes(CLIP_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    const at = timeFromPointer(event);
    clipDrop = { track, at: track === "video" ? insertionAt(at).time : at };
  }

  function clipDropped(event: DragEvent, track: "video" | number): void {
    const assetId = event.dataTransfer?.getData(CLIP_TYPE);
    clipDrop = null;
    if (!assetId) return;
    event.preventDefault();
    const at = timeFromPointer(event);
    if (track === "video") {
      const { index, time } = insertionAt(at);
      const next = appendClip(edit, assetId, index - 1);
      if (next === edit) return;
      onChange(next, "Add clip");
      onSeek(time + 0.001);
      return;
    }
    const clip = clipOf(edit, assetId);
    const when = overlayTime(edit, at);
    if (!clip || when === null) {
      onNotice(
        "Overlays sit over a video clip: drop it where the video plays.",
      );
      return;
    }
    let next = addCutaway(edit, when, assetId, 0, Math.min(3, clip.duration));
    if (next === edit) {
      onNotice(
        "That's the clip already playing there: pick another one for the overlay.",
      );
      return;
    }
    const added = next.cutaways![next.cutaways!.length - 1]!;
    next = setCutawayLayer(next, added.id, track);
    onChange(next, "Add overlay");
    onSelect(added.id, false);
    onSeek(when + 0.001);
  }

  function laneMenu(event: MouseEvent): void {
    event.preventDefault();
    const at = timeFromPointer(event);
    menuItems = [
      {
        label: "Paste here",
        keys: "Ctrl+V",
        disabled: clipboard.length === 0,
        run: () => {
          onSeek(at);
          const next = insertSegmentsAt(edit, clipboard, at);
          if (next !== edit) onChange(next, "Paste clip");
        },
      },
      {
        label: "Split here",
        keys: "S",
        disabled: edit.segments.length === 0,
        run: () => {
          onSeek(at);
          const next = splitAt(edit, at);
          if (next !== edit) onChange(next, "Split");
        },
      },
      { label: "Add marker here", keys: "M", run: () => marker(at) },
      "separator",
      {
        label: "Select all clips",
        keys: "Ctrl+A",
        disabled: edit.segments.length === 0,
        run: selectAll,
      },
      {
        label: "Keyboard shortcuts",
        keys: "?",
        run: () => (shortcutsOpen = true),
      },
    ];
    menuAt = { x: event.clientX, y: event.clientY };
  }

  /** Frame-sized step for the arrow keys: one frame, or a second with Shift. */
  const FRAME = 1 / 30;

  // The editor's shortcuts work wherever focus is, except while typing or in a dialog.
  /** Adds a headline at `at` (the playhead by default) and selects it, so its text is ready to edit. */
  function addText(at = time): void {
    if (edit.segments.length === 0) {
      onNotice("Add a clip to the timeline first, then put text over it.");
      return;
    }
    const next = addTitle(edit, at, "headline");
    const added = next.titles[next.titles.length - 1]!;
    // A moment in, past its entrance, so the new words show in the preview.
    onSeek(added.start + Math.min(0.6, added.duration / 2));
    onChange(next, "Add text");
    onSelect(added.id, false);
  }

  function keydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
    const key = event.key.toLowerCase();
    const mod = event.ctrlKey || event.metaKey;
    const total = editDuration(edit);
    if (key === " " && !event.ctrlKey && !event.metaKey) {
      // A focused button would also "click" on Space; the shortcut wins.
      event.preventDefault();
      onTogglePlay();
    } else if (
      (key === "arrowleft" || key === "arrowright") &&
      !event.ctrlKey &&
      !event.metaKey &&
      !target?.closest?.(".me-stage")
    ) {
      event.preventDefault();
      const step =
        (event.shiftKey ? 1 : FRAME) * (key === "arrowleft" ? -1 : 1);
      onSeek(Math.min(total, Math.max(0, time + step)));
    } else if (
      (key === "arrowup" || key === "arrowdown") &&
      !event.ctrlKey &&
      !event.metaKey &&
      !target?.closest?.(".me-stage")
    ) {
      // Jump between cuts and markers, as in pro editors.
      event.preventDefault();
      const cuts = [...placed.map((item) => item.start), ...markers].sort(
        (a, b) => a - b,
      );
      if (key === "arrowup") {
        const earlier = cuts.filter((cut) => cut < time - 0.05);
        onSeek(earlier.length > 0 ? earlier[earlier.length - 1]! : 0);
      } else {
        const later = cuts.find((cut) => cut > time + 0.05);
        onSeek(later ?? Math.max(0, total - 0.01));
      }
    } else if (
      (key === "=" || key === "+") &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      event.preventDefault();
      void zoomTo(zoom * 1.5);
    } else if (key === "-" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      void zoomTo(zoom / 1.5);
    } else if (key === "0" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      zoom = 1;
    } else if (key === "home") {
      event.preventDefault();
      onSeek(0);
    } else if (key === "end") {
      event.preventDefault();
      onSeek(total);
    } else if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault();
      if (event.shiftKey) onRedo();
      else onUndo();
    } else if ((event.ctrlKey || event.metaKey) && key === "y") {
      event.preventDefault();
      onRedo();
    } else if (key === "s" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      split();
    } else if (key === "delete" || key === "backspace") {
      event.preventDefault();
      remove();
    } else if (
      mod &&
      (key === "d" || key === "c" || key === "x" || key === "v" || key === "a")
    ) {
      // Ctrl+C with text selected on the page copies the text, not clips.
      if (key === "c" && String(window.getSelection() ?? "").length > 0) return;
      event.preventDefault();
      if (key === "d") duplicate();
      else if (key === "c") copy();
      else if (key === "x") cutSelection();
      else if (key === "v") paste();
      else selectAll();
    } else if (mod) {
      return;
    } else if (key === "q") {
      event.preventDefault();
      trimTo("start");
    } else if (key === "w") {
      event.preventDefault();
      trimTo("end");
    } else if (key === "m") {
      event.preventDefault();
      if (event.shiftKey) toggleMute();
      else marker();
    } else if (key === "t" && !mod) {
      event.preventDefault();
      addText();
    } else if (key === "k") {
      event.preventDefault();
      onTogglePlay();
    } else if (key === "j" || key === "l") {
      event.preventDefault();
      onSeek(Math.min(total, Math.max(0, time + (key === "j" ? -1 : 1))));
    } else if (key === "," || key === ".") {
      event.preventDefault();
      onSeek(
        Math.min(total, Math.max(0, time + (key === "," ? -FRAME : FRAME))),
      );
    } else if (
      event.key === "?" ||
      (event.code === "Slash" && event.shiftKey)
    ) {
      event.preventDefault();
      shortcutsOpen = true;
    } else if (key === "escape" && selectedIds.length > 0) {
      onSelect("", false);
    }
  }
</script>

<svelte:window on:keydown={keydown} on:resize={placeAsk} />

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<section
  class="fx-timeline"
  class:fx-timeline--resizing={resizing}
  aria-label="Footage timeline"
  tabindex="0"
  bind:this={section}
  bind:clientWidth={width}
  style:height={height ? `${height}px` : null}
>
  <div
    class="fx-timeline__resize"
    role="separator"
    aria-orientation="horizontal"
    aria-label="Resize the timeline"
    aria-valuenow={height ?? undefined}
    tabindex="0"
    title="Drag to resize the timeline"
    on:pointerdown={startResize}
    on:pointermove={moveResize}
    on:pointerup={endResize}
    on:pointercancel={endResize}
    on:dblclick={() => {
      height = null;
      localStorage.removeItem(HEIGHT_KEY);
    }}
    on:keydown={resizeKey}
  ></div>
  <div class="fx-timeline__bar">
    <div class="fx-timeline__tools">
      <button
        type="button"
        class="fx-tool"
        on:click={onUndo}
        disabled={!canUndo}
        title="Undo (Ctrl+Z)"
        aria-label="Undo"><Undo2 size={15} /></button
      >
      <button
        type="button"
        class="fx-tool"
        on:click={onRedo}
        disabled={!canRedo}
        title="Redo (Ctrl+Shift+Z)"
        aria-label="Redo"><Redo2 size={15} /></button
      >
      <span class="fx-sep"></span>
      <button
        type="button"
        class="fx-tool fx-tool--label"
        on:click={split}
        title="Split at the playhead (S)"
        ><Scissors size={15} /><span>Split</span></button
      >
      <button
        type="button"
        class="fx-tool fx-tool--label"
        on:click={() => addText()}
        title="Add text at the playhead (T)"
        ><Type size={15} /><span>Text</span></button
      >
      <button
        type="button"
        class="fx-tool"
        on:click={() => trimTo("start")}
        disabled={edit.segments.length === 0}
        title="Trim the clip's start to the playhead (Q)"
        aria-label="Trim start to playhead"
        ><ArrowLeftToLine size={15} /></button
      >
      <button
        type="button"
        class="fx-tool"
        on:click={() => trimTo("end")}
        disabled={edit.segments.length === 0}
        title="Trim the clip's end to the playhead (W)"
        aria-label="Trim end to playhead"><ArrowRightToLine size={15} /></button
      >
      <button
        type="button"
        class="fx-tool"
        on:click={duplicate}
        disabled={edit.segments.length === 0}
        title="Duplicate the clip (Ctrl+D)"
        aria-label="Duplicate clip"><CopyPlus size={15} /></button
      >
      <button
        type="button"
        class="fx-tool fx-tool--label"
        on:click={remove}
        disabled={selectedSegments.length === 0 &&
          selectedTitles.length === 0 &&
          selectedCutaways.length === 0}
        title="Delete what is selected (Del)"
        ><Trash2 size={15} /><span>Delete</span></button
      >
      <span class="fx-sep"></span>
      <button
        type="button"
        class="fx-tool fx-tool--label"
        on:click={cutSilences}
        title="Cut every pause longer than 0.7 s"
        ><VolumeX size={15} /><span>Remove silences</span></button
      >
      <button
        type="button"
        class="fx-tool fx-tool--label"
        on:click={cutFillers}
        title="Cut “um”, “uh”, “អឺ” and other hesitation words"
        ><Eraser size={15} /><span>Remove fillers</span></button
      >
      {#if edit.captions.cues.length === 0}
        <button
          type="button"
          class="fx-tool fx-tool--label"
          on:click={autoCaption}
          disabled={!canCaption}
          title={canCaption
            ? "Caption every word from what's said. Free: no AI, no credits"
            : transcribing
              ? "Listening to your clips… captions are ready in a moment"
              : "Add a clip with speech to caption it"}
          ><Captions size={15} /><span>Captions</span>
          <span class="fx-lane-action__tag">Free</span></button
        >
      {/if}
    </div>
    <div class="fx-timeline__tools">
      <button
        type="button"
        class="fx-tool"
        class:fx-tool--on={markerHere}
        on:click={() => marker()}
        title={markerHere ? "Remove the marker (M)" : "Add a marker (M)"}
        aria-label={markerHere ? "Remove marker" : "Add marker"}
        aria-pressed={markerHere}><Bookmark size={15} /></button
      >
      <button
        type="button"
        class="fx-tool"
        on:click={() => (shortcutsOpen = true)}
        title="Keyboard shortcuts (?)"
        aria-label="Keyboard shortcuts"><Keyboard size={15} /></button
      >
      <span class="fx-sep"></span>
      <span class="fx-time">{format(time)} / {format(total)}</span>
      <button
        type="button"
        class="fx-tool"
        title="Zoom out (-)"
        on:click={() => void zoomTo(zoom / 1.5)}
        aria-label="Zoom out"><ZoomOut size={15} /></button
      >
      <input
        class="fx-zoom"
        type="range"
        min={Math.log(ZOOM_MIN)}
        max={Math.log(ZOOM_MAX)}
        step="0.01"
        value={Math.log(zoom)}
        aria-label="Timeline zoom"
        title="Zoom (Ctrl+scroll)"
        on:input={(event) =>
          void zoomTo(Math.exp(Number(event.currentTarget.value)))}
      />
      <button
        type="button"
        class="fx-tool"
        title="Zoom in (=)"
        on:click={() => void zoomTo(zoom * 1.5)}
        aria-label="Zoom in"><ZoomIn size={15} /></button
      >
      <button
        type="button"
        class="fx-tool"
        title="Fit the whole video (0)"
        disabled={zoom === 1}
        on:click={() => (zoom = 1)}
        aria-label="Zoom to fit"><Maximize2 size={14} /></button
      >
    </div>
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="fx-timeline__scroll"
    bind:this={scroller}
    on:pointermove={move}
    on:pointerup={end}
    on:pointercancel={end}
    on:wheel|nonpassive={wheel}
    on:scroll={placeAsk}
  >
    <div
      class="fx-timeline__content"
      style:width={`${LABEL + total * pps + 24}px`}
    >
      <div class="fx-row fx-row--ruler">
        <div class="fx-label"></div>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="fx-lane fx-ruler" on:pointerdown={startSeek}>
          {#each ticks as tick (tick)}
            <span class="fx-tick" style:left={`${tick * pps}px`}
              >{format(tick).replace(/\.0$/, "")}</span
            >
          {/each}
          {#each markers as mark (mark)}
            <button
              type="button"
              class="fx-marker"
              style:left={`${mark * pps}px`}
              title={`Marker at ${format(mark)} · click to go, right-click to remove`}
              aria-label={`Marker at ${format(mark)}`}
              on:pointerdown|stopPropagation={() => undefined}
              on:click={() => onSeek(mark)}
              on:contextmenu|preventDefault|stopPropagation={() => marker(mark)}
            ></button>
          {/each}
        </div>
      </div>

      <div class="fx-row">
        <div class="fx-label"><Type size={13} /> Titles</div>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="fx-lane fx-lane--thin"
          on:pointerdown={startSeek}
          on:contextmenu={laneMenu}
        >
          {#if edit.titles.length === 0 && edit.segments.length > 0}
            <button
              type="button"
              class="fx-lane-action"
              title="Add text at the playhead (T)"
              on:pointerdown|stopPropagation={() => undefined}
              on:click={() => addText()}
              ><Plus size={12} /> Add text
              <kbd class="fx-lane-action__key">T</kbd></button
            >
          {/if}
          {#each edit.titles as title (title.id)}
            {@const box = titleBox(title, drag)}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
              class="fx-chip fx-chip--title"
              class:fx-selected={selectedIds.includes(title.id)}
              style:left={`${box.left}px`}
              style:width={`${box.width}px`}
              title={title.text}
              on:pointerdown={(event) =>
                start(event, {
                  kind: "title-move",
                  id: title.id,
                  x0: event.clientX,
                  dx: 0,
                })}
            >
              <span class="fx-chip__text">{title.text}</span>
              <span
                class="fx-handle fx-handle--out"
                role="slider"
                aria-label="Title length"
                aria-valuenow={title.duration}
                tabindex="-1"
                on:pointerdown={(event) =>
                  start(event, {
                    kind: "title-length",
                    id: title.id,
                    x0: event.clientX,
                    dx: 0,
                  })}
              ></span>
            </div>
          {/each}
        </div>
      </div>

      <div class="fx-row">
        <div class="fx-label"><Captions size={13} /> Captions</div>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="fx-lane fx-lane--thin"
          on:pointerdown={startSeek}
          on:contextmenu={laneMenu}
        >
          {#each cues as cue, index (`${cue.cue.id}-${index}`)}
            <button
              type="button"
              class="fx-chip fx-chip--cue"
              class:fx-selected={selectedIds.includes(cue.cue.id)}
              style:left={`${cue.start * pps}px`}
              style:width={`${Math.max(4, (cue.end - cue.start) * pps - 1)}px`}
              title={cue.cue.text}
              on:pointerdown|stopPropagation={() => undefined}
              on:click={(event) => {
                const additive =
                  event.ctrlKey || event.metaKey || event.shiftKey;
                onSelect(cue.cue.id, additive);
                if (!additive) onSeek(cue.start + 0.001);
              }}><span class="fx-chip__text">{cue.cue.text}</span></button
            >
          {:else}
            {#if canCaption}
              <button
                type="button"
                class="fx-lane-action"
                title="Caption every word from what's said. Free, and editable after."
                on:pointerdown|stopPropagation={() => undefined}
                on:click={autoCaption}
                ><Captions size={12} /> Add captions from speech
                <span class="fx-lane-action__tag">Free</span></button
              >
            {:else if transcribing}
              <span class="fx-empty">Listening to your clips for captions…</span
              >
            {/if}
          {/each}
        </div>
      </div>

      {#each tracks as track (track)}
        <div
          class="fx-row fx-row--broll"
          class:fx-row--new={track >= layerCount}
        >
          <div
            class="fx-label"
            title={track >= layerCount
              ? "Drop here for a new track on top"
              : `Overlay track ${track + 1}: drawn over ${track === 0 ? "the main video" : "the tracks below"}`}
          >
            <Layers size={13} />
            {tracks.length > 1 || track > 0
              ? `Overlay ${track + 1}`
              : "Overlay"}
          </div>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            class="fx-lane fx-lane--thin"
            class:fx-lane--drop={clipDrop?.track === track}
            on:pointerdown={startSeek}
            on:contextmenu={laneMenu}
            on:dragover={(event) => clipDragOver(event, track)}
            on:dragleave={() => (clipDrop = null)}
            on:drop={(event) => clipDropped(event, track)}
          >
            {#if clipDrop?.track === track}<i
                class="fx-dropline"
                style:left={`${clipDrop.at * pps}px`}
              ></i>{/if}
            {#each cutaways as item, index (`${item.cutaway.id}-${index}`)}
              {#if trackOf(item.cutaway.id, drag) === track}
                {@const box = cutawayBox(item, drag)}
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div
                  class="fx-chip fx-chip--broll"
                  class:fx-chip--card={item.cutaway.kind === "card"}
                  class:fx-chip--picture={item.cutaway.kind === "image"}
                  class:fx-selected={selectedIds.includes(item.cutaway.id)}
                  style:left={`${box.left}px`}
                  style:width={`${box.width}px`}
                  title={`${cutawayName(item)}: covers the picture; the talk underneath keeps playing`}
                  on:pointerdown={(event) =>
                    start(event, {
                      kind: "cut-move",
                      id: item.cutaway.id,
                      x0: event.clientX,
                      dx: 0,
                      y0: event.clientY,
                      dy: 0,
                      rowHeight:
                        (
                          event.currentTarget as HTMLElement
                        ).closest<HTMLElement>(".fx-row")?.offsetHeight ?? 34,
                    })}
                >
                  <span
                    class="fx-handle fx-handle--in"
                    role="slider"
                    aria-label="Overlay start"
                    aria-valuenow={item.start}
                    tabindex="-1"
                    on:pointerdown={(event) =>
                      start(event, {
                        kind: "cut-start",
                        id: item.cutaway.id,
                        x0: event.clientX,
                        dx: 0,
                      })}
                  ></span>
                  {#if !item.cutaway.kind || item.cutaway.kind === "clip"}
                    <span class="fx-strip" aria-hidden="true">
                      {#each filmstrip(item.cutaway.assetId, item.trim, box.width, 22) as frame (frame.x)}
                        <i style={`left:${frame.x}px;${frame.style}`}></i>
                      {/each}
                    </span>
                  {/if}
                  <span class="fx-chip__text">{cutawayName(item)}</span>
                  <span
                    class="fx-handle fx-handle--out"
                    role="slider"
                    aria-label="Overlay length"
                    aria-valuenow={item.end - item.start}
                    tabindex="-1"
                    on:pointerdown={(event) =>
                      start(event, {
                        kind: "cut-length",
                        id: item.cutaway.id,
                        x0: event.clientX,
                        dx: 0,
                      })}
                  ></span>
                </div>
              {/if}
            {/each}
          </div>
        </div>
      {/each}

      <div class="fx-row fx-row--video">
        <div class="fx-label"><Film size={13} /> Video</div>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="fx-lane"
          class:fx-lane--drop={clipDrop?.track === "video"}
          on:pointerdown={startSeek}
          on:contextmenu={laneMenu}
          on:dragover={(event) => clipDragOver(event, "video")}
          on:dragleave={() => (clipDrop = null)}
          on:drop={(event) => clipDropped(event, "video")}
        >
          {#if clipDrop?.track === "video"}<i
              class="fx-dropline"
              style:left={`${clipDrop.at * pps}px`}
            ></i>{/if}
          {#each placed as item (item.segment.id)}
            {@const box = segmentBox(item, drag)}
            {@const clip = clipOf(edit, item.segment.assetId)}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
              class="fx-seg"
              class:fx-seg--card={Boolean(item.segment.card)}
              class:fx-seg--muted={item.segment.volume === 0}
              class:fx-selected={selectedIds.includes(item.segment.id)}
              class:fx-dragging={drag &&
                "id" in drag &&
                drag.id === item.segment.id}
              style:left={`${box.left}px`}
              style:width={`${box.width}px`}
              title={`${clip?.name ?? "Clip"} · ${item.segment.in.toFixed(1)}–${item.segment.out.toFixed(1)}s`}
              on:pointerdown={(event) =>
                start(event, {
                  kind: "move",
                  id: item.segment.id,
                  x0: event.clientX,
                  dx: 0,
                })}
              on:contextmenu={(event) => segmentMenu(event, item.segment.id)}
            >
              {#if !item.segment.card}
                {@const from =
                  drag && drag.kind === "trim-in" && drag.id === item.segment.id
                    ? item.segment.in + drag.dx / pps
                    : item.segment.in}
                <span class="fx-strip" aria-hidden="true">
                  {#each filmstrip(item.segment.assetId, from, box.width, 54) as frame (frame.x)}
                    <i style={`left:${frame.x}px;${frame.style}`}></i>
                  {/each}
                </span>
              {/if}
              <span
                class="fx-handle fx-handle--in"
                role="slider"
                aria-label="Trim start"
                aria-valuenow={item.segment.in}
                tabindex="-1"
                on:pointerdown={(event) =>
                  start(event, {
                    kind: "trim-in",
                    id: item.segment.id,
                    x0: event.clientX,
                    dx: 0,
                  })}
              ></span>
              <span class="fx-seg__name">
                {#if item.segment.transition !== "cut" && item.index > 0}<em
                    >{item.segment.transition}</em
                  >{/if}
                {#if item.segment.card}◆ {item.segment.card.title ||
                    item.segment.card.big ||
                    "Card"}{:else}{clip?.name ?? "Clip"}{/if}
              </span>
              {#if item.segment.volume === 0 && !item.segment.card}<span
                  class="fx-seg__muted"
                  title="Muted (Shift+M)"><VolumeX size={11} /></span
                >{/if}
              {#if item.segment.audioLead > 0}<span
                  class="fx-jl fx-jl--j"
                  title="J-cut: sound starts early">J</span
                >{/if}
              {#if item.segment.audioTail > 0}<span
                  class="fx-jl fx-jl--l"
                  title="L-cut: sound runs on">L</span
                >{/if}
              {#if selectedIds.includes(item.segment.id) && !drag}
                {#each keyTimes(item.segment).filter((t) => t >= item.segment.in && t <= item.segment.out) as t (t)}
                  {@const held =
                    keyDrag?.id === item.segment.id &&
                    Math.abs(keyDrag.from - t) < 1e-6}
                  <button
                    type="button"
                    class="fx-seg__key"
                    class:fx-seg__key--held={held}
                    style:left={`${(t - item.segment.in) * pps + (held && keyDrag ? keyDrag.dx : 0)}px`}
                    title={`Keyframe at ${(item.start + t - item.segment.in).toFixed(2)}s. Drag to move it`}
                    aria-label="Keyframe: click to go to it, drag to move it"
                    on:pointerdown={(event) =>
                      keyGrab(
                        event,
                        item.segment.id,
                        t,
                        item.start,
                        item.segment.in,
                      )}
                    on:pointermove={keyMove}
                    on:pointerup={keyDrop}
                    on:pointercancel={() => (keyDrag = null)}
                    on:click|stopPropagation
                  ></button>
                {/each}
              {/if}
              <span
                class="fx-handle fx-handle--out"
                role="slider"
                aria-label="Trim end"
                aria-valuenow={item.segment.out}
                tabindex="-1"
                on:pointerdown={(event) =>
                  start(event, {
                    kind: "trim-out",
                    id: item.segment.id,
                    x0: event.clientX,
                    dx: 0,
                  })}
              ></span>
            </div>
          {:else}
            <span class="fx-empty"
              >Drop clips here, or add them from the panel on the left.</span
            >
          {/each}
          {#if !drag}
            {#each placed.filter((item) => item.index > 0) as item (item.segment.id)}
              {@const box = segmentBox(item, null)}
              <button
                type="button"
                class="fx-join"
                class:fx-join--on={item.segment.transition !== "cut"}
                class:fx-join--drop={dropAt === item.segment.id}
                style:left={`${box.left}px`}
                title={item.segment.transition === "cut"
                  ? "Add a transition (or drop one here)"
                  : `Transition: ${TRANSITION_NAMES[item.segment.transition]}`}
                aria-label="Transition at this cut"
                on:pointerdown|stopPropagation
                on:click={(event) => joinMenu(event, item.segment.id)}
                on:contextmenu={(event) => joinMenu(event, item.segment.id)}
                on:dragenter={(event) => joinDragOver(event, item.segment.id)}
                on:dragover={(event) => joinDragOver(event, item.segment.id)}
                on:dragleave={() => (dropAt = null)}
                on:drop={(event) => joinDrop(event, item.segment.id)}
              >
                {#if item.segment.transition === "cut"}<Plus
                    size={10}
                  />{:else}<span class="fx-join__mark"></span>{/if}
              </button>
            {/each}
          {/if}
        </div>
      </div>

      <div class="fx-row">
        <div class="fx-label"><Music size={13} /> Music</div>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="fx-lane fx-lane--thin"
          on:pointerdown={startSeek}
          on:contextmenu={laneMenu}
        >
          {#if edit.music}
            <div
              class="fx-chip fx-chip--music"
              style:left="0px"
              style:width={`${total * pps}px`}
            >
              <span class="fx-chip__text"
                >♪ {edit.music.title} · {Math.round(
                  edit.music.volume * 100,
                )}%</span
              >
            </div>
          {/if}
        </div>
      </div>

      {#if snapLine !== null}
        <span
          class="fx-snapline"
          style:left={`${LABEL + snapLine * pps}px`}
          aria-hidden="true"
        ></span>
      {/if}
      <span
        class="fx-playhead"
        style:left={`${LABEL + time * pps}px`}
        aria-hidden="true"><span class="fx-playhead__head"></span></span
      >
    </div>
  </div>
  {#if askAt && $$slots.ask}
    <div
      class="fx-askdock"
      style:left={`${askAt.left}px`}
      style:top={`${askAt.top}px`}
    >
      <slot name="ask" />
    </div>
  {/if}
</section>

<FootageContextMenu
  at={menuAt}
  items={menuItems}
  onClose={() => (menuAt = null)}
/>
<FootageShortcuts
  open={shortcutsOpen}
  onClose={() => (shortcutsOpen = false)}
/>
