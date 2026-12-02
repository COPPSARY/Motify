/**
 * The app opens in Khmer, but most tests assert English copy. Tests run in
 * English unless they switch the language themselves with `setLang("km")`.
 * Suites that run without a DOM (`@vitest-environment node`) skip this.
 */
if (typeof window !== "undefined") {
  window.localStorage.setItem("motify_lang", "en");
}
