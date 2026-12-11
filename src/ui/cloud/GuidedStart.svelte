<script lang="ts">
  import PromptEnhanceButton from "../prompt-assist/PromptEnhanceButton.svelte";
  import { onDestroy, onMount, tick } from "svelte";
  import { get } from "svelte/store";
  import { lang, t } from "../../i18n";
  import { localizeTool } from "../../onboarding/guided-tools.km";
  import {
    ArrowLeft,
    ArrowRight,
    Clock,
    ImagePlus,
    LayoutList,
    Lock,
    Sparkles,
    X,
  } from "lucide-svelte";
  import { loadAssetObjectUrl } from "../../api/assets";
  import { formatCredits } from "../../api/credits";
  import {
    fetchPromptTemplates,
    type PromptTemplate,
  } from "../../api/prompt-templates";
  import { lengthLimitTip } from "../../cloud/film-limits";
  import type { Storyboard } from "../../cloud/projects-api";
  import type { CanvasAspect } from "../../composition/canvas-frame";
  import { ASPECT_NAMES } from "../../composition/aspect-names";
  import {
    ASPECT_OPTIONS,
    clampSeconds,
    estimateToolCredits,
    GUIDED_TOOLS,
    startTools,
    guideMessage,
    LANGUAGE_OPTIONS,
    LENGTH_PRESETS,
    MAX_SECONDS,
    MIN_SECONDS,
    missingInput,
    STORYBOARD_CREDITS,
    toolVideo,
    isTallLook,
    type GuidedFormat,
    type GuidedLanguage,
    type GuidedTool,
    type GuidedToolId,
    type GuideResult,
    type ImageSlot,
  } from "../../onboarding/guided-tools";
  import { creditEstimate } from "../../stores/credits";
  import type { AssetIntent } from "../../stores/local-assets";
  import {
    cachedPromptTemplates,
    rememberPromptTemplates,
  } from "./prompt-template-cache";
  import GuidedStoryboard from "./GuidedStoryboard.svelte";

  /** True while a tool's form is on screen; the page hides its composer then. */
  export let open = false;
  /** A generation is running, so nothing new can be started. */
  export let disabled = false;
  /** The selected Brand DNA: it says what the film is about and brings its logo. */
  export let brand: { name: string; logoAssetId: string | null } | null = null;
  /** Sends the request; false keeps the form open (signing in, say). */
  export let onGenerate: (result: GuideResult) => Promise<boolean>;
  export let onPick: (tool: GuidedTool) => void = () => undefined;
  /** Opens the full Prompt Templates page; without it the link is not shown. */
  export let onExplore: (() => void) | null = null;
  /**
   * Whether the list of tools shows while no form is open. The app turns it
   * off: the AI Video Editor leads, and a tool opens only when asked for.
   */
  export let tools = true;
  /** The longest film the plan allows, in seconds; null for no limit. Longer lengths are locked. */
  export let maxSeconds: number | null = null;
  /** Opens pricing, from a locked length. */
  export let onUpgrade: () => void = () => undefined;
  /**
   * Plans the storyboard for these choices, uploading the pictures, and says
   * which upload each picture became; null when it could not (signing in, say).
   * Without it there is no preview.
   */
  export let onStoryboard:
    | ((result: GuideResult) => Promise<{
        storyboard: Storyboard;
        uploads: ReadonlyMap<File, string>;
      } | null>)
    | null = null;

  interface Picked {
    file: File;
    url: string;
  }

  let templates: PromptTemplate[] = [];
  let tool: GuidedTool | null = null;
  let images: Record<AssetIntent, Picked[]> = { reference: [], asset: [] };
  /** Kept apart from the pictures, so the model is told which one is the logo. */
  let logo: Picked | null = null;
  let logoInput: HTMLInputElement;
  /** The picture being dragged to a new place in its own list. */
  let dragged: { intent: AssetIntent; index: number } | null = null;
  let aspect: CanvasAspect = "16:9";
  let seconds = 15;
  let customSeconds = "";
  let customLength = false;
  // The video is made in the language the app is in, until the form changes it.
  let language: GuidedLanguage = get(lang);
  let format: GuidedFormat = "scenes";
  let instructions = "";
  let triedGenerate = false;
  let sending = false;
  let brandLogoUrl: string | null = null;
  let brandLogoFor: string | null = null;
  let heading: HTMLHeadingElement | undefined;
  const inputs: Partial<Record<AssetIntent, HTMLInputElement>> = {};
  /**
   * The last storyboard and the choices it was planned for. Reopening it with
   * the same choices costs nothing; changing any of them plans a new one.
   */
  let board: {
    key: string;
    storyboard: Storyboard;
    uploads: ReadonlyMap<File, string>;
  } | null = null;
  let showBoard = false;
  let planning = false;

  $: open = tool !== null;
  // A plan read after the form opened, or one that ended, takes the length back inside it.
  $: if (maxSeconds !== null && (customLength || seconds > maxSeconds)) {
    customLength = false;
    seconds = Math.min(seconds, maxSeconds);
  }
  $: limitTip = maxSeconds === null ? null : lengthLimitTip(maxSeconds);
  $: lengthValue = customLength
    ? clampSeconds(Number.parseFloat(customSeconds))
    : seconds;
  $: price = estimateToolCredits(lengthValue ?? seconds, $creditEstimate);
  $: pictureCount =
    images.reference.length + images.asset.length + (logo ? 1 : 0);
  $: missing = tool
    ? missingInput(
        tool,
        {
          instructions,
          images: pictureCount,
          hasBrand: brand !== null,
        },
        $lang,
      )
    : null;
  $: slots = tool ? slotsOf(localizeTool(tool, $lang)) : [];
  $: boardPictures = board ? picturesOf(board.uploads) : new Map();
  $: void showBrandLogo(brand?.logoAssetId ?? null);

  onMount(() => {
    const cached = cachedPromptTemplates();
    if (cached) templates = cached;
    fetchPromptTemplates()
      .then((fresh) => {
        rememberPromptTemplates(fresh);
        templates = fresh;
      })
      .catch(() => {
        // Without templates the tools still work; they just show no demo.
      });
  });

  onDestroy(() => {
    clearImages();
    if (brandLogoUrl) URL.revokeObjectURL(brandLogoUrl);
  });

  function slotsOf(
    current: GuidedTool,
  ): { intent: AssetIntent; slot: ImageSlot }[] {
    const reference = { intent: "reference" as const, slot: current.reference };
    if (!current.placed) return [reference];
    const placed = { intent: "asset" as const, slot: current.placed };
    return current.lead === "asset" ? [placed, reference] : [reference, placed];
  }

  async function showBrandLogo(assetId: string | null) {
    if (assetId === brandLogoFor) return;
    brandLogoFor = assetId;
    if (brandLogoUrl) URL.revokeObjectURL(brandLogoUrl);
    brandLogoUrl = null;
    if (!assetId) return;
    try {
      const url = await loadAssetObjectUrl(assetId);
      if (brandLogoFor === assetId) brandLogoUrl = url;
      else URL.revokeObjectURL(url);
    } catch {
      // The Brand Kit logo is still used; only its thumbnail is missing.
    }
  }

  /** The demo videos play from the start, whatever the motion setting: they show what each tool makes. */
  function markReady(event: Event) {
    (event.currentTarget as HTMLVideoElement).dataset["ready"] = "true";
  }

  async function pick(next: GuidedTool) {
    tool = next;
    clearImages();
    board = null;
    showBoard = false;
    aspect = next.aspect;
    seconds = maxSeconds === null ? 15 : Math.min(15, maxSeconds);
    customLength = false;
    customSeconds = "";
    language = get(lang);
    format = next.formats?.[0]?.format ?? "scenes";
    instructions = "";
    triedGenerate = false;
    onPick(next);
    await tick();
    heading?.focus();
  }

  /** Opens a tool's form from outside, as the first-run flow does once it knows what they want to make. */
  export async function startWith(
    id: GuidedToolId,
    options: { instructions?: string } = {},
  ): Promise<void> {
    const found = GUIDED_TOOLS.find((candidate) => candidate.id === id);
    if (!found) return;
    await pick(found);
    if (options.instructions) instructions = options.instructions;
  }

  function back() {
    tool = null;
    clearImages();
    board = null;
    showBoard = false;
  }

  function clearImages() {
    for (const image of [...images.reference, ...images.asset]) {
      URL.revokeObjectURL(image.url);
    }
    images = { reference: [], asset: [] };
    if (logo) URL.revokeObjectURL(logo.url);
    logo = null;
  }

  function setLogo(files: readonly File[]) {
    const file = files.find((item) => item.type.startsWith("image/"));
    if (!file) return;
    if (logo) URL.revokeObjectURL(logo.url);
    logo = { file, url: URL.createObjectURL(file) };
  }

  function removeLogo() {
    if (logo) URL.revokeObjectURL(logo.url);
    logo = null;
  }

  function onLogoFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    setLogo(Array.from(input.files ?? []));
    input.value = "";
  }

  function onLogoDrop(event: DragEvent) {
    event.preventDefault();
    setLogo(Array.from(event.dataTransfer?.files ?? []));
  }

  function addImages(intent: AssetIntent, max: number, files: readonly File[]) {
    const room = max - images[intent].length;
    const accepted = files
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, Math.max(0, room));
    images = {
      ...images,
      [intent]: [
        ...images[intent],
        ...accepted.map((file) => ({ file, url: URL.createObjectURL(file) })),
      ],
    };
  }

  function removeImage(intent: AssetIntent, index: number) {
    const list = [...images[intent]];
    const [removed] = list.splice(index, 1);
    if (removed) URL.revokeObjectURL(removed.url);
    images = { ...images, [intent]: list };
  }

  function movePicture(intent: AssetIntent, from: number, to: number) {
    const list = images[intent];
    if (from === to || to < 0 || to >= list.length) return;
    const next = [...list];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(to, 0, moved);
    images = { ...images, [intent]: next };
  }

  function onPictureDragStart(
    intent: AssetIntent,
    index: number,
    event: DragEvent,
  ) {
    dragged = { intent, index };
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      // Firefox starts no drag without data.
      event.dataTransfer.setData("text/plain", String(index));
    }
  }

  // The others make way as a picture passes over them, so it is dropped where it shows.
  function onPictureDragEnter(intent: AssetIntent, index: number) {
    if (!dragged || dragged.intent !== intent || dragged.index === index)
      return;
    movePicture(intent, dragged.index, index);
    dragged = { intent, index };
  }

  async function onPictureKey(
    intent: AssetIntent,
    index: number,
    event: KeyboardEvent,
  ) {
    if (event.target !== event.currentTarget) return;
    const offset =
      event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (offset === 0) return;
    event.preventDefault();
    const url = images[intent][index]?.url;
    movePicture(intent, index, index + offset);
    await tick();
    // Moving the element can drop its focus; keep it on the picture.
    Array.from(document.querySelectorAll<HTMLElement>("[data-picture]"))
      .find((element) => element.dataset["picture"] === url)
      ?.focus();
  }

  function onFiles(intent: AssetIntent, max: number, event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    addImages(intent, max, Array.from(input.files ?? []));
    input.value = "";
  }

  function onDrop(intent: AssetIntent, max: number, event: DragEvent) {
    event.preventDefault();
    // A picture reordered within the list is already in place.
    if (dragged) {
      dragged = null;
      return;
    }
    addImages(intent, max, Array.from(event.dataTransfer?.files ?? []));
  }

  function setPresetLength(value: number) {
    customLength = false;
    seconds = value;
  }

  async function setCustomLength() {
    customLength = true;
    customSeconds ||= String(seconds);
    await tick();
    document.getElementById("guide-seconds")?.focus();
  }

  /** The form as a request, or null (with the problem shown) when it is not ready. */
  function readForm(): GuideResult | null {
    if (!tool) return null;
    triedGenerate = true;
    // Read fresh, not from the reactive values: an answer typed this tick is not in them yet.
    const length = customLength
      ? clampSeconds(Number.parseFloat(customSeconds))
      : seconds;
    if (length === null || (maxSeconds !== null && length > maxSeconds)) {
      document.getElementById("guide-seconds")?.focus();
      return null;
    }
    const gap = missingInput(
      tool,
      {
        instructions,
        images: images.reference.length + images.asset.length + (logo ? 1 : 0),
        hasBrand: brand !== null,
      },
      $lang,
    );
    if (gap) return null;
    return {
      tool: {
        id: tool.id,
        seconds: length,
        language,
        ...(tool.formats ? { format } : {}),
        look: tool.look,
      },
      message: guideMessage(tool, {
        aspect,
        seconds: length,
        language,
        instructions,
        format,
      }),
      aspect,
      files: [
        ...images.reference.map(({ file }) => ({
          file,
          intent: "reference" as const,
        })),
        ...(logo
          ? [{ file: logo.file, intent: "asset" as const, logo: true as const }]
          : []),
        ...images.asset.map(({ file }) => ({ file, intent: "asset" as const })),
      ],
    };
  }

  /** What a storyboard was planned from: every choice, and which pictures. */
  function boardKey(result: GuideResult): string {
    const picked = [
      ...images.reference,
      ...images.asset,
      ...(logo ? [logo] : []),
    ];
    return JSON.stringify([
      result.tool,
      result.message,
      result.files.map((item) => [
        picked.find((entry) => entry.file === item.file)?.url,
        item.intent,
        item.logo,
      ]),
    ]);
  }

  /** Each uploaded picture's thumbnail, and what the film does with it, by upload id. */
  function picturesOf(uploads: ReadonlyMap<File, string>) {
    const pictures = new Map<string, { url: string; role: string }>();
    const add = (list: readonly Picked[], role: string) => {
      for (const item of list) {
        const id = uploads.get(item.file);
        if (id) pictures.set(id, { url: item.url, role });
      }
    };
    add(images.reference, "Rebuilt");
    add(images.asset, "As is");
    if (logo) add([logo], "Logo");
    return pictures;
  }

  async function send(result: GuideResult) {
    sending = true;
    try {
      if (await onGenerate(result)) back();
    } finally {
      sending = false;
    }
  }

  /** True while Enhance is rewriting the instructions; the video waits for the new text. */
  let enhancingInstructions = false;

  async function generate() {
    if (enhancingInstructions) return;
    if (sending) return;
    const result = readForm();
    if (result) await send(result);
  }

  /** Shows the storyboard for these choices, planning one unless it is already here. */
  async function preview(fresh = false) {
    if (!onStoryboard || planning || sending) return;
    const result = readForm();
    if (!result) return;
    const key = boardKey(result);
    if (!fresh && board?.key === key) {
      showBoard = true;
      return;
    }
    planning = true;
    try {
      const planned = await onStoryboard(result);
      if (planned) {
        board = { key, ...planned };
        showBoard = true;
      }
    } finally {
      planning = false;
    }
  }

  async function generateFromBoard(storyboard: Storyboard) {
    if (sending) return;
    const result = readForm();
    if (result) await send({ ...result, tool: { ...result.tool, storyboard } });
  }

  $: view = tool ? localizeTool(tool, $lang) : null;
</script>

{#if view}
  {@const demo = toolVideo(view, templates)}
  {@const demoTall = isTallLook(view, templates)}
  <section class="gs-form" aria-labelledby="gs-form-title">
    <button type="button" class="gs-back" on:click={back}
      ><ArrowLeft size={15} /> {$t.guided.allTools}</button
    >
    <div class="gs-form-grid">
      <aside class="gs-example">
        <span class="gs-media" data-type={view.id} data-tall={demoTall || null}>
          {#if demo}
            <video
              src={demo}
              autoplay
              muted
              loop
              playsinline
              preload="auto"
              aria-hidden="true"
              on:loadeddata={markReady}
            ></video>
          {/if}
        </span>
        <p class="gs-note">
          {$t.guided.madeWith}
        </p>
      </aside>

      {#if showBoard && board}
        <GuidedStoryboard
          bind:storyboard={board.storyboard}
          seconds={lengthValue ?? seconds}
          {aspect}
          pictures={boardPictures}
          {price}
          charged={$creditEstimate !== null}
          busy={planning || sending}
          {disabled}
          onBack={() => (showBoard = false)}
          onRetry={() => void preview(true)}
          onGenerate={(storyboard) => void generateFromBoard(storyboard)}
        />
      {:else}
        <form class="gs-fields" on:submit|preventDefault={generate} novalidate>
          <header class="gs-form-head">
            <span class="gs-tip">{view.tip}</span>
            <h1 id="gs-form-title" tabindex="-1" bind:this={heading}>
              {view.title}
            </h1>
            <p>{view.summary}</p>
          </header>

          {#each slots as { intent, slot } (intent)}
            {#if intent === "asset"}
              <section class="gs-panel">
                <div class="gs-slot-head">
                  <strong>{$t.guided.shownInVideo}</strong>
                  <span class="gs-badge is-placed">{$t.guided.usedAsIs}</span>
                </div>
                <div class="gs-split" class:gs-split--single={!view.logo}>
                  {#if view.logo}
                    <div class="gs-half">
                      <span class="gs-half-label">{$t.guided.logo}</span>
                      <!-- svelte-ignore a11y_no_static_element_interactions -->
                      <div
                        class="gs-drop"
                        on:dragover|preventDefault
                        on:drop={onLogoDrop}
                      >
                        {#if logo}
                          <span class="gs-thumb gs-thumb--logo">
                            <img src={logo.url} alt={logo.file.name} />
                            <button
                              type="button"
                              aria-label={$t.guided.removeLogo}
                              on:click={removeLogo}><X size={13} /></button
                            >
                          </span>
                        {:else if brand?.logoAssetId}
                          <span
                            class="gs-thumb gs-thumb--logo"
                            title={$t.guided.brandLogo}
                          >
                            {#if brandLogoUrl}
                              <img
                                src={brandLogoUrl}
                                alt={$t.guided.brandLogo}
                              />
                            {/if}
                          </span>
                        {/if}
                        <button
                          type="button"
                          class="gs-add"
                          on:click={() => logoInput.click()}
                          ><ImagePlus size={18} /><span
                            >{logo || brand?.logoAssetId
                              ? $t.guided.replace
                              : $t.guided.add}</span
                          ></button
                        >
                      </div>
                      <small class="gs-hint"
                        >{!logo && brand?.logoAssetId
                          ? $t.guided.fromBrand
                          : $t.guided.onlyLogo}</small
                      >
                      <input
                        bind:this={logoInput}
                        class="gs-file"
                        type="file"
                        accept="image/*"
                        on:change={onLogoFile}
                      />
                    </div>
                  {/if}

                  <div class="gs-half">
                    <span class="gs-half-label">{slot.label}</span>
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <div
                      class="gs-drop"
                      on:dragover|preventDefault
                      on:drop={(event) => onDrop("asset", slot.max, event)}
                    >
                      {#each images.asset as image, index (image.url)}
                        <span
                          class="gs-thumb is-movable"
                          class:is-dragging={dragged?.intent === "asset" &&
                            dragged.index === index}
                          role="button"
                          tabindex="0"
                          draggable="true"
                          data-picture={image.url}
                          title={$t.guided.dragReorder}
                          aria-label={`Picture ${index + 1} of ${images.asset.length}, ${image.file.name}. Drag, or press the left and right arrow keys, to reorder.`}
                          on:dragstart={(event) =>
                            onPictureDragStart("asset", index, event)}
                          on:dragenter={() =>
                            onPictureDragEnter("asset", index)}
                          on:dragend={() => (dragged = null)}
                          on:keydown={(event) =>
                            onPictureKey("asset", index, event)}
                        >
                          <img src={image.url} alt="" draggable="false" />
                          {#if images.asset.length > 1}
                            <span class="gs-order" aria-hidden="true"
                              >{index + 1}</span
                            >
                          {/if}
                          <button
                            type="button"
                            aria-label={`Remove ${image.file.name}`}
                            on:click={() => removeImage("asset", index)}
                            ><X size={13} /></button
                          >
                        </span>
                      {/each}
                      {#if images.asset.length < slot.max}
                        <button
                          type="button"
                          class="gs-add"
                          on:click={() => inputs.asset?.click()}
                          ><ImagePlus size={18} /><span>{$t.guided.add}</span
                          ></button
                        >
                      {/if}
                    </div>
                    <small class="gs-hint"
                      >{slot.hint}
                      {$t.guided.upTo.replace("{n}", String(slot.max))}{images
                        .asset.length > 1
                        ? $t.guided.dragHint
                        : ""}</small
                    >
                    <input
                      bind:this={inputs.asset}
                      class="gs-file"
                      type="file"
                      accept="image/*"
                      multiple
                      on:change={(event) => onFiles("asset", slot.max, event)}
                    />
                  </div>
                </div>
              </section>
            {:else}
              <section class="gs-panel">
                <div class="gs-slot-head">
                  <strong>{slot.label}</strong>
                  <span class="gs-badge">{$t.guided.referenceOnly}</span>
                </div>
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div
                  class="gs-drop"
                  on:dragover|preventDefault
                  on:drop={(event) => onDrop("reference", slot.max, event)}
                >
                  {#each images.reference as image, index (image.url)}
                    <span
                      class="gs-thumb is-movable"
                      class:is-dragging={dragged?.intent === "reference" &&
                        dragged.index === index}
                      role="button"
                      tabindex="0"
                      draggable="true"
                      data-picture={image.url}
                      title={$t.guided.dragReorder}
                      aria-label={`Picture ${index + 1} of ${images.reference.length}, ${image.file.name}. Drag, or press the left and right arrow keys, to reorder.`}
                      on:dragstart={(event) =>
                        onPictureDragStart("reference", index, event)}
                      on:dragenter={() =>
                        onPictureDragEnter("reference", index)}
                      on:dragend={() => (dragged = null)}
                      on:keydown={(event) =>
                        onPictureKey("reference", index, event)}
                    >
                      <img src={image.url} alt="" draggable="false" />
                      {#if images.reference.length > 1}
                        <span class="gs-order" aria-hidden="true"
                          >{index + 1}</span
                        >
                      {/if}
                      <button
                        type="button"
                        aria-label={`Remove ${image.file.name}`}
                        on:click={() => removeImage("reference", index)}
                        ><X size={13} /></button
                      >
                    </span>
                  {/each}
                  {#if images.reference.length < slot.max}
                    <button
                      type="button"
                      class="gs-add"
                      on:click={() => inputs.reference?.click()}
                      ><ImagePlus size={18} /><span>{$t.guided.add}</span
                      ></button
                    >
                  {/if}
                </div>
                <small class="gs-hint"
                  >{slot.hint}
                  {$t.guided.upTo.replace("{n}", String(slot.max))}{images
                    .reference.length > 1
                    ? $t.guided.dragOrderHint
                    : ""}</small
                >
                <input
                  bind:this={inputs.reference}
                  class="gs-file"
                  type="file"
                  accept="image/*"
                  multiple
                  on:change={(event) => onFiles("reference", slot.max, event)}
                />
              </section>
            {/if}
          {/each}

          {#if pictureCount >= 3}
            <p class="gs-slow" role="status">
              <Clock size={14} aria-hidden="true" />
              <span>{$t.guided.slow.replace("{n}", String(pictureCount))}</span>
            </p>
          {/if}

          <section class="gs-panel gs-settings">
            {#if view.formats}
              <fieldset class="gs-setting">
                <legend>{$t.guided.format}</legend>
                <div class="gs-segments gs-segments--2">
                  {#each view.formats as option (option.format)}
                    <button
                      type="button"
                      class="gs-segment"
                      class:is-selected={format === option.format}
                      aria-pressed={format === option.format}
                      on:click={() => (format = option.format)}
                    >
                      <span class="gs-segment-text"
                        ><strong>{option.label}</strong><small
                          >{option.hint}</small
                        ></span
                      >
                    </button>
                  {/each}
                </div>
              </fieldset>
            {/if}

            <fieldset class="gs-setting">
              <legend>{$t.guided.whereLabel}</legend>
              <div class="gs-segments gs-segments--aspect">
                {#each ASPECT_OPTIONS as option (option.aspect)}
                  <button
                    type="button"
                    class="gs-segment"
                    class:is-selected={aspect === option.aspect}
                    aria-pressed={aspect === option.aspect}
                    on:click={() => (aspect = option.aspect)}
                  >
                    <span
                      class="gs-shape"
                      style:aspect-ratio={option.aspect.replace(":", " / ")}
                      aria-hidden="true"
                    ></span>
                    <span class="gs-segment-text"
                      ><strong>{option.label}</strong><small
                        >{ASPECT_NAMES[option.aspect].hint}</small
                      ></span
                    >
                  </button>
                {/each}
              </div>
            </fieldset>

            <fieldset
              class="gs-setting"
              class:is-invalid={triedGenerate && lengthValue === null}
            >
              <legend>{$t.guided.length}</legend>
              <div class="gs-segments gs-segments--4">
                {#each LENGTH_PRESETS as preset (preset)}
                  {#if maxSeconds !== null && preset > maxSeconds}
                    <button
                      type="button"
                      class="gs-segment is-locked"
                      aria-disabled="true"
                      aria-label={`${preset} sec, locked. ${limitTip}`}
                      data-tooltip={limitTip}
                      on:click={onUpgrade}
                      ><Lock size={13} aria-hidden="true" />{preset} sec</button
                    >
                  {:else}
                    <button
                      type="button"
                      class="gs-segment"
                      class:is-selected={!customLength && seconds === preset}
                      aria-pressed={!customLength && seconds === preset}
                      on:click={() => setPresetLength(preset)}
                      >{preset} sec</button
                    >
                  {/if}
                {/each}
                {#if maxSeconds !== null}
                  <button
                    type="button"
                    class="gs-segment is-locked"
                    aria-disabled="true"
                    aria-label={`Custom length, locked. ${limitTip}`}
                    data-tooltip={limitTip}
                    on:click={onUpgrade}
                    ><Lock size={13} aria-hidden="true" />{$t.guided
                      .custom}</button
                  >
                {:else if customLength}
                  <label class="gs-segment gs-custom is-selected">
                    <input
                      id="guide-seconds"
                      type="number"
                      inputmode="numeric"
                      min={MIN_SECONDS}
                      max={MAX_SECONDS}
                      aria-label={$t.guided.lengthAria}
                      bind:value={customSeconds}
                    />
                    sec
                  </label>
                {:else}
                  <button
                    type="button"
                    class="gs-segment"
                    aria-pressed="false"
                    on:click={setCustomLength}>{$t.guided.custom}</button
                  >
                {/if}
              </div>
              {#if maxSeconds !== null}
                <small class="gs-hint gs-limit"
                  >Free plan videos are up to {maxSeconds} seconds.
                  <button type="button" on:click={onUpgrade}
                    >{$t.guided.upgradeLonger}</button
                  ></small
                >
              {:else if customLength}
                <small class="gs-hint"
                  >Any length from {MIN_SECONDS} to {MAX_SECONDS} seconds.</small
                >
              {/if}
            </fieldset>

            <fieldset class="gs-setting">
              <legend>{$t.guided.videoLanguage}</legend>
              <div class="gs-segments gs-segments--2">
                {#each LANGUAGE_OPTIONS as option (option.language)}
                  <button
                    type="button"
                    class="gs-segment"
                    class:is-selected={language === option.language}
                    aria-pressed={language === option.language}
                    on:click={() => (language = option.language)}
                    >{option.native === option.label
                      ? option.label
                      : `${option.native} · ${option.label}`}</button
                  >
                {/each}
              </div>
            </fieldset>
          </section>

          <label
            class="gs-panel gs-instructions"
            class:is-invalid={triedGenerate &&
              view.instructions.required &&
              !instructions.trim()}
          >
            <span class="gs-slot-head"
              ><strong>{view.instructions.label}</strong
              >{#if !view.instructions.required}<em>{$t.guided.optional}</em
                >{/if}</span
            >
            <textarea
              id="guide-instructions"
              rows="3"
              placeholder={view.instructions.placeholder}
              bind:value={instructions}
              readonly={enhancingInstructions}
              class:pa-busy={enhancingInstructions}
            ></textarea>
          </label>
          <div class="pa-enhance-row">
            <PromptEnhanceButton
              value={instructions}
              surface="guided"
              {disabled}
              bind:enhancing={enhancingInstructions}
              attachments={{
                images:
                  images.reference.length +
                  images.asset.length +
                  (logo ? 1 : 0),
                videos: 0,
                audio: 0,
              }}
              images={[
                ...(logo
                  ? [
                      {
                        name: logo.file.name,
                        role: "logo" as const,
                        src: logo.url,
                      },
                    ]
                  : []),
                ...images.asset.map((picked) => ({
                  name: picked.file.name,
                  role: "asset" as const,
                  src: picked.url,
                })),
                ...images.reference.map((picked) => ({
                  name: picked.file.name,
                  role: "reference" as const,
                  src: picked.url,
                })),
              ]}
              onApply={(text) => (instructions = text)}
            />
          </div>

          <div class="gs-actions">
            {#if triedGenerate && missing}
              <p class="gs-missing" role="alert">{missing}</p>
            {/if}
            <button
              type="submit"
              class="gs-generate"
              disabled={disabled || sending || enhancingInstructions}
            >
              <span class="gs-generate-label"
                ><Sparkles size={16} />
                {sending ? $t.guided.preparing : $t.guided.generate}</span
              >
              {#if price !== null}
                <span class="gs-price"
                  >≈ {formatCredits(price)} {$t.guided.credits}</span
                >
              {/if}
            </button>
            {#if onStoryboard}
              <button
                type="button"
                class="gs-secondary"
                disabled={disabled || sending || planning}
                on:click={() => void preview()}
                ><LayoutList size={15} />
                {planning ? $t.guided.planning : $t.guided.previewPlan}
                {#if $creditEstimate !== null}<span class="gs-secondary-price"
                    >{formatCredits(STORYBOARD_CREDITS)}
                    {$t.guided.credit}</span
                  >{/if}</button
              >
            {/if}
            <small
              >{price !== null
                ? $t.guided.estimate
                : $t.guided.keepEditing}</small
            >
          </div>
        </form>
      {/if}
    </div>
  </section>
{:else if tools}
  <section class="gs-start" aria-labelledby="gs-start-title">
    <header class="gs-start-head">
      <h2 id="gs-start-title">{$t.guided.startTitle}</h2>
      <p>{$t.guided.startLead}</p>
    </header>
    <ul class="gs-cards">
      {#each startTools() as item (item.id)}
        {@const preview = toolVideo(item, templates)}
        {@const shown = localizeTool(item, $lang)}
        {@const tall = isTallLook(item, templates)}
        <li>
          <button
            type="button"
            class="gs-card"
            {disabled}
            on:click={() => pick(item)}
          >
            <span class="gs-media" data-type={item.id} data-tall={tall || null}>
              {#if preview}
                <video
                  src={preview}
                  autoplay
                  muted
                  loop
                  playsinline
                  preload="auto"
                  aria-hidden="true"
                  on:loadeddata={markReady}
                ></video>
              {/if}
              <span class="gs-start-pill" aria-hidden="true"
                >{$t.guided.start} <ArrowRight size={13} /></span
              >
            </span>
            <span class="gs-tip">{shown.tip}</span>
            <strong>{shown.title}</strong>
            <small>{shown.summary}</small>
          </button>
        </li>
      {/each}
    </ul>
    {#if onExplore}
      <button type="button" class="gs-explore" on:click={onExplore}
        >{$t.guided.explore} <ArrowRight size={14} /></button
      >
    {/if}
  </section>
{/if}
