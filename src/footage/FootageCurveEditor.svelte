<script lang="ts">
  import {
    CURVE_PRESETS,
    CURVE_Y,
    EASE_CURVE,
    KEY_EASES,
    cleanCurve,
    keyCurveOf,
    type KeyCurve,
    type KeyEase,
    type Keyframe,
  } from "./edit";

  /** The keyframe whose curve to the next is being drawn. */
  export let key: Pick<Keyframe, "ease" | "curve">;
  /** Whether a later keyframe exists, so the curve plays. */
  export let hasNext = true;
  export let onEase: (ease: KeyEase) => void;
  export let onCurve: (curve: KeyCurve) => void;

  const EASE_LABEL: Record<KeyEase, string> = {
    linear: "Linear: steady speed",
    ease: "Smooth: speeds up, then slows into the next keyframe",
    in: "Ease in: starts slow, ends fast",
    out: "Ease out: starts fast, slows to a stop",
    hold: "Hold: stays put, then jumps at the next keyframe",
  };
  const EASE_NAME: Record<KeyEase, string> = {
    linear: "Linear",
    ease: "Smooth",
    in: "Ease in",
    out: "Ease out",
    hold: "Hold",
  };

  /** While a handle is dragged, the curve drawn so far. */
  let drawing: KeyCurve | null = null;
  $: stored = keyCurveOf(key);
  $: shown = drawing ?? stored;
  $: hold = !drawing && !key.curve && key.ease === "hold";

  $: active = (() => {
    const own = cleanCurve(key.curve);
    if (!own) return key.ease ?? "ease";
    const same = (a: KeyCurve) =>
      a.every((n, i) => Math.abs(n - own[i]!) < 1e-3);
    const named = (
      Object.keys(EASE_CURVE) as Array<keyof typeof EASE_CURVE>
    ).find((name) => same(EASE_CURVE[name]));
    if (named) return named;
    return CURVE_PRESETS.find((preset) => same(preset.curve))?.id ?? "custom";
  })();
  $: activeName =
    active === "custom"
      ? "Custom curve"
      : (EASE_NAME[active as KeyEase] ??
        CURVE_PRESETS.find((preset) => preset.id === active)?.label ??
        "");

  // ---- the graph's frame: 0..1 across, and enough height for any overshoot ----------------

  const W = 240;
  const H = 200;
  const PAD = 18;
  /** The visible value range; it widens for overshoot, but never while a handle is held. */
  let view = { min: -0.25, max: 1.25 };
  function fitView(curve: KeyCurve | null): void {
    const ys = curve ? [curve[1], curve[3]] : [];
    view = {
      min: Math.min(-0.25, ...ys.map((y) => y - 0.15)),
      max: Math.max(1.25, ...ys.map((y) => y + 0.15)),
    };
  }
  $: if (!drawing) fitView(stored);

  const px = (x: number) => PAD + x * (W - PAD * 2);
  $: py = (y: number) =>
    PAD + ((view.max - y) / (view.max - view.min)) * (H - PAD * 2);

  $: path = shown
    ? `M ${px(0)} ${py(0)} C ${px(shown[0])} ${py(shown[1])}, ${px(shown[2])} ${py(shown[3])}, ${px(1)} ${py(1)}`
    : `M ${px(0)} ${py(0)} H ${px(1)} V ${py(1)}`;

  // ---- dragging a handle -------------------------------------------------------------------

  let svg: SVGSVGElement;
  let grabbed: 0 | 1 | null = null;

  function pointAt(event: PointerEvent): [number, number] {
    const box = svg.getBoundingClientRect();
    const vx = ((event.clientX - box.left) / box.width) * W;
    const vy = ((event.clientY - box.top) / box.height) * H;
    let x = (vx - PAD) / (W - PAD * 2);
    let y = view.max - ((vy - PAD) / (H - PAD * 2)) * (view.max - view.min);
    if (event.shiftKey) {
      x = Math.round(x * 20) / 20;
      y = Math.round(y * 20) / 20;
    }
    return [
      Math.max(0, Math.min(1, x)),
      Math.max(CURVE_Y.min, Math.min(CURVE_Y.max, y)),
    ];
  }

  function grab(handle: 0 | 1, event: PointerEvent): void {
    event.preventDefault();
    grabbed = handle;
    drawing = [...(stored ?? EASE_CURVE.linear)] as KeyCurve;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  }
  function drag(event: PointerEvent): void {
    if (grabbed === null || !drawing) return;
    const [x, y] = pointAt(event);
    const next = [...drawing] as KeyCurve;
    next[grabbed * 2] = x;
    next[grabbed * 2 + 1] = y;
    drawing = next;
  }
  function release(): void {
    if (grabbed === null) return;
    grabbed = null;
    const done = drawing;
    drawing = null;
    if (done) onCurve(done);
  }

  /** Arrow keys nudge a focused handle; Shift moves it further. */
  function nudge(handle: 0 | 1, event: KeyboardEvent): void {
    const step = event.shiftKey ? 0.1 : 0.01;
    const move: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const delta = move[event.key];
    if (!delta) return;
    event.preventDefault();
    const next = [...(stored ?? EASE_CURVE.linear)] as KeyCurve;
    next[handle * 2] = Math.max(0, Math.min(1, next[handle * 2]! + delta[0]));
    next[handle * 2 + 1] = Math.max(
      CURVE_Y.min,
      Math.min(CURVE_Y.max, next[handle * 2 + 1]! + delta[1]),
    );
    onCurve(next);
  }

  /** A small picture of a curve, for the preset buttons. */
  function thumb(curve: KeyCurve | null): string {
    const w = 30;
    const h = 20;
    const lo = -0.7;
    const hi = 1.7;
    const tx = (x: number) => 2 + x * (w - 4);
    const ty = (y: number) => 2 + ((hi - y) / (hi - lo)) * (h - 4);
    return curve
      ? `M ${tx(0)} ${ty(0)} C ${tx(curve[0])} ${ty(curve[1])}, ${tx(curve[2])} ${ty(curve[3])}, ${tx(1)} ${ty(1)}`
      : `M ${tx(0)} ${ty(0)} H ${tx(0.92)} V ${ty(1)} H ${tx(1)}`;
  }

  const fmt = (n: number) => String(Math.round(n * 100) / 100);
  $: timing = shown ? `cubic-bezier(${shown.join(", ")})` : "steps(1, end)";
</script>

<div class="fx-curve">
  <div class="fx-curve__presets" role="radiogroup" aria-label="Keyframe curve">
    {#each KEY_EASES as ease (ease)}
      <button
        type="button"
        role="radio"
        aria-checked={active === ease}
        class:fx-on={active === ease}
        title={EASE_LABEL[ease]}
        aria-label={EASE_NAME[ease]}
        on:click={() => onEase(ease)}
      >
        <svg viewBox="0 0 30 20" aria-hidden="true"
          ><path d={thumb(ease === "hold" ? null : EASE_CURVE[ease])} /></svg
        >
      </button>
    {/each}
    {#each CURVE_PRESETS as preset (preset.id)}
      <button
        type="button"
        role="radio"
        aria-checked={active === preset.id}
        class:fx-on={active === preset.id}
        title={preset.label}
        aria-label={preset.label}
        on:click={() => onCurve(preset.curve)}
      >
        <svg viewBox="0 0 30 20" aria-hidden="true"
          ><path d={thumb(preset.curve)} /></svg
        >
      </button>
    {/each}
  </div>

  <div class="fx-curve__graph" class:fx-curve__graph--hold={hold}>
    <svg
      bind:this={svg}
      viewBox="0 0 {W} {H}"
      role="group"
      aria-label="Curve graph: drag the two handles to shape the motion"
      on:pointermove={drag}
      on:pointerup={release}
      on:pointercancel={release}
    >
      <rect
        class="fx-curve__box"
        x={px(0)}
        y={py(1)}
        width={px(1) - px(0)}
        height={py(0) - py(1)}
      />
      {#each [0.25, 0.5, 0.75] as g (g)}
        <line
          class="fx-curve__grid"
          x1={px(g)}
          x2={px(g)}
          y1={py(1)}
          y2={py(0)}
        />
        <line
          class="fx-curve__grid"
          x1={px(0)}
          x2={px(1)}
          y1={py(g)}
          y2={py(g)}
        />
      {/each}
      <line
        class="fx-curve__diag"
        x1={px(0)}
        y1={py(0)}
        x2={px(1)}
        y2={py(1)}
      />
      <path class="fx-curve__line" d={path} />
      {#if shown}
        <line
          class="fx-curve__arm"
          x1={px(0)}
          y1={py(0)}
          x2={px(shown[0])}
          y2={py(shown[1])}
        />
        <line
          class="fx-curve__arm"
          x1={px(1)}
          y1={py(1)}
          x2={px(shown[2])}
          y2={py(shown[3])}
        />
        {#each [0, 1] as const as handle (handle)}
          <g
            class="fx-curve__handle"
            class:fx-curve__handle--held={grabbed === handle}
            role="slider"
            tabindex="0"
            aria-label={handle === 0 ? "Start handle" : "End handle"}
            aria-valuetext={`${fmt(shown[handle * 2]!)}, ${fmt(shown[handle * 2 + 1]!)}`}
            aria-valuenow={shown[handle * 2 + 1]}
            on:pointerdown={(event) => grab(handle, event)}
            on:keydown={(event) => nudge(handle, event)}
          >
            <circle
              class="fx-curve__hit"
              cx={px(shown[handle * 2]!)}
              cy={py(shown[handle * 2 + 1]!)}
              r="15"
            />
            <circle
              class="fx-curve__dot"
              cx={px(shown[handle * 2]!)}
              cy={py(shown[handle * 2 + 1]!)}
              r="6"
            />
          </g>
        {/each}
      {/if}
      <circle class="fx-curve__end" cx={px(0)} cy={py(0)} r="3.5" />
      <circle class="fx-curve__end" cx={px(1)} cy={py(1)} r="3.5" />
    </svg>
    {#if hold}
      <p class="fx-curve__holdnote">
        Hold stays put, then jumps at the next keyframe. Pick a curve above to
        shape the move instead.
      </p>
    {/if}
  </div>

  <div class="fx-curve__foot">
    <span class="fx-curve__name">{activeName}</span>
    <span class="fx-curve__run" aria-hidden="true">
      <i style:animation-timing-function={timing}></i>
    </span>
  </div>
  {#if !hasNext}
    <p class="fx-curve__note">
      The curve plays on the way to the next keyframe. Add one later in the clip
      to see it.
    </p>
  {:else}
    <p class="fx-curve__note">
      Drag the handles to shape the move. Shift snaps; arrow keys nudge.
    </p>
  {/if}
</div>
