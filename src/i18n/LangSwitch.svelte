<script lang="ts">
  import { lang, setLang, t } from "./index";
</script>

<div class="lang-switch" role="group" aria-label={$t.lang.label}>
  <button
    type="button"
    lang="km"
    class:is-active={$lang === "km"}
    aria-pressed={$lang === "km"}
    on:click={() => setLang("km")}
    ><img
      class="flag"
      src="/flags/kh.png"
      alt=""
      width="18"
      height="12"
    />ខ្មែរ</button
  >
  <button
    type="button"
    lang="en"
    class:is-active={$lang === "en"}
    aria-pressed={$lang === "en"}
    on:click={() => setLang("en")}
    ><img
      class="flag"
      src="/flags/gb.svg"
      alt=""
      width="18"
      height="12"
    />EN</button
  >
</div>

<style>
  .lang-switch {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.03);
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 2.3rem;
    min-height: 1.7rem;
    padding: 0 0.55rem;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: rgba(242, 243, 245, 0.6);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
  }

  button[lang="km"] {
    font-family: "Kantumruy Pro Variable", inherit;
  }

  button:hover {
    color: #f2f3f5;
  }

  button.is-active {
    background: rgba(255, 255, 255, 0.12);
    color: #f2f3f5;
  }

  .flag {
    flex: none;
    width: 18px;
    height: 12px;
    border-radius: 2px;
    object-fit: cover;
    outline: 1px solid rgba(255, 255, 255, 0.14);
    outline-offset: -1px;
    opacity: 0.7;
    transition: opacity 150ms ease;
  }

  button:hover .flag,
  button.is-active .flag {
    opacity: 1;
  }

  button:focus-visible {
    outline: 2px solid #2758e6;
    outline-offset: 1px;
  }
</style>
