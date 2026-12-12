import { describe, expect, it } from "vitest";
import { applyEdits, badgesFor, matchFromSlot, runPipeline, withDayRange, type PipelineDeps } from "@/lib/wrapped/flow";
import type { CapturedMedia, SetMatch, SetSlot, WrappedStats } from "@/lib/types";

const slot = (id: string, start: string, end: string, artist = id): SetSlot => ({
  id,
  artist,
  stageId: "main",
  day: 2,
  start,
  end,
  confidence: "high",
});
const media = (id: string, at: string | null, kind: "photo" | "video" = "photo"): CapturedMedia => ({
  id,
  file: new File([""], `${id}.jpg`),
  kind,
  capturedAt: at ? new Date(at) : null,
  timeSource: at ? "exif" : "none",
});

describe("matchFromSlot", () => {
  it("un set ales din lineup durează cât slotul și n-are poze", () => {
    const m = matchFromSlot(slot("A", "2026-07-09T22:00:00+03:00", "2026-07-09T23:30:00+03:00"));
    expect(m.minutes).toBe(90);
    expect(m.mediaIds).toEqual([]);
    expect(m.slotId).toBe("A");
  });
});

describe("applyEdits", () => {
  const a: SetMatch = matchFromSlot(slot("A", "2026-07-09T22:00:00+03:00", "2026-07-09T23:00:00+03:00"));
  const b: SetMatch = matchFromSlot(slot("B", "2026-07-09T20:00:00+03:00", "2026-07-09T21:00:00+03:00"));
  it("scoate seturile debifate, adaugă cele din lineup, fără dubluri, în ordine cronologică", () => {
    const out = applyEdits([a, b], new Set(["A"]), [slot("C", "2026-07-09T18:00:00+03:00", "2026-07-09T19:00:00+03:00"), slot("B", "2026-07-09T20:00:00+03:00", "2026-07-09T21:00:00+03:00")]);
    expect(out.map((m) => m.slotId)).toEqual(["C", "B"]);
  });
});

describe("badgesFor", () => {
  const badge = { id: "carti", title: "Ai rezistat până la Carti", start: "2026-07-11T04:45:00+03:00", end: "2026-07-11T05:35:00+03:00" };
  it("o poză la 05:00 pe 11 iulie → badge", () =>
    expect(badgesFor([media("x", "2026-07-11T05:00:00+03:00")], [badge])).toEqual(["Ai rezistat până la Carti"]));
  it("o poză la 05:40 → fără badge", () => expect(badgesFor([media("x", "2026-07-11T05:40:00+03:00")], [badge])).toEqual([]));
});

describe("runPipeline", () => {
  const files = [new File([""], "a.jpg"), new File([""], "b.jpg"), new File([""], "c.mov"), new File([""], "d.jpg")];
  const times: Record<string, string | null> = {
    "a.jpg": "2026-07-09T22:10:00+03:00",
    "b.jpg": "2026-08-01T12:00:00+03:00",
    "c.mov": "2026-07-09T22:20:00+03:00",
    "d.jpg": null,
  };
  const calls: string[] = [];
  const deps: PipelineDeps = {
    readCapturedAt: async (f) => media(f.name, times[f.name], f.name.endsWith(".mov") ? "video" : "photo"),
    inWindow: (d) => d.getUTCMonth() === 6,
    matchMedia: (m) => {
      calls.push(`match:${m.map((x) => x.id).join(",")}`);
      return [];
    },
    buildWrappedStats: (m, _matches, peaks) => ({ photoCount: m.length, topMosh: peaks[0] ?? null }) as unknown as WrappedStats,
    computeSignals: async (m) => ({ mediaId: m.id, faces: 1, largestFaceRatio: 0.2, brightness: 0.5, sharpness: 10 }),
    analyzeVideoMosh: async (m) => ({ score: 77, peakG: 0, at: m.capturedAt!, song: null, source: "video", mediaId: m.id }),
  };

  it("citește tot, potrivește doar ce e în fereastră, semnale doar pe poze, mosh doar pe clipuri", async () => {
    const progress: string[] = [];
    const r = await runPipeline(files, deps, [], (p) => progress.push(p.phase));
    expect(r.media).toHaveLength(4);
    expect(calls.at(-1)).toBe("match:a.jpg,c.mov");
    expect(r.signals.map((s) => s.mediaId)).toEqual(["a.jpg"]);
    expect(r.videoPeaks.map((p) => p.score)).toEqual([77]);
    expect(r.stats.topMosh?.score).toBe(77);
    expect(new Set(progress)).toEqual(new Set(["times", "signals", "videos", "done"]));
  });

  it("dacă un fișier nu se poate citi, merge mai departe", async () => {
    const bad = { ...deps, readCapturedAt: async (f: File) => (f.name === "b.jpg" ? Promise.reject(new Error("x")) : deps.readCapturedAt(f)) };
    const r = await runPipeline(files, bad, [], () => {});
    expect(r.media).toHaveLength(3);
  });
});

describe("withDayRange", () => {
  // Ziua 2 = 9 iul 12:00 → 10 iul 12:00 (+03:00); Ziua 3 începe pe 10 iul 12:00.
  const base = { longestDay: { day: 2, hours: 5.1 } } as unknown as WrappedStats;
  const ms = [
    media("a", "2026-07-09T20:40:00+03:00"),
    media("b", "2026-07-10T01:45:00+03:00"),
    media("c", "2026-07-11T05:00:00+03:00"), // Ziua 3, mai târzie: NU intră în bara Zilei 2
  ];

  it("ia prima și ultima poză doar din cea mai lungă zi", () => {
    const s = withDayRange(base, ms);
    expect(s.longestDay?.firstAt?.toISOString()).toBe(new Date("2026-07-09T20:40:00+03:00").toISOString());
    expect(s.longestDay?.lastAt?.toISOString()).toBe(new Date("2026-07-10T01:45:00+03:00").toISOString());
  });

  it("fără longestDay sau fără poze în ziua aia, lasă statisticile cum sunt", () => {
    const none = { longestDay: null } as unknown as WrappedStats;
    expect(withDayRange(none, ms)).toBe(none);
    expect(withDayRange(base, [ms[2]]).longestDay?.firstAt).toBeUndefined();
  });
});
