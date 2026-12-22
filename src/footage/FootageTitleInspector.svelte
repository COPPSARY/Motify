<script lang="ts" context="module">
  type TitleTab = "text" | "place" | "style";
  type Section =
    "content" | "type" | "place" | "time" | "look" | "effect" | "enter";
  /** The page and the folded sections stay as you move between titles. */
  const remembered: {
    tab: TitleTab;
    closed: Partial<Record<Section, boolean>>;
  } = {
    tab: "text",
    closed: {},
  };
</script>

<script lang="ts">
  import { tick } from "svelte";
  import {
    AlignCenter,
    AlignLeft,
    AlignRight,
    ArrowDownToLine,
    ArrowUpToLine,
    Check,
    ChevronDown,
    FoldVertical,
    Move,
    Sparkles,
    Type,
  } from "lucide-svelte";
  import FxSlider from "./FxSlider.svelte";
  import {
    FOOTAGE_TITLE_STYLES,
    NEW_BADGE_TEXT,
    NEW_TITLE_TEXT,
    TEXT_EFFECTS,
    TEXT_ENTERS,
    TEXT_SIZE,
    TITLE_FONTS,
    TITLE_SPACING,
    editDuration,
    updateTitle,
    type FootageEdit,
    type FootageTitle,
    type FootageTitleStyle,
    type TextEffect,
    type TextEnter,
    type TitleAlign,
    type TitleFont,
  } from "./edit";

  export let edit: FootageEdit;
  export let title: FootageTitle;
  export let onChange: (next: FootageEdit, label: string) => void;

  let tab: TitleTab = remembered.tab;
  function pick(next: TitleTab): void {
    tab = next;
    remembered.tab = next;
  }
  let closed = { ...remembered.closed };
  function fold(id: Section): void {
    closed = { ...closed, [id]: !closed[id] };
    remembered.closed = closed;
  }

  const TABS: Array<{ id: TitleTab; label: string; icon: typeof Type }> = [
    { id: "text", label: "Text", icon: Type },
    { id: "place", label: "Position and timing", icon: Move },
    { id: "style", label: "Style, effect and entrance", icon: Sparkles },
  ];

  const set = (patch: Partial<Omit<FootageTitle, "id">>, label: string) =>
    onChange(updateTitle(edit, title.id, patch), label);

  // ---- content: one box, the first line the title, the rest its second line ---------------

  let box: HTMLTextAreaElement | null = null;
  $: content = title.sub ? `${title.text}\n${title.sub}` : title.text;
  let primed = "";
  $: if (title.id !== primed) {
    primed = title.id;
    if (title.text === NEW_TITLE_TEXT || title.text === NEW_BADGE_TEXT) {
      tab = "text";
      void tick().then(() => {
        box?.focus();
        box?.select();
      });
    }
  }
  /** The words as typed, shown in the preview before they are kept. */
  function liveText(value: string): void {
    const [first = "", ...rest] = value.split("\n");
    const root = document.getElementById(`fx-title-${title.id}`);
    const main = root?.querySelector(".fx-title-text");
    if (main) main.textContent = first;
    const sub = root?.querySelector(".fx-title-sub");
    if (sub) sub.textContent = rest.join(" ");
  }
  function commitText(value: string): void {
    const [first = "", ...rest] = value.split("\n");
    const text = first.trim() || title.text;
    const sub = rest.join(" ").trim() || undefined;
    if (text !== title.text || sub !== title.sub)
      set({ text, sub }, "Title text");
  }
  function textKeys(event: KeyboardEvent): void {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      (event.currentTarget as HTMLTextAreaElement).blur();
    }
  }

  // ---- typography ------------------------------------------------------------------------

  let fontOpen = false;
  let fontMenu: HTMLDivElement | null = null;
  function pickFont(font: TitleFont | undefined): void {
    fontOpen = false;
    set({ font }, font ? `Font: ${font}` : "Video's font");
  }
  function outside(event: PointerEvent): void {
    if (fontOpen && fontMenu && !fontMenu.contains(event.target as Node))
      fontOpen = false;
  }

  const WEIGHTS: Array<{ value: number | undefined; label: string }> = [
    { value: undefined, label: "Style's own" },
    { value: 300, label: "Light" },
    { value: 400, label: "Regular" },
    { value: 500, label: "Medium" },
    { value: 700, label: "Bold" },
    { value: 900, label: "Black" },
  ];

  const SWATCHES = [
    "#ffffff",
    "#0c0c0e",
    "#facc15",
    "#f97316",
    "#ef4444",
    "#22c55e",
    "#a1a1aa",
  ];

  const ALIGNS: Array<{
    value: TitleAlign;
    label: string;
    icon: typeof AlignLeft;
  }> = [
    { value: "left", label: "Align left", icon: AlignLeft },
    { value: "center", label: "Align centre", icon: AlignCenter },
    { value: "right", label: "Align right", icon: AlignRight },
  ];
  $: alignNow =
    title.align ??
    (title.style === "lower-third" || title.style === "point"
      ? "left"
      : "center");

  function liveVar(name: string, value: string, cls: string): void {
    const root = document.getElementById(`fx-title-${title.id}`);
    if (!root) return;
    root.style.setProperty(name, value);
    root.classList.add(cls);
  }

  // ---- position and timing ---------------------------------------------------------------

  const PLACES: Array<{
    value: FootageTitle["position"];
    label: string;
    icon: typeof ArrowUpToLine;
  }> = [
    { value: "top", label: "Top", icon: ArrowUpToLine },
    { value: "center", label: "Middle", icon: FoldVertical },
    { value: "bottom", label: "Bottom", icon: ArrowDownToLine },
  ];
  $: total = Math.max(1, editDuration(edit));

  // ---- style -----------------------------------------------------------------------------

  const STYLE_LABEL: Record<FootageTitleStyle, string> = {
    headline: "Headline",
    kinetic: "Big statement",
    badge: "Price badge",
    "lower-third": "Name / place",
    cta: "Call to action",
    point: "Point",
  };
  const STYLE_SAMPLE: Record<FootageTitleStyle, string> = {
    headline: "Aa",
    kinetic: "WOW",
    badge: "$9",
    "lower-third": "Dara",
    cta: "Order",
    point: "✓ Aa",
  };
  const EFFECT_LABEL: Record<TextEffect, string> = {
    outline: "Outline",
    shadow: "Shadow",
    glow: "Glow",
    box: "Box",
    neon: "Neon",
  };
  const ENTER_LABEL: Record<TextEnter, string> = {
    fade: "Fade",
    pop: "Pop",
    rise: "Rise",
    typewriter: "Typewriter",
    words: "Word by word",
    blur: "Blur in",
    drop: "Drop",
  };

  const fmt = (n: number) => String(Math.round(n * 10) / 10);
</script>

<svelte:window on:pointerdown={outside} />

<div class="fx-tinsp">
  <nav class="fx-tinsp__rail" aria-label="Title settings">
    {#each TABS as item (item.id)}
      <button
        type="button"
        class:fx-on={tab === item.id}
        aria-pressed={tab === item.id}
        aria-label={item.label}
        title={item.label}
        on:click={() => pick(item.id)}
        ><svelte:component this={item.icon} size={16} /></button
      >
    {/each}
  </nav>

  <div class="fx-tinsp__body">
    {#if tab === "text"}
      <section class="fx-tsec" class:fx-tsec--closed={closed.content}>
        <button
          type="button"
          class="fx-tsec__head"
          aria-expanded={!closed.content}
          on:click={() => fold("content")}
          >Content <ChevronDown size={15} /></button
        >
        {#if !closed.content}
          <div class="fx-tsec__body">
            <textarea
              bind:this={box}
              class="fx-tcontent"
              lang="km"
              rows="3"
              value={content}
              aria-label="Title text. The first line is the title, a second line shows under it."
              placeholder="Type your text"
              on:input={(e) => liveText(e.currentTarget.value)}
              on:change={(e) => commitText(e.currentTarget.value)}
              on:keydown={textKeys}
            ></textarea>
            <p class="fx-tnote">
              Enter keeps it · Shift+Enter adds a second, smaller line
            </p>
          </div>
        {/if}
      </section>

      <section class="fx-tsec" class:fx-tsec--closed={closed.type}>
        <button
          type="button"
          class="fx-tsec__head"
          aria-expanded={!closed.type}
          on:click={() => fold("type")}
          >Typography <ChevronDown size={15} /></button
        >
        {#if !closed.type}
          <div class="fx-tsec__body">
            <span class="fx-tlabel">Font</span>
            <div class="fx-tfontpick" bind:this={fontMenu}>
              <button
                type="button"
                class="fx-tfield"
                aria-haspopup="listbox"
                aria-expanded={fontOpen}
                on:click={() => (fontOpen = !fontOpen)}
              >
                <Type size={14} />
                <span
                  class="fx-tfield__value"
                  style:font-family={title.font
                    ? `'${title.font}', 'Kantumruy Pro', sans-serif`
                    : undefined}>{title.font ?? "Video's font"}</span
                >
                <ChevronDown size={14} />
              </button>
              {#if fontOpen}
                <div
                  class="fx-tfontpick__list"
                  role="listbox"
                  aria-label="Font"
                >
                  {#each [undefined, ...TITLE_FONTS] as font (font ?? "default")}
                    <button
                      type="button"
                      role="option"
                      aria-selected={title.font === font}
                      class:fx-on={title.font === font}
                      style:font-family={font
                        ? `'${font}', 'Kantumruy Pro', sans-serif`
                        : undefined}
                      on:click={() => pickFont(font)}
                    >
                      <span>{font ?? "Video's font"}</span>
                      <small>{font ? "Aa ក ខ" : "from Format"}</small>
                      {#if title.font === font}<Check size={13} />{/if}
                    </button>
                  {/each}
                </div>
              {/if}
            </div>

            <FxSlider
              label="Size"
              value={title.size ?? 1}
              min={TEXT_SIZE.min}
              max={TEXT_SIZE.max}
              step={0.05}
              unit="%"
              scale={100}
              reset={1}
              onLive={(v) => liveVar("--fx-tscale", String(v), "fx-title")}
              onCommit={(v) =>
                set(
                  { size: Math.abs(v - 1) < 0.001 ? undefined : v },
                  "Title size",
                )}
            />

            <span class="fx-tlabel">Weight</span>
            <div class="fx-tweights" role="radiogroup" aria-label="Weight">
              {#each WEIGHTS as item (item.label)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={title.weight === item.value}
                  class:fx-on={title.weight === item.value}
                  title={item.label}
                  aria-label={item.label}
                  style:font-weight={item.value ?? 800}
                  style:font-family={title.font
                    ? `'${title.font}', 'Kantumruy Pro', sans-serif`
                    : undefined}
                  on:click={() =>
                    set({ weight: item.value }, `Weight: ${item.label}`)}
                  >{item.value ? "Aa" : "Auto"}</button
                >
              {/each}
            </div>

            <span class="fx-tlabel">Colour</span>
            <div class="fx-tswatches">
              <button
                type="button"
                class="fx-tswatch fx-tswatch--auto"
                class:fx-on={!title.color}
                title="The style's own colour"
                aria-label="The style's own colour"
                on:click={() => set({ color: undefined }, "Title colour")}
              ></button>
              {#each SWATCHES as colour (colour)}
                <button
                  type="button"
                  class="fx-tswatch"
                  class:fx-on={title.color?.toLowerCase() === colour}
                  style:background={colour}
                  title={colour}
                  aria-label={`Colour ${colour}`}
                  on:click={() => set({ color: colour }, "Title colour")}
                ></button>
              {/each}
              <label
                class="fx-tswatch fx-tswatch--pick"
                class:fx-on={Boolean(
                  title.color && !SWATCHES.includes(title.color.toLowerCase()),
                )}
                title="Any colour"
                style:background={title.color &&
                !SWATCHES.includes(title.color.toLowerCase())
                  ? title.color
                  : undefined}
              >
                <input
                  type="color"
                  aria-label="Pick any colour"
                  value={title.color ?? "#ffffff"}
                  on:change={(e) =>
                    set({ color: e.currentTarget.value }, "Title colour")}
                />
              </label>
            </div>

            <div class="fx-trow">
              <div>
                <span class="fx-tlabel">Align</span>
                <div class="fx-tseg" role="radiogroup" aria-label="Align">
                  {#each ALIGNS as item (item.value)}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={alignNow === item.value}
                      class:fx-on={alignNow === item.value}
                      title={item.label}
                      aria-label={item.label}
                      on:click={() => set({ align: item.value }, item.label)}
                      ><svelte:component this={item.icon} size={15} /></button
                    >
                  {/each}
                </div>
              </div>
            </div>

            <FxSlider
              label="Spacing"
              value={title.spacing ?? 0}
              min={TITLE_SPACING.min}
              max={TITLE_SPACING.max}
              step={0.01}
              unit="%"
              scale={100}
              reset={0}
              onLive={(v) => liveVar("--fx-tspacing", `${v}em`, "fx-tspacing")}
              onCommit={(v) =>
                set(
                  { spacing: Math.abs(v) < 0.001 ? undefined : v },
                  "Letter spacing",
                )}
            />
          </div>
        {/if}
      </section>
    {:else if tab === "place"}
      <section class="fx-tsec">
        <button
          type="button"
          class="fx-tsec__head"
          aria-expanded={!closed.place}
          on:click={() => fold("place")}
          >Position <ChevronDown size={15} /></button
        >
        {#if !closed.place}
          <div class="fx-tsec__body">
            <div class="fx-tplaces" role="radiogroup" aria-label="Position">
              {#each PLACES as item (item.value)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={title.position === item.value}
                  class:fx-on={title.position === item.value}
                  on:click={() =>
                    set({ position: item.value }, `Title: ${item.label}`)}
                  ><svelte:component this={item.icon} size={16} /><span
                    >{item.label}</span
                  ></button
                >
              {/each}
            </div>
          </div>
        {/if}
      </section>
      <section class="fx-tsec">
        <button
          type="button"
          class="fx-tsec__head"
          aria-expanded={!closed.time}
          on:click={() => fold("time")}>Timing <ChevronDown size={15} /></button
        >
        {#if !closed.time}
          <div class="fx-tsec__body">
            <FxSlider
              label="Starts at"
              value={title.start}
              min={0}
              max={Math.max(0, total - 0.3)}
              step={0.1}
              unit="s"
              onCommit={(v) =>
                set({ start: Math.round(v * 10) / 10 }, "Title start")}
            />
            <FxSlider
              label="Length"
              value={title.duration}
              min={0.3}
              max={Math.max(0.3, Math.min(30, total - title.start))}
              step={0.1}
              unit="s"
              onCommit={(v) =>
                set({ duration: Math.round(v * 10) / 10 }, "Title length")}
            />
            <p class="fx-tnote">
              On screen {fmt(title.start)}s – {fmt(
                title.start + title.duration,
              )}s. You can also drag it on the timeline.
            </p>
          </div>
        {/if}
      </section>
    {:else}
      <section class="fx-tsec">
        <button
          type="button"
          class="fx-tsec__head"
          aria-expanded={!closed.look}
          on:click={() => fold("look")}>Style <ChevronDown size={15} /></button
        >
        {#if !closed.look}
          <div class="fx-tsec__body">
            <div class="fx-tstyles">
              {#each FOOTAGE_TITLE_STYLES as style (style)}
                <button
                  type="button"
                  class:fx-on={title.style === style}
                  aria-pressed={title.style === style}
                  on:click={() =>
                    set({ style }, `Title style: ${STYLE_LABEL[style]}`)}
                >
                  <span class={`fx-tstyles__art fx-tstyles__art--${style}`}
                    >{STYLE_SAMPLE[style]}</span
                  >
                  <span class="fx-tstyles__name">{STYLE_LABEL[style]}</span>
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </section>
      <section class="fx-tsec">
        <button
          type="button"
          class="fx-tsec__head"
          aria-expanded={!closed.effect}
          on:click={() => fold("effect")}
          >Effect <ChevronDown size={15} /></button
        >
        {#if !closed.effect}
          <div class="fx-tsec__body">
            <div class="fx-tiles fx-tiles--text fx-insp">
              {#each [null, ...TEXT_EFFECTS] as effect (effect ?? "none")}
                <button
                  type="button"
                  class="fx-tile"
                  class:fx-on={(title.effect ?? null) === effect}
                  aria-pressed={(title.effect ?? null) === effect}
                  on:click={() =>
                    set(
                      { effect: effect ?? undefined },
                      effect
                        ? `Text effect: ${EFFECT_LABEL[effect]}`
                        : "No text effect",
                    )}
                >
                  <span class={`fx-tile__text fx-ttile--${effect ?? "none"}`}
                    >Aa</span
                  >
                  <span class="fx-tile__name"
                    >{effect ? EFFECT_LABEL[effect] : "None"}</span
                  >
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </section>
      <section class="fx-tsec">
        <button
          type="button"
          class="fx-tsec__head"
          aria-expanded={!closed.enter}
          on:click={() => fold("enter")}
          >Comes on <ChevronDown size={15} /></button
        >
        {#if !closed.enter}
          <div class="fx-tsec__body">
            <div class="fx-tchips" role="radiogroup" aria-label="Entrance">
              {#each [null, ...TEXT_ENTERS] as enter (enter ?? "style")}
                <button
                  type="button"
                  role="radio"
                  aria-checked={(title.enter ?? null) === enter}
                  class:fx-on={(title.enter ?? null) === enter}
                  on:click={() =>
                    set(
                      { enter: enter ?? undefined },
                      enter
                        ? `Entrance: ${ENTER_LABEL[enter]}`
                        : "Style's own entrance",
                    )}>{enter ? ENTER_LABEL[enter] : "Style's own"}</button
                >
              {/each}
            </div>
          </div>
        {/if}
      </section>
    {/if}
  </div>
</div>
