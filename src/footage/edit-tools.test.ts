import { describe, expect, it } from "vitest";
import {
  addClip,
  appendClip,
  duplicateSegments,
  editDuration,
  emptyEdit,
  insertSegmentsAt,
  placeSegments,
  toggleMarker,
  toggleSegmentsMuted,
  trimSegment,
  trimToPlayhead,
  type FootageEdit,
} from "./edit";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

/** A: 2–6 s plays 0–4; B: 1–4 s plays 4–7. */
function twoClips(): FootageEdit {
  let edit = emptyEdit("9:16");
  edit = addClip(edit, {
    assetId: A,
    name: "talk.mp4",
    duration: 10,
    width: 1080,
    height: 1920,
    hasAudio: true,
  });
  edit = addClip(edit, {
    assetId: B,
    name: "latte.mov",
    duration: 6,
    width: 1920,
    height: 1080,
    hasAudio: true,
  });
  edit = appendClip(edit, A);
  edit = appendClip(edit, B);
  edit = trimSegment(edit, edit.segments[0]!.id, { in: 2, out: 6 });
  return trimSegment(edit, edit.segments[1]!.id, { in: 1, out: 4 });
}

describe("trimToPlayhead", () => {
  it("Q drops what plays before the playhead and closes the gap", () => {
    const edit = trimToPlayhead(twoClips(), 1.5, "start");
    expect(edit.segments[0]).toMatchObject({ in: 3.5, out: 6 });
    expect(editDuration(edit)).toBeCloseTo(5.5);
  });

  it("W drops what plays after the playhead", () => {
    const edit = trimToPlayhead(twoClips(), 5, "end");
    expect(edit.segments[1]).toMatchObject({ in: 1, out: 2 });
    expect(editDuration(edit)).toBeCloseTo(5);
  });

  it("leaves the clip alone when too little would remain", () => {
    const edit = twoClips();
    expect(trimToPlayhead(edit, 0.1, "end")).toBe(edit);
    expect(trimToPlayhead(edit, 3.9, "start")).toBe(edit);
  });

  it("does nothing past the end", () => {
    const edit = twoClips();
    expect(trimToPlayhead(edit, 9, "start")).toBe(edit);
  });
});

describe("duplicateSegments", () => {
  it("puts a copy with its own id right after the original", () => {
    const edit = twoClips();
    const first = edit.segments[0]!;
    const next = duplicateSegments(edit, [first.id]);
    expect(next.segments).toHaveLength(3);
    expect(next.segments[1]).toMatchObject({
      assetId: A,
      in: 2,
      out: 6,
      transition: "cut",
    });
    expect(next.segments[1]!.id).not.toBe(first.id);
    expect(editDuration(next)).toBeCloseTo(11);
  });

  it("returns the same edit when nothing named is a segment", () => {
    const edit = twoClips();
    expect(duplicateSegments(edit, ["nope"])).toBe(edit);
  });
});

describe("insertSegmentsAt", () => {
  it("splits the clip under the playhead and pastes between the halves", () => {
    const edit = twoClips();
    const copied = [edit.segments[1]!];
    const next = insertSegmentsAt(edit, copied, 2);
    const placed = placeSegments(next);
    expect(placed.map((item) => item.segment.assetId)).toEqual([A, B, A, B]);
    expect(placed[1]!.start).toBeCloseTo(2);
    expect(new Set(next.segments.map((s) => s.id)).size).toBe(4);
  });

  it("pastes at the cut when the playhead sits on one", () => {
    const edit = twoClips();
    const next = insertSegmentsAt(edit, [edit.segments[0]!], 4);
    expect(next.segments.map((s) => s.assetId)).toEqual([A, A, B]);
  });

  it("pastes at the end past the last clip", () => {
    const edit = twoClips();
    const next = insertSegmentsAt(edit, [edit.segments[0]!], 7);
    expect(next.segments.map((s) => s.assetId)).toEqual([A, B, A]);
  });

  it("skips segments whose clip has left the edit", () => {
    const edit = twoClips();
    const stray = { ...edit.segments[0]!, assetId: "gone" };
    expect(insertSegmentsAt(edit, [stray], 2)).toBe(edit);
  });
});

describe("toggleSegmentsMuted", () => {
  it("mutes, then brings the sound back", () => {
    const edit = twoClips();
    const id = edit.segments[0]!.id;
    const muted = toggleSegmentsMuted(edit, [id]);
    expect(muted.segments[0]!.volume).toBe(0);
    expect(toggleSegmentsMuted(muted, [id]).segments[0]!.volume).toBe(1);
  });

  it("mutes all when only some are muted", () => {
    const edit = twoClips();
    const [a, b] = edit.segments.map((s) => s.id) as [string, string];
    const some = toggleSegmentsMuted(edit, [a]);
    const all = toggleSegmentsMuted(some, [a, b]);
    expect(all.segments.map((s) => s.volume)).toEqual([0, 0]);
  });
});

describe("toggleMarker", () => {
  it("drops markers in order and takes off the one under the playhead", () => {
    let markers = toggleMarker([], 3);
    markers = toggleMarker(markers, 1);
    expect(markers).toEqual([1, 3]);
    expect(toggleMarker(markers, 3.05)).toEqual([1]);
  });
});
