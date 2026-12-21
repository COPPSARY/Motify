import { describe, expect, it } from "vitest";

import { directGenerationServed } from "./require-session";

describe("directGenerationServed", () => {
  it("serves the self-hosted editor, which has no Motify API", () => {
    expect(directGenerationServed({})).toBe(true);
  });

  it("refuses on a deployment that generates through the Motify API", () => {
    expect(
      directGenerationServed({ MOTIFY_API_URL: "https://api.motify.video" }),
    ).toBe(false);
    expect(
      directGenerationServed({
        VITE_MOTIFY_API_URL: "https://api.motify.video/",
      }),
    ).toBe(false);
  });

  it("can be turned on by the operator", () => {
    expect(
      directGenerationServed({
        MOTIFY_API_URL: "https://api.motify.video",
        DIRECT_AI_GENERATION: "on",
      }),
    ).toBe(true);
  });
});
