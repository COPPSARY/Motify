<script lang="ts">
  /**
   * One property row of the inspector: its name, a slider, the value typed
   * exactly, and (in the trailing slot) its keyframe controls. Dragging shows
   * the change live (onLive) and lets go as one undo step (onCommit).
   */
  export let label: string;
  export let value: number;
  export let min: number;
  export let max: number;
  export let step = 0.01;
  /** Shown after the number: "%", "°", "×". */
  export let unit = "";
  /** The number shown and typed is value × scale (opacity 0–1 shows as 0–100). */
  export let scale = 1;
  /** The value a double-click puts back. */
  export let reset: number | null = null;
  export let disabled = false;
  export let title = "";
  export let onLive: (value: number) => void = () => undefined;
  export let onCommit: (value: number) => void;

  let dragging: number | null = null;
  $: shown = dragging ?? value;
  $: fill = ((Math.min(max, Math.max(min, shown)) - min) / (max - min)) * 100;
  // Bipolar ranges (position, rotation, hue) fill from zero.
  $: zero = min < 0 && max > 0 ? ((0 - min) / (max - min)) * 100 : 0;
  $: decimals = step * scale >= 1 ? 0 : step * scale >= 0.1 ? 1 : 2;
  $: text = (shown * scale).toFixed(decimals).replace(/\.0+$/, "");

  function input(event: Event): void {
    dragging = Number((event.currentTarget as HTMLInputElement).value);
    onLive(dragging);
  }
  function change(event: Event): void {
    const next = Number((event.currentTarget as HTMLInputElement).value);
    dragging = null;
    if (next !== value) onCommit(next);
  }
  function typed(event: Event): void {
    const raw = Number((event.currentTarget as HTMLInputElement).value);
    if (!Number.isFinite(raw)) return;
    const next = Math.min(max, Math.max(min, raw / scale));
    if (next !== value) onCommit(next);
    else (event.currentTarget as HTMLInputElement).value = text;
  }
  function keys(event: KeyboardEvent): void {
    if (event.key === "Enter") (event.currentTarget as HTMLInputElement).blur();
    if (event.key === "Escape") {
      (event.currentTarget as HTMLInputElement).value = text;
      (event.currentTarget as HTMLInputElement).blur();
    }
  }
</script>

<div class="fx-prop" class:fx-prop--off={disabled} {title}>
  <span class="fx-prop__label">{label}</span>
  <div
    class="fx-prop__track"
    style:--fill={`${fill}%`}
    style:--zero={`${zero}%`}
  >
    <input
      type="range"
      {min}
      {max}
      {step}
      value={shown}
      {disabled}
      aria-label={label}
      on:input={input}
      on:change={change}
      on:dblclick={() => reset !== null && reset !== value && onCommit(reset)}
    />
  </div>
  <label class="fx-prop__num">
    <input
      type="number"
      value={text}
      step={step * scale}
      {disabled}
      aria-label={`${label} value`}
      on:change={typed}
      on:keydown={keys}
    />{#if unit}<i>{unit}</i>{/if}
  </label>
  <span class="fx-prop__tail"><slot /></span>
</div>
