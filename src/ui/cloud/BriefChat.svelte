<script lang="ts">
  import { onMount, tick } from "svelte";
  import {
    ArrowLeft,
    ArrowUp,
    Check,
    ImagePlus,
    Info,
    RotateCcw,
    Sparkles,
  } from "lucide-svelte";
  import { lang, t } from "../../i18n";
  import {
    briefChat,
    preparePromptImages,
    type BriefAspect,
    type BriefTurn,
    type PromptAttachments,
    type PromptImageSource,
  } from "../../api/prompt-assist";
  import {
    fetchPromptTemplates,
    type PromptTemplate,
  } from "../../api/prompt-templates";
  import { formatCredits } from "../../api/credits";
  import { estimateToolCredits } from "../../onboarding/guided-tools";
  import { creditBalance, creditEstimate } from "../../stores/credits";
  import { promptAssistContext } from "../../stores/prompt-assist";
  import {
    cachedPromptTemplates,
    rememberPromptTemplates,
  } from "./prompt-template-cache";
  import TiffyMark from "./TiffyMark.svelte";

  /**
   * The follow-up chat between the first prompt and the first generation. A
   * cheap model asks what it needs as options to tap, suggests looks from our
   * examples, asks for pictures, says what we cannot do, and ends on a recap
   * with the price. Continue hands its request to the film model.
   */
  export let prompt: string;
  /** The images staged beside the prompt, which the planner looks at. */
  export let images: PromptImageSource[] = [];
  export let attachments: PromptAttachments = {
    images: 0,
    videos: 0,
    audio: 0,
  };
  /** The plan's longest video in seconds; null for no limit. */
  export let maxSeconds: number | null = null;
  /** No voice over on this plan. */
  export let voiceLocked = false;
  /** What they said in the welcome questions, so the planner does not ask again. */
  export let notes = "";
  /** The shape their welcome answers point to; the planner's guess otherwise. */
  export let initialAspect: BriefAspect | null = null;
  export let onAttach: () => void = () => undefined;
  export let onUpgrade: () => void = () => undefined;
  export let onCancel: () => void = () => undefined;
  export let onConfirm: (result: {
    brief: string;
    aspect: BriefAspect;
    voiceover: boolean;
    seconds: number;
    title: string | null;
  }) => void = () => undefined;

  interface Entry {
    role: "user" | "assistant";
    /** What the chat shows. */
    text: string;
    /** What the planner reads, when it differs from what is shown. */
    sent?: string;
    turn?: BriefTurn;
  }

  const ASPECTS: readonly BriefAspect[] = ["9:16", "16:9", "1:1", "4:5"];

  let entries: Entry[] = [{ role: "user", text: prompt }];
  let loading = false;
  let failed = false;
  /** Answers to the latest turn's questions, by question id. */
  let picks: Record<string, string[]> = {};
  let note = "";
  let aspect: BriefAspect = initialAspect ?? "9:16";
  let voiceover = !voiceLocked;
  let look: string | null = null;
  let templates: PromptTemplate[] = cachedPromptTemplates() ?? [];
  let list: HTMLDivElement | undefined;
  let noteInput: HTMLTextAreaElement | undefined;

  $: latest = [...entries].reverse().find((entry) => entry.turn)?.turn ?? null;
  $: firstTurn =
    entries.filter((entry) => entry.role === "assistant").length === 1;
  $: awaitingAnswer = entries.at(-1)?.role === "assistant";
  $: looks = (latest?.references ?? [])
    .map((slug) => templates.find((item) => item.slug === slug))
    .filter((item): item is PromptTemplate => Boolean(item?.video));
  $: price = latest?.ready
    ? estimateToolCredits(latest.seconds, $creditEstimate)
    : null;
  $: short =
    price !== null && $creditBalance !== null && $creditBalance < price;
  $: canSend =
    !loading &&
    awaitingAnswer &&
    (note.trim().length > 0 ||
      Object.values(picks).some((values) => values.length > 0) ||
      firstTurn);

  onMount(() => {
    fetchPromptTemplates()
      .then((fresh) => {
        rememberPromptTemplates(fresh);
        templates = fresh;
      })
      .catch(() => {
        // Without examples the chat still works; it just shows no looks.
      });
    void ask();
  });

  async function scrollDown(): Promise<void> {
    await tick();
    if (list) list.scrollTop = list.scrollHeight;
  }

  async function ask(): Promise<void> {
    loading = true;
    failed = false;
    void scrollDown();
    try {
      const { workspaceId, brandId } = $promptAssistContext;
      const prepared =
        images.length > 0 ? await preparePromptImages(images) : [];
      const turn = await briefChat({
        messages: entries.map((entry) => ({
          role: entry.role,
          text: entry.sent ?? entry.text,
        })),
        language: $lang,
        ...(workspaceId ? { workspaceId } : {}),
        ...(brandId !== undefined ? { brandId } : {}),
        attachments,
        ...(prepared.length > 0 ? { images: prepared } : {}),
        look,
        maxSeconds,
        voiceOver: !voiceLocked,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      // The planner's guess at the shape, until the person picks one.
      if (entries.length === 1 && turn.aspect && !initialAspect)
        aspect = turn.aspect;
      entries = [...entries, { role: "assistant", text: turn.reply, turn }];
      picks = {};
    } catch {
      failed = true;
    } finally {
      loading = false;
      void scrollDown();
    }
  }

  function toggle(id: string, option: string, multi: boolean): void {
    const current = picks[id] ?? [];
    picks = {
      ...picks,
      [id]: current.includes(option)
        ? current.filter((value) => value !== option)
        : multi
          ? [...current, option]
          : [option],
    };
  }

  /** The answers to this turn, as the chat shows them and as the planner reads them. */
  function answer(extra?: string): { text: string; sent: string } {
    const shown: string[] = [];
    const sent: string[] = [];
    for (const question of latest?.questions ?? []) {
      const values = picks[question.id] ?? [];
      if (values.length === 0) continue;
      shown.push(values.join(", "));
      sent.push(`${question.question} ${values.join(", ")}`);
    }
    if (firstTurn) {
      sent.push(`Shape: ${aspect}`);
      sent.push(`Voice over: ${voiceover ? "yes" : "no"}`);
      const picked = templates.find((item) => item.slug === look);
      if (picked) sent.push(`Look: ${picked.title}`);
    }
    const typed = (extra ?? note).trim();
    if (typed) {
      shown.push(typed);
      sent.push(typed);
    }
    if (firstTurn) {
      shown.push(
        `${$t.brief.shapes[aspect]} · ${voiceover ? $t.brief.voiceYes : $t.brief.voiceNo}`,
      );
    }
    return { text: shown.join("\n"), sent: sent.join("\n") };
  }

  function send(extra?: string): void {
    if (loading || !awaitingAnswer) return;
    const { text, sent } = answer(extra);
    if (!sent) return;
    entries = [...entries, { role: "user", text, sent }];
    note = "";
    void ask();
  }

  function noteKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    if (canSend) send();
  }

  /** The picked example's style, never its story, added to the request. */
  function withLook(brief: string): string {
    const picked = templates.find((item) => item.slug === look);
    if (!picked?.defaultPrompt) return brief;
    return `${brief}

LOOK: take only the visual style, pacing and transitions of the example film below. Its story, characters, objects, events, product, names and words belong to that film, never this one: this film tells the customer's own story, and the length, shape and language above still apply.
${picked.defaultPrompt}`;
  }

  function confirm(): void {
    if (!latest?.ready || !latest.brief) return;
    onConfirm({
      brief: withLook(latest.brief),
      aspect,
      voiceover: voiceover && !voiceLocked,
      seconds: latest.seconds,
      title: latest.title,
    });
  }

  async function change(): Promise<void> {
    await tick();
    noteInput?.focus();
  }
</script>

<section class="bc" aria-labelledby="bc-title">
  <header class="bc-head">
    <button type="button" class="bc-back" on:click={onCancel}
      ><ArrowLeft size={15} /> {$t.brief.back}</button
    >
    <h2 id="bc-title">{$t.brief.title}</h2>
  </header>

  <div class="bc-list" bind:this={list} aria-live="polite">
    {#each entries as entry, index (index)}
      {#if entry.role === "user"}
        <p class="bc-user">{entry.text}</p>
      {:else if entry.turn}
        {@const turn = entry.turn}
        {@const current = turn === latest && awaitingAnswer}
        <div class="bc-ai">
          <span class="bc-mark" aria-hidden="true"><TiffyMark size={22} /></span
          >
          <div class="bc-ai-body">
            {#if turn.reply}<p class="bc-reply">{turn.reply}</p>{/if}

            {#if turn.limitations.length > 0}
              <div class="bc-limits">
                <strong
                  ><Info size={14} aria-hidden="true" />
                  {$t.brief.limits}</strong
                >
                <ul>
                  {#each turn.limitations as limit (limit)}<li>
                      {limit}
                    </li>{/each}
                </ul>
              </div>
            {/if}

            {#if current && !turn.ready}
              {#each turn.questions as question (question.id)}
                <fieldset class="bc-q">
                  <legend>{question.question}</legend>
                  <div class="bc-chips">
                    {#each question.options as option (option)}
                      {@const on = (picks[question.id] ?? []).includes(option)}
                      <button
                        type="button"
                        class="bc-chip"
                        class:is-on={on}
                        aria-pressed={on}
                        on:click={() =>
                          toggle(question.id, option, question.multi)}
                        >{#if on}<Check
                            size={13}
                            aria-hidden="true"
                          />{/if}{option}</button
                      >
                    {/each}
                  </div>
                </fieldset>
              {/each}
            {/if}

            {#if current && firstTurn}
              <fieldset class="bc-q">
                <legend>{$t.brief.shape}</legend>
                <div class="bc-chips">
                  {#each ASPECTS as value (value)}
                    <button
                      type="button"
                      class="bc-chip"
                      class:is-on={aspect === value}
                      aria-pressed={aspect === value}
                      on:click={() => (aspect = value)}
                      ><span
                        class="bc-shape bc-shape--{value.replace(':', '-')}"
                        aria-hidden="true"
                      ></span>{$t.brief.shapes[value]}</button
                    >
                  {/each}
                </div>
              </fieldset>
              <fieldset class="bc-q">
                <legend>{$t.brief.voice}</legend>
                <div class="bc-chips">
                  {#if voiceLocked}
                    <button
                      type="button"
                      class="bc-chip is-on"
                      aria-pressed="true">{$t.brief.voiceNo}</button
                    >
                    <button
                      type="button"
                      class="bc-chip bc-chip--locked"
                      on:click={onUpgrade}>{$t.brief.voiceLocked}</button
                    >
                  {:else}
                    <button
                      type="button"
                      class="bc-chip"
                      class:is-on={voiceover}
                      aria-pressed={voiceover}
                      on:click={() => (voiceover = true)}
                      >{$t.brief.voiceYes}</button
                    >
                    <button
                      type="button"
                      class="bc-chip"
                      class:is-on={!voiceover}
                      aria-pressed={!voiceover}
                      on:click={() => (voiceover = false)}
                      >{$t.brief.voiceNo}</button
                    >
                  {/if}
                </div>
              </fieldset>
              {#if looks.length > 0}
                <fieldset class="bc-q">
                  <legend>{$t.brief.looks}</legend>
                  <div class="bc-looks">
                    {#each looks as item (item.slug)}
                      <button
                        type="button"
                        class="bc-look"
                        class:is-on={look === item.slug}
                        aria-pressed={look === item.slug}
                        aria-label={item.title}
                        on:click={() =>
                          (look = look === item.slug ? null : item.slug)}
                      >
                        <video
                          src={item.video}
                          autoplay
                          muted
                          loop
                          playsinline
                          preload="metadata"
                          aria-hidden="true"
                        ></video>
                        <span>{item.title}</span>
                        {#if look === item.slug}<i aria-hidden="true"
                            ><Check size={13} /></i
                          >{/if}
                      </button>
                    {/each}
                    <button
                      type="button"
                      class="bc-look bc-look--none"
                      class:is-on={look === null}
                      aria-pressed={look === null}
                      on:click={() => (look = null)}
                      ><Sparkles size={18} aria-hidden="true" /><span
                        >{$t.brief.lookNone}</span
                      ></button
                    >
                  </div>
                </fieldset>
              {/if}
            {/if}

            {#if current && turn.uploads}
              <div class="bc-uploads">
                <p>{turn.uploads}</p>
                <button type="button" class="bc-chip" on:click={onAttach}
                  ><ImagePlus size={14} aria-hidden="true" />
                  {$t.brief
                    .addPictures}{#if attachments.images > 0}&nbsp;({attachments.images}){/if}</button
                >
              </div>
            {/if}

            {#if turn.ready}
              <div class="bc-recap">
                <strong>{turn.title ?? $t.brief.recap}</strong>
                {#if turn.recap.length > 0}
                  <ul>
                    {#each turn.recap as line (line)}<li>{line}</li>{/each}
                  </ul>
                {/if}
                <dl>
                  <div>
                    <dt>{$t.brief.shapeLabel}</dt>
                    <dd>{$t.brief.shapes[aspect]} ({aspect})</dd>
                  </div>
                  <div>
                    <dt>{$t.brief.voiceLabel}</dt>
                    <dd>
                      {voiceover && !voiceLocked ? $t.brief.on : $t.brief.off}
                    </dd>
                  </div>
                  <div>
                    <dt>{$t.brief.lengthLabel}</dt>
                    <dd>
                      {$t.brief.seconds.replace("{n}", String(turn.seconds))}
                    </dd>
                  </div>
                  {#if look}
                    <div>
                      <dt>{$t.brief.lookLabel}</dt>
                      <dd>
                        {templates.find((item) => item.slug === look)?.title ??
                          look}
                      </dd>
                    </div>
                  {/if}
                </dl>
                {#if current}
                  {#if price !== null}
                    <p class="bc-cost">
                      {$t.brief.cost.replace("{n}", formatCredits(price))}
                      {#if $creditBalance !== null}<span
                          >{$t.brief.balance.replace(
                            "{n}",
                            formatCredits($creditBalance),
                          )}</span
                        >{/if}
                    </p>
                  {/if}
                  {#if short}
                    <p class="bc-short">
                      {$t.brief.notEnough}
                      <button type="button" on:click={onUpgrade}
                        >{$t.brief.upgrade}</button
                      >
                    </p>
                  {/if}
                  <div class="bc-actions">
                    <button type="button" class="bc-go" on:click={confirm}
                      >{$t.brief.continue}</button
                    >
                    <button type="button" class="bc-change" on:click={change}
                      >{$t.brief.change}</button
                    >
                  </div>
                {/if}
              </div>
            {/if}
          </div>
        </div>
      {/if}
    {/each}

    {#if loading}
      <div class="bc-ai bc-ai--thinking" role="status">
        <span class="bc-mark" aria-hidden="true"><TiffyMark size={22} /></span>
        <p class="bc-reply">{$t.brief.thinking}</p>
      </div>
    {:else if failed}
      <div class="bc-ai" role="alert">
        <span class="bc-mark" aria-hidden="true"><TiffyMark size={22} /></span>
        <div class="bc-ai-body">
          <p class="bc-reply">{$t.brief.error}</p>
          <button type="button" class="bc-chip" on:click={() => void ask()}
            ><RotateCcw size={13} aria-hidden="true" /> {$t.brief.retry}</button
          >
        </div>
      </div>
    {/if}
  </div>

  {#if awaitingAnswer && !loading}
    <form class="bc-compose" on:submit|preventDefault={() => send()}>
      <textarea
        rows="1"
        bind:this={noteInput}
        bind:value={note}
        placeholder={latest?.ready
          ? $t.brief.changePlaceholder
          : $t.brief.typeAnswer}
        aria-label={latest?.ready
          ? $t.brief.changePlaceholder
          : $t.brief.typeAnswer}
        on:keydown={noteKeydown}
      ></textarea>
      {#if !latest?.ready}
        <button
          type="button"
          class="bc-skip"
          on:click={() => send($t.brief.justMakeMessage)}
          >{$t.brief.justMake}</button
        >
      {/if}
      <button
        type="submit"
        class="bc-send"
        aria-label={$t.brief.send}
        disabled={latest?.ready ? !note.trim() : !canSend}
        ><ArrowUp size={17} aria-hidden="true" /></button
      >
    </form>
  {/if}
</section>

<style>
  .bc {
    display: flex;
    flex-direction: column;
    width: min(720px, 100%);
    height: min(780px, calc(100dvh - 96px));
    margin: 0 auto;
    color: var(--sl-text, #ededed);
  }

  .bc-head {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 0 14px;
  }

  .bc-head h2 {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
  }

  .bc-back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border: 1px solid var(--sl-border, rgba(255, 255, 255, 0.08));
    border-radius: 999px;
    background: transparent;
    color: var(--sl-muted, #a1a1aa);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }

  .bc-back:hover {
    color: var(--sl-text, #ededed);
  }

  .bc-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: grid;
    align-content: start;
    gap: 18px;
    padding: 4px 2px 18px;
  }

  .bc-user {
    justify-self: end;
    max-width: 80%;
    margin: 0;
    padding: 10px 14px;
    border-radius: 16px 16px 4px 16px;
    background: #26262b;
    white-space: pre-line;
    line-height: 1.5;
  }

  .bc-ai {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }

  .bc-mark {
    flex: none;
    margin-top: 2px;
  }

  .bc-ai-body {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 14px;
  }

  .bc-reply {
    margin: 0;
    line-height: 1.55;
  }

  .bc-ai--thinking .bc-reply {
    color: var(--sl-muted, #a1a1aa);
    animation: bc-pulse 1.4s ease-in-out infinite;
  }

  @keyframes bc-pulse {
    50% {
      opacity: 0.45;
    }
  }

  .bc-q {
    margin: 0;
    padding: 0;
    border: 0;
    display: grid;
    gap: 8px;
  }

  .bc-q legend {
    padding: 0;
    margin-bottom: 8px;
    color: var(--sl-muted, #a1a1aa);
    font-size: 13px;
    font-weight: 600;
  }

  .bc-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .bc-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 13px;
    border: 1px solid var(--sl-border-strong, rgba(255, 255, 255, 0.14));
    border-radius: 999px;
    background: #17171a;
    color: inherit;
    font: inherit;
    font-size: 13.5px;
    cursor: pointer;
    transition:
      border-color 0.15s ease,
      background 0.15s ease;
  }

  .bc-chip:hover {
    border-color: rgba(255, 255, 255, 0.3);
  }

  .bc-chip.is-on {
    border-color: #7aa2ff;
    background: rgba(122, 162, 255, 0.14);
  }

  .bc-chip--locked {
    color: var(--sl-muted, #a1a1aa);
    border-style: dashed;
  }

  .bc-shape {
    display: inline-block;
    border: 1.5px solid currentColor;
    border-radius: 2px;
    opacity: 0.8;
  }

  .bc-shape--16-9 {
    width: 16px;
    height: 9px;
  }

  .bc-shape--9-16 {
    width: 9px;
    height: 16px;
  }

  .bc-shape--1-1 {
    width: 12px;
    height: 12px;
  }

  .bc-shape--4-5 {
    width: 11px;
    height: 14px;
  }

  .bc-looks {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
    gap: 10px;
  }

  .bc-look {
    position: relative;
    display: grid;
    gap: 6px;
    padding: 6px;
    border: 1px solid var(--sl-border, rgba(255, 255, 255, 0.08));
    border-radius: 14px;
    background: #141417;
    color: inherit;
    font: inherit;
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
  }

  .bc-look video {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
    border-radius: 9px;
    background: #0c0c0e;
  }

  .bc-look span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 0 2px 2px;
  }

  .bc-look i {
    position: absolute;
    top: 12px;
    right: 12px;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #7aa2ff;
    color: #0b0b0d;
  }

  .bc-look.is-on {
    border-color: #7aa2ff;
  }

  .bc-look--none {
    place-content: center;
    justify-items: center;
    min-height: 110px;
    color: var(--sl-muted, #a1a1aa);
  }

  .bc-look--none.is-on {
    color: var(--sl-text, #ededed);
  }

  .bc-uploads,
  .bc-limits {
    display: grid;
    gap: 8px;
    padding: 12px 14px;
    border: 1px solid var(--sl-border, rgba(255, 255, 255, 0.08));
    border-radius: 14px;
    background: #141417;
  }

  .bc-uploads p,
  .bc-limits ul {
    margin: 0;
  }

  .bc-uploads .bc-chip {
    justify-self: start;
  }

  .bc-limits strong {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: #f5c46b;
  }

  .bc-limits ul,
  .bc-recap ul {
    padding-left: 18px;
    display: grid;
    gap: 4px;
    line-height: 1.5;
  }

  .bc-recap {
    display: grid;
    gap: 12px;
    padding: 16px;
    border: 1px solid var(--sl-border-strong, rgba(255, 255, 255, 0.14));
    border-radius: 18px;
    background: linear-gradient(180deg, #1a1a1f, #141417);
  }

  .bc-recap strong {
    font-size: 15px;
  }

  .bc-recap ul {
    margin: 0;
  }

  .bc-recap dl {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 8px;
    margin: 0;
  }

  .bc-recap dl div {
    padding: 8px 10px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.04);
  }

  .bc-recap dt {
    color: var(--sl-muted, #a1a1aa);
    font-size: 11.5px;
  }

  .bc-recap dd {
    margin: 2px 0 0;
    font-size: 13px;
  }

  .bc-cost {
    margin: 0;
    font-weight: 600;
  }

  .bc-cost span {
    margin-left: 6px;
    color: var(--sl-muted, #a1a1aa);
    font-weight: 400;
  }

  .bc-short {
    margin: 0;
    color: #f5c46b;
    font-size: 13px;
  }

  .bc-short button {
    margin-left: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: #7aa2ff;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .bc-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .bc-go {
    padding: 10px 22px;
    border: 0;
    border-radius: 999px;
    background: #fff;
    color: #111;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .bc-go:hover {
    background: rgba(255, 255, 255, 0.86);
  }

  .bc-change {
    padding: 10px 16px;
    border: 1px solid var(--sl-border-strong, rgba(255, 255, 255, 0.14));
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .bc-compose {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--sl-border-strong, rgba(255, 255, 255, 0.14));
    border-radius: 20px;
    background: #141417;
  }

  .bc-compose textarea {
    flex: 1;
    min-height: 36px;
    max-height: 140px;
    padding: 8px 6px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    resize: none;
    outline: none;
  }

  .bc-skip {
    padding: 8px 12px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--sl-muted, #a1a1aa);
    font: inherit;
    font-size: 13px;
    white-space: nowrap;
    cursor: pointer;
  }

  .bc-skip:hover {
    color: var(--sl-text, #ededed);
  }

  .bc-send {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 50%;
    background: #fff;
    color: #111;
    cursor: pointer;
  }

  .bc-send:disabled {
    opacity: 0.35;
    cursor: default;
  }
</style>
