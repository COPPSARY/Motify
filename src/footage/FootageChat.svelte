<script lang="ts">
  import PromptEnhanceButton from "../ui/prompt-assist/PromptEnhanceButton.svelte";
  import PickMenu from "../ui/cloud/PickMenu.svelte";
  import { tick } from "svelte";
  import { uploadAsset } from "../api/assets";
  import {
    ArrowUp,
    Captions,
    ImagePlus,
    Loader2,
    ChevronDown,
    Clapperboard,
    Film,
    Sparkles,
    Type,
    X,
  } from "lucide-svelte";
  import TiffyMark from "../ui/cloud/TiffyMark.svelte";
  import ModelPicker from "../ui/cloud/ModelPicker.svelte";
  import { FREE_MODEL, type GenerationModel } from "../cloud/models";

  /**
   * The footage editor's chat: the right column of a footage project, where the
   * person asks for changes in words. It looks and behaves like Tiffy's chat;
   * the tools for editing by hand are in the left column (FootagePanel).
   */

  export let messages: Array<{
    role: "user" | "assistant";
    text: string;
    credits?: number;
    /** With a question, the answers the person can tap. */
    choices?: string[];
  }>;
  /** The AI asked before the first cut: the person can answer before any cut exists. */
  export let answering = false;
  /** An AI request is running. */
  export let busy = false;
  /** What it is doing, shown while busy. */
  export let activity = "";
  export let clipCount = 0;
  export let clipsReady = 0;
  /** Whether a cut exists yet; before it does, the brief form is open. */
  export let hasCut = false;
  export let brief = "";
  /**
   * What is selected in the timeline or the preview. A message sent with a
   * selection is about those parts only.
   */
  export let selection: Array<{
    id: string;
    kind: "clip" | "title" | "caption";
    label: string;
  }> = [];
  export let onDeselect: (id: string) => void = () => undefined;
  export let onClearSelection: () => void = () => undefined;
  /** Where attached pictures are uploaded. */
  export let workspaceId = "";
  /** An instruction, with the pictures attached to it (a logo, a product photo). */
  export let onInstruct: (instruction: string, assetIds: string[]) => void;
  export let onRoughCut: (options: {
    brief: string;
    /** The length asked for; null lets the AI choose it. */
    seconds: number | null;
    captionLanguage: string;
    music: boolean;
    voiceover: boolean;
    /** Pictures attached in the chat, used in the cut. */
    assetIds: string[];
  }) => void;

  /** The model the AI edits with; on the free plan it is Claude Sonnet 5.5 and the others are locked. */
  export let model: GenerationModel = FREE_MODEL;
  export let modelLocked = true;
  export let onSelectModel: (model: GenerationModel) => void = () => undefined;
  export let onUpgradeModel: () => void = () => undefined;

  let draft = "";
  let input: HTMLTextAreaElement;
  let list: HTMLDivElement;
  let recutOpen = !hasCut && clipCount > 0;
  /** Once they open or close the cut card themselves, it stays how they left it. */
  let recutTouched = false;
  // The cut card appears on its own once there are clips to cut, never in an empty editor.
  $: if (!recutTouched) recutOpen = !hasCut && clipCount > 0;
  let recutBrief = brief;
  let captionLanguage = "auto";

  // What people most often ask next, for one clip or for several.
  const ONE_CLIP = [
    "Cut the pauses and filler words",
    "Add a hook title in the first two seconds",
    "Keep it under 30 seconds",
    "Add B-roll where I mention something",
    "End with a call to action",
  ];
  const MANY_CLIPS = [
    "Pick the best take of each line",
    "Open with the strongest shot",
    "Make it faster and more energetic",
    "Cut the pauses and filler words",
    "End with a call to action",
  ];
  $: SUGGESTIONS = clipCount > 1 ? MANY_CLIPS : ONE_CLIP;

  // New messages scroll into view, as in Tiffy.
  $: if (list && (messages.length || busy))
    void tick().then(() => list.scrollTo({ top: list.scrollHeight }));

  // ---- pictures ---------------------------------------------------------------------
  interface Picture {
    key: string;
    preview: string;
    assetId?: string;
    error?: string;
  }
  let pictures: Picture[] = [];
  let pictureInput: HTMLInputElement;
  $: uploadingPictures = pictures.some(
    (picture) => !picture.assetId && !picture.error,
  );

  async function attach(files: Iterable<File>): Promise<void> {
    const images = [...files].filter((file) =>
      /^image\/(png|jpeg|webp|gif)$/.test(file.type),
    );
    for (const file of images.slice(0, Math.max(0, 4 - pictures.length))) {
      const picture: Picture = {
        key: `${file.name}-${Math.random()}`,
        preview: URL.createObjectURL(file),
      };
      pictures = [...pictures, picture];
      try {
        picture.assetId = await uploadAsset(workspaceId, file);
      } catch (error) {
        picture.error =
          error instanceof Error ? error.message : "Upload failed";
      }
      pictures = [...pictures];
    }
  }

  /**
   * The pictures on the clipboard. A screenshot or a picture copied from a page
   * comes as a file item; some browsers leave `files` empty for it.
   */
  function clipboardPictures(data: DataTransfer | null): File[] {
    if (!data) return [];
    const fromItems = [...data.items]
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .flatMap((item) => item.getAsFile() ?? []);
    return fromItems.length > 0
      ? fromItems
      : [...data.files].filter((file) => file.type.startsWith("image/"));
  }

  function paste(event: ClipboardEvent): void {
    const files = clipboardPictures(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    void attach(files);
  }

  /**
   * Ctrl+V anywhere in the editor attaches a copied picture to the next
   * message, not only with the cursor in the message box.
   */
  function pasteAnywhere(event: ClipboardEvent): void {
    if (event.defaultPrevented || busy) return;
    const target = event.target as HTMLElement | null;
    // Text being pasted into another field stays there.
    if (
      target?.closest("input, textarea, [contenteditable]") &&
      target !== input
    )
      return;
    const files = clipboardPictures(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    void attach(files);
    input?.focus();
  }

  function detach(picture: Picture): void {
    URL.revokeObjectURL(picture.preview);
    pictures = pictures.filter((item) => item !== picture);
  }

  function send(text = draft): void {
    const value = text.trim();
    if (!value || busy || uploadingPictures) return;
    onInstruct(
      value,
      pictures.flatMap((picture) => (picture.assetId ? [picture.assetId] : [])),
    );
    pictures.forEach((picture) => URL.revokeObjectURL(picture.preview));
    pictures = [];
    draft = "";
    resize();
  }

  function resize(): void {
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
  }

  function keydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      send();
    }
  }

  /** True while Enhance is rewriting the re-cut brief; the cut waits for the new text. */
  let enhancingBrief = false;

  function recut(): void {
    if (busy || clipCount === 0 || uploadingPictures || enhancingBrief) return;
    onRoughCut({
      brief: recutBrief,
      // The AI picks the length; music and voice-over are not offered yet.
      seconds: null,
      captionLanguage,
      music: false,
      voiceover: false,
      assetIds: pictures.flatMap((picture) =>
        picture.assetId ? [picture.assetId] : [],
      ),
    });
    pictures.forEach((picture) => URL.revokeObjectURL(picture.preview));
    pictures = [];
    recutOpen = false;
  }

  /** Messages can be typed once there is a cut, or to answer a question before it. */
  $: canWrite = hasCut || answering;
</script>

<svelte:window on:paste={pasteAnywhere} />

<aside class="me-properties-panel fx-chat-column" aria-label="Edit with AI">
  <section class="ai-chat-panel fx-chat">
    <header class="ai-chat-header">
      <TiffyMark size={24} />
      <span class="ai-chat-identity">
        <strong>Tiffy</strong>
        <small>Edits your footage · every change can be undone</small>
      </span>
      {#if !hasCut}
        <!-- Before the first cut only: shows or hides the "Cut my video" form. -->
        <button
          type="button"
          class="ai-chat-history fx-recut-toggle"
          class:is-open={recutOpen}
          aria-pressed={recutOpen}
          title="Cut my video with AI"
          aria-label="Cut my video with AI"
          on:click={() => {
            recutTouched = true;
            recutOpen = !recutOpen;
          }}><Clapperboard size={16} /></button
        >
      {/if}
    </header>

    {#if recutOpen && !hasCut}
      <form class="fx-recut" on:submit|preventDefault={recut}>
        <div class="fx-recut__head">
          <strong>{hasCut ? "Re-cut from a brief" : "Cut my video"}</strong>
          <small>{clipsReady}/{clipCount} clips ready</small>
        </div>
        <textarea
          rows="3"
          lang="km"
          bind:value={recutBrief}
          readonly={enhancingBrief}
          class:pa-busy={enhancingBrief}
          placeholder="A Khmer promotional video for my new coffee menu: the best drinks, the price, and how to order."
        ></textarea>
        <div class="fx-recut__row">
          <PickMenu
            variant="field"
            label="Subtitles"
            bind:value={captionLanguage}
            options={[
              { value: "km", label: "Khmer subtitles" },
              { value: "km+en", label: "Khmer + English" },
              { value: "en", label: "English subtitles" },
              { value: "auto", label: "As spoken" },
              { value: "none", label: "No subtitles" },
            ]}
          />
        </div>
        <div class="pa-submit-row">
          <PromptEnhanceButton
            value={recutBrief}
            surface="footage"
            disabled={busy}
            bind:enhancing={enhancingBrief}
            attachments={{
              images: pictures.length,
              videos: clipCount,
              audio: 0,
            }}
            images={pictures.map((picture, index) => ({
              name: `picture-${index + 1}`,
              role: "asset" as const,
              src: picture.preview,
            }))}
            onApply={(text) => (recutBrief = text)}
          />
          <button
            type="submit"
            class="fx-primary"
            disabled={busy || clipCount === 0 || enhancingBrief}
          >
            <Sparkles size={14} />
            {hasCut ? "Re-cut with AI" : "Create the first cut"}
          </button>
        </div>
        <p class="fx-hint">
          {hasCut
            ? "This replaces the current cut; Undo brings it back. "
            : ""}10 credits.
        </p>
      </form>
    {/if}

    <div class="ai-chat-messages" aria-live="polite" bind:this={list}>
      {#if messages.length === 0 && clipCount === 0}
        <div class="ai-chat-message assistant">
          Add clips and I can cut them for you: pick the best takes, drop the
          silences and caption every word. Or edit by hand; that’s always free.
        </div>
      {:else if messages.length === 0}
        <div class="ai-chat-message assistant">
          Tell me what to change in your video: what to cut, which shots to use,
          the pace, the captions or the titles. You can also trim, split and
          move clips yourself in the timeline.
        </div>
      {/if}
      {#each messages as message, index (index)}
        <div
          class="ai-chat-message"
          class:assistant={message.role === "assistant"}
          class:user={message.role === "user"}
        >
          <div>{message.text}</div>
          {#if message.role === "assistant" && message.choices?.length && index === messages.length - 1 && !busy}
            <div class="fx-choices" role="group" aria-label="Answers">
              {#each message.choices as choice (choice)}
                <button type="button" on:click={() => send(choice)}
                  >{choice}</button
                >
              {/each}
            </div>
          {/if}
          {#if message.role === "assistant" && message.credits}
            <div class="ai-message-credits">Used {message.credits} credits</div>
          {/if}
        </div>
      {/each}
      {#if busy}
        <details class="ai-chat-activity" open>
          <summary aria-live="polite">
            <span class="ai-chat-activity-spinner" aria-hidden="true"></span>
            <span>{activity || "Working"}…</span>
            <ChevronDown size={14} aria-hidden="true" />
          </summary>
        </details>
      {/if}
    </div>

    {#if hasCut && !busy}
      <div class="fx-suggestions" aria-label="Suggestions">
        {#each SUGGESTIONS as suggestion (suggestion)}
          <button type="button" on:click={() => send(suggestion)}
            >{suggestion}</button
          >
        {/each}
      </div>
    {/if}

    <p class="fx-price">
      Each AI edit costs 10 credits · editing by hand is free
    </p>
    <form
      class="ai-chat-composer"
      on:submit|preventDefault={() => send()}
      on:dragover|preventDefault
      on:drop|preventDefault={(event) =>
        void attach(event.dataTransfer?.files ?? [])}
    >
      {#if pictures.length > 0}
        <div class="fx-pictures" aria-label="Attached pictures">
          {#each pictures as picture (picture.key)}
            <span
              class="fx-picture"
              class:fx-picture--error={picture.error}
              title={picture.error ?? "Attached picture"}
            >
              <img src={picture.preview} alt="" />
              {#if !picture.assetId && !picture.error}<span
                  class="fx-picture__busy"
                  ><Loader2 size={12} class="fx-spin" /></span
                >{/if}
              <button
                type="button"
                aria-label="Remove picture"
                on:click={() => detach(picture)}><X size={10} /></button
              >
            </span>
          {/each}
        </div>
      {/if}
      {#if selection.length > 0}
        <div class="fx-focus" aria-label="Selected parts">
          <span class="fx-focus__label">Editing</span>
          {#each selection as item (item.id)}
            <span class="fx-focus__chip" title={item.label}>
              {#if item.kind === "clip"}<Film
                  size={11}
                />{:else if item.kind === "title"}<Type
                  size={11}
                />{:else}<Captions size={11} />{/if}
              <span>{item.label}</span>
              <button
                type="button"
                aria-label={`Unselect ${item.label}`}
                on:click={() => onDeselect(item.id)}><X size={11} /></button
              >
            </span>
          {/each}
          {#if selection.length > 1}
            <button
              type="button"
              class="fx-focus__clear"
              on:click={onClearSelection}>Clear</button
            >
          {/if}
        </div>
      {/if}
      <textarea
        class="ai-composer-input"
        aria-label="Tell Tiffy what to change"
        rows="1"
        lang="km"
        placeholder={answering
          ? "Tap an answer above, or type your own"
          : !hasCut
            ? "Cut the video first, then ask for changes"
            : selection.length > 0
              ? `What should change in ${selection.length === 1 ? "this part" : `these ${selection.length} parts`}?`
              : "What should we change? Select clips or text to change just them."}
        bind:this={input}
        bind:value={draft}
        on:input={resize}
        on:keydown={keydown}
        on:paste={paste}
        disabled={busy || !canWrite}
      ></textarea>
      <div class="ai-composer-bar">
        <button
          type="button"
          class="fx-attach"
          title="Attach a picture (a logo, a product photo), or paste one"
          aria-label="Attach a picture"
          disabled={busy || !canWrite || pictures.length >= 4}
          on:click={() => pictureInput.click()}><ImagePlus size={16} /></button
        >
        <input
          bind:this={pictureInput}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          on:change={(event) => {
            void attach((event.currentTarget as HTMLInputElement).files ?? []);
            (event.currentTarget as HTMLInputElement).value = "";
          }}
        />
        <span class="fx-model">
          <ModelPicker
            value={model}
            locked={modelLocked}
            disabled={busy || !canWrite}
            align="end"
            onSelect={onSelectModel}
            onUpgrade={onUpgradeModel}
          />
        </span>
        <button
          class="ai-composer-send"
          aria-label="Send to Tiffy"
          disabled={!draft.trim() || busy || !canWrite || uploadingPictures}
          type="submit"><ArrowUp size={17} aria-hidden="true" /></button
        >
      </div>
    </form>
  </section>
</aside>
