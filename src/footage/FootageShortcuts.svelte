<script lang="ts">
  import { tick } from "svelte";
  import { X } from "lucide-svelte";
  import { FOOTAGE_SHORTCUTS, keyName } from "./shortcuts";

  export let open = false;
  export let onClose: () => void;

  const mac =
    typeof navigator !== "undefined" &&
    /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

  let panel: HTMLDivElement | null = null;
  $: if (open) void tick().then(() => panel?.focus());

  function keydown(event: KeyboardEvent): void {
    if (!open) return;
    if (event.key === "Escape" || event.key === "?") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  }
</script>

<svelte:window on:keydown|capture={keydown} />

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="fx-keys-backdrop" on:click={onClose}>
    <div
      class="fx-keys"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fx-keys-title"
      tabindex="-1"
      bind:this={panel}
      on:click|stopPropagation
    >
      <header>
        <h2 id="fx-keys-title">Keyboard shortcuts</h2>
        <p>Everything here works by hand, free, no AI needed.</p>
        <button
          type="button"
          class="fx-keys__close"
          aria-label="Close"
          on:click={onClose}><X size={16} /></button
        >
      </header>
      <div class="fx-keys__grid">
        {#each FOOTAGE_SHORTCUTS as group (group.title)}
          <section>
            <h3>{group.title}</h3>
            <ul>
              {#each group.shortcuts as shortcut, index (index)}
                <li>
                  <span>{shortcut.label}</span>
                  <span class="fx-keys__keys">
                    {#each shortcut.keys as combo, alt (alt)}
                      {#if alt > 0}<i>or</i>{/if}
                      {#each combo as key, k (k)}<kbd>{keyName(key, mac)}</kbd
                        >{/each}
                    {/each}
                  </span>
                </li>
              {/each}
            </ul>
          </section>
        {/each}
      </div>
    </div>
  </div>
{/if}
