<script lang="ts" generics="V extends string">
  import { tick } from "svelte";
  import { Check, ChevronDown } from "lucide-svelte";

  /**
   * A small custom dropdown in Motify's own style, in place of a browser
   * <select>: a pill that opens a menu of options, each with an optional line
   * of help. Arrow keys, Home, End and Escape work as in a listbox.
   */
  export let value: V;
  export let options: ReadonlyArray<{ value: V; label: string; hint?: string }>;
  /** Read by screen readers; the pill shows the chosen option. */
  export let label: string;
  /** What the pill shows; the chosen option's label when not given. */
  export let display: string | null = null;
  export let disabled = false;
  export let align: "start" | "end" = "start";
  /** pill: a quiet toolbar button. field: a full-width form field, as in the editor's panels. */
  export let variant: "pill" | "field" = "pill";
  /** False for a menu of actions (translate to…): it goes back to its prompt after a pick. */
  export let sticky = true;
  export let onSelect: (value: V) => void = () => undefined;

  let open = false;
  let wrap: HTMLDivElement;
  let button: HTMLButtonElement;
  let menu: HTMLDivElement | undefined;
  let above = false;

  $: chosen = options.find((option) => option.value === value);

  async function show(focusChosen = false): Promise<void> {
    open = true;
    above = false;
    await tick();
    if (menu) {
      const rect = menu.getBoundingClientRect();
      const room = window.innerHeight - wrap.getBoundingClientRect().bottom;
      above =
        rect.height + 12 > room && wrap.getBoundingClientRect().top > room;
    }
    if (!focusChosen) return;
    const buttons = [
      ...(menu?.querySelectorAll<HTMLButtonElement>("button") ?? []),
    ];
    const index = options.findIndex((option) => option.value === value);
    buttons[Math.max(0, index)]?.focus();
  }

  function close(refocus = false): void {
    open = false;
    if (refocus) button?.focus();
  }

  function pick(next: V): void {
    close(true);
    if (sticky) value = next;
    onSelect(next);
  }

  function buttonKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") close();
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      void show(true);
    }
  }

  function menuKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      close(event.key === "Escape");
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const buttons = [
      ...(menu?.querySelectorAll<HTMLButtonElement>("button") ?? []),
    ];
    const index = buttons.findIndex((item) => item === document.activeElement);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) %
            buttons.length;
    buttons[next]?.focus();
  }

  function outside(event: PointerEvent): void {
    if (open && !wrap?.contains(event.target as Node)) close();
  }
</script>

<svelte:window on:pointerdown={outside} on:resize={() => open && close()} />

<div class="pm" class:pm--field={variant === "field"} bind:this={wrap}>
  <button
    type="button"
    class="pm-trigger"
    class:is-open={open}
    bind:this={button}
    {disabled}
    aria-label={`${label}: ${chosen?.label ?? value}`}
    aria-haspopup="listbox"
    aria-expanded={open}
    on:click={() => (open ? close() : void show())}
    on:keydown={buttonKeydown}
  >
    <slot name="icon" />
    <span class="pm-value">{display ?? chosen?.label ?? value}</span>
    <ChevronDown size={13} aria-hidden="true" class="pm-chevron" />
  </button>
  {#if open}
    <div
      class="pm-menu"
      class:pm-menu--end={align === "end"}
      class:pm-menu--above={above}
      bind:this={menu}
      role="listbox"
      tabindex="-1"
      aria-label={label}
      on:keydown={menuKeydown}
    >
      {#each options as option (option.value)}
        <button
          type="button"
          role="option"
          class="pm-option"
          aria-selected={option.value === value}
          on:click={() => pick(option.value)}
        >
          <span class="pm-text">
            <span class="pm-name">{option.label}</span>
            {#if option.hint}<span class="pm-hint">{option.hint}</span>{/if}
          </span>
          {#if option.value === value}
            <Check size={14} aria-hidden="true" class="pm-check" />
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .pm {
    position: relative;
    display: inline-flex;
  }

  .pm-trigger {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 9px;
    border: 0;
    border-radius: 9px;
    background: transparent;
    color: var(--sl-muted, #a1a1aa);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
    transition:
      background 0.15s,
      color 0.15s;
  }

  .pm-trigger:hover,
  .pm-trigger.is-open,
  .pm-trigger:focus-visible {
    background: rgba(255, 255, 255, 0.07);
    color: var(--sl-text, #fafafa);
    outline: none;
  }

  .pm-trigger:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .pm-trigger :global(.pm-chevron) {
    opacity: 0.7;
    transition: transform 0.2s;
  }

  .pm-trigger.is-open :global(.pm-chevron) {
    transform: rotate(180deg);
  }

  .pm-value {
    white-space: nowrap;
  }

  .pm--field {
    display: flex;
    width: 100%;
  }

  .pm--field .pm-trigger {
    width: 100%;
    height: auto;
    justify-content: space-between;
    padding: 7px 9px;
    border: 1px solid var(--sl-border-strong, rgba(255, 255, 255, 0.14));
    border-radius: 7px;
    background: var(--sl-bg, #0f0f10);
    color: var(--sl-text, #fafafa);
    font-family: "Kantumruy Pro", Inter, system-ui, sans-serif;
    line-height: 1.5;
    text-align: left;
  }

  .pm--field .pm-trigger:hover,
  .pm--field .pm-trigger.is-open,
  .pm--field .pm-trigger:focus-visible {
    border-color: rgba(255, 255, 255, 0.28);
    background: var(--sl-bg, #0f0f10);
  }

  .pm--field .pm-value {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pm--field .pm-menu {
    right: 0;
    min-width: 0;
  }

  .pm-menu {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    z-index: 40;
    display: grid;
    gap: 1px;
    min-width: 200px;
    max-height: min(320px, 60vh);
    overflow-y: auto;
    padding: 5px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 12px;
    background: #18181b;
    box-shadow:
      0 18px 40px rgba(0, 0, 0, 0.5),
      0 2px 6px rgba(0, 0, 0, 0.3);
    animation: pm-in 0.16s cubic-bezier(0.2, 0.8, 0.2, 1);
    transform-origin: top left;
  }

  .pm-menu--end {
    left: auto;
    right: 0;
    transform-origin: top right;
  }

  .pm-menu--above {
    top: auto;
    bottom: calc(100% + 6px);
  }

  @keyframes pm-in {
    from {
      opacity: 0;
      transform: translateY(-4px) scale(0.97);
    }
  }

  .pm-option {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 7px 9px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--sl-text, #fafafa);
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }

  .pm-option:hover,
  .pm-option:focus-visible {
    background: rgba(255, 255, 255, 0.07);
    outline: none;
  }

  .pm-text {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 1px;
  }

  .pm-hint {
    color: var(--sl-muted, #a1a1aa);
    font-size: 11.5px;
  }

  .pm-option :global(.pm-check) {
    flex: none;
    color: #7aa2ff;
  }

  @media (prefers-reduced-motion: reduce) {
    .pm-menu {
      animation: none;
    }
  }
</style>
