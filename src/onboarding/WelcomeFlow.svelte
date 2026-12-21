<script lang="ts">
  import { onMount, tick } from "svelte";
  import {
    ChevronLeft,
    Clapperboard,
    Code,
    CornerDownLeft,
    GraduationCap,
    HelpCircle,
    Lightbulb,
    Megaphone,
    MessageCircle,
    Mic,
    Monitor,
    Music2,
    Palette,
    PenLine,
    Rocket,
    Search,
    Send,
    Share2,
    Sparkles,
    SquareStack,
    AudioLines,
    Upload,
    Users,
    Video,
    Film,
  } from "lucide-svelte";
  import { t } from "../i18n";
  import type {
    OnboardingRole,
    OnboardingSource,
    OnboardingVideoType,
  } from "../api/onboarding";
  import {
    SOURCE_CHOICES,
    START_CHOICES,
    VIDEO_TYPE_CHOICES,
    WELCOME_ROLES,
    WELCOME_STEPS,
    stepAnswered,
    type WelcomeAnswers,
    type WelcomeIcon,
    type WelcomeStart,
  } from "./welcome";

  /**
   * The welcome questions, one to a screen, in the editor's own quiet dark:
   * where they heard about Motify, what they do, and what they came to make.
   * The last answer opens the AI Video Editor on that kind of video.
   */

  /** Called on the last question, with what they told us. */
  export let onDone: (answers: WelcomeAnswers) => void;
  /** Called when they would rather start on their own; nothing is saved. */
  export let onSkip: () => void;
  /** Their first name, for the last question's line; empty when unknown. */
  export let name = "";

  const ICONS: Record<WelcomeIcon, typeof Mic> = {
    share: Share2,
    music: Music2,
    send: Send,
    message: MessageCircle,
    sparkles: Sparkles,
    users: Users,
    search: Search,
    help: HelpCircle,
    rocket: Rocket,
    megaphone: Megaphone,
    pen: PenLine,
    grid: SquareStack,
    code: Code,
    palette: Palette,
    cap: GraduationCap,
    mic: Mic,
    lightbulb: Lightbulb,
    monitor: Monitor,
    camera: Video,
    clapper: Clapperboard,
    wave: AudioLines,
    upload: Upload,
    film: Film,
  };

  let step = 0;
  let source: OnboardingSource | null = null;
  let role: OnboardingRole | null = null;
  let videoType: OnboardingVideoType | null = null;
  let start: WelcomeStart | null = null;
  let heading: HTMLHeadingElement | undefined;

  $: current = WELCOME_STEPS[step]!;
  $: last = step === WELCOME_STEPS.length - 1;
  $: ready = stepAnswered(current, { source, role, videoType, start });
  $: firstName = name.trim().split(/\s+/)[0] ?? "";

  $: choices =
    current === "source"
      ? SOURCE_CHOICES.map((choice) => ({
          ...choice,
          label: $t.onboard.sources[choice.id] ?? choice.id,
          hint: "",
        }))
      : current === "role"
        ? WELCOME_ROLES.map((choice) => ({
            ...choice,
            label: $t.onboard.roles[choice.id] ?? choice.id,
            hint: "",
          }))
        : current === "start"
          ? START_CHOICES.map((choice) => ({
              ...choice,
              label: $t.onboard.starts[choice.id]?.title ?? choice.id,
              hint: $t.onboard.starts[choice.id]?.hint ?? "",
            }))
          : VIDEO_TYPE_CHOICES.map((choice) => ({
              ...choice,
              label: $t.onboard.types[choice.id] ?? choice.id,
              hint: "",
            }));

  $: chosen =
    current === "source"
      ? source
      : current === "role"
        ? role
        : current === "start"
          ? start
          : videoType;

  $: eyebrow =
    current === "make"
      ? firstName
        ? $t.onboard.eyebrows.make.replace("{name}", firstName)
        : $t.onboard.eyebrows.makeAnon
      : $t.onboard.eyebrows[current];

  function choose(id: string): void {
    if (current === "source") source = id as OnboardingSource;
    else if (current === "role") role = id as OnboardingRole;
    else if (current === "start") start = id as WelcomeStart;
    else videoType = id as OnboardingVideoType;
  }

  async function next(): Promise<void> {
    if (!ready) return;
    if (!last) {
      step += 1;
      await tick();
      heading?.focus();
      return;
    }
    if (!videoType) return;
    onDone({ source, role, videoType, start });
  }

  async function back(): Promise<void> {
    if (step === 0) return;
    step -= 1;
    await tick();
    heading?.focus();
  }

  function onKey(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.isComposing) {
      // A focused choice is picked by its own Enter; the page's Enter moves on.
      const target = event.target;
      if (target instanceof Element && target.closest(".wf-chip")) return;
      event.preventDefault();
      void next();
    }
  }

  onMount(() => {
    heading?.focus();
  });
</script>

<svelte:window on:keydown={onKey} />

<div class="wf" role="dialog" aria-modal="true" aria-labelledby="wf-title">
  <header class="wf-top">
    <span class="wf-brand">
      <img src="/logo.svg" alt="" width="26" height="26" />
      <span>Motify</span>
    </span>
    <button type="button" class="wf-skip" on:click={onSkip}
      >{$t.onboard.skip}</button
    >
  </header>

  {#key step}
    <main class="wf-body">
      <p class="wf-eyebrow">{eyebrow}</p>
      <h1 id="wf-title" tabindex="-1" bind:this={heading}>
        {$t.onboard.titles[current]}
      </h1>

      <div
        class="wf-chips"
        class:wf-chips--wide={current === "make"}
        class:wf-chips--start={current === "start"}
        role="radiogroup"
        aria-labelledby="wf-title"
      >
        {#each choices as choice (choice.id)}
          {@const Icon = ICONS[choice.icon]}
          <button
            type="button"
            role="radio"
            class="wf-chip"
            class:is-on={chosen === choice.id}
            aria-checked={chosen === choice.id}
            on:click={() => choose(choice.id)}
            on:dblclick={() => {
              choose(choice.id);
              void next();
            }}
          >
            {#if choice.hint}
              <span class="wf-start__icon" aria-hidden="true"
                ><Icon size={18} strokeWidth={1.8} /></span
              >
              <span class="wf-start__text">
                <strong>{choice.label}</strong>
                <small>{choice.hint}</small>
              </span>
            {:else}
              <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>{choice.label}</span>
            {/if}
          </button>
        {/each}
      </div>

      <div class="wf-actions">
        {#if step > 0}
          <button type="button" class="wf-back" on:click={back}>
            <ChevronLeft size={16} aria-hidden="true" />
            {$t.onboard.back}
          </button>
        {/if}
        <button
          type="button"
          class="wf-next"
          disabled={!ready}
          on:click={() => void next()}
        >
          {last ? $t.onboard.getStarted : $t.onboard.continue}
          <kbd aria-label={$t.onboard.enterHint}
            ><CornerDownLeft size={12} aria-hidden="true" /></kbd
          >
        </button>
      </div>
    </main>
  {/key}

  <footer class="wf-steps" aria-live="polite">
    {#each WELCOME_STEPS as item, index (item)}
      <span class:is-done={index <= step}></span>
    {/each}
    <small
      >{$t.onboard.progress
        .replace("{n}", String(step + 1))
        .replace("{total}", String(WELCOME_STEPS.length))}</small
    >
  </footer>
</div>

<style>
  .wf {
    position: fixed;
    inset: 0;
    z-index: 1000;
    display: grid;
    grid-template-rows: auto 1fr auto;
    background:
      radial-gradient(
        1200px 600px at 50% 120%,
        rgba(255, 255, 255, 0.04),
        transparent 70%
      ),
      #0b0b0c;
    color: #f4f4f5;
    font-family: "Inter Variable", "Inter", "Kantumruy Pro", sans-serif;
  }

  .wf-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 22px 36px;
  }

  .wf-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 18px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .wf-skip {
    border: 0;
    background: none;
    color: #8b8b92;
    font: inherit;
    font-size: 14px;
    padding: 8px 12px;
    border-radius: 8px;
    cursor: pointer;
  }
  .wf-skip:hover,
  .wf-skip:focus-visible {
    color: #f4f4f5;
    background: rgba(255, 255, 255, 0.06);
  }

  .wf-body {
    align-self: center;
    justify-self: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0;
    width: min(760px, calc(100vw - 40px));
    padding-bottom: 6vh;
    text-align: center;
    animation: wf-in 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }

  @keyframes wf-in {
    from {
      opacity: 0;
      transform: translateY(14px);
      filter: blur(6px);
    }
  }

  .wf-eyebrow {
    margin: 0 0 14px;
    color: #8b8b92;
    font-size: 14px;
  }

  h1 {
    margin: 0 0 34px;
    font-weight: 600;
    font-size: clamp(30px, 3.6vw, 44px);
    line-height: 1.12;
    letter-spacing: -0.03em;
    outline: none;
  }
  :global(html[lang="km"]) h1 {
    font-family: "Kantumruy Pro", "Inter", sans-serif;
    font-weight: 500;
    letter-spacing: 0;
    line-height: 1.35;
  }

  .wf-chips {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    max-width: 640px;
  }
  .wf-chips--wide {
    max-width: 700px;
  }

  /* The last question: three big choices, one to a row. */
  .wf-chips--start {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    width: min(520px, 100%);
    max-width: none;
    gap: 10px;
  }
  .wf-chips--start .wf-chip {
    justify-content: flex-start;
    gap: 14px;
    min-height: 0;
    padding: 14px 16px;
    border-radius: 12px;
    text-align: left;
  }
  .wf-start__icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.06);
  }
  .wf-start__text {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .wf-start__text strong {
    color: #f4f4f5;
    font-size: 15px;
    font-weight: 600;
  }
  .wf-start__text small {
    color: #8b8b92;
    font-size: 13px;
    line-height: 1.4;
  }

  .wf-chip {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    min-height: 42px;
    padding: 0 18px;
    border: 1px solid rgba(255, 255, 255, 0.06);
    border-radius: 9px;
    background: #1a1a1c;
    color: #d4d4d8;
    font: inherit;
    font-size: 15px;
    cursor: pointer;
    transition:
      background 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      transform 140ms ease;
  }
  .wf-chip :global(svg) {
    color: #9b9ba3;
    transition: color 140ms ease;
  }
  .wf-chip:hover {
    background: #222225;
    color: #fff;
  }
  .wf-chip:active {
    transform: scale(0.97);
  }
  .wf-chip:focus-visible {
    outline: 2px solid rgba(255, 255, 255, 0.5);
    outline-offset: 2px;
  }
  .wf-chip.is-on {
    background: #f4f4f5;
    border-color: #f4f4f5;
    color: #0b0b0c;
  }
  .wf-chip.is-on :global(svg) {
    color: #0b0b0c;
  }

  .wf-actions {
    display: flex;
    gap: 12px;
    margin-top: 40px;
  }

  .wf-back,
  .wf-next {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 46px;
    padding: 0 20px;
    border-radius: 9px;
    font: inherit;
    font-size: 15px;
    font-weight: 500;
    cursor: pointer;
    transition:
      background 140ms ease,
      color 140ms ease,
      opacity 140ms ease;
  }

  .wf-back {
    border: 1px solid rgba(255, 255, 255, 0.06);
    background: #1a1a1c;
    color: #f4f4f5;
    padding: 0 18px 0 14px;
  }
  .wf-back:hover {
    background: #222225;
  }

  .wf-next {
    border: 0;
    background: #f4f4f5;
    color: #0b0b0c;
  }
  .wf-next:hover:not(:disabled) {
    background: #fff;
  }
  .wf-next:disabled {
    background: #5a5a60;
    color: #26262a;
    cursor: not-allowed;
  }
  .wf-next kbd {
    display: inline-grid;
    place-items: center;
    width: 22px;
    height: 20px;
    border-radius: 5px;
    background: rgba(0, 0, 0, 0.1);
    font: inherit;
  }

  .wf-steps {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0 0 28px;
  }
  .wf-steps span {
    width: 22px;
    height: 3px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.12);
    transition: background 240ms ease;
  }
  .wf-steps span.is-done {
    background: rgba(255, 255, 255, 0.7);
  }
  .wf-steps small {
    margin-left: 10px;
    color: #6b6b72;
    font-size: 12px;
  }

  @media (max-width: 640px) {
    .wf-top {
      padding: 16px 18px;
    }
    .wf-chip {
      min-height: 40px;
      padding: 0 14px;
      font-size: 14px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .wf-body {
      animation: none;
    }
  }
</style>
