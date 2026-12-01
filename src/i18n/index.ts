import { derived, get, writable } from "svelte/store";
import { en, type Messages } from "./messages.en";
import { km } from "./messages.km";

export type Lang = "km" | "en";

/** Motify is Khmer first: the app opens in Khmer until someone picks English. */
export const DEFAULT_LANG: Lang = "km";

/**
 * Shared with the website (motify.video) through a cookie on the parent
 * domain, so a language picked on the site is the one the editor opens in.
 */
export const LANG_COOKIE = "motify_lang";
const ONE_YEAR_S = 60 * 60 * 24 * 365;

const MESSAGES: Record<Lang, Messages> = { en, km };

export function isLang(value: unknown): value is Lang {
  return value === "km" || value === "en";
}

/** `?lang=`, then the shared cookie, then localStorage, then Khmer. */
export function readSavedLang(): Lang {
  if (typeof window === "undefined") return DEFAULT_LANG;
  try {
    const fromQuery = new URLSearchParams(window.location.search).get("lang");
    if (isLang(fromQuery)) return fromQuery;
    const fromCookie = document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${LANG_COOKIE}=`))
      ?.split("=")[1];
    if (isLang(fromCookie)) return fromCookie;
    const fromStorage = window.localStorage.getItem(LANG_COOKIE);
    if (isLang(fromStorage)) return fromStorage;
  } catch {
    // Storage blocked: fall through to the default.
  }
  return DEFAULT_LANG;
}

function saveLang(value: Lang): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LANG_COOKIE, value);
  } catch {
    // Private mode: the cookie below is enough.
  }
  const host = window.location.hostname;
  const domain =
    host === "motify.video" || host.endsWith(".motify.video")
      ? "; domain=.motify.video"
      : "";
  document.cookie = `${LANG_COOKIE}=${value}; path=/; max-age=${ONE_YEAR_S}; samesite=lax${domain}`;
}

export const lang = writable<Lang>(readSavedLang());

lang.subscribe((value) => {
  if (typeof document !== "undefined") {
    document.documentElement.lang = value;
  }
});

export function setLang(value: Lang): void {
  lang.set(value);
  saveLang(value);
}

export function toggleLang(): void {
  setLang(get(lang) === "km" ? "en" : "km");
}

/** The current language's copy. In components: `$t.section.key`. */
export const t = derived(lang, (value) => MESSAGES[value]);

/** The current copy, outside components (notices, confirm dialogs). */
export function tr(): Messages {
  return MESSAGES[get(lang)];
}

export type { Messages };
