import { describe, expect, it } from "vitest";
import {
  OVERLAY_LAYERS,
  addCutaway,
  addClip,
  appendClip,
  emptyEdit,
  moveCutaway,
  overlayLayerCount,
  setCutawayLayer,
  type FootageEdit,
} from "./edit";
import { footageFiles } from "./render";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

/** A plays 0–8 s with two overlays on it, B and C. */
function withOverlays(): FootageEdit {
  let edit = emptyEdit("9:16");
  for (const [assetId, name] of [
    [A, "talk.mp4"],
    [B, "broll.mp4"],
    [C, "logo.mp4"],
  ] as const)
    edit = addClip(edit, {
      assetId,
      name,
      duration: 8,
      width: 1080,
      height: 1920,
      hasAudio: true,
    });
  edit = appendClip(edit, A);
  edit = addCutaway(edit, 1, B, 0, 3);
  edit = addCutaway(edit, 2, C, 0, 3);
  return edit;
}

describe("overlay tracks", () => {
  it("starts with one track and grows as overlays move up", () => {
    const edit = withOverlays();
    expect(overlayLayerCount(edit)).toBe(1);
    const [, second] = edit.cutaways!;
    const lifted = setCutawayLayer(edit, second!.id, 2);
    expect(lifted.cutaways![1]!.layer).toBe(2);
    expect(overlayLayerCount(lifted)).toBe(3);
  });

  it("drops the field on the first track and clamps to the last", () => {
    const edit = withOverlays();
    const id = edit.cutaways![0]!.id;
    const up = setCutawayLayer(edit, id, 99);
    expect(up.cutaways![0]!.layer).toBe(OVERLAY_LAYERS - 1);
    const down = setCutawayLayer(up, id, -3);
    expect(down.cutaways![0]).not.toHaveProperty("layer");
    expect(setCutawayLayer(edit, id, 0)).toBe(edit);
  });

  it("keeps its track when moved along the timeline", () => {
    let edit = withOverlays();
    const id = edit.cutaways![0]!.id;
    edit = setCutawayLayer(edit, id, 1);
    const moved = moveCutaway(edit, id, 4);
    const cut = moved.cutaways!.find((item) => item.id === id)!;
    expect(cut.layer).toBe(1);
    expect(cut.from).toBeCloseTo(4);
  });

  it("draws a higher track over the lower ones", () => {
    let edit = withOverlays();
    edit = setCutawayLayer(edit, edit.cutaways![0]!.id, 3);
    const html = footageFiles(edit, "p1").files["composition.html"]!;
    expect(html).toContain(
      '<div class="fx-track" style="z-index:3"><video class="fx-cutaway" id="fx-cut-0"',
    );
    expect(html).toMatch(/<video class="fx-cutaway" id="fx-cut-1"/);
    expect(html).not.toContain("z-index:0");
  });
});

describe("text effects", () => {
  it("draws a title's effect and size", async () => {
    const { addTitle } = await import("./edit");
    let edit = withOverlays();
    edit = addTitle(edit, 0.5);
    const id = edit.titles[0]!.id;
    edit = {
      ...edit,
      titles: edit.titles.map((title) =>
        title.id === id
          ? {
              ...title,
              effect: "neon" as const,
              size: 1.4,
              enter: "typewriter" as const,
            }
          : title,
      ),
    };
    const html = footageFiles(edit, "p1").files["composition.html"]!;
    expect(html).toMatch(
      new RegExp(
        `class="fx-title fx-title--\\S+ fx-tfx--neon fx-at-\\w+" id="fx-title-${id}"[^>]*--fx-tscale:1.4`,
      ),
    );
  });
});
