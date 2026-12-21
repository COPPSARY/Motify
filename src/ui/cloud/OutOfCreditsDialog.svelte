<script lang="ts">
  import {
    ArrowRight,
    Captions,
    Check,
    Hand,
    Scissors,
    Sparkles,
    X,
  } from "lucide-svelte";
  import { PRICING_URL } from "../../api/config";
  import {
    dismissOutOfCredits,
    outOfCreditsPrompt,
    outOfCreditsReason,
  } from "../../stores/credits";

  /**
   * The paywall, shown at the moment someone asks the AI for something their
   * balance cannot pay for. It says what the AI would have done and what an
   * upgrade gets them; for footage it also offers the way on that costs
   * nothing, editing by hand, so nobody is stopped at a dead end.
   */

  /** Called when the person heads to pricing, for analytics. */
  export let onUpgrade: (() => void) | null = null;
  /** Called when they choose to keep editing by hand; absent hides the choice. */
  export let onManual: (() => void) | null = null;

  let dialog: HTMLDialogElement;

  $: if (dialog) {
    if ($outOfCreditsPrompt && !dialog.open) dialog.showModal();
    else if (!$outOfCreditsPrompt && dialog.open) dialog.close();
  }

  $: footage = $outOfCreditsReason !== "generate";
  $: title =
    $outOfCreditsReason === "cut"
      ? "Let the AI edit this for you"
      : $outOfCreditsReason === "edit"
        ? "AI edits need credits"
        : "Oh no, you’re out of credits!";
  $: description =
    $outOfCreditsReason === "cut"
      ? "Your clips are in the editor and editing by hand is free. Upgrade and the AI does the first cut in about a minute."
      : $outOfCreditsReason === "edit"
        ? "You’re out of credits. Keep editing by hand for free, or upgrade and just say what to change."
        : "Upgrade to keep making more amazing work.";

  const PERKS = [
    { icon: Scissors, text: "Cuts pauses, mistakes and retakes" },
    { icon: Captions, text: "Captions every word, in Khmer or English" },
    { icon: Sparkles, text: "Adds B-roll, zooms and motion graphics" },
  ];

  function closeOnBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) dialog.close();
  }

  function upgrade(): void {
    onUpgrade?.();
    dialog.close();
  }

  function manual(): void {
    onManual?.();
    dialog.close();
  }
</script>

<dialog
  bind:this={dialog}
  class="me-referral-dialog me-out-of-credits"
  class:me-out-of-credits--footage={footage}
  aria-labelledby="out-of-credits-title"
  aria-describedby="out-of-credits-description"
  on:click={closeOnBackdrop}
  on:close={dismissOutOfCredits}
>
  <div class="me-referral-dialog__panel me-out-of-credits__panel">
    <button
      type="button"
      class="me-referral-dialog__close me-out-of-credits__close"
      aria-label="Close"
      on:click={() => dialog.close()}
    >
      <X size={18} />
    </button>
    <span class="me-out-of-credits__icon" aria-hidden="true"
      ><Sparkles size={22} /></span
    >
    <h2 id="out-of-credits-title">{title}</h2>
    <p id="out-of-credits-description">{description}</p>
    {#if footage}
      <ul class="me-out-of-credits__perks">
        {#each PERKS as perk (perk.text)}
          {@const Icon = perk.icon}
          <li>
            <span aria-hidden="true"><Icon size={14} /></span>
            {perk.text}
          </li>
        {/each}
        <li class="me-out-of-credits__perk-free">
          <span aria-hidden="true"><Check size={14} /></span>
          Export without the watermark
        </li>
      </ul>
    {/if}
    <p class="me-out-of-credits__promo">
      Use code <strong>MOTIFY50</strong> at checkout for 50% off.
    </p>
    <a
      class="me-out-of-credits__upgrade"
      href={PRICING_URL}
      target="_blank"
      rel="noopener"
      on:click={upgrade}
    >
      Upgrade <ArrowRight size={15} aria-hidden="true" />
    </a>
    {#if footage && onManual}
      <button type="button" class="me-out-of-credits__manual" on:click={manual}>
        <Hand size={14} aria-hidden="true" /> Keep editing by hand
      </button>
    {/if}
  </div>
</dialog>
