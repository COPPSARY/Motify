<script lang="ts">
  import PromptEnhanceButton from "../ui/prompt-assist/PromptEnhanceButton.svelte";
  import { onDestroy } from "svelte";
  import PickMenu from "../ui/cloud/PickMenu.svelte";
  import {
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    AudioLines,
    Camera,
    Check,
    Clapperboard,
    Dna,
    ImagePlus,
    Languages,
    Lightbulb,
    Loader2,
    Megaphone,
    Mic,
    Monitor,
    Ratio,
    Rocket,
    Sparkles,
    Upload,
    X,
  } from "lucide-svelte";
  import { t } from "../i18n";
  import {
    VIDEO_ACCEPT,
    VIDEO_MAX_BYTES,
    isVideoFile,
    uploadAsset,
    withVideoType,
  } from "../api/assets";
  import { ProjectsApi, type ProjectSummary } from "../cloud/projects-api";
  import { projectThumbnailUrl } from "../cloud/project-thumbnails";
  import { STAGE_LABEL, clipStatuses, watchClips } from "./clips";
  import FootageThinking from "./FootageThinking.svelte";
  import { thinkingLines } from "./thinking";
  import { CAPTION_LOOKS, captionLookJson } from "./presets";
  import {
    RECIPES,
    VIDEO_TYPES,
    recipesFor,
    typeCaptions,
    typeFormat,
    type Recipe,
    type VideoType,
  } from "./recipes";
  import type { FootageClip, FootageFormat } from "./edit";

  /**
   * The AI Video Editor's home, and the app's front page: what we are cutting
   * today, a composer that takes the clips and the brief, the kinds of video
   * as chips, and below it recipes to remix and the person's own projects.
   * Clips upload, and start being read, while the brief is written; sending
   * opens the editor and starts the cut.
   */

  export let workspaceId: string;
  /** The largest video this account's plan may upload (50 MB free, 500 MB on Starter and Pro). */
  export let maxVideoBytes: number = VIDEO_MAX_BYTES;
  export let onCreate: (
    input: {
      clips: FootageClip[];
      localFiles?: Record<string, File>;
      brief: string;
      /** The length asked for; null lets the AI choose it. */
      seconds: number | null;
      format: FootageFormat;
      captionLanguage: string;
      music: boolean;
      /** A voice-over read by Kiri, for clips nobody speaks in. */
      voiceover: boolean;
      /** Pictures to use: a logo, product photos. */
      pictures: string[];
      /** The captions' look, as JSON (see presets.ts); the brief may still change it. */
      captionLook?: string;
    },
    onProgress: (step: "clips" | "cut" | "open") => void,
  ) => Promise<void>;
  export let onSignIn: () => void;
  /** Their name, for the headline; empty when signed out or unknown. */
  export let userName = "";
  /** The video they said they came to make; the headline and recipes open on it. */
  export let videoType: VideoType | null = null;
  /** Their videos, newest first, for the Your projects tab. */
  export let projects: readonly ProjectSummary[] = [];
  export let projectsLoaded = true;
  export let onOpenProject: (id: string) => void = () => undefined;
  /** The Brand Kit in use, or null when none is on. */
  export let brandName: string | null = null;
  export let onBrandKit: () => void = () => undefined;
  /** Opens the motion-graphic generator; null hides the link. */
  /** Words and pictures with no footage: made as a motion graphic instead of cut. */
  export let onGenerate:
    ((prompt: string, pictures: File[]) => void | Promise<void>) | null = null;

  /** After send: which step the video is on, until the editor opens. */
  let step: "clips" | "cut" | "open" | null = null;

  interface Item {
    key: string;
    name: string;
    preview: string;
    progress: number;
    /** The file, when this browser can play it: the editor shows it until the server's copy is ready. */
    file?: File;
    clip?: FootageClip;
    /** A picture (a logo, a product photo) rather than a clip: its asset. */
    picture?: string;
    image?: boolean;
    error?: string;
  }

  const TYPE_ICONS: Record<VideoType, typeof Mic> = {
    "talking-head": Mic,
    explainer: Lightbulb,
    "product-demo": Monitor,
    launch: Rocket,
    vlog: Camera,
    montage: Clapperboard,
    podcast: AudioLines,
    ad: Megaphone,
    other: Sparkles,
  };

  /** How the AI is told the kind of video, ahead of the person's own words. */
  const TYPE_BRIEFS: Record<VideoType, string> = {
    "talking-head":
      "This is a talking-head video: cut it tight around the speaker, punch in on jump cuts, and show what they talk about only where it helps. ",
    explainer:
      "This is an explainer: make each idea land, with graphics for the steps, numbers and claims it turns on. ",
    "product-demo":
      "This is a product demo: show the product while it is described, and call out the features that matter. ",
    launch:
      "This is a launch video: build to the reveal of the product, then its key features and a call to action. ",
    vlog: "This is a vlog: keep the moments with life in them and cut the dead air. ",
    montage:
      "This is a montage: the best shots, short and on the beat, with no talking unless it carries the story. ",
    podcast:
      "These are podcast clips: find the strongest complete thought and cut it as a vertical clip. ",
    ad: "This is an ad: hook in the first second, show the product and the offer, end on how to buy. ",
    other: "",
  };

  $: languageWords = $t.home.captionStep.languages;
  $: languageOptions = [
    { value: "auto", label: languageWords.auto, hint: languageWords.autoHint },
    { value: "km", label: languageWords.km },
    { value: "km+en", label: languageWords.kmEn, hint: languageWords.kmEnHint },
    { value: "en", label: languageWords.en },
    { value: "none", label: languageWords.none },
  ];
  $: shapeWords = $t.home.shapes;
  $: shapeOptions = [
    { value: "auto", label: shapeWords.auto, hint: shapeWords.autoHint },
    {
      value: "9:16",
      label: `${shapeWords.tall} · 9:16`,
      hint: shapeWords.tallHint,
    },
    {
      value: "1:1",
      label: `${shapeWords.square} · 1:1`,
      hint: shapeWords.squareHint,
    },
    {
      value: "16:9",
      label: `${shapeWords.wide} · 16:9`,
      hint: shapeWords.wideHint,
    },
  ] as Array<{ value: FootageFormat | "auto"; label: string; hint?: string }>;

  /** Bumped whenever the recipe loops are re-cut, so browsers fetch the new ones. */
  const REEL_VERSION = 6;
  /** Each loop keeps the shape it was made in; anything not listed is vertical. */
  const REEL_ASPECT: Record<string, string> = {
    stack: "1 / 1",
    launch: "16 / 9",
    montage: "16 / 9",
    screen: "16 / 9",
  };

  /**
   * Plays a card's loop while it is on screen. With reduced motion asked for, it
   * keeps its still until the person points at or tabs to the card.
   */
  function reel(node: HTMLVideoElement) {
    const play = () => void node.play().catch(() => undefined);
    // Off the card again, it goes back to its still.
    const stop = () => {
      node.pause();
      node.classList.remove("is-playing");
    };
    node.addEventListener("playing", () => node.classList.add("is-playing"));
    const card = node.closest(".eh-card") ?? node;
    const still = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (still || typeof IntersectionObserver === "undefined") {
      card.addEventListener("pointerenter", play);
      card.addEventListener("pointerleave", stop);
      card.addEventListener("focusin", play);
      card.addEventListener("focusout", stop);
      return {
        destroy: () => {
          card.removeEventListener("pointerenter", play);
          card.removeEventListener("pointerleave", stop);
          card.removeEventListener("focusin", play);
          card.removeEventListener("focusout", stop);
        },
      };
    }
    const observer = new IntersectionObserver(
      ([entry]) => (entry?.isIntersecting ? play() : stop()),
      { threshold: 0.25 },
    );
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }

  let fileInput: HTMLInputElement;
  let pictureInput: HTMLInputElement;
  let textarea: HTMLTextAreaElement;
  let items: Item[] = [];
  let brief = "";
  /** "auto" takes the shape the video type is usually cut in. */
  let shape: FootageFormat | "auto" = "auto";
  let captionLanguage = "auto";
  let captionStyle = typeCaptions(videoType);
  /** The recipe the brief came from, while it is unchanged. */
  let recipe: Recipe | null = null;
  let creating = false;
  /** Sending asks how the captions should look, on their own footage, before the cut starts. */
  let stage: "compose" | "captions" = "compose";
  let error = "";
  let dragDepth = 0;
  let tab: "recipes" | "projects" = "recipes";
  /** The kind of video chosen on this page; it starts as the one they told us. */
  let chosenType: VideoType | null = videoType;
  // The welcome questions may answer after this page has drawn.
  let seenType = videoType;
  $: if (videoType !== seenType) {
    seenType = videoType;
    if (!recipe) {
      chosenType = videoType;
      captionStyle = typeCaptions(videoType);
    }
  }

  $: firstName = userName.trim().split(/\s+/)[0] ?? "";
  $: headline =
    chosenType && chosenType !== "other"
      ? (firstName ? $t.home.title : $t.home.titleAnon)
          .replace("{type}", $t.home.nouns[chosenType] ?? "")
          .replace("{name}", firstName)
      : (firstName ? $t.home.titleAny : $t.home.titleAnyAnon).replace(
          "{name}",
          firstName,
        );
  $: shelves = recipesFor(chosenType);
  $: format =
    shape === "auto" ? (recipe?.format ?? typeFormat(chosenType)) : shape;

  // A brief written over the recipe's is the person's own.
  $: if (recipe && brief !== recipe.brief) recipe = null;

  $: uploading = items.some(
    (item) => !item.clip && !item.picture && !item.error,
  );
  $: ready = items.filter((item) => item.clip).map((item) => item.clip!);
  $: pictures = items.flatMap((item) => (item.picture ? [item.picture] : []));
  /** The first clip they gave, as the backdrop for the caption looks. */
  $: backdrop = items.find((item) => item.clip && !item.image)?.preview ?? null;
  $: sampleWords = $t.home.captionStep.sample.split(/\s+/);
  $: sampleKey = $t.home.captionStep.sampleKey;
  $: tall = format !== "16:9";
  /** True while Enhance is rewriting the brief; the first cut waits for the new text. */
  let enhancingBrief = false;
  $: canCreate = ready.length > 0 && !uploading && !creating && !enhancingBrief;
  /** No footage given: the send makes a motion graphic from the words and pictures. */
  $: hasFootage = items.some((item) => !item.image);
  $: animating = !hasFootage && Boolean(onGenerate);
  $: canSend = animating
    ? !uploading &&
      !enhancingBrief &&
      (brief.trim() !== "" || pictures.length > 0)
    : canCreate;

  onDestroy(() => items.forEach((item) => URL.revokeObjectURL(item.preview)));

  function pickType(type: VideoType): void {
    chosenType = chosenType === type ? null : type;
    if (!recipe) captionStyle = typeCaptions(chosenType);
  }

  function pickRecipe(chosen: Recipe): void {
    brief = chosen.brief;
    captionStyle = chosen.captions;
    chosenType = chosen.type;
    recipe = chosen;
    if (chosen.format) shape = chosen.format;
    window.scrollTo?.({ top: 0, behavior: "smooth" });
    textarea?.focus();
  }

  function localInfo(
    file: File,
  ): Promise<{ duration: number; width: number; height: number }> {
    return new Promise((resolve) => {
      const video = document.createElement("video");
      const url = URL.createObjectURL(file);
      const done = (value: {
        duration: number;
        width: number;
        height: number;
      }) => {
        URL.revokeObjectURL(url);
        resolve(value);
      };
      video.preload = "metadata";
      video.onloadedmetadata = () =>
        done({
          duration: Number.isFinite(video.duration) ? video.duration : 5,
          width: video.videoWidth,
          height: video.videoHeight,
        });
      // A format this browser cannot open (HEVC .mov) is read by the server instead.
      video.onerror = () => done({ duration: 5, width: 0, height: 0 });
      video.src = url;
    });
  }

  async function add(files: FileList | null): Promise<void> {
    if (!workspaceId) {
      onSignIn();
      return;
    }
    const all = Array.from(files ?? []);
    const videos = all.filter(isVideoFile);
    const images = all.filter((file) =>
      /^image\/(png|jpeg|webp|gif)$/.test(file.type),
    );
    if (videos.length === 0 && images.length === 0) {
      error =
        "Choose .mp4, .mov or .webm videos, or .png, .jpg or .webp pictures.";
      return;
    }
    error = "";
    await Promise.all([
      ...images.slice(0, 6).map(async (file) => {
        const item: Item = {
          key: `${file.name}-${file.size}-${Math.random()}`,
          name: file.name,
          preview: URL.createObjectURL(file),
          progress: 0,
          image: true,
          // Kept for a motion graphic, which takes the pictures themselves.
          file,
        };
        items = [...items, item];
        try {
          item.picture = await uploadAsset(workspaceId, file, (progress) => {
            item.progress = progress;
            items = [...items];
          });
        } catch (failure) {
          item.error =
            failure instanceof Error ? failure.message : "Upload failed";
        }
        items = [...items];
      }),
      ...videos.map(async (raw) => {
        const file = withVideoType(raw);
        const item: Item = {
          key: `${file.name}-${file.size}-${Math.random()}`,
          name: file.name,
          preview: URL.createObjectURL(file),
          progress: 0,
        };
        items = [...items, item];
        try {
          if (file.size > maxVideoBytes)
            throw new Error(
              maxVideoBytes < VIDEO_MAX_BYTES
                ? $t.home.overFreeLimit.replace(
                    "{mb}",
                    String(Math.round(maxVideoBytes / 1_000_000)),
                  )
                : "Over 500 MB",
            );
          const info = await localInfo(file);
          const assetId = await uploadAsset(workspaceId, file, (progress) => {
            item.progress = progress;
            items = [...items];
          });
          item.clip = { assetId, name: file.name, ...info, hasAudio: true };
          if (info.width > 0) item.file = file;
          // Reading starts now, while the brief is written.
          watchClips([assetId]);
        } catch (failure) {
          item.error =
            failure instanceof Error ? failure.message : "Upload failed";
          error = item.error;
        }
        items = [...items];
      }),
    ]);
    if (fileInput) fileInput.value = "";
    if (pictureInput) pictureInput.value = "";
  }

  function remove(item: Item): void {
    URL.revokeObjectURL(item.preview);
    items = items.filter((candidate) => candidate !== item);
  }

  function create(): void {
    if (animating && onGenerate) {
      if (!brief.trim() && pictures.length === 0) {
        error = $t.home.needClips;
        return;
      }
      if (!canSend) return;
      error = "";
      void onGenerate(
        brief.trim(),
        items.flatMap((item) => (item.image && item.file ? [item.file] : [])),
      );
      return;
    }
    if (!workspaceId) {
      onSignIn();
      return;
    }
    if (ready.length === 0) {
      error = $t.home.needClips;
      return;
    }
    if (!canCreate) return;
    error = "";
    stage = "captions";
    window.scrollTo?.({ top: 0, behavior: "smooth" });
  }

  function pickLook(value: string): void {
    captionStyle = value;
    if (captionLanguage === "none") captionLanguage = "auto";
  }

  async function make(): Promise<void> {
    if (!canCreate) return;
    stage = "compose";
    creating = true;
    error = "";
    try {
      const localFiles = Object.fromEntries(
        items.flatMap((item) =>
          item.clip && item.file ? [[item.clip.assetId, item.file]] : [],
        ),
      );
      // The kind of video they picked tells the AI how to cut it; a recipe's brief already says.
      const typeLine =
        chosenType && !recipe ? (TYPE_BRIEFS[chosenType] ?? "") : "";
      await onCreate(
        {
          clips: ready,
          brief: `${typeLine}${brief}`.trim(),
          // The AI always picks the length the footage needs; music and voice-over are not offered yet.
          seconds: null,
          format,
          captionLanguage,
          music: false,
          voiceover: false,
          pictures,
          localFiles,
          ...(captionStyle
            ? { captionLook: captionLookJson(captionStyle) }
            : {}),
        },
        (next) => (step = next),
      );
    } catch (failure) {
      error =
        failure instanceof Error
          ? failure.message
          : "The video could not be created.";
    } finally {
      creating = false;
      step = null;
    }
  }

  function onComposerKey(event: KeyboardEvent): void {
    if (
      event.key === "Enter" &&
      (event.metaKey || event.ctrlKey) &&
      !event.isComposing
    ) {
      event.preventDefault();
      create();
    }
  }

  function onStepKey(event: KeyboardEvent): void {
    if (event.key === "Escape") stage = "compose";
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void make();
    }
  }

  const clock = (value: number) => {
    const whole = Math.max(0, Math.round(value));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
  };

  const thumbs = new ProjectsApi();
  /** A project's still, once its card is near the screen; its lettered cover stays until then. */
  function still(node: HTMLImageElement, project: ProjectSummary) {
    if (!project.thumbnailRevision) return;
    node.addEventListener("load", () => node.classList.add("is-loaded"));
    projectThumbnailUrl(thumbs, project.id, project.thumbnailRevision).then(
      (url) => (node.src = url),
      () => undefined,
    );
  }

  const ago = (iso: string) => {
    const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
    if (!Number.isFinite(days)) return "";
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 30) return `${days}d ago`;
    return new Date(iso).toLocaleDateString();
  };
</script>

<svelte:window
  on:dragenter={(event) => {
    if (event.dataTransfer?.types.includes("Files")) dragDepth += 1;
  }}
  on:dragleave={() => (dragDepth = Math.max(0, dragDepth - 1))}
  on:dragover|preventDefault
  on:drop|preventDefault={(event) => {
    dragDepth = 0;
    void add(event.dataTransfer?.files ?? null);
  }}
/>

<section class="eh" aria-labelledby="eh-title">
  <div class="eh-hero">
    <h1 id="eh-title">{headline}</h1>
    <p class="eh-lead">{$t.home.lead}</p>

    {#if stage === "captions"}
      <!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
      <div
        class="eh-step"
        role="group"
        aria-labelledby="eh-step-title"
        on:keydown={onStepKey}
      >
        <p class="eh-step__eyebrow">{$t.home.captionStep.eyebrow}</p>
        <h2 id="eh-step-title">{$t.home.captionStep.title}</h2>
        <p class="eh-step__lead">{$t.home.captionStep.lead}</p>
        <div
          class="eh-looks"
          class:eh-looks--wide={!tall}
          class:is-off={captionLanguage === "none"}
          role="radiogroup"
          aria-label={$t.home.captions}
        >
          {#each CAPTION_LOOKS as look, index (look.value)}
            {@const on =
              captionStyle === look.value && captionLanguage !== "none"}
            <button
              type="button"
              role="radio"
              aria-checked={on}
              class="eh-look"
              class:is-on={on}
              style:--i={index}
              on:click={() => pickLook(look.value)}
            >
              <span
                class="eh-look__frame"
                style:aspect-ratio={format.replace(":", " / ")}
              >
                {#if backdrop}
                  <video
                    src={`${backdrop}#t=1`}
                    muted
                    playsinline
                    preload="metadata"
                  ></video>
                {/if}
                <span class={`eh-cap eh-cap--${look.value}`}>
                  {#each sampleWords as word, w (w)}<i
                      class:k={word === sampleKey}>{word}</i
                    >{" "}{/each}
                </span>
                {#if on}<span class="eh-look__tick"><Check size={12} /></span
                  >{/if}
              </span>
              <span class="eh-look__name"
                >{$t.home.captionStep.looks[look.value] ?? look.label}</span
              >
            </button>
          {/each}
        </div>
        <div class="eh-step__bar">
          <button
            type="button"
            class="eh-step__back"
            on:click={() => (stage = "compose")}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            {$t.home.captionStep.back}
          </button>
          <PickMenu
            label={$t.home.captionStep.language}
            options={languageOptions}
            bind:value={captionLanguage}
          >
            <Languages slot="icon" size={15} aria-hidden="true" />
          </PickMenu>
          <span class="eh-spacer"></span>
          <button
            type="button"
            class="eh-step__make"
            disabled={!canCreate}
            on:click={() => void make()}
          >
            {$t.home.captionStep.make}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    {:else}
      <div
        class="eh-composer"
        class:is-drop={dragDepth > 0}
        class:is-busy={Boolean(step)}
      >
        <div class="eh-media">
          <button
            type="button"
            class="eh-upload"
            title={$t.home.upload}
            aria-label={$t.home.upload}
            on:click={() => (workspaceId ? fileInput.click() : onSignIn())}
          >
            <Upload size={17} aria-hidden="true" />
          </button>
          {#each items as item (item.key)}
            <div
              class="eh-clip"
              class:is-error={item.error}
              title={item.error ?? item.name}
            >
              {#if item.image}
                <img src={item.preview} alt="" />
              {:else}
                <!-- The first frame stands for the clip; it never plays here. -->
                <video
                  src={`${item.preview}#t=0.5`}
                  muted
                  playsinline
                  preload="metadata"
                ></video>
              {/if}
              <span class="eh-clip__state">
                {#if item.error}<X size={11} />{:else if item.picture}<Check
                    size={11}
                  />{:else if item.clip}{@const status =
                    $clipStatuses[
                      item.clip.assetId
                    ]}{#if status?.status === "ready"}{clock(
                      item.clip.duration,
                    )}{:else if status?.status === "failed"}<X
                      size={11}
                    />{:else}<Loader2 size={11} class="fx-spin" />
                    <span class="eh-sr"
                      >{STAGE_LABEL[status?.stage ?? "queued"]}</span
                    >{/if}{:else}{item.progress}%{/if}
              </span>
              {#if !item.clip && !item.picture && !item.error}<span
                  class="eh-clip__bar"
                  style:width={`${item.progress}%`}
                ></span>{/if}
              <button
                type="button"
                class="eh-clip__remove"
                aria-label={`Remove ${item.name}`}
                on:click={() => remove(item)}><X size={11} /></button
              >
            </div>
          {/each}
        </div>

        <textarea
          bind:this={textarea}
          rows="2"
          lang="km"
          bind:value={brief}
          readonly={enhancingBrief || Boolean(step)}
          class:pa-busy={enhancingBrief}
          placeholder={$t.home.placeholder}
          on:keydown={onComposerKey}
        ></textarea>

        <div class="eh-tools">
          <button
            type="button"
            class="eh-tool"
            on:click={() => (workspaceId ? pictureInput.click() : onSignIn())}
          >
            <ImagePlus size={15} aria-hidden="true" />
            <span>{$t.home.addPictures}</span>
          </button>
          <button type="button" class="eh-tool" on:click={onBrandKit}>
            <Dna size={15} aria-hidden="true" />
            <span>{brandName ?? $t.home.brandKit}</span>
          </button>
          <PickMenu
            label={$t.home.shape}
            options={shapeOptions}
            bind:value={shape}
            display={shape === "auto"
              ? `${shapeWords.auto} · ${format}`
              : shape}
          >
            <Ratio slot="icon" size={15} aria-hidden="true" />
          </PickMenu>
          <span class="eh-spacer"></span>
          <PromptEnhanceButton
            value={brief}
            surface="footage"
            bind:enhancing={enhancingBrief}
            attachments={{
              images: pictures.length,
              videos: ready.length,
              audio: 0,
            }}
            onApply={(text) => (brief = text)}
          />
          <button
            type="button"
            class="eh-send"
            aria-label={$t.home.send}
            title={animating ? $t.home.sendAnimate : $t.home.send}
            disabled={(workspaceId !== "" && !canSend) || Boolean(step)}
            on:click={create}
          >
            {#if creating || uploading}<Loader2
                size={16}
                class="fx-spin"
              />{:else}<ArrowUp size={16} />{/if}
          </button>
        </div>

        {#if dragDepth > 0}
          <div class="eh-dropzone" aria-hidden="true">
            <Upload size={22} />
            <span>{$t.home.dropHere}</span>
          </div>
        {/if}

        <input
          bind:this={fileInput}
          type="file"
          accept={`${VIDEO_ACCEPT},image/png,image/jpeg,image/webp,image/gif`}
          multiple
          hidden
          on:change={(event) =>
            add((event.currentTarget as HTMLInputElement).files)}
        />
        <input
          bind:this={pictureInput}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          on:change={(event) =>
            add((event.currentTarget as HTMLInputElement).files)}
        />
      </div>
    {/if}

    <div
      class="eh-types"
      hidden={stage === "captions"}
      role="group"
      aria-label={$t.home.recipes}
    >
      {#each VIDEO_TYPES as type (type)}
        {@const Icon = TYPE_ICONS[type]}
        <button
          type="button"
          class="eh-type"
          class:is-on={chosenType === type}
          aria-pressed={chosenType === type}
          on:click={() => pickType(type)}
        >
          <Icon size={14} aria-hidden="true" />
          {$t.onboard.types[type]}
        </button>
      {/each}
    </div>

    {#if error}<p class="eh-error" role="alert">{error}</p>{/if}
    {#if animating && !error && stage === "compose" && brief.trim()}
      <p class="eh-note eh-note--animate">
        <Sparkles size={13} aria-hidden="true" />
        {$t.home.animateNote}
      </p>
    {/if}
    {#if !step && ready.length > 0}
      <p class="eh-note">{$t.home.cost}</p>
    {/if}

    {#if step}
      {@const preparedCount = ready.filter(
        (clip) => $clipStatuses[clip.assetId]?.status === "ready",
      ).length}
      <ol class="eh-progress" role="status" aria-live="polite">
        <li class:is-done={step !== "clips"} class:is-now={step === "clips"}>
          <span class="eh-dot"
            >{#if step !== "clips"}<Check size={12} />{:else}<Loader2
                size={12}
                class="fx-spin"
              />{/if}</span
          >
          <span
            ><strong>Getting your clips ready</strong><small
              >{preparedCount}/{ready.length} prepared · Motify watches and listens
              to each one</small
            ></span
          >
        </li>
        <li class:is-done={step === "open"} class:is-now={step === "cut"}>
          <span class="eh-dot"
            >{#if step === "open"}<Check
                size={12}
              />{:else if step === "cut"}<Loader2
                size={12}
                class="fx-spin"
              />{/if}</span
          >
          <span
            ><strong>Cutting your video</strong><small
              >Picking the best moments, captions, transitions and graphics</small
            >{#if step === "cut"}<FootageThinking
                inline
                lines={thinkingLines(
                  ready.map((clip) => $clipStatuses[clip.assetId]),
                  "cut",
                )}
              />{/if}</span
          >
        </li>
        <li class:is-now={step === "open"}>
          <span class="eh-dot"
            >{#if step === "open"}<Loader2
                size={12}
                class="fx-spin"
              />{/if}</span
          >
          <span
            ><strong>Opening the editor</strong><small
              >You can change anything from there</small
            ></span
          >
        </li>
      </ol>
    {/if}

    {#if !workspaceId}
      <p class="eh-note">
        <button type="button" class="eh-link" on:click={onSignIn}
          >{$t.home.signIn}</button
        >
      </p>
    {/if}
  </div>

  <div class="eh-shelf">
    <div class="eh-shelf__head">
      <div class="eh-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "recipes"}
          class:is-on={tab === "recipes"}
          on:click={() => (tab = "recipes")}>{$t.home.recipes}</button
        >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "projects"}
          class:is-on={tab === "projects"}
          on:click={() => (tab = "projects")}>{$t.home.projects}</button
        >
      </div>
    </div>

    {#if tab === "recipes"}
      {#each shelves.mine.length > 0 ? [{ title: $t.home.remix.replace("{type}", $t.home.plurals[chosenType ?? "other"] ?? ""), list: shelves.mine, upload: true }, { title: $t.home.remixMore, list: shelves.more, upload: false }] : [{ title: $t.home.remixMore, list: RECIPES, upload: true }] as shelf (shelf.title)}
        <h2 class="eh-shelf__title">{shelf.title}</h2>
        <div class="eh-grid">
          {#if shelf.upload}
            <button
              type="button"
              class="eh-card eh-card--upload"
              on:click={() => (workspaceId ? fileInput.click() : onSignIn())}
            >
              <span class="eh-card__art">
                <span class="eh-ghost"></span>
                <span class="eh-upload-icon"><Upload size={16} /></span>
                <span class="eh-ghost"></span>
              </span>
              <span class="eh-card__label">{$t.home.uploadReference}</span>
            </button>
          {/if}
          {#each shelf.list as item (item.id)}
            {@const copy = $t.home.recipesList[item.id]}
            <button
              type="button"
              class="eh-card"
              class:is-on={recipe?.id === item.id}
              aria-pressed={recipe?.id === item.id}
              on:click={() => pickRecipe(item)}
            >
              <span
                class="eh-card__art eh-art"
                aria-hidden="true"
                style:aspect-ratio={REEL_ASPECT[item.look] ?? "9 / 16"}
              >
                <img
                  class="eh-reel"
                  src={`/recipes/${item.look}.jpg?v=${REEL_VERSION}`}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <video
                  class="eh-reel eh-reel--motion"
                  src={`/recipes/${item.look}.mp4?v=${REEL_VERSION}`}
                  muted
                  loop
                  playsinline
                  preload="none"
                  use:reel
                ></video>
              </span>
              <span class="eh-card__label">{copy?.title ?? item.id}</span>
              <span class="eh-card__hint">{copy?.hint ?? ""}</span>
            </button>
          {/each}
        </div>
      {/each}
    {:else}
      <div class="eh-grid eh-grid--projects">
        {#each projects as project (project.id)}
          <button
            type="button"
            class="eh-project"
            aria-label={$t.home.openProject.replace("{name}", project.name)}
            on:click={() => onOpenProject(project.id)}
          >
            <span
              class="eh-project__cover"
              style:aspect-ratio={`${project.width || 9} / ${project.height || 16}`}
            >
              <span class="eh-project__letter"
                >{project.name.trim().charAt(0).toUpperCase() || "M"}</span
              >
              {#if project.thumbnailRevision}<img
                  use:still={project}
                  alt=""
                />{/if}
            </span>
            <span class="eh-card__label">{project.name}</span>
            <span class="eh-card__hint">{ago(project.updatedAt)}</span>
          </button>
        {:else}
          <p class="eh-empty">
            {projectsLoaded ? $t.home.noProjects : "…"}
          </p>
        {/each}
      </div>
    {/if}
  </div>
</section>

<style>
  .eh {
    --eh-bg: #0f0f10;
    --eh-panel: #18181a;
    --eh-line: rgba(255, 255, 255, 0.07);
    --eh-text: #f4f4f5;
    --eh-soft: #9b9ba3;
    display: flex;
    flex-direction: column;
    min-height: 100%;
    color: var(--eh-text);
  }

  .eh-hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: clamp(28px, 7vh, 72px) 24px 40px;
    text-align: center;
  }

  h1 {
    margin: 0;
    max-width: 900px;
    font-weight: 600;
    font-size: clamp(28px, 3vw, 38px);
    line-height: 1.15;
    letter-spacing: -0.03em;
  }
  :global(html[lang="km"]) h1 {
    font-family: "Kantumruy Pro", "Inter", sans-serif;
    font-weight: 500;
    letter-spacing: 0;
    line-height: 1.4;
  }

  .eh-lead {
    margin: 10px 0 26px;
    color: var(--eh-soft);
    font-size: 14px;
  }

  .eh-composer {
    position: relative;
    width: min(680px, 100%);
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 12px 10px;
    border: 1px solid var(--eh-line);
    border-radius: 16px;
    background: var(--eh-panel);
    text-align: left;
    box-shadow: 0 24px 60px -30px rgba(0, 0, 0, 0.8);
    transition:
      border-color 160ms ease,
      box-shadow 160ms ease;
  }
  .eh-composer:focus-within {
    border-color: rgba(255, 255, 255, 0.16);
  }
  .eh-composer.is-drop {
    border-color: rgba(255, 255, 255, 0.4);
    box-shadow: 0 0 0 4px rgba(255, 255, 255, 0.06);
  }

  .eh-media {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding-bottom: 2px;
  }

  .eh-upload {
    flex: none;
    display: grid;
    place-items: center;
    width: 62px;
    height: 46px;
    border: 1px dashed rgba(255, 255, 255, 0.2);
    border-radius: 10px;
    background: transparent;
    color: var(--eh-soft);
    cursor: pointer;
    transition:
      color 140ms ease,
      border-color 140ms ease,
      background 140ms ease;
  }
  .eh-upload:hover {
    color: var(--eh-text);
    border-color: rgba(255, 255, 255, 0.4);
    background: rgba(255, 255, 255, 0.03);
  }

  .eh-clip {
    position: relative;
    flex: none;
    width: 62px;
    height: 46px;
    overflow: hidden;
    border-radius: 10px;
    background: #000;
    animation: eh-pop 220ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
  }
  @keyframes eh-pop {
    from {
      opacity: 0;
      transform: scale(0.8);
    }
  }
  .eh-clip img,
  .eh-clip video {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .eh-clip.is-error {
    outline: 1px solid #f87171;
  }
  .eh-clip__state {
    position: absolute;
    left: 4px;
    bottom: 3px;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 5px;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.65);
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }
  .eh-clip__bar {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 2px;
    background: #fff;
    transition: width 200ms ease;
  }
  .eh-clip__remove {
    position: absolute;
    top: 3px;
    right: 3px;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.7);
    color: #fff;
    opacity: 0;
    cursor: pointer;
    transition: opacity 120ms ease;
  }
  .eh-clip:hover .eh-clip__remove,
  .eh-clip__remove:focus-visible {
    opacity: 1;
  }
  .eh-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }

  textarea {
    width: 100%;
    min-height: 52px;
    max-height: 220px;
    padding: 6px 4px;
    border: 0;
    background: transparent;
    color: var(--eh-text);
    font: inherit;
    font-size: 15px;
    line-height: 1.5;
    resize: none;
    field-sizing: content;
    outline: none;
  }
  textarea::placeholder {
    color: #8b8b92;
  }

  .eh-tools {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
  }
  .eh-tool {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 10px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--eh-soft);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
    transition:
      background 120ms ease,
      color 120ms ease;
  }
  .eh-tool:hover,
  .eh-tool:focus-within {
    background: rgba(255, 255, 255, 0.05);
    color: var(--eh-text);
  }
  .eh-spacer {
    flex: 1;
  }
  .eh-send {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    margin-left: 4px;
    border: 0;
    border-radius: 10px;
    background: #f4f4f5;
    color: #0b0b0c;
    cursor: pointer;
    transition:
      transform 120ms ease,
      opacity 120ms ease;
  }
  .eh-send:hover:not(:disabled) {
    transform: translateY(-1px);
  }
  .eh-send:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .eh-dropzone {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border-radius: 16px;
    background: rgba(15, 15, 16, 0.88);
    color: var(--eh-text);
    font-size: 14px;
    pointer-events: none;
  }

  .eh-types {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    width: min(760px, 100%);
    margin-top: 16px;
  }
  .eh-type {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 34px;
    padding: 0 13px;
    border: 1px solid var(--eh-line);
    border-radius: 9px;
    background: #1a1a1c;
    color: #d4d4d8;
    font: inherit;
    font-size: 13px;
    cursor: pointer;
    transition:
      background 140ms ease,
      color 140ms ease,
      transform 140ms ease;
  }
  .eh-type :global(svg) {
    color: #8b8b92;
  }
  .eh-type:hover {
    background: #222225;
    color: #fff;
  }
  .eh-type:active {
    transform: scale(0.97);
  }
  .eh-type.is-on {
    background: #f4f4f5;
    border-color: #f4f4f5;
    color: #0b0b0c;
  }
  .eh-type.is-on :global(svg) {
    color: #0b0b0c;
  }

  .eh-error {
    margin: 14px 0 0;
    color: #fca5a5;
    font-size: 13px;
  }
  .eh-note {
    margin: 14px 0 0;
    color: #7c7c84;
    font-size: 12.5px;
  }
  .eh-note--animate {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .eh-progress {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: min(680px, 100%);
    margin: 18px 0 0;
    padding: 16px 18px;
    border: 1px solid var(--eh-line);
    border-radius: 14px;
    background: var(--eh-panel);
    list-style: none;
    text-align: left;
  }
  .eh-progress li {
    display: flex;
    gap: 12px;
    color: #6b6b72;
  }
  .eh-progress li.is-now,
  .eh-progress li.is-done {
    color: var(--eh-text);
  }
  .eh-progress strong {
    display: block;
    font-size: 13.5px;
    font-weight: 600;
  }
  .eh-progress small {
    display: block;
    color: var(--eh-soft);
    font-size: 12px;
  }
  .eh-dot {
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    height: 20px;
    border: 1px solid var(--eh-line);
    border-radius: 50%;
  }
  .is-done .eh-dot {
    background: #f4f4f5;
    color: #0b0b0c;
  }

  .eh-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--eh-soft);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }
  .eh-link:hover {
    background: rgba(255, 255, 255, 0.05);
    color: var(--eh-text);
  }

  .eh-shelf {
    flex: 1;
    margin: 12px 16px 16px;
    padding: 28px clamp(18px, 3vw, 40px) 40px;
    border: 1px solid var(--eh-line);
    border-radius: 20px;
    background: #141415;
  }
  .eh-shelf__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .eh-tabs {
    display: inline-flex;
    padding: 3px;
    border: 1px solid var(--eh-line);
    border-radius: 10px;
    background: #1a1a1c;
  }
  .eh-tabs button {
    height: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: 7px;
    background: none;
    color: var(--eh-soft);
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
  }
  .eh-tabs button.is-on {
    background: #f4f4f5;
    color: #0b0b0c;
  }
  .eh-shelf__title {
    margin: 28px 0 14px;
    font-size: 16px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .eh-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
    gap: 16px;
  }
  /* Recipes keep their videos' shapes, so they stack as a masonry. */
  .eh-grid:not(.eh-grid--projects) {
    display: block;
    columns: 168px;
    column-gap: 16px;
  }
  .eh-grid:not(.eh-grid--projects) > .eh-card {
    width: 100%;
    margin-bottom: 18px;
    break-inside: avoid;
  }

  .eh-card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--eh-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .eh-card__art {
    position: relative;
    display: block;
    aspect-ratio: 3 / 4;
    overflow: hidden;
    margin-bottom: 6px;
    border: 1px solid var(--eh-line);
    border-radius: 12px;
    background: #1c1c1f;
    transition:
      transform 200ms cubic-bezier(0.2, 0.8, 0.2, 1),
      border-color 200ms ease,
      box-shadow 200ms ease;
  }
  .eh-card:hover .eh-card__art,
  .eh-card:focus-visible .eh-card__art {
    transform: translateY(-3px);
    border-color: rgba(255, 255, 255, 0.18);
    box-shadow: 0 18px 40px -22px rgba(0, 0, 0, 0.9);
  }
  .eh-card.is-on .eh-card__art {
    border-color: #f4f4f5;
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.15);
  }
  .eh-card__label {
    overflow: hidden;
    font-size: 13.5px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .eh-card__hint {
    display: -webkit-box;
    overflow: hidden;
    color: var(--eh-soft);
    font-size: 12px;
    line-height: 1.4;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .eh-card--upload .eh-card__art {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border-style: dashed;
    border-color: rgba(255, 255, 255, 0.16);
    background: transparent;
  }
  .eh-card--upload .eh-card__label {
    text-align: center;
    font-weight: 500;
  }
  .eh-ghost {
    width: 26px;
    height: 44px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.04);
  }
  .eh-upload-icon {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border: 1px solid var(--eh-line);
    border-radius: 9px;
    background: #1a1a1c;
    color: var(--eh-soft);
  }

  /* Recipe previews: each card plays a short edit made in its recipe's style. */
  .eh-art {
    background: #141416;
  }
  .eh-reel {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  /* The still shows first; the loop fades over it only once it is really playing. */
  .eh-reel--motion {
    opacity: 0;
    transition: opacity 180ms ease;
  }
  .eh-reel--motion.is-playing {
    opacity: 1;
  }

  .eh-grid--projects {
    margin-top: 24px;
  }
  .eh-project {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--eh-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .eh-project__cover {
    position: relative;
    display: grid;
    place-items: center;
    max-height: 300px;
    overflow: hidden;
    margin-bottom: 6px;
    border: 1px solid var(--eh-line);
    border-radius: 12px;
    background: linear-gradient(160deg, #222226, #141416);
    transition:
      transform 200ms ease,
      border-color 200ms ease;
  }
  .eh-project:hover .eh-project__cover {
    transform: translateY(-3px);
    border-color: rgba(255, 255, 255, 0.18);
  }
  .eh-project__letter {
    font-family: "Fraunces Variable", "Fraunces", serif;
    font-size: 40px;
    color: rgba(255, 255, 255, 0.25);
  }
  .eh-project__cover img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0;
    transition: opacity 200ms ease;
  }
  .eh-project__cover img:global(.is-loaded) {
    opacity: 1;
  }
  .eh-empty {
    grid-column: 1 / -1;
    margin: 20px 0;
    color: var(--eh-soft);
    font-size: 13.5px;
  }

  @media (max-width: 640px) {
    .eh-hero {
      padding: 24px 14px 28px;
    }
    .eh-shelf {
      margin: 8px 8px 12px;
      padding: 20px 14px 28px;
    }
    .eh-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
  }

  /* ------------------------------------------------ the caption step */
  .eh-step {
    width: min(920px, 100%);
    padding: 22px 22px 16px;
    border: 1px solid var(--eh-line);
    border-radius: 20px;
    background: rgba(24, 24, 27, 0.85);
    text-align: center;
    animation: eh-step-in 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  @keyframes eh-step-in {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }
  .eh-step__eyebrow {
    margin: 0 0 4px;
    color: var(--eh-soft);
    font-size: 12.5px;
  }
  .eh-step h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }
  .eh-step__lead {
    margin: 6px 0 18px;
    color: var(--eh-soft);
    font-size: 13px;
  }
  .eh-looks {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
    gap: 12px;
  }
  .eh-looks--wide {
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  }
  .eh-look {
    display: grid;
    gap: 7px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--eh-soft);
    font: inherit;
    font-size: 12.5px;
    cursor: pointer;
    animation: eh-step-in 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    animation-delay: calc(var(--i) * 40ms + 80ms);
  }
  .eh-look.is-on {
    color: var(--eh-text);
  }
  .eh-look__frame {
    position: relative;
    overflow: hidden;
    container-type: size;
    border-radius: 12px;
    outline: 2px solid transparent;
    outline-offset: 2px;
    background:
      radial-gradient(120% 70% at 50% 100%, rgba(0, 0, 0, 0.55), transparent),
      linear-gradient(160deg, #2a2522, #121112);
    transition:
      outline-color 0.15s,
      transform 0.2s;
  }
  .eh-look:hover .eh-look__frame {
    transform: translateY(-2px);
  }
  .eh-look.is-on .eh-look__frame {
    outline-color: #fff;
  }
  .eh-look:focus-visible {
    outline: none;
  }
  .eh-look:focus-visible .eh-look__frame {
    outline-color: #7aa2ff;
  }
  .eh-looks.is-off .eh-look__frame {
    opacity: 0.45;
  }
  .eh-look__frame video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .eh-look__tick {
    position: absolute;
    top: 6px;
    right: 6px;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
    color: #111;
  }
  /* Each look drawn as the editor draws it, scaled by the frame's short side. */
  .eh-cap {
    --a: #ffd400;
    position: absolute;
    left: 6%;
    right: 6%;
    bottom: 18%;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: baseline;
    gap: 0 1.2cqmin;
    color: #fff;
    font-family: "Inter Variable", "Inter", "Kantumruy Pro", sans-serif;
    font-size: 6cqmin;
    font-weight: 700;
    line-height: 1.15;
    text-shadow: 0 0.4cqmin 1.6cqmin rgba(0, 0, 0, 0.6);
  }
  .eh-cap i {
    font-style: normal;
  }
  .eh-cap .k {
    color: var(--a);
  }
  .eh-cap--stack {
    flex-direction: column;
    align-items: center;
    line-height: 0.92;
  }
  .eh-cap--stack i {
    font-family: "Fraunces Variable", "Fraunces", "Kantumruy Pro", serif;
    font-style: italic;
    font-weight: 500;
    font-size: 4.8cqmin;
  }
  .eh-cap--stack .k {
    font-family: "Inter Variable", "Inter", "Kantumruy Pro", sans-serif;
    font-weight: 900;
    font-size: 10.5cqmin;
    letter-spacing: -0.04em;
    text-shadow: 0 0 3cqmin color-mix(in srgb, var(--a) 45%, transparent);
  }
  .eh-cap--bold {
    font-size: 6.7cqmin;
    font-weight: 900;
    font-style: italic;
    text-transform: uppercase;
    letter-spacing: -0.02em;
    -webkit-text-stroke: 0.75cqmin #000;
    paint-order: stroke fill;
    text-shadow: 0 0.65cqmin 0 #000;
  }
  .eh-cap--bold i {
    font-style: italic;
  }
  .eh-cap--box {
    left: 10%;
    right: 10%;
  }
  .eh-cap--box i,
  .eh-cap--box .k {
    padding: 0.4cqmin 1.4cqmin;
    border-radius: 1.4cqmin;
    background: var(--a);
    color: #111;
    font-size: 5.2cqmin;
    font-weight: 700;
    text-shadow: none;
  }
  .eh-cap--box .k {
    background: #fff;
  }
  .eh-cap--clean {
    font-size: 5.4cqmin;
    font-weight: 600;
  }
  .eh-cap--serif {
    font-family: "Fraunces Variable", "Fraunces", "Kantumruy Pro", serif;
    font-size: 6.1cqmin;
    font-weight: 500;
  }
  .eh-cap--serif .k {
    color: #fff;
    font-style: italic;
  }
  .eh-cap--minimal {
    font-size: 3.7cqmin;
    font-weight: 400;
    text-transform: lowercase;
  }
  .eh-cap--minimal .k {
    color: #fff;
  }
  :global(html[lang="km"]) .eh-cap--stack i,
  :global(html[lang="km"]) .eh-cap--serif,
  :global(html[lang="km"]) .eh-cap--bold i {
    font-style: normal;
  }
  .eh-step__bar {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 18px;
    padding-top: 12px;
    border-top: 1px solid var(--eh-line);
  }
  .eh-step__back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 12px;
    border: 1px solid var(--eh-line);
    border-radius: 10px;
    background: transparent;
    color: var(--eh-soft);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }
  .eh-step__back:hover {
    color: var(--eh-text);
    background: rgba(255, 255, 255, 0.05);
  }
  .eh-step__make {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 36px;
    padding: 0 16px;
    border: 0;
    border-radius: 10px;
    background: #fff;
    color: #111;
    font: inherit;
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
  }
  .eh-step__make:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .eh-types[hidden] {
    display: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .eh-step,
    .eh-look {
      animation: none !important;
      opacity: 1 !important;
    }
  }
</style>
