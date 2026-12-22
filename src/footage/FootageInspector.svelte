<script lang="ts" context="module">
  type InspectorTab =
    "video" | "animate" | "color" | "mask" | "transition" | "audio";
  /** The tab stays as you move between clips, as in any editor. */
  const remembered: { tab: InspectorTab } = { tab: "video" };
</script>

<script lang="ts">
  import { gsap } from "gsap";
  import {
    ChevronLeft,
    ChevronRight,
    Diamond,
    Maximize,
    Minimize,
    RotateCcw,
    Volume2,
    VolumeX,
  } from "lucide-svelte";
  import FxSlider from "./FxSlider.svelte";
  import FootageCurveEditor from "./FootageCurveEditor.svelte";
  import PickMenu from "../ui/cloud/PickMenu.svelte";
  import { footageFileUrl } from "./api";
  import {
    FILTER_PRESETS,
    FOOTAGE_TRANSITIONS,
    FORMAT_SIZE,
    KEY_SNAP,
    MASK_SHAPES,
    MOTION_PRESETS,
    MOTION_RANGE,
    TRANSITION_LENGTH,
    adjustFilter,
    applyMotionPreset,
    baseMotion,
    clearMotionGroup,
    cleanAdjust,
    clipOf,
    keysOf,
    maskClipPath,
    motionAt,
    placeSegments,
    resetMotion,
    setKeyCurve,
    setKeyEase,
    setMotion,
    toggleKeyframe,
    updateSegment,
    type ClipAdjust,
    type FootageEdit,
    type FootageSegment,
    type FootageTransition,
    type KeyCurve,
    type KeyEase,
    type MaskShape,
    type MotionPresetGroup,
    type MotionProperty,
  } from "./edit";

  export let edit: FootageEdit;
  export let segment: FootageSegment;
  /** The playhead, in seconds of the video. */
  export let time = 0;
  export let onChange: (next: FootageEdit, label: string) => void;
  export let onSeek: (time: number) => void;

  let tab: InspectorTab = remembered.tab;
  function pick(next: InspectorTab): void {
    tab = next;
    remembered.tab = next;
  }

  const TABS: Array<{ id: InspectorTab; label: string }> = [
    { id: "video", label: "Video" },
    { id: "animate", label: "Animate" },
    { id: "color", label: "Color" },
    { id: "mask", label: "Mask" },
    { id: "transition", label: "Transition" },
    { id: "audio", label: "Audio" },
  ];

  $: placed = placeSegments(edit).find(
    (item) => item.segment.id === segment.id,
  );
  $: start = placed?.start ?? 0;
  $: end = placed?.end ?? 0;
  $: first = (placed?.index ?? 0) === 0;
  $: clip = clipOf(edit, segment.assetId);
  /** Where the playhead is in the clip's own footage, kept inside the clip. */
  $: inside = time >= start - 1e-3 && time <= end + 1e-3;
  $: source = Math.min(
    segment.out,
    Math.max(segment.in, segment.in + (time - start)),
  );

  // ---- the picture, changed live while a slider is dragged ------------------------------

  const GSAP_NAME: Record<MotionProperty, string> = {
    x: "xPercent",
    y: "yPercent",
    scale: "scale",
    rotation: "rotation",
    opacity: "opacity",
  };
  const frame = () => document.getElementById(`fx-xf-${segment.id}`);
  function liveMotion(property: MotionProperty, value: number): void {
    const element = frame();
    if (element) gsap.set(element, { [GSAP_NAME[property]]: value });
  }
  function liveLook(adjust: ClipAdjust | undefined): void {
    const element = frame();
    if (element) element.style.filter = adjustFilter(adjust);
  }

  // ---- transform and keyframes -----------------------------------------------------------

  const PROPS: Array<{
    property: MotionProperty;
    label: string;
    unit: string;
    scale?: number;
  }> = [
    { property: "x", label: "Position X", unit: "%" },
    { property: "y", label: "Position Y", unit: "%" },
    { property: "scale", label: "Scale", unit: "%", scale: 100 },
    { property: "rotation", label: "Rotation", unit: "°" },
    { property: "opacity", label: "Opacity", unit: "%", scale: 100 },
  ];

  $: keyed = (property: MotionProperty) => keysOf(segment, property);
  $: keyHere = (property: MotionProperty) =>
    keysOf(segment, property).find(
      (key) => Math.abs(key.t - source) <= KEY_SNAP,
    );
  /** Keyframes inside the clip, as times on the video's clock. */
  $: keyClock = (property: MotionProperty) =>
    keysOf(segment, property)
      .filter(
        (key) =>
          key.t >= segment.in - KEY_SNAP && key.t <= segment.out + KEY_SNAP,
      )
      .map((key) => start + (key.t - segment.in));
  $: anyKeyHere = PROPS.map(({ property }) => keyHere(property)).find(Boolean);
  $: moved = PROPS.some(
    ({ property }) =>
      keysOf(segment, property).length > 0 ||
      baseMotion(segment, property) !==
        (property === "scale" || property === "opacity" ? 1 : 0),
  );

  function commitMotion(
    property: MotionProperty,
    value: number,
    label: string,
  ): void {
    onChange(setMotion(edit, segment.id, property, value, source), label);
  }

  function keyToggle(property: MotionProperty): void {
    if (!inside) onSeek(start + 0.001);
    const at = inside ? source : segment.in;
    const had = keysOf(segment, property).some(
      (key) => Math.abs(key.t - at) <= KEY_SNAP,
    );
    onChange(
      toggleKeyframe(edit, segment.id, property, at),
      had ? "Remove keyframe" : "Add keyframe",
    );
  }

  function jump(property: MotionProperty | null, direction: -1 | 1): void {
    const times = property
      ? keyClock(property)
      : PROPS.flatMap((item) => keyClock(item.property)).sort((a, b) => a - b);
    const target =
      direction < 0
        ? [...times].reverse().find((at) => at < time - 0.01)
        : times.find((at) => at > time + 0.01);
    if (target !== undefined)
      onSeek(Math.max(start, Math.min(end - 0.001, target)) + 0.0005);
  }

  function setEase(ease: KeyEase): void {
    let next = edit;
    for (const { property } of PROPS)
      if (keyHere(property))
        next = setKeyEase(next, segment.id, property, source, ease);
    if (next !== edit) onChange(next, "Keyframe curve");
  }

  function setCurve(curve: KeyCurve): void {
    let next = edit;
    for (const { property } of PROPS)
      if (keyHere(property))
        next = setKeyCurve(next, segment.id, property, source, curve);
    if (next !== edit) onChange(next, "Draw keyframe curve");
  }

  /** Whether a keyframe under the playhead has a later one for its curve to play toward. */
  $: nextKeyExists = PROPS.some(
    ({ property }) =>
      keyHere(property) &&
      keysOf(segment, property).some((key) => key.t > source + KEY_SNAP),
  );

  /** Scale at which the whole picture fits the frame (cover is 1). */
  $: fitScale = (() => {
    if (!clip || clip.width <= 0 || clip.height <= 0) return 1;
    const size = FORMAT_SIZE[edit.format];
    const frameAspect = size.width / size.height;
    const clipAspect = clip.width / clip.height;
    return (
      Math.round(
        Math.min(frameAspect / clipAspect, clipAspect / frameAspect) * 1000,
      ) / 1000
    );
  })();

  function fitWhole(): void {
    let next = resetMotion(edit, segment.id, "scale");
    next = setMotion(next, segment.id, "scale", fitScale, source);
    next = updateSegment(next, segment.id, { fill: segment.fill ?? "blur" });
    onChange(next, "Fit the picture");
  }

  function fillFrame(): void {
    let next = resetMotion(edit, segment.id, "scale");
    next = resetMotion(next, segment.id, "x");
    next = resetMotion(next, segment.id, "y");
    onChange(next, "Fill the frame");
  }

  // ---- animation presets -----------------------------------------------------------------

  const GROUPS: Array<{
    group: MotionPresetGroup;
    title: string;
    hint: string;
  }> = [
    { group: "in", title: "In", hint: "How the clip arrives" },
    { group: "out", title: "Out", hint: "How it leaves" },
    {
      group: "clip",
      title: "Throughout",
      hint: "Motion across the whole clip",
    },
  ];

  function preset(id: string, label: string): void {
    onChange(applyMotionPreset(edit, segment.id, id), `Animate: ${label}`);
  }

  // ---- colour ----------------------------------------------------------------------------

  let poster = "";
  let posterFor = "";
  $: if (segment.assetId && segment.assetId !== posterFor) {
    posterFor = segment.assetId;
    poster = "";
    const asked = segment.assetId;
    void footageFileUrl(asked, "poster.jpg")
      .then((url) => {
        if (posterFor === asked) poster = url;
      })
      .catch(() => undefined);
  }

  $: adjust = segment.adjust ?? {};
  $: activeFilter =
    FILTER_PRESETS.find(
      (item) =>
        JSON.stringify(cleanAdjust(item.adjust) ?? {}) ===
        JSON.stringify(cleanAdjust(adjust) ?? {}),
    )?.id ?? "";

  const ADJUSTS: Array<{
    key: keyof ClipAdjust;
    label: string;
    min: number;
    max: number;
    step: number;
    neutral: number;
    unit?: string;
    scale?: number;
  }> = [
    {
      key: "brightness",
      label: "Brightness",
      min: 0,
      max: 2,
      step: 0.01,
      neutral: 1,
      unit: "%",
      scale: 100,
    },
    {
      key: "contrast",
      label: "Contrast",
      min: 0,
      max: 2,
      step: 0.01,
      neutral: 1,
      unit: "%",
      scale: 100,
    },
    {
      key: "saturation",
      label: "Saturation",
      min: 0,
      max: 2,
      step: 0.01,
      neutral: 1,
      unit: "%",
      scale: 100,
    },
    {
      key: "warmth",
      label: "Warmth",
      min: -1,
      max: 1,
      step: 0.01,
      neutral: 0,
      scale: 100,
    },
    {
      key: "hue",
      label: "Hue",
      min: -180,
      max: 180,
      step: 1,
      neutral: 0,
      unit: "°",
    },
    {
      key: "fade",
      label: "Fade",
      min: 0,
      max: 1,
      step: 0.01,
      neutral: 0,
      unit: "%",
      scale: 100,
    },
    {
      key: "blur",
      label: "Blur",
      min: 0,
      max: 40,
      step: 0.5,
      neutral: 0,
      unit: "px",
    },
  ];

  function setAdjust(next: ClipAdjust, label: string): void {
    onChange(
      updateSegment(edit, segment.id, { adjust: cleanAdjust(next) }),
      label,
    );
  }

  // ---- mask and fill ---------------------------------------------------------------------

  const MASK_LABEL: Record<MaskShape, string> = {
    rect: "Rectangle",
    ellipse: "Circle",
    diamond: "Diamond",
    heart: "Heart",
    star: "Star",
    bars: "Cinema bars",
  };

  function setMask(shape: MaskShape | null): void {
    onChange(
      updateSegment(edit, segment.id, {
        mask: shape
          ? {
              shape,
              size: segment.mask?.size ?? (shape === "bars" ? 0.6 : 0.8),
              ...(segment.mask?.round ? { round: segment.mask.round } : {}),
            }
          : undefined,
      }),
      shape ? `Mask: ${MASK_LABEL[shape]}` : "No mask",
    );
  }

  function liveMask(size: number, round?: number): void {
    const element = frame();
    if (element && segment.mask)
      element.style.clipPath = maskClipPath({
        ...segment.mask,
        size,
        ...(round !== undefined ? { round } : {}),
      });
  }

  // ---- transition ------------------------------------------------------------------------

  const TRANSITION_LABEL: Record<FootageTransition, string> = {
    cut: "Cut",
    blur: "Blur",
    zoom: "Zoom",
    whip: "Whip",
    flash: "Flash",
    slide: "Slide",
    swipe: "Swipe",
  };

  function setTransition(kind: FootageTransition): void {
    onChange(
      updateSegment(edit, segment.id, { transition: kind }),
      `Transition: ${TRANSITION_LABEL[kind]}`,
    );
  }

  function transitionEverywhere(): void {
    const ids = placeSegments(edit)
      .filter((item) => item.index > 0)
      .map((item) => item.segment.id);
    let next = edit;
    for (const id of ids)
      next = updateSegment(next, id, {
        transition: segment.transition,
        ...(segment.transitionLength
          ? { transitionLength: segment.transitionLength }
          : { transitionLength: undefined }),
      });
    onChange(next, "Transition on every cut");
  }

  const fmt = (value: number) =>
    (Math.round(value * 100) / 100).toFixed(2).replace(/0$/, "");
</script>

<div class="fx-insp">
  <div class="fx-insp__tabs" role="tablist" aria-label="Clip settings">
    {#each TABS as item (item.id)}
      <button
        type="button"
        role="tab"
        aria-selected={tab === item.id}
        class:fx-on={tab === item.id}
        disabled={item.id === "transition" && first}
        title={item.id === "transition" && first
          ? "The first clip has nothing to come from"
          : ""}
        on:click={() => pick(item.id)}>{item.label}</button
      >
    {/each}
  </div>

  {#if tab === "video"}
    <section class="fx-insp__sec">
      <header>
        <h4>Transform</h4>
        <div class="fx-insp__acts">
          <button
            type="button"
            class="fx-ibtn"
            title="Previous keyframe"
            aria-label="Previous keyframe"
            on:click={() => jump(null, -1)}><ChevronLeft size={14} /></button
          >
          <button
            type="button"
            class="fx-ibtn"
            title="Next keyframe"
            aria-label="Next keyframe"
            on:click={() => jump(null, 1)}><ChevronRight size={14} /></button
          >
          <button
            type="button"
            class="fx-ibtn"
            title="Reset position, scale, rotation and opacity"
            aria-label="Reset transform"
            disabled={!moved}
            on:click={() =>
              onChange(resetMotion(edit, segment.id), "Reset transform")}
            ><RotateCcw size={13} /></button
          >
        </div>
      </header>
      {#each PROPS as item (item.property)}
        {@const range = MOTION_RANGE[item.property]}
        {@const animated = keyed(item.property).length > 0}
        {@const here = keyHere(item.property)}
        <FxSlider
          label={item.label}
          value={motionAt(segment, item.property, source)}
          min={range.min}
          max={item.property === "scale" ? 3 : range.max}
          step={range.step}
          unit={item.unit}
          scale={item.scale ?? 1}
          reset={item.property === "scale" || item.property === "opacity"
            ? 1
            : 0}
          onLive={(value) => liveMotion(item.property, value)}
          onCommit={(value) => commitMotion(item.property, value, item.label)}
        >
          <button
            type="button"
            class="fx-key"
            class:fx-key--on={Boolean(here)}
            class:fx-key--animated={animated}
            title={here
              ? "Remove this keyframe"
              : animated
                ? "Add a keyframe here"
                : "Animate: add a keyframe here"}
            aria-label={here
              ? `Remove ${item.label} keyframe`
              : `Add ${item.label} keyframe`}
            aria-pressed={Boolean(here)}
            on:click={() => keyToggle(item.property)}
            ><Diamond size={15} strokeWidth={2.25} /></button
          >
        </FxSlider>
      {/each}
      {#if !inside}
        <p class="fx-insp__note">
          The playhead is outside this clip: keyframes go on its first frame.
        </p>
      {/if}
      {#if anyKeyHere}
        <div class="fx-insp__ease">
          <span>Curve to the next keyframe</span>
          <FootageCurveEditor
            key={anyKeyHere}
            hasNext={nextKeyExists}
            onEase={setEase}
            onCurve={setCurve}
          />
        </div>
      {/if}
      <div class="fx-insp__row2">
        <button
          type="button"
          class="fx-chipbtn"
          on:click={fitWhole}
          title="Show the whole picture, over a blurred copy of itself"
          ><Minimize size={13} /> Fit whole picture</button
        >
        <button
          type="button"
          class="fx-chipbtn"
          on:click={fillFrame}
          title="Fill the frame, cropping the edges"
          ><Maximize size={13} /> Fill frame</button
        >
      </div>
    </section>

    <section class="fx-insp__sec">
      <header><h4>Background</h4></header>
      <div class="fx-swatches" role="radiogroup" aria-label="Background">
        <button
          type="button"
          role="radio"
          aria-checked={!segment.fill}
          class:fx-on={!segment.fill}
          class="fx-swatch"
          style="background:#000"
          title="Black"
          on:click={() =>
            onChange(
              updateSegment(edit, segment.id, { fill: undefined }),
              "Background: black",
            )}
        ></button>
        <button
          type="button"
          role="radio"
          aria-checked={segment.fill === "blur"}
          class:fx-on={segment.fill === "blur"}
          class="fx-swatch fx-swatch--blur"
          style={poster ? `background-image:url(${poster})` : ""}
          title="Blurred copy of the clip"
          on:click={() =>
            onChange(
              updateSegment(edit, segment.id, { fill: "blur" }),
              "Background: blur",
            )}><span>Blur</span></button
        >
        {#each ["#ffffff", "#18181b", "#f5f0e6", "#ffd400", "#ff5a5f", "#22c55e"] as colour (colour)}
          <button
            type="button"
            role="radio"
            aria-checked={segment.fill === colour}
            class:fx-on={segment.fill === colour}
            class="fx-swatch"
            style={`background:${colour}`}
            title={colour}
            on:click={() =>
              onChange(
                updateSegment(edit, segment.id, { fill: colour }),
                "Background colour",
              )}
          ></button>
        {/each}
        <label class="fx-swatch fx-swatch--pick" title="Any colour">
          <input
            type="color"
            value={segment.fill && segment.fill !== "blur"
              ? segment.fill
              : "#333333"}
            on:change={(event) =>
              onChange(
                updateSegment(edit, segment.id, {
                  fill: event.currentTarget.value,
                }),
                "Background colour",
              )}
          />
        </label>
      </div>
      <p class="fx-insp__hint">
        Shows where the picture doesn't cover the frame: when it's smaller,
        moved or masked.
      </p>
    </section>

    <section class="fx-insp__sec">
      <header><h4>Framing</h4></header>
      <label class="fx-insp__field"
        >Layout
        <PickMenu
          variant="field"
          label="Layout"
          value={segment.layout === "split" && segment.overlay
            ? segment.overlay.assetId
            : ""}
          onSelect={(assetId) =>
            onChange(
              updateSegment(
                edit,
                segment.id,
                assetId
                  ? {
                      layout: "split",
                      overlay: {
                        assetId,
                        in:
                          segment.overlay?.assetId === assetId
                            ? segment.overlay.in
                            : 0,
                      },
                    }
                  : { layout: "full", overlay: undefined },
              ),
              assetId ? "Split screen" : "Full frame",
            )}
          options={[
            { value: "", label: "Full frame" },
            ...edit.clips
              .filter((item) => item.assetId !== segment.assetId)
              .map((other) => ({
                value: other.assetId,
                label: `Split · ${other.name} on top`,
              })),
          ]}
        />
      </label>
      <FxSlider
        label="Push-in"
        value={segment.zoom}
        min={1}
        max={1.3}
        step={0.01}
        unit="%"
        scale={100}
        reset={1}
        onCommit={(value) =>
          onChange(updateSegment(edit, segment.id, { zoom: value }), "Push-in")}
      />
      <label class="fx-toggle">
        <input
          type="checkbox"
          checked={(segment.punch ?? 1) > 1}
          on:change={(event) =>
            onChange(
              updateSegment(edit, segment.id, {
                punch: event.currentTarget.checked ? 1.08 : 1,
              }),
              "Punch-in",
            )}
        />
        <span class="fx-toggle__ui"></span> Closer framing
      </label>
      <label class="fx-toggle">
        <input
          type="checkbox"
          checked={segment.reveal === true}
          on:change={(event) =>
            onChange(
              updateSegment(edit, segment.id, {
                reveal: event.currentTarget.checked || undefined,
              }),
              "Zoom reveal",
            )}
        />
        <span class="fx-toggle__ui"></span> Zoom reveal at the start
      </label>
    </section>
  {:else if tab === "animate"}
    {#each GROUPS as group (group.group)}
      <section class="fx-insp__sec">
        <header>
          <h4>{group.title} <small>{group.hint}</small></h4>
          <button
            type="button"
            class="fx-textbtn"
            on:click={() =>
              onChange(
                clearMotionGroup(edit, segment.id, group.group),
                `Clear ${group.title.toLowerCase()} animation`,
              )}>Clear</button
          >
        </header>
        <div class="fx-tiles">
          {#each MOTION_PRESETS.filter((item) => item.group === group.group) as item (item.id)}
            <button
              type="button"
              class="fx-tile"
              title={item.label}
              on:click={() => preset(item.id, item.label)}
            >
              <span class={`fx-tile__demo fx-demo--${item.id}`}
                ><i style={poster ? `background-image:url(${poster})` : ""}
                ></i></span
              >
              <span class="fx-tile__name">{item.label}</span>
            </button>
          {/each}
        </div>
      </section>
    {/each}
    <p class="fx-insp__hint">
      Presets write keyframes you can then change in Video. Hover a tile to see
      it move.
    </p>
  {:else if tab === "color"}
    <section class="fx-insp__sec">
      <header><h4>Filters</h4></header>
      <div class="fx-tiles fx-tiles--filters">
        {#each FILTER_PRESETS as item (item.id)}
          <button
            type="button"
            class="fx-tile"
            class:fx-on={activeFilter === item.id}
            aria-pressed={activeFilter === item.id}
            on:click={() => setAdjust(item.adjust, `Filter: ${item.label}`)}
          >
            <span
              class="fx-tile__img"
              style={`${poster ? `background-image:url(${poster});` : ""}filter:${adjustFilter(item.adjust) || "none"}`}
            ></span>
            <span class="fx-tile__name">{item.label}</span>
          </button>
        {/each}
      </div>
    </section>
    <section class="fx-insp__sec">
      <header>
        <h4>Adjust</h4>
        <button
          type="button"
          class="fx-ibtn"
          title="Reset colour"
          aria-label="Reset colour"
          disabled={!segment.adjust}
          on:click={() => setAdjust({}, "Reset colour")}
          ><RotateCcw size={13} /></button
        >
      </header>
      {#each ADJUSTS as item (item.key)}
        <FxSlider
          label={item.label}
          value={adjust[item.key] ?? item.neutral}
          min={item.min}
          max={item.max}
          step={item.step}
          unit={item.unit ?? ""}
          scale={item.scale ?? 1}
          reset={item.neutral}
          onLive={(value) => liveLook({ ...adjust, [item.key]: value })}
          onCommit={(value) =>
            setAdjust({ ...adjust, [item.key]: value }, item.label)}
        />
      {/each}
    </section>
  {:else if tab === "mask"}
    <section class="fx-insp__sec">
      <header><h4>Shape</h4></header>
      <div class="fx-tiles fx-tiles--masks">
        <button
          type="button"
          class="fx-tile"
          class:fx-on={!segment.mask}
          aria-pressed={!segment.mask}
          on:click={() => setMask(null)}
        >
          <span class="fx-tile__shape"
            ><svg viewBox="0 0 24 24"
              ><path
                d="M5 5l14 14"
                stroke="currentColor"
                stroke-width="1.6"
                fill="none"
              /></svg
            ></span
          >
          <span class="fx-tile__name">None</span>
        </button>
        {#each MASK_SHAPES as shape (shape)}
          <button
            type="button"
            class="fx-tile"
            class:fx-on={segment.mask?.shape === shape}
            aria-pressed={segment.mask?.shape === shape}
            on:click={() => setMask(shape)}
          >
            <span class="fx-tile__shape"
              ><i
                style={`clip-path:${maskClipPath({ shape, size: shape === "bars" ? 0.55 : 0.92, round: shape === "rect" ? 0.15 : 0 })}`}
              ></i></span
            >
            <span class="fx-tile__name">{MASK_LABEL[shape]}</span>
          </button>
        {/each}
      </div>
    </section>
    {#if segment.mask}
      {@const mask = segment.mask}
      <section class="fx-insp__sec">
        <header><h4>{MASK_LABEL[mask.shape]}</h4></header>
        <FxSlider
          label={mask.shape === "bars" ? "Opening" : "Size"}
          value={mask.size}
          min={0.2}
          max={1}
          step={0.01}
          unit="%"
          scale={100}
          reset={0.8}
          onLive={(value) => liveMask(value)}
          onCommit={(value) =>
            onChange(
              updateSegment(edit, segment.id, {
                mask: { ...mask, size: value },
              }),
              "Mask size",
            )}
        />
        {#if mask.shape === "rect"}
          <FxSlider
            label="Roundness"
            value={mask.round ?? 0}
            min={0}
            max={0.5}
            step={0.01}
            unit="%"
            scale={200}
            reset={0}
            onLive={(value) => liveMask(mask.size, value)}
            onCommit={(value) =>
              onChange(
                updateSegment(edit, segment.id, {
                  mask: { ...mask, round: value || undefined },
                }),
                "Mask roundness",
              )}
          />
        {/if}
        <p class="fx-insp__hint">
          Pick a background in Video to fill around the shape.
        </p>
      </section>
    {/if}
  {:else if tab === "transition"}
    <section class="fx-insp__sec">
      <header><h4>Into this clip</h4></header>
      <div class="fx-tiles fx-tiles--trans">
        {#each FOOTAGE_TRANSITIONS as kind (kind)}
          <button
            type="button"
            class="fx-tile"
            class:fx-on={segment.transition === kind}
            aria-pressed={segment.transition === kind}
            draggable="true"
            on:dragstart={(event) =>
              event.dataTransfer?.setData(
                "application/x-motify-transition",
                kind,
              )}
            on:click={() => setTransition(kind)}
          >
            <span class={`fx-tile__demo fx-tdemo fx-tdemo--${kind}`}
              ><i class="a"></i><i class="b"></i></span
            >
            <span class="fx-tile__name">{TRANSITION_LABEL[kind]}</span>
          </button>
        {/each}
      </div>
    </section>
    {#if segment.transition !== "cut"}
      <section class="fx-insp__sec">
        <FxSlider
          label="Length"
          value={segment.transitionLength ?? 0.35}
          min={TRANSITION_LENGTH.min}
          max={TRANSITION_LENGTH.max}
          step={0.05}
          unit="s"
          reset={0.35}
          onCommit={(value) =>
            onChange(
              updateSegment(edit, segment.id, {
                transitionLength:
                  Math.abs(value - 0.35) < 0.001 ? undefined : value,
              }),
              "Transition length",
            )}
        />
        <label class="fx-toggle">
          <input
            type="checkbox"
            checked={segment.whoosh === true}
            on:change={(event) =>
              onChange(
                updateSegment(edit, segment.id, {
                  whoosh: event.currentTarget.checked || undefined,
                }),
                "Whoosh",
              )}
          />
          <span class="fx-toggle__ui"></span> Whoosh sound
        </label>
      </section>
    {/if}
    <div class="fx-insp__row2">
      <button type="button" class="fx-chipbtn" on:click={transitionEverywhere}
        >Use on every cut</button
      >
    </div>
    <p class="fx-insp__hint">Or drag a tile onto any cut in the timeline.</p>
  {:else if tab === "audio"}
    <section class="fx-insp__sec">
      <header>
        <h4>Sound</h4>
        <button
          type="button"
          class="fx-ibtn"
          title={segment.volume === 0 ? "Unmute (Shift+M)" : "Mute (Shift+M)"}
          aria-label={segment.volume === 0 ? "Unmute" : "Mute"}
          on:click={() =>
            onChange(
              updateSegment(edit, segment.id, {
                volume: segment.volume === 0 ? 1 : 0,
              }),
              segment.volume === 0 ? "Unmute clip" : "Mute clip",
            )}
        >
          {#if segment.volume === 0}<VolumeX size={14} />{:else}<Volume2
              size={14}
            />{/if}
        </button>
      </header>
      <FxSlider
        label="Volume"
        value={segment.volume}
        min={0}
        max={1}
        step={0.01}
        unit="%"
        scale={100}
        reset={1}
        onCommit={(value) =>
          onChange(
            updateSegment(edit, segment.id, { volume: value }),
            "Clip volume",
          )}
      />
      <FxSlider
        label="J-cut"
        title="The sound starts this long before the picture"
        value={segment.audioLead}
        min={0}
        max={2}
        step={0.05}
        unit="s"
        reset={0}
        onCommit={(value) =>
          onChange(
            updateSegment(edit, segment.id, { audioLead: value }),
            "J-cut",
          )}
      />
      <FxSlider
        label="L-cut"
        title="The sound runs on this long under the next picture"
        value={segment.audioTail}
        min={0}
        max={2}
        step={0.05}
        unit="s"
        reset={0}
        onCommit={(value) =>
          onChange(
            updateSegment(edit, segment.id, { audioTail: value }),
            "L-cut",
          )}
      />
    </section>
    <section class="fx-insp__sec">
      <header>
        <h4>Trim</h4>
        <small class="fx-insp__meta"
          >{fmt(segment.out - segment.in)} s of {fmt(
            clip?.duration ?? segment.out,
          )} s</small
        >
      </header>
      <div class="fx-insp__pair">
        <label
          >In<input
            type="number"
            step="0.05"
            min="0"
            value={fmt(segment.in)}
            on:change={(event) =>
              onChange(
                updateSegment(edit, segment.id, {
                  in: Math.max(
                    0,
                    Math.min(
                      Number(event.currentTarget.value),
                      segment.out - 0.3,
                    ),
                  ),
                }),
                "Trim start",
              )}
          /></label
        >
        <label
          >Out<input
            type="number"
            step="0.05"
            min="0"
            value={fmt(segment.out)}
            on:change={(event) =>
              onChange(
                updateSegment(edit, segment.id, {
                  out: Math.min(
                    clip?.duration ?? segment.out,
                    Math.max(
                      Number(event.currentTarget.value),
                      segment.in + 0.3,
                    ),
                  ),
                }),
                "Trim end",
              )}
          /></label
        >
      </div>
    </section>
  {/if}
</div>
