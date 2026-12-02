<script lang="ts">
  import { t } from "../../i18n";
  import { tick } from "svelte";
  import {
    ArrowLeft,
    ArrowUp,
    ChevronDown,
    Clock,
    Dna,
    Film,
    History,
    Image as ImageIcon,
    Images,
    Music,
    Plus,
    Upload,
    Wand2,
    RotateCcw,
    X,
  } from "lucide-svelte";
  import FilmQueueCard from "./FilmQueueCard.svelte";
  import TiffyMark from "./TiffyMark.svelte";
  import PromptEnhanceButton from "../prompt-assist/PromptEnhanceButton.svelte";
  import { countAttachments } from "../../api/prompt-assist";
  import { activeFilmRequest } from "../../stores/film-requests";
  import VersionsPanel from "./VersionsPanel.svelte";
  import ModelPicker from "./ModelPicker.svelte";
  import { FREE_MODEL, type GenerationModel } from "../../cloud/models";
  import type { AudioTrack, ProjectsApi } from "../../cloud/projects-api";
  import { formatCredits } from "../../api/credits";
  import { lengthLimitTip, lengthWarning } from "../../cloud/film-limits";
  import { generationProgressView } from "../../stores/generation-progress";
  import { generationStore } from "../../stores/generation";
  import {
    creditBalance,
    creditEstimate,
    promptOutOfCredits,
  } from "../../stores/credits";
  import type {
    AssetIntent,
    LocalAssetReference,
  } from "../../stores/local-assets";
  import type { BrandProfileSummary } from "../../cloud/brand-dna";

  interface MessageAttachment {
    id: string;
    name: string;
    previewUrl?: string;
    intent?: AssetIntent;
    /** A song scoring the film, or a clip, rather than an image placed in it. */
    kind?: "audio" | "video";
  }

  interface AssistantMessage {
    role: "assistant" | "user";
    text: string;
    attachments?: MessageAttachment[];
    /** What the request this reply answered was charged, in credits. */
    credits?: number;
  }

  export let assistantMessages: AssistantMessage[];
  export let assistantDraft: string;
  export let composerInput: HTMLTextAreaElement;
  export let activityVerb: string;
  export let classifiedAssets: LocalAssetReference[];
  export let stagedPreviews: Record<string, string>;
  /** The attached images the enhancer looks at: staged previews, by how each was attached. */
  $: enhanceImages = classifiedAssets
    .filter(
      (asset) =>
        asset.mimeType.startsWith("image/") && stagedPreviews[asset.id],
    )
    .map((asset) => ({
      name: asset.name,
      role:
        asset.intent === "reference"
          ? ("reference" as const)
          : ("asset" as const),
      src: stagedPreviews[asset.id]!,
    }));
  export let uploadingMedia: boolean;
  export let uploadProgress: number;
  export let uploadPreview: string | null;
  export let uploadName: string;
  export let isErrorMessage: (text: string) => boolean;
  export let handleFixError: (message: string) => Promise<void>;
  /** A transient failure: offer to resend the same request instead of Fix. */
  export let isRetryMessage: (text: string) => boolean = () => false;
  export let retryLastPrompt: () => Promise<void> = async () => {};
  export let removeStagedAsset: (asset: LocalAssetReference) => void;
  export let submitAssistant: (event: SubmitEvent) => Promise<void>;
  export let resizeComposer: () => void;
  export let composerKeydown: (event: KeyboardEvent) => void;
  export let handlePaste: (event: ClipboardEvent) => Promise<void>;
  export let onAttach: () => void;
  /** Songs chosen for the next message; they are sent with it and cleared. */
  export let selectedAudio: AudioTrack[] = [];
  export let removeSelectedAudio: (track: AudioTrack) => void = () => undefined;
  /** Files dropped on the panel: songs go to the library, images to the prompt. */
  export let onDropFiles: (files: File[]) => void = () => undefined;
  /**
   * One action offered above the composer for the open film, such as
   * re-animating a design imported from Photoshop; null shows none.
   */
  export let quickAction: {
    label: string;
    hint: string;
    run: () => void;
  } | null = null;
  /**
   * `hero` is the centered "what would you like to create?" prompt shown
   * before a video exists; `panel` is the chat that sits beside an open video.
   */
  export let variant: "panel" | "hero" = "panel";
  /** The model sent with every cloud generation. */
  export let generationModel: GenerationModel = FREE_MODEL;
  /** Cloud only: a local project runs on the browser's own provider key. */
  export let modelPicker = false;
  /** Without a paid plan only Free runs; Pro is locked and opens pricing. */
  export let modelLocked = true;
  export let onSelectModel: (model: GenerationModel) => void = () => undefined;
  export let onUpgradeModel: () => void = () => undefined;
  /** The longest film the plan allows, in seconds; null for no limit. Shown beside the prompt. */
  export let maxSeconds: number | null = null;
  export let onUpgradeLength: () => void = () => undefined;
  /** Long prompts get a time expectation while the run is active. */
  export let longGeneration = false;
  /** The open video's name, shown in the panel header. */
  export let title = "";
  /** Leaves the video for the home page; the header shows a back button when set. */
  export let onBack: (() => void) | null = null;
  /** The Brand DNA currently chosen for this video. */
  export let brandName: string | null = null;
  export let brandProfiles: BrandProfileSummary[] = [];
  export let selectedBrand: string | null = null;
  export let onSelectBrand: (id: string | null) => void | Promise<void> = () =>
    undefined;
  export let onManageBrand: () => void = () => undefined;
  /** Library pickers offered from the composer's add menu. */
  export let onOpenMusic: (() => void) | null = null;
  export let onOpenAssets: (() => void) | null = null;

  /** True while Enhance is rewriting the composer's prompt; nothing is sent until it is back. */
  let enhancingPrompt = false;

  /** Puts the enhanced prompt in the composer, sized to fit, with the cursor at its end. */
  async function applyAssistedPrompt(text: string): Promise<void> {
    assistantDraft = text;
    await tick();
    resizeComposer();
    composerInput?.focus();
    composerInput?.setSelectionRange(text.length, text.length);
  }
  /**
   * The open cloud video's history. Null for a local or unsaved video, which
   * has none; the header then shows no versions button.
   */
  export let versions: {
    api: Pick<ProjectsApi, "listVersions" | "updateVersion">;
    projectId: string;
    revision: number;
    onRestore: (revision: number) => Promise<void>;
    onDownload?: (revision: number) => Promise<void>;
  } | null = null;

  let versionsOpen = false;
  $: if (!versions) versionsOpen = false;

  let dragDepth = 0;
  let addMenuOpen = false;
  let addMenu: HTMLDivElement;
  let brandMenuOpen = false;
  let brandPicker: HTMLDivElement;
  let brandButton: HTMLButtonElement;
  $: hasLibraries = Boolean(onOpenMusic || onOpenAssets);
  $: accepting = !$generationStore.isActive && !uploadingMedia;
  $: dragOver = accepting && dragDepth > 0;
  /**
   * `$creditEstimate` is fixed for the deployment (see the store); it is
   * null on a deployment that is not charging for requests.
   */
  $: insufficientCredits =
    $creditEstimate !== null &&
    $creditBalance !== null &&
    $creditBalance < $creditEstimate.min;

  /**
   * Keeps the newest message and the run's progress in view: a long prompt
   * would otherwise push the progress below the fold, out of sight.
   */
  let messagesList: HTMLDivElement | undefined;
  $: void scrollToLatest(
    messagesList,
    assistantMessages.length,
    $generationStore.isActive,
  );

  async function scrollToLatest(
    list: HTMLDivElement | undefined,
    ..._changes: unknown[]
  ): Promise<void> {
    if (!list) return;
    await tick();
    list.scrollTop = list.scrollHeight;
  }

  const activitySteps = [
    "Reading your brief",
    "Writing the film",
    "Checking the result",
  ] as const;
  // The voice-over and a fix after a failed check are part of writing the film.
  const WRITING_PHASES = [
    "Recording the voice-over",
    "Fixing what the check found",
  ];
  $: activityStepIndex = WRITING_PHASES.includes(activityVerb)
    ? 1
    : Math.max(
        0,
        activitySteps.findIndex((step) => step === activityVerb),
      );
  $: lengthNote = lengthWarning(assistantDraft, maxSeconds);

  function carriesFiles(event: DragEvent): boolean {
    return Boolean(event.dataTransfer?.types.includes("Files"));
  }

  function onDragEnter(event: DragEvent): void {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepth += 1;
  }

  function onDragOver(event: DragEvent): void {
    if (!carriesFiles(event)) return;
    // Cancelling the default is what stops the browser opening the dropped file.
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = accepting ? "copy" : "none";
    }
  }

  function onDragLeave(): void {
    dragDepth = Math.max(0, dragDepth - 1);
  }

  function onDrop(event: DragEvent): void {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    const files = [...(event.dataTransfer?.files ?? [])];
    if (accepting && files.length > 0) onDropFiles(files);
  }

  function addClicked(): void {
    if (hasLibraries) {
      addMenuOpen = !addMenuOpen;
    } else onAttach();
  }

  function pickFromMenu(action: (() => void) | null): void {
    addMenuOpen = false;
    action?.();
  }

  function closeMenus(event: PointerEvent): void {
    if (addMenuOpen && !addMenu?.contains(event.target as Node)) {
      addMenuOpen = false;
    }
    if (brandMenuOpen && !brandPicker?.contains(event.target as Node))
      brandMenuOpen = false;
  }
</script>

<svelte:window on:pointerdown={closeMenus} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  class="ai-chat-panel"
  class:is-hero={variant === "hero"}
  class:is-drag-over={dragOver}
  data-drop-hint={$t.tiffy.dropHint}
  aria-label="Tiffy"
  data-tour={variant === "panel" ? "tiffy" : undefined}
  data-ph-no-autocapture
  on:dragenter={onDragEnter}
  on:dragover={onDragOver}
  on:dragleave={onDragLeave}
  on:drop={onDrop}
>
  {#if variant === "hero"}
    <h1 class="ai-hero-title">{$t.tiffy.heroTitle}</h1>
  {:else}
    <header class="ai-chat-header" class:has-history={Boolean(versions)}>
      {#if onBack}
        <button
          type="button"
          class="ai-chat-back"
          data-tour="home"
          aria-label={$t.tiffy.backHome}
          title={$generationStore.isActive
            ? $t.tiffy.stillWorking
            : $t.tiffy.backHome}
          disabled={$generationStore.isActive}
          on:click={() => onBack?.()}><ArrowLeft size={17} /></button
        >
      {:else}
        <TiffyMark size={24} />
      {/if}
      <span class="ai-chat-identity">
        <strong>{title || "Tiffy"}</strong>
        <small>{$t.tiffy.livePreview}</small>
      </span>
      {#if versions}
        <button
          type="button"
          class="ai-chat-history"
          class:is-open={versionsOpen}
          aria-label={versionsOpen ? $t.tiffy.backToChat : $t.tiffy.versions}
          aria-pressed={versionsOpen}
          title={$t.tiffy.versions}
          on:click={() => (versionsOpen = !versionsOpen)}
          ><History size={16} /></button
        >
      {/if}
    </header>
  {/if}
  {#if variant === "panel" && versionsOpen && versions}
    <VersionsPanel
      api={versions.api}
      projectId={versions.projectId}
      revision={versions.revision}
      busy={$generationStore.isActive}
      onRestore={async (revision) => {
        await versions?.onRestore(revision);
        versionsOpen = false;
      }}
      onDownload={versions.onDownload ?? null}
      onClose={() => (versionsOpen = false)}
    />
  {:else if variant === "panel"}
    <div class="ai-chat-messages" aria-live="polite" bind:this={messagesList}>
      {#if assistantMessages.length === 0}
        <div class="ai-chat-message assistant">
          {$t.tiffy.intro}
        </div>
      {/if}
      {#each assistantMessages as message}
        <div
          class:assistant={message.role === "assistant"}
          class:user={message.role === "user"}
          class:is-error={message.role === "assistant" &&
            (isErrorMessage(message.text) || isRetryMessage(message.text))}
          class="ai-chat-message"
        >
          {#if message.attachments?.length}
            <div class="ai-message-attachments">
              {#each message.attachments as attachment (attachment.id)}
                <span
                  class="ai-message-attachment"
                  class:is-image={Boolean(attachment.previewUrl)}
                  title={attachment.name}
                >
                  {#if attachment.previewUrl && attachment.kind === "video"}
                    <!-- The first frame stands for the clip; it never plays here. -->
                    <video
                      class="ai-message-attachment-image"
                      src={attachment.previewUrl}
                      muted
                      playsinline
                      preload="metadata"
                      aria-label={attachment.name}
                    ></video>
                  {:else if attachment.previewUrl}
                    <img
                      class="ai-message-attachment-image"
                      src={attachment.previewUrl}
                      alt={attachment.name}
                    />
                  {:else}
                    <span
                      class="ai-message-attachment-thumb ai-attachment-fallback"
                      aria-hidden="true"
                      >{#if attachment.kind === "audio"}<Music
                          size={12}
                        />{:else}<ImageIcon size={12} />{/if}</span
                    >
                  {/if}
                  {#if !attachment.previewUrl}
                    <span class="ai-message-attachment-name"
                      >{attachment.name}</span
                    >
                  {/if}
                </span>
              {/each}
            </div>
          {/if}
          <div>{message.text}</div>
          {#if message.role === "assistant" && message.credits}
            <div class="ai-message-credits">
              {`${$t.tiffy.used} ${formatCredits(message.credits)} ${$t.tiffy.credits}`}
            </div>
          {/if}
          {#if message.role === "assistant" && isErrorMessage(message.text)}
            <button
              class="ai-fix-btn"
              disabled={$generationStore.isActive}
              on:click={() => handleFixError(message.text)}
            >
              <Wand2 size={12} />
              {$t.tiffy.fix}
            </button>
          {/if}
          {#if message.role === "assistant" && isRetryMessage(message.text)}
            <button
              class="ai-fix-btn"
              disabled={$generationStore.isActive}
              on:click={() => retryLastPrompt()}
            >
              <RotateCcw size={12} />
              {$t.tiffy.retry}
            </button>
          {/if}
        </div>
      {/each}
      {#if $activeFilmRequest}
        {#key $activeFilmRequest.id}
          <FilmQueueCard request={$activeFilmRequest} />
        {/key}
      {/if}
      {#if $generationStore.isActive}
        <details class="ai-chat-activity" open>
          <summary aria-live="polite">
            <span class="ai-chat-activity-spinner" aria-hidden="true"></span>
            <span>{activityVerb}…</span>
            <ChevronDown size={14} aria-hidden="true" />
          </summary>
          {#if $generationProgressView?.eta}
            <p class="ai-chat-activity-eta">
              {$generationProgressView.eta} · {$generationProgressView.elapsed}
            </p>
          {:else if longGeneration}
            <p>
              {$t.tiffy.takesMinutes}
            </p>
          {/if}
          <ol aria-label={$t.tiffy.progressAria}>
            {#each activitySteps as step, index}
              <li
                class:is-complete={index < activityStepIndex}
                class:is-active={index === activityStepIndex}
                aria-current={index === activityStepIndex ? "step" : undefined}
              >
                <span class="ai-chat-step-marker" aria-hidden="true"
                ></span>{step}
              </li>
            {/each}
          </ol>
        </details>
      {/if}
    </div>
  {/if}
  {#if classifiedAssets.length > 0}
    <div class="ai-chat-attachments" aria-label={$t.tiffy.attachedAria}>
      {#each classifiedAssets as asset (asset.id)}
        <span
          class="ai-attachment"
          class:is-reference={asset.intent === "reference"}
          title={`${asset.name} — ${asset.intent === "reference" ? "reference" : asset.intent === "asset" ? "project media" : "intent inferred from your prompt"}`}
        >
          {#if stagedPreviews[asset.id] && asset.mimeType.startsWith("video/")}
            <video
              class="ai-attachment-thumb"
              src={stagedPreviews[asset.id]}
              muted
              playsinline
              preload="metadata"
              aria-label={asset.name}
            ></video>
          {:else if stagedPreviews[asset.id]}
            <img
              class="ai-attachment-thumb"
              src={stagedPreviews[asset.id]}
              alt={asset.name}
            />
          {:else}
            <span class="ai-attachment-thumb ai-attachment-fallback"
              >{#if asset.mimeType.startsWith("video/")}<Film
                  size={11}
                />{:else}<ImageIcon size={11} />{/if}</span
            >
          {/if}
          <span class="ai-attachment-name">{asset.name}</span>
          <span class="ai-attachment-intent-tag"
            >{asset.intent === "reference"
              ? $t.tiffy.reference
              : asset.intent === "asset"
                ? $t.tiffy.media
                : $t.tiffy.auto}</span
          >
          <button
            class="ai-attachment-remove"
            type="button"
            aria-label={`Remove ${asset.name}`}
            disabled={$generationStore.isActive}
            on:click={() => removeStagedAsset(asset)}><X size={11} /></button
          >
        </span>
      {/each}
    </div>
  {/if}
  {#if selectedAudio.length > 0}
    <div class="ai-chat-attachments" aria-label={$t.tiffy.musicAria}>
      {#each selectedAudio as track (track.id)}
        <span
          class="ai-attachment is-music"
          title={`${track.title} — soundtrack for this film`}
        >
          <span class="ai-attachment-thumb ai-attachment-fallback"
            ><Music size={11} /></span
          >
          <span class="ai-attachment-name">{track.title}</span>
          <span class="ai-attachment-intent-tag">{$t.tiffy.music}</span>
          <button
            class="ai-attachment-remove"
            type="button"
            aria-label={`Remove ${track.title}`}
            disabled={$generationStore.isActive}
            on:click={() => removeSelectedAudio(track)}><X size={11} /></button
          >
        </span>
      {/each}
    </div>
  {/if}
  {#if uploadingMedia}
    <div class="ai-upload-progress" role="status" aria-live="polite">
      {#if uploadPreview}
        <img class="ai-upload-thumb" src={uploadPreview} alt={uploadName} />
      {:else}
        <span class="ai-upload-thumb ai-attachment-fallback"
          ><ImageIcon size={16} /></span
        >
      {/if}
      <div class="ai-upload-progress-body">
        <span
          >{`${$t.tiffy.uploading} ${uploadName || $t.tiffy.image} — ${uploadProgress}%`}</span
        >
        <progress
          value={uploadProgress}
          max="100"
          aria-label={`Image upload ${uploadProgress}%`}
        ></progress>
      </div>
      <span>{$t.tiffy.uploading} {$t.tiffy.image} — {uploadProgress}%</span>
      <progress
        value={uploadProgress}
        max="100"
        aria-label={`Image upload ${uploadProgress}%`}
      ></progress>
    </div>
  {/if}
  {#if insufficientCredits}
    <p class="ai-composer-credit-hint is-low" role="status">
      {$t.tiffy.notEnough.replace("{n}", formatCredits($creditBalance ?? 0))}
    </p>
  {/if}
  {#if quickAction && variant === "panel"}
    <button
      type="button"
      class="ai-quick-action"
      title={quickAction.hint}
      disabled={$generationStore.isActive}
      on:click={quickAction.run}><Wand2 size={14} /> {quickAction.label}</button
    >
  {/if}
  <form
    class="ai-chat-composer"
    on:submit={(event) => {
      if (enhancingPrompt) {
        event.preventDefault();
        return;
      }
      if (insufficientCredits) {
        event.preventDefault();
        promptOutOfCredits();
        return;
      }
      return submitAssistant(event);
    }}
  >
    <div class="ai-composer-top">
      <div class="ai-brand-picker" bind:this={brandPicker}>
        <button
          type="button"
          class="ai-brand-chip"
          data-tour="brand"
          bind:this={brandButton}
          class:is-unset={!brandName}
          aria-label={$t.tiffy.chooseBrand}
          aria-expanded={brandMenuOpen}
          aria-haspopup="menu"
          title={$t.tiffy.chooseBrandHint}
          disabled={$generationStore.isActive}
          on:click={() => {
            brandMenuOpen = !brandMenuOpen;
            addMenuOpen = false;
          }}
          on:keydown={(event) => {
            if (event.key === "Escape") brandMenuOpen = false;
            if (event.key === "ArrowDown") {
              event.preventDefault();
              brandMenuOpen = true;
              void tick().then(() =>
                brandPicker
                  .querySelector<HTMLButtonElement>(".ai-brand-menu button")
                  ?.focus(),
              );
            }
          }}
        >
          <Dna size={14} /><span
            >{selectedBrand === null
              ? $t.tiffy.noBrand
              : (brandName ?? $t.tiffy.setUpBrand)}</span
          ><ChevronDown size={12} />
        </button>
        {#if brandMenuOpen}
          <div
            class="ai-brand-menu"
            role="menu"
            tabindex="-1"
            aria-label={$t.tiffy.brandProfiles}
            on:keydown={(event) => {
              if (event.key === "Escape") {
                brandMenuOpen = false;
                brandButton.focus();
              } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const buttons = [
                  ...brandPicker.querySelectorAll<HTMLButtonElement>(
                    ".ai-brand-menu button",
                  ),
                ];
                const index = buttons.findIndex(
                  (button) => button === document.activeElement,
                );
                buttons[
                  (index +
                    (event.key === "ArrowDown" ? 1 : -1) +
                    buttons.length) %
                    buttons.length
                ]?.focus();
              }
            }}
          >
            <button
              type="button"
              role="menuitemradio"
              aria-checked={selectedBrand === null}
              on:click={() => {
                brandMenuOpen = false;
                void onSelectBrand(null);
              }}>{$t.tiffy.noBrand} <span>{$t.tiffy.offUntil}</span></button
            >
            {#each brandProfiles as profile (profile.id)}
              <button
                type="button"
                role="menuitemradio"
                aria-checked={selectedBrand ===
                  (profile.isDefault ? "default" : profile.id)}
                on:click={() => {
                  brandMenuOpen = false;
                  void onSelectBrand(
                    profile.isDefault ? "default" : profile.id,
                  );
                }}>{profile.name}</button
              >
            {/each}
            <button
              type="button"
              role="menuitem"
              on:click={() => {
                brandMenuOpen = false;
                onManageBrand();
              }}>{$t.tiffy.manageBrand}</button
            >
          </div>
        {/if}
      </div>
      {#if maxSeconds !== null}
        <button
          type="button"
          class="ai-brand-chip ai-length-chip"
          aria-label={`Videos up to ${maxSeconds} seconds. ${lengthLimitTip(maxSeconds)}`}
          data-tooltip={lengthLimitTip(maxSeconds)}
          on:click={onUpgradeLength}
          ><Clock size={14} aria-hidden="true" /><span
            >{$t.tiffy.upTo.replace("{n}", String(maxSeconds))}</span
          ></button
        >
      {/if}
    </div>
    <textarea
      class="ai-composer-input"
      data-tour="prompt"
      aria-label={$t.tiffy.promptAria}
      rows={variant === "hero" ? 2 : 1}
      placeholder={variant === "hero"
        ? $t.tiffy.placeholderNew
        : $t.tiffy.placeholderEdit}
      bind:this={composerInput}
      bind:value={assistantDraft}
      on:input={resizeComposer}
      on:keydown={(event) => {
        // Enter sends; while Enhance is rewriting the prompt it waits for the new text.
        if (enhancingPrompt && event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          return;
        }
        composerKeydown(event);
      }}
      readonly={enhancingPrompt}
      class:pa-busy={enhancingPrompt}
      aria-busy={enhancingPrompt}
      on:paste={handlePaste}
      disabled={$generationStore.isActive}
    ></textarea>
    {#if lengthNote && !$generationStore.isActive}
      <p class="ai-length-warning" role="status">
        <Clock size={13} aria-hidden="true" />
        <span>{lengthNote}</span>
      </p>
    {/if}
    <div class="ai-composer-bar">
      <div class="ai-composer-add-wrap" bind:this={addMenu}>
        <button
          class="ai-composer-add"
          data-tour="attach"
          type="button"
          aria-label={$t.tiffy.attach}
          aria-haspopup={hasLibraries ? "menu" : undefined}
          aria-expanded={hasLibraries ? addMenuOpen : undefined}
          title={$t.tiffy.attachHint}
          disabled={uploadingMedia || $generationStore.isActive}
          on:click={addClicked}><Plus size={17} /></button
        >
        {#if addMenuOpen}
          <div class="ai-add-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              on:click={() => pickFromMenu(onAttach)}
              ><Upload size={15} /> {$t.tiffy.upload}</button
            >
            {#if onOpenAssets}
              <button
                type="button"
                role="menuitem"
                on:click={() => pickFromMenu(onOpenAssets)}
                ><Images size={15} /> {$t.tiffy.fromAssets}</button
              >
            {/if}
            {#if onOpenMusic}
              <button
                type="button"
                role="menuitem"
                on:click={() => pickFromMenu(onOpenMusic)}
                ><Music size={15} /> {$t.tiffy.fromMusic}</button
              >
            {/if}
          </div>
        {/if}
      </div>
      <!-- One group, so a phone can give the model its own row. -->
      <div class="ai-composer-options">
        {#if modelPicker}
          <ModelPicker
            value={generationModel}
            locked={modelLocked}
            disabled={$generationStore.isActive}
            onSelect={onSelectModel}
            onUpgrade={onUpgradeModel}
          />
        {/if}
      </div>
      <PromptEnhanceButton
        value={assistantDraft}
        surface="composer"
        disabled={$generationStore.isActive}
        bind:enhancing={enhancingPrompt}
        attachments={countAttachments(classifiedAssets, selectedAudio.length)}
        images={enhanceImages}
        onApply={applyAssistedPrompt}
      />
      <button
        class="ai-composer-send"
        aria-label={insufficientCredits
          ? $t.tiffy.sendNoCredits
          : $t.tiffy.send}
        disabled={(!assistantDraft.trim() && classifiedAssets.length === 0) ||
          $generationStore.isActive ||
          uploadingMedia ||
          enhancingPrompt}
        type="submit"
      >
        <ArrowUp size={17} aria-hidden="true" />
      </button>
    </div>
  </form>
</section>
