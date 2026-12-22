<script lang="ts" context="module">
  export interface MenuItem {
    label: string;
    /** Shown as a keycap on the right, e.g. "Ctrl+D". */
    keys?: string;
    disabled?: boolean;
    danger?: boolean;
    /** Marks the current choice in a menu of options. */
    checked?: boolean;
    run: () => void;
  }
  /** A line between groups. */
  export type MenuEntry = MenuItem | "separator";
</script>

<script lang="ts">
  import { tick } from "svelte";

  /** Where it opens, in viewport pixels; null while closed. */
  export let at: { x: number; y: number } | null = null;
  export let items: MenuEntry[] = [];
  export let onClose: () => void;

  let menu: HTMLDivElement | null = null;
  let left = 0;
  let top = 0;

  // Kept inside the window: it opens up or left when there is no room.
  $: if (at) void place(at);
  async function place(point: { x: number; y: number }): Promise<void> {
    left = point.x;
    top = point.y;
    await tick();
    if (!menu) return;
    const rect = menu.getBoundingClientRect();
    if (left + rect.width > window.innerWidth - 8)
      left = Math.max(8, point.x - rect.width);
    if (top + rect.height > window.innerHeight - 8)
      top = Math.max(8, point.y - rect.height);
    menu.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }

  function choose(item: MenuItem): void {
    if (item.disabled) return;
    onClose();
    item.run();
  }

  function keydown(event: KeyboardEvent): void {
    if (!at || !menu) return;
    const buttons = [
      ...menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
    ];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      const step = event.key === "ArrowDown" ? 1 : -1;
      buttons[(index + step + buttons.length) % buttons.length]?.focus();
    }
  }

  function outside(event: PointerEvent): void {
    if (at && menu && !menu.contains(event.target as Node)) onClose();
  }
</script>

<svelte:window
  on:keydown|capture={keydown}
  on:pointerdown|capture={outside}
  on:blur={() => at && onClose()}
  on:resize={() => at && onClose()}
/>

{#if at}
  <div
    class="fx-menu"
    role="menu"
    tabindex="-1"
    bind:this={menu}
    style:left={`${left}px`}
    style:top={`${top}px`}
    on:contextmenu|preventDefault
  >
    {#each items as item, index (index)}
      {#if item === "separator"}
        <hr />
      {:else}
        <button
          type="button"
          role={item.checked === undefined ? "menuitem" : "menuitemradio"}
          aria-checked={item.checked}
          class:fx-menu__danger={item.danger}
          class:fx-menu__checked={item.checked}
          disabled={item.disabled}
          on:click={() => choose(item)}
        >
          <span>{item.label}</span>
          {#if item.keys}<kbd>{item.keys}</kbd>{/if}
        </button>
      {/if}
    {/each}
  </div>
{/if}
