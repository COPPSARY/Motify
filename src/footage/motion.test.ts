import { describe, expect, it } from "vitest";
import {
  addClip,
  adjustFilter,
  appendClip,
  applyMotionPreset,
  clearMotionGroup,
  cleanAdjust,
  cleanFill,
  emptyEdit,
  hasMotion,
  keyTimes,
  maskClipPath,
  motionAt,
  resetMotion,
  setKeyEase,
  setMotion,
  splitAt,
  toggleKeyframe,
  trimSegment,
  updateSegment,
  type FootageEdit,
} from "./edit";
import { footageFiles } from "./render";

const A = "11111111-1111-4111-8111-111111111111";

/** One clip, source 2–6 s, playing 0–4 s. */
function oneClip(): FootageEdit {
  let edit = emptyEdit("9:16");
  edit = addClip(edit, {
    assetId: A,
    name: "talk.mp4",
    duration: 10,
    width: 1080,
    height: 1920,
    hasAudio: true,
  });
  edit = appendClip(edit, A);
  return trimSegment(edit, edit.segments[0]!.id, { in: 2, out: 6 });
}

const id = (edit: FootageEdit) => edit.segments[0]!.id;
const seg = (edit: FootageEdit) => edit.segments[0]!;

describe("transform and keyframes", () => {
  it("sets a resting value on a property that is not animated", () => {
    const start = oneClip();
    const e = setMotion(start, id(start), "scale", 1.5, 3);
    expect(seg(e).transform).toEqual({ scale: 1.5 });
    expect(seg(e).keyframes).toBeUndefined();
    expect(setMotion(start, "nope", "scale", 2, 3)).toBe(start);
  });

  it("keeps values inside their range", () => {
    const e = oneClip();
    const next = setMotion(e, id(e), "opacity", 4, 3);
    expect(seg(next).transform?.opacity).toBe(1);
  });

  it("adds keyframes and interpolates between them with their curve", () => {
    let e = oneClip();
    e = toggleKeyframe(e, id(e), "x", 2);
    e = setMotion(e, id(e), "x", 0, 2);
    e = toggleKeyframe(e, id(e), "x", 4);
    e = setMotion(e, id(e), "x", 20, 4);
    e = setKeyEase(e, id(e), "x", 2, "linear");
    expect(motionAt(seg(e), "x", 3)).toBeCloseTo(10);
    expect(motionAt(seg(e), "x", 1)).toBe(0);
    expect(motionAt(seg(e), "x", 5)).toBe(20);
    e = setKeyEase(e, id(e), "x", 2, "hold");
    expect(motionAt(seg(e), "x", 3.9)).toBe(0);
  });

  it("a keyframe toggled off at the last one leaves its value as the rest", () => {
    let e = oneClip();
    e = setMotion(e, id(e), "rotation", 12, 3);
    e = toggleKeyframe(e, id(e), "rotation", 3);
    expect(seg(e).keyframes?.rotation).toHaveLength(1);
    e = toggleKeyframe(e, id(e), "rotation", 3);
    expect(seg(e).keyframes).toBeUndefined();
    expect(seg(e).transform?.rotation).toBe(12);
  });

  it("keyframes stay on the same picture through a split", () => {
    let e = oneClip();
    e = applyMotionPreset(e, id(e), "ken-burns");
    const before = motionAt(seg(e), "scale", 5);
    const split = splitAt(e, 2.5);
    const second = split.segments[1]!;
    expect(motionAt(second, "scale", 5)).toBeCloseTo(before);
    expect(keyTimes(second)).toEqual(keyTimes(seg(e)));
  });

  it("resets one property or all of them", () => {
    let e = oneClip();
    e = setMotion(e, id(e), "x", 10, 3);
    e = setMotion(e, id(e), "y", 5, 3);
    expect(seg(resetMotion(e, id(e), "x")).transform).toEqual({ y: 5 });
    expect(seg(resetMotion(e, id(e))).transform).toBeUndefined();
  });
});

describe("animation presets", () => {
  it("a fade in and a fade out go together", () => {
    let e = oneClip();
    e = applyMotionPreset(e, id(e), "fade-in");
    e = applyMotionPreset(e, id(e), "fade-out");
    const keys = seg(e).keyframes?.opacity ?? [];
    expect(keys.map((key) => key.t)).toEqual([2, 2.5, 5.5, 6]);
    expect(motionAt(seg(e), "opacity", 2)).toBe(0);
    expect(motionAt(seg(e), "opacity", 4)).toBe(1);
    expect(motionAt(seg(e), "opacity", 6)).toBe(0);
  });

  it("clearing the in keeps the out", () => {
    let e = oneClip();
    e = applyMotionPreset(e, id(e), "fade-in");
    e = applyMotionPreset(e, id(e), "fade-out");
    e = clearMotionGroup(e, id(e), "in");
    expect(seg(e).keyframes?.opacity?.map((key) => key.t)).toEqual([5.5, 6]);
  });

  it("an unknown preset changes nothing", () => {
    const e = oneClip();
    expect(applyMotionPreset(e, id(e), "nope")).toBe(e);
  });
});

describe("look", () => {
  it("drops neutral adjustments and clamps the rest", () => {
    expect(cleanAdjust({ brightness: 1, contrast: 9 })).toEqual({
      contrast: 2,
    });
    expect(cleanAdjust({ saturation: 1 })).toBeUndefined();
  });

  it("writes a CSS filter, with blur in film units", () => {
    expect(adjustFilter({ saturation: 0 })).toBe("saturate(0)");
    expect(adjustFilter({ blur: 4 })).toBe(
      "blur(calc(4px * var(--fx-unit, 1)))",
    );
    expect(adjustFilter(undefined)).toBe("");
  });

  it("cuts masks to shapes", () => {
    expect(maskClipPath({ shape: "ellipse", size: 0.8 })).toBe(
      "ellipse(40% 40% at 50% 50%)",
    );
    expect(maskClipPath({ shape: "rect", size: 1, round: 0.1 })).toBe(
      "inset(0% 0% 0% 0% round 10%)",
    );
    expect(maskClipPath({ shape: "star", size: 1 })).toMatch(/^polygon\(/);
  });

  it("takes only colours or blur as a fill", () => {
    expect(cleanFill("blur")).toBe("blur");
    expect(cleanFill("#FFAA00")).toBe("#ffaa00");
    expect(cleanFill("red;x")).toBeUndefined();
  });
});

describe("rendering motion", () => {
  it("leaves a plain clip as it was", () => {
    const html = footageFiles(oneClip()).files["composition.html"];
    expect(html).toContain('<div class="fx-xf" id="fx-xf-');
    expect(html).not.toContain("fx-fillvid");
    expect(html).not.toMatch(/fx-xf[^>]*style=/);
    expect(hasMotion(seg(oneClip()))).toBe(false);
  });

  it("wraps a moved, coloured, masked clip, over a blurred copy", () => {
    let e = oneClip();
    e = setMotion(e, id(e), "scale", 0.8, 3);
    e = updateSegment(e, id(e), {
      adjust: { saturation: 0 },
      mask: { shape: "ellipse", size: 0.9 },
      fill: "blur",
    });
    const html = footageFiles(e).files["composition.html"];
    expect(html).toContain(`id="fx-xf-${id(e)}"`);
    expect(html).toContain("filter:saturate(0)");
    expect(html).toContain("clip-path:ellipse(45% 45% at 50% 50%)");
    expect(html).toContain('class="fx-fillvid"');
  });

  it("paints a colour fill behind the picture", () => {
    let e = oneClip();
    e = updateSegment(e, id(e), { fill: "#222222" });
    expect(footageFiles(e).files["composition.html"]).toContain(
      'style="background:#222222"',
    );
  });
});
