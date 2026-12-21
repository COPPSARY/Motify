import { get } from "svelte/store";
import { describe, expect, it } from "vitest";

import {
  cannotAfford,
  dismissOutOfCredits,
  outOfCreditsPrompt,
  outOfCreditsReason,
  promptOutOfCredits,
} from "./credits";

describe("cannotAfford", () => {
  const estimate = { min: 0.5 };

  it("is short below the server's minimum", () => {
    expect(cannotAfford(0, estimate)).toBe(true);
    expect(cannotAfford(0.4, estimate)).toBe(true);
  });

  it("lets the server charge what is left between the minimum and the price", () => {
    expect(cannotAfford(3, estimate)).toBe(false);
  });

  it("never blocks on an unknown balance or a deployment that is not charging", () => {
    expect(cannotAfford(null, estimate)).toBe(false);
    expect(cannotAfford(0, null)).toBe(false);
  });
});

describe("promptOutOfCredits", () => {
  it("remembers what the credits were for", () => {
    promptOutOfCredits("cut");
    expect(get(outOfCreditsPrompt)).toBe(true);
    expect(get(outOfCreditsReason)).toBe("cut");
    dismissOutOfCredits();
    promptOutOfCredits();
    expect(get(outOfCreditsReason)).toBe("generate");
    dismissOutOfCredits();
  });
});
