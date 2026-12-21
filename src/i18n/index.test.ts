import { afterEach, describe, expect, it } from "vitest";
import { en } from "./messages.en";
import { km } from "./messages.km";
import { LANG_COOKIE, readSavedLang } from "./index";

/** Every key path in a copy object, so a section missing in one language shows up. */
function keyPaths(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keyPaths(child, prefix ? `${prefix}.${key}` : key),
  );
}

afterEach(() => {
  localStorage.removeItem(LANG_COOKIE);
  document.cookie = `${LANG_COOKIE}=; path=/; max-age=0`;
  window.history.replaceState({}, "", "/");
});

describe("app language", () => {
  it("opens in English when nothing was chosen", () => {
    localStorage.removeItem(LANG_COOKIE);
    expect(readSavedLang()).toBe("en");
  });

  it("follows Khmer picked on the website, shared through the cookie", () => {
    localStorage.removeItem(LANG_COOKIE);
    document.cookie = `${LANG_COOKIE}=km; path=/`;
    expect(readSavedLang()).toBe("km");
  });

  it("follows the language picked on the website, shared through the cookie", () => {
    localStorage.removeItem(LANG_COOKIE);
    document.cookie = `${LANG_COOKIE}=en; path=/`;
    expect(readSavedLang()).toBe("en");
  });

  it("lets ?lang= override what was saved", () => {
    localStorage.setItem(LANG_COOKIE, "en");
    window.history.replaceState({}, "", "/?lang=km");
    expect(readSavedLang()).toBe("km");
  });

  it("has the same keys in Khmer and English", () => {
    // Choice maps are open records filled per language; compare everything else.
    const ignore = (path: string) => !path.startsWith("welcome.choices");
    expect(keyPaths(km).filter(ignore).sort()).toEqual(
      keyPaths(en).filter(ignore).sort(),
    );
  });
});
