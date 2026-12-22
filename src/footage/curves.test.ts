import { describe, expect, it } from "vitest";
import {
  EASE_CURVE,
  addClip,
  appendClip,
  bezierAt,
  cleanCurve,
  emptyEdit,
  keyCurveOf,
  keyTimes,
  keysOf,
  motionAt,
  moveKeyframes,
  setKeyCurve,
  setKeyEase,
  toggleKeyframe,
  type FootageEdit,
} from "./edit";

const A = "11111111-1111-4111-8111-111111111111";

/** One clip, source 0–4 s, scale keyed 1 → 2 over 1–3 s. */
function keyed(): { edit: FootageEdit; id: string } {
  let edit = emptyEdit("16:9");
  edit = addClip(edit, {
    assetId: A,
    name: "a.mp4",
    duration: 4,
    width: 1920,
    height: 1080,
    hasAudio: true,
  });
  edit = appendClip(edit, A);
  const id = edit.segments[0]!.id;
  edit = {
    ...edit,
    segments: edit.segments.map((s) => ({ ...s, in: 0, out: 4 })),
  };
  edit = toggleKeyframe(edit, id, "scale", 1);
  edit = toggleKeyframe(edit, id, "scale", 3);
  edit = {
    ...edit,
    segments: edit.segments.map((s) => ({
      ...s,
      keyframes: {
        scale: [
          { t: 1, v: 1 },
          { t: 3, v: 2 },
        ],
      },
    })),
  };
  return { edit, id };
}

describe("drawn keyframe curves", () => {
  it("solves cubic-bezier like a browser", () => {
    expect(bezierAt([0, 0, 1, 1], 0.3)).toBeCloseTo(0.3, 4);
    expect(bezierAt([0.42, 0, 0.58, 1], 0.5)).toBeCloseTo(0.5, 4);
    // CSS "ease-out" at a quarter of the way is well past a quarter.
    expect(bezierAt([0, 0, 0.58, 1], 0.25)).toBeGreaterThan(0.35);
    // An overshoot curve goes past the end before it settles.
    const over = [0.34, 1.56, 0.64, 1] as const;
    const peak = Math.max(
      ...Array.from({ length: 50 }, (_, i) => bezierAt([...over], i / 50)),
    );
    expect(peak).toBeGreaterThan(1.05);
    expect(bezierAt([...over], 1)).toBe(1);
  });

  it("cleans curves: clamps x, limits y, rejects junk", () => {
    expect(cleanCurve([1.5, 3, -1, -4])).toEqual([1, 2, 0, -1]);
    expect(cleanCurve([0.1, 0.2, 0.3])).toBeUndefined();
    expect(cleanCurve([0, NaN, 1, 1])).toBeUndefined();
    expect(cleanCurve("ease")).toBeUndefined();
  });

  it("a drawn curve replaces the named ease and drives the value", () => {
    const { edit, id } = keyed();
    const linear = setKeyEase(edit, id, "scale", 1, "linear");
    const seg = (e: FootageEdit) => e.segments.find((s) => s.id === id)!;
    expect(motionAt(seg(linear), "scale", 2)).toBeCloseTo(1.5, 3);

    const drawn = setKeyCurve(linear, id, "scale", 1, [0, 0.9, 0.1, 1]);
    const first = keysOf(seg(drawn), "scale")[0]!;
    expect(first.curve).toEqual([0, 0.9, 0.1, 1]);
    expect(first.ease).toBeUndefined();
    expect(motionAt(seg(drawn), "scale", 2)).toBeGreaterThan(1.9);

    // Picking a named ease again drops the drawn curve.
    const back = setKeyEase(drawn, id, "scale", 1, "in");
    const again = keysOf(seg(back), "scale")[0]!;
    expect(again.curve).toBeUndefined();
    expect(again.ease).toBe("in");
  });

  it("draws named eases and hold for the graph", () => {
    expect(keyCurveOf({})).toEqual(EASE_CURVE.ease);
    expect(keyCurveOf({ ease: "linear" })).toEqual([0, 0, 1, 1]);
    expect(keyCurveOf({ ease: "hold" })).toBeNull();
    expect(keyCurveOf({ ease: "hold", curve: [0, 0, 1, 1] })).toEqual([
      0, 0, 1, 1,
    ]);
  });

  it("puts a drawn curve into the film's markup", async () => {
    const { footageFiles } = await import("./render");
    const { edit, id } = keyed();
    const drawn = setKeyCurve(edit, id, "scale", 1, [0.34, 1.56, 0.64, 1]);
    const files = footageFiles(drawn);
    expect(JSON.stringify(files)).toContain("[0.34,1.56,0.64,1]");
  });
});

describe("moving keyframes", () => {
  it("moves every property's keyframe at that time", () => {
    const { edit, id } = keyed();
    const next = moveKeyframes(edit, id, 1, 1.5);
    expect(keyTimes(next.segments[0]!)).toEqual([1.5, 3]);
  });

  it("stops short of the neighbouring keyframe and the clip's ends", () => {
    const { edit, id } = keyed();
    const past = moveKeyframes(edit, id, 1, 3.5);
    const [moved, kept] = keyTimes(past.segments[0]!);
    expect(moved).toBeLessThan(3);
    expect(kept).toBe(3);
    const early = moveKeyframes(edit, id, 1, -2);
    expect(keyTimes(early.segments[0]!)[0]).toBe(0);
    const late = moveKeyframes(edit, id, 3, 9);
    expect(keyTimes(late.segments[0]!)[1]).toBe(4);
  });

  it("returns the same edit when nothing moves", () => {
    const { edit, id } = keyed();
    expect(moveKeyframes(edit, id, 1, 1)).toBe(edit);
    expect(moveKeyframes(edit, "nope", 1, 2)).toBe(edit);
  });
});
