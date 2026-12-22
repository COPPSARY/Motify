<script lang="ts" context="module">
  /** Whether the prompt is open stays as you move between selections. */
  const remembered = { open: false };
</script>

<script lang="ts">
  import { tick } from "svelte";
  import { ArrowUp, Loader2, MessageSquare, Pencil, X } from "lucide-svelte";

  /** What is selected, as the chat names it. */
  export let selection: Array<{ id: string; label: string }> = [];
  export let messages: Array<{ role: "user" | "assistant"; text: string }> = [];
  export let busy = false;
  export let activity = "";
  export let canWrite = true;
  export let onInstruct: (instruction: string) => void;
  /** Leaves the selection, so the full chat shows. */
  export let onOpenChat: () => void;

  let open = remembered.open;
  let draft = "";
  let input: HTMLTextAreaElement | null = null;
  /** Messages there were when this box last sent, so only its answer shows. */
  let sentAt = -1;

  $: subject =
    selection.length === 1
      ? (selection[0]?.label ?? "this")
      : `these ${selection.length} parts`;
  $: reply =
    sentAt >= 0
      ? [...messages.slice(sentAt)]
          .reverse()
          .find((m) => m.role === "assistant")?.text
      : undefined;

  async function toggle(): Promise<void> {
    open = !open;
    remembered.open = open;
    if (open) {
      await tick();
      input?.focus();
    }
  }

  function send(): void {
    const text = draft.trim();
    if (!text || busy || !canWrite) return;
    sentAt = messages.length;
    draft = "";
    onInstruct(text);
  }

  function keydown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      send();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      open = false;
      remembered.open = false;
    }
  }
</script>

<div class="fx-ask" class:fx-ask--open={open}>
  {#if open}
    <form class="fx-ask__form" on:submit|preventDefault={send}>
      <header class="fx-ask__head">
        <span><Pencil size={13} /> Edit {subject} with AI</span>
        <button
          type="button"
          class="fx-ask__icon"
          title="Close (Esc)"
          aria-label="Close the AI prompt"
          on:click={toggle}><X size={14} /></button
        >
      </header>
      <div class="fx-ask__box">
        <textarea
          bind:this={input}
          bind:value={draft}
          rows="2"
          lang="km"
          aria-label={`Tell the AI what to change in ${subject}`}
          placeholder={`What should change in ${subject}?`}
          disabled={busy || !canWrite}
          on:keydown={keydown}
        ></textarea>
        <button
          type="submit"
          class="fx-ask__send"
          aria-label="Send"
          title="Send (Enter)"
          disabled={!draft.trim() || busy || !canWrite}
          ><ArrowUp size={15} /></button
        >
      </div>
      {#if busy}
        <p class="fx-ask__status" role="status">
          <Loader2 size={12} class="fx-spin" />
          {activity || "Working"}…
        </p>
      {:else if reply}
        <p class="fx-ask__reply">{reply}</p>
      {/if}
      <footer class="fx-ask__foot">
        <small>10 credits per edit · by hand is free</small>
        <button type="button" class="fx-ask__link" on:click={onOpenChat}
          ><MessageSquare size={12} /> Full chat</button
        >
      </footer>
    </form>
  {:else}
    <button
      type="button"
      class="fx-ask__open"
      title={`Ask the AI to change ${subject}`}
      on:click={toggle}
    >
      <Pencil size={13} />
      <span>Edit with AI</span>
      {#if busy}<Loader2 size={13} class="fx-spin" />{/if}
    </button>
  {/if}
</div>
