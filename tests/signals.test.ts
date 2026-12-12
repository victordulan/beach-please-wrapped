import { describe, expect, it } from "vitest";
import { pickCollage, summarizeSignals } from "@/lib/media/signalsPure";
import type { CapturedMedia, PhotoSignals, SetMatch } from "@/lib/types";

const sig = (id: string, over: Partial<PhotoSignals> = {}): PhotoSignals => ({
  mediaId: id,
  faces: 0,
  largestFaceRatio: null,
  brightness: 0.5,
  sharpness: 100,
  ...over,
});

describe("summarizeSignals", () => {
  it("10 poze: 3 cu 4 fețe, 2 selfie (1 față, 0.2) → gașcă 0.3, selfie 0.2", () => {
    const s = [
      ...[0, 1, 2].map((i) => sig(`g${i}`, { faces: 4, largestFaceRatio: 0.05 })),
      ...[0, 1].map((i) => sig(`s${i}`, { faces: 1, largestFaceRatio: 0.2 })),
      ...[0, 1, 2, 3, 4].map((i) => sig(`n${i}`)),
    ];
    const r = summarizeSignals(s);
    expect(r.groupShare).toBeCloseTo(0.3);
    expect(r.selfieShare).toBeCloseTo(0.2);
    expect(r.facesAvailable).toBe(true);
  });
  it("o față mică (0.1) nu e selfie", () => {
    expect(summarizeSignals([sig("a", { faces: 1, largestFaceRatio: 0.1 })]).selfieShare).toBe(0);
  });
  it("toate cu faces null → facesAvailable false", () => {
    const r = summarizeSignals([sig("a", { faces: null }), sig("b", { faces: null })]);
    expect(r.facesAvailable).toBe(false);
  });
  it("listă goală → zero, fără excepții", () => {
    expect(summarizeSignals([])).toEqual({ selfieShare: 0, groupShare: 0, facesAvailable: false });
  });
});

describe("pickCollage", () => {
  const media = (id: string): CapturedMedia => ({
    id,
    file: {} as File,
    kind: "photo",
    capturedAt: new Date("2026-07-09T22:10:00+03:00"),
    timeSource: "exif",
  });
  const match = (slotId: string, ids: string[]): SetMatch => ({
    slotId,
    artist: slotId,
    stageId: "main",
    day: 2,
    mediaIds: ids,
    firstAt: new Date("2026-07-09T22:00:00+03:00"),
    lastAt: new Date("2026-07-09T22:30:00+03:00"),
    minutes: 30,
  });

  it("3 poze în același set → doar cea mai clară", () => {
    const m = ["a", "b", "c"].map(media);
    const s = [sig("a", { sharpness: 10 }), sig("b", { sharpness: 90 }), sig("c", { sharpness: 50 })];
    expect(pickCollage(m, s, [match("A", ["a", "b", "c"])])).toEqual(["b"]);
  });
  it("o poză cu brightness 0.05 nu e aleasă niciodată", () => {
    const m = ["a", "b"].map(media);
    const s = [sig("a", { sharpness: 999, brightness: 0.05 }), sig("b", { sharpness: 1 })];
    expect(pickCollage(m, s, [match("A", ["a", "b"])])).toEqual(["b"]);
  });
  it("o poză pe set, maxim n, prima e cea mai clară", () => {
    const ids = ["a", "b", "c", "d"];
    const m = ids.map(media);
    const s = [sig("a", { sharpness: 5 }), sig("b", { sharpness: 40 }), sig("c", { sharpness: 30 }), sig("d", { sharpness: 20 })];
    const r = pickCollage(m, s, ids.map((id) => match(`S${id}`, [id])), 3);
    expect(r).toHaveLength(3);
    expect(r[0]).toBe("b");
  });
});
