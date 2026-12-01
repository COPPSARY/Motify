<script lang="ts">
  import { lang, setLang, t } from "./index";
</script>

<div class="lang-switch" role="group" aria-label={$t.lang.label}>
  <button
    type="button"
    lang="km"
    class:is-active={$lang === "km"}
    aria-pressed={$lang === "km"}
    on:click={() => setLang("km")}>ខ្មែរ</button
  >
  <button
    type="button"
    lang="en"
    class:is-active={$lang === "en"}
    aria-pressed={$lang === "en"}
    on:click={() => setLang("en")}>EN</button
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

  button:focus-visible {
    outline: 2px solid #2758e6;
    outline-offset: 1px;
  }
</style>
