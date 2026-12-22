<script lang="ts">
  /**
   * The selected clip's frame drawn over the preview: drag inside to move it,
   * a corner to scale it, the top knob to rotate it. It snaps to the centre and
   * to the frame's edges; Shift rotates in 15° steps. Each gesture lands as one
   * undo step through setMotion, so it keyframes when the clip is animated.
   */
  import { gsap } from "gsap";
  import {
    MOTION_RANGE,
    motionAt,
    placeSegments,
    setMotion,
    type FootageEdit,
    type FootageSegment,
    type MotionProperty,
  } from "./edit";

  export let edit: FootageEdit;
  export let segment: FootageSegment;
  export let time: number;
  /** The composition's size in its own pixels. */
  export let width: number;
  export let height: number;
  /** Screen pixels per composition pixel. */
  export let viewScale = 1;
  export let onChange: (next: FootageEdit, label: string) => void;

  type Pose = { x: number; y: number; scale: number; rotation: number };
  type Gesture = {
    kind: "move" | "scale" | "rotate";
    pointerX: number;
    pointerY: number;
    from: Pose;
    centre: { x: number; y: number };
  };

  $: placed = placeSegments(edit).find(
    (item) => item.segment.id === segment.id,
  );
  $: source = placed
    ? Math.min(
        segment.out,
        Math.max(segment.in, segment.in + (time - placed.start)),
      )
    : segment.in;
  $: resting = {
    x: motionAt(segment, "x", source),
    y: motionAt(segment, "y", source),
    scale: motionAt(segment, "scale", source),
    rotation: motionAt(segment, "rotation", source),
  } satisfies Pose;

  let live: Pose | null = null;
  let gesture: Gesture | null = null;
  let snapX = false;
  let snapY = false;
  $: pose = live ?? resting;
  $: boxWidth = width * pose.scale;
  $: boxHeight = height * pose.scale;
  $: centreX = width / 2 + (pose.x / 100) * width;
  $: centreY = height / 2 + (pose.y / 100) * height;
  $: ui = 1 / Math.max(0.05, viewScale);

  const clamp = (property: MotionProperty, value: number) =>
    Math.min(
      MOTION_RANGE[property].max,
      Math.max(MOTION_RANGE[property].min, value),
    );
  const round = (value: number, step: number) =>
    Math.round(value / step) * step;

  function begin(event: PointerEvent, kind: Gesture["kind"]): void {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const box = (event.currentTarget as HTMLElement)
      .closest(".fx-tbox")
      ?.getBoundingClientRect();
    if (!box) return;
    gesture = {
      kind,
      pointerX: event.clientX,
      pointerY: event.clientY,
      from: { ...resting },
      centre: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
    };
    live = { ...resting };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end, { once: true });
    window.addEventListener("pointercancel", end, { once: true });
  }

  function move(event: PointerEvent): void {
    if (!gesture || !live) return;
    const { from } = gesture;
    if (gesture.kind === "move") {
      const dx = (event.clientX - gesture.pointerX) / viewScale;
      const dy = (event.clientY - gesture.pointerY) / viewScale;
      let x = from.x + (dx / width) * 100;
      let y = from.y + (dy / height) * 100;
      // Snap the centre to the frame's centre, and the edges to the frame's edges.
      // About 6 screen pixels, as a percentage of the frame.
      const reachX = (6 / Math.max(0.05, viewScale) / width) * 100;
      const reachY = (6 / Math.max(0.05, viewScale) / height) * 100;
      const edgeX = ((from.scale - 1) / 2) * 100;
      const edgeY = ((from.scale - 1) / 2) * 100;
      snapX = false;
      snapY = false;
      if (!event.altKey) {
        for (const target of [0, edgeX, -edgeX])
          if (Math.abs(x - target) < reachX) {
            x = target;
            snapX = target === 0;
            break;
          }
        for (const target of [0, edgeY, -edgeY])
          if (Math.abs(y - target) < reachY) {
            y = target;
            snapY = target === 0;
            break;
          }
      }
      live = {
        ...live,
        x: round(clamp("x", x), 0.1),
        y: round(clamp("y", y), 0.1),
      };
    } else if (gesture.kind === "scale") {
      const before = Math.hypot(
        gesture.pointerX - gesture.centre.x,
        gesture.pointerY - gesture.centre.y,
      );
      const after = Math.hypot(
        event.clientX - gesture.centre.x,
        event.clientY - gesture.centre.y,
      );
      let scale = from.scale * (after / Math.max(1, before));
      if (!event.altKey && Math.abs(scale - 1) < 0.03) scale = 1;
      live = { ...live, scale: round(clamp("scale", scale), 0.01) };
    } else {
      const angle = (x: number, y: number) =>
        (Math.atan2(y - gesture!.centre.y, x - gesture!.centre.x) * 180) /
        Math.PI;
      let rotation =
        from.rotation +
        angle(event.clientX, event.clientY) -
        angle(gesture.pointerX, gesture.pointerY);
      rotation = event.shiftKey ? round(rotation, 15) : round(rotation, 0.5);
      if (!event.shiftKey && Math.abs(rotation % 90) < 2)
        rotation = round(rotation, 90);
      live = { ...live, rotation: clamp("rotation", rotation) };
    }
    const frame = document.getElementById(`fx-xf-${segment.id}`);
    if (frame)
      gsap.set(frame, {
        xPercent: live.x,
        yPercent: live.y,
        scale: live.scale,
        rotation: live.rotation,
      });
  }

  function end(): void {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    const done = gesture;
    const pose = live;
    gesture = null;
    live = null;
    snapX = false;
    snapY = false;
    if (!done || !pose) return;
    let next = edit;
    const properties: Array<keyof Pose> = ["x", "y", "scale", "rotation"];
    for (const property of properties)
      if (Math.abs(pose[property] - done.from[property]) > 1e-6)
        next = setMotion(next, segment.id, property, pose[property], source);
    if (next !== edit)
      onChange(
        next,
        done.kind === "move"
          ? "Move clip"
          : done.kind === "scale"
            ? "Scale clip"
            : "Rotate clip",
      );
  }

  function nudge(event: KeyboardEvent): void {
    const step = event.shiftKey ? 5 : 0.5;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const delta = moves[event.key];
    if (!delta) return;
    event.preventDefault();
    event.stopPropagation();
    let next = edit;
    if (delta[0])
      next = setMotion(
        next,
        segment.id,
        "x",
        clamp("x", resting.x + delta[0]),
        source,
      );
    if (delta[1])
      next = setMotion(
        next,
        segment.id,
        "y",
        clamp("y", resting.y + delta[1]),
        source,
      );
    onChange(next, "Nudge clip");
  }
</script>

<div class="fx-tguides" aria-hidden="true">
  {#if snapX}<i class="fx-tguide fx-tguide--v"></i>{/if}
  {#if snapY}<i class="fx-tguide fx-tguide--h"></i>{/if}
</div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="fx-tbox"
  class:fx-tbox--busy={gesture !== null}
  role="group"
  aria-label="Clip position: drag to move, corners to scale, the knob to rotate; arrow keys nudge"
  tabindex="0"
  style:--ui={String(ui)}
  style:left={`${centreX - boxWidth / 2}px`}
  style:top={`${centreY - boxHeight / 2}px`}
  style:width={`${boxWidth}px`}
  style:height={`${boxHeight}px`}
  style:transform={`rotate(${pose.rotation}deg)`}
  on:keydown={nudge}
>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="fx-tbox__body"
    on:pointerdown={(event) => begin(event, "move")}
  ></div>
  {#each ["tl", "tr", "bl", "br"] as corner (corner)}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <span
      class={`fx-tbox__corner fx-tbox__corner--${corner}`}
      on:pointerdown={(event) => begin(event, "scale")}
    ></span>
  {/each}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <span
    class="fx-tbox__rotate"
    on:pointerdown={(event) => begin(event, "rotate")}
  ></span>
  {#if gesture}
    <span class="fx-tbox__readout">
      {#if gesture.kind === "move"}{pose.x.toFixed(1)}%, {pose.y.toFixed(
          1,
        )}%{:else if gesture.kind === "scale"}{Math.round(
          pose.scale * 100,
        )}%{:else}{pose.rotation.toFixed(1)}°{/if}
    </span>
  {/if}
</div>

<style>
  .fx-tguides {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .fx-tguide {
    position: absolute;
    background: rgba(255, 255, 255, 0.85);
  }
  .fx-tguide--v {
    top: 0;
    bottom: 0;
    left: 50%;
    width: calc(1px * var(--ui, 1));
  }
  .fx-tguide--h {
    left: 0;
    right: 0;
    top: 50%;
    height: calc(1px * var(--ui, 1));
  }
  .fx-tbox {
    position: absolute;
    box-sizing: border-box;
    outline: calc(1.5px * var(--ui)) solid rgba(255, 255, 255, 0.9);
    box-shadow: 0 0 0 calc(2.5px * var(--ui)) rgba(0, 0, 0, 0.35);
    transform-origin: 50% 50%;
    pointer-events: none;
  }
  .fx-tbox:focus-visible {
    outline-style: dashed;
  }
  .fx-tbox__body {
    position: absolute;
    inset: 0;
    cursor: move;
    pointer-events: auto;
  }
  .fx-tbox__corner,
  .fx-tbox__rotate {
    position: absolute;
    width: calc(11px * var(--ui));
    height: calc(11px * var(--ui));
    margin: calc(-5.5px * var(--ui));
    border: calc(1.5px * var(--ui)) solid #0c0c0e;
    background: #fafafa;
    pointer-events: auto;
  }
  .fx-tbox__corner {
    border-radius: calc(2px * var(--ui));
  }
  .fx-tbox__corner--tl {
    top: 0;
    left: 0;
    cursor: nwse-resize;
  }
  .fx-tbox__corner--br {
    bottom: 0;
    right: 0;
    margin: 0 calc(-5.5px * var(--ui)) calc(-5.5px * var(--ui)) 0;
    cursor: nwse-resize;
  }
  .fx-tbox__corner--tr {
    top: 0;
    right: 0;
    margin: calc(-5.5px * var(--ui)) calc(-5.5px * var(--ui)) 0 0;
    cursor: nesw-resize;
  }
  .fx-tbox__corner--bl {
    bottom: 0;
    left: 0;
    margin: 0 0 calc(-5.5px * var(--ui)) calc(-5.5px * var(--ui));
    cursor: nesw-resize;
  }
  .fx-tbox__rotate {
    top: calc(-26px * var(--ui));
    left: 50%;
    border-radius: 50%;
    cursor: grab;
  }
  .fx-tbox__rotate::after {
    content: "";
    position: absolute;
    top: 100%;
    left: 50%;
    width: calc(1.5px * var(--ui));
    height: calc(14px * var(--ui));
    margin-left: calc(-0.75px * var(--ui));
    background: rgba(255, 255, 255, 0.9);
  }
  .fx-tbox--busy .fx-tbox__rotate {
    cursor: grabbing;
  }
  .fx-tbox__readout {
    position: absolute;
    bottom: calc(-30px * var(--ui));
    left: 50%;
    padding: calc(3px * var(--ui)) calc(7px * var(--ui));
    border-radius: calc(5px * var(--ui));
    background: rgba(12, 12, 14, 0.88);
    color: #fafafa;
    font:
      600 calc(11px * var(--ui)) / 1.2 Inter,
      system-ui,
      sans-serif;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    transform: translateX(-50%);
    pointer-events: none;
  }
</style>
