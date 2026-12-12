import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachMoshSong, bestMoshPeak, loadMoshPeaks, MOSH_PEAKS_KEY, saveMoshPeak } from "@/lib/mosh/sessions";

// localStorage de test (mediul Vitest e node)
function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  } as Storage;
}

const AT = "2026-07-10T21:30:00.000Z";
const good = { score: 80, peakG: 2.4, at: AT, song: { artist: "A", title: "T", estimated: false }, source: "live" };
const put = (raw: unknown) => localStorage.setItem(MOSH_PEAKS_KEY, JSON.stringify(raw));

beforeEach(() => {
  (globalThis as { localStorage?: Storage }).localStorage = fakeStorage();
});
afterEach(() => {
  delete (globalThis as { localStorage?: Storage }).localStorage;
});

describe("loadMoshPeaks: validează fiecare câmp (QA: peakG „x” bloca /wrapped)", () => {
  it("un vârf corect trece, cu `at` ca Date", () => {
    put([good]);
    const [p] = loadMoshPeaks();
    expect(p.score).toBe(80);
    expect(p.peakG).toBe(2.4);
    expect(p.at).toBeInstanceOf(Date);
    expect(p.at.toISOString()).toBe(AT);
    expect(p.song).toEqual({ artist: "A", title: "T", estimated: false });
    expect(p.source).toBe("live");
  });

  it("aruncă vârfurile cu score/peakG care nu sunt numere finite", () => {
    put([
      { ...good, peakG: "x" },
      { ...good, peakG: null },
      { ...good, score: "80" },
      { ...good, score: null },
      { ...good, peakG: Infinity },
      good,
    ]);
    const all = loadMoshPeaks();
    expect(all).toHaveLength(1);
    expect(all[0].peakG).toBe(2.4);
  });

  it("score e limitat la 0–100; peakG negativ e aruncat", () => {
    put([
      { ...good, score: 140 },
      { ...good, score: -3 },
      { ...good, peakG: -1 },
    ]);
    expect(loadMoshPeaks().map((p) => p.score)).toEqual([100, 0]);
  });

  it("aruncă `at` invalid sau lipsă", () => {
    put([{ ...good, at: "nu e dată" }, { ...good, at: undefined }, { ...good, at: 42 }, good]);
    expect(loadMoshPeaks()).toHaveLength(1);
  });

  it("song: null, sau {artist, title} string; altceva → vârful e aruncat", () => {
    put([
      { ...good, song: null },
      { ...good, song: undefined }, // cheia lipsește în JSON → null
      { ...good, song: { artist: 1, title: "T" } },
      { ...good, song: { artist: "A" } },
      { ...good, song: "T" },
      { ...good, song: { artist: "A", title: "T" } }, // fără `estimated` (format vechi): estimated = false
    ]);
    const all = loadMoshPeaks();
    expect(all.map((p) => p.song)).toEqual([null, null, { artist: "A", title: "T", estimated: false }]);
  });

  it("source: doar „live” sau „video”", () => {
    put([{ ...good, source: "manual" }, { ...good, source: undefined }, { ...good, source: "video", mediaId: "m1" }]);
    const all = loadMoshPeaks();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ source: "video", mediaId: "m1" });
  });

  it("mediaId care nu e string dispare, vârful rămâne", () => {
    put([{ ...good, mediaId: 7 }]);
    const [p] = loadMoshPeaks();
    expect(p).toBeDefined();
    expect("mediaId" in p).toBe(false);
  });

  it("intrări care nu sunt obiecte, JSON stricat sau ne-listă → fără crash", () => {
    put([null, 3, "x", [], good]);
    expect(loadMoshPeaks()).toHaveLength(1);
    localStorage.setItem(MOSH_PEAKS_KEY, "{stricat");
    expect(loadMoshPeaks()).toEqual([]);
    put({ score: 1 });
    expect(loadMoshPeaks()).toEqual([]);
  });

  it("fără localStorage → listă goală", () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    expect(loadMoshPeaks()).toEqual([]);
  });
});

describe("saveMoshPeak / bestMoshPeak", () => {
  it("salvează și citește înapoi un vârf în formatul vechi (cititorii existenți merg la fel)", () => {
    saveMoshPeak({ score: 70, peakG: 2, at: new Date(AT), song: null, source: "live" });
    const [p] = loadMoshPeaks();
    expect(p).toEqual({ score: 70, peakG: 2, at: new Date(AT), song: null, source: "live" });
  });

  it("bestMoshPeak: vârful cu scorul cel mai mare, sau null", () => {
    expect(bestMoshPeak()).toBeNull();
    saveMoshPeak({ score: 95, peakG: 3, at: new Date(AT), song: null, source: "live" });
    saveMoshPeak({ score: 40, peakG: 1, at: new Date(AT), song: null, source: "live" });
    expect(bestMoshPeak()?.score).toBe(95);
  });
});

describe("statisticile sesiunii salvate lângă vârf (aditiv, compatibil cu formatul vechi)", () => {
  const stats = { measuredMs: 600_000, longestMoshMs: 41_000, waves: 3, peak: 88, gaps: [{ from: 1, to: 9000 }], gapCount: 1 };

  it("round-trip cu `session`", () => {
    saveMoshPeak({ score: 88, peakG: 2.5, at: new Date(AT), song: null, source: "live", session: stats });
    const [p] = loadMoshPeaks();
    expect(p.session).toEqual(stats);
    expect(p.score).toBe(88);
  });

  it("vârfurile vechi (fără `session`) se citesc la fel, fără câmpul nou", () => {
    put([good]);
    const [p] = loadMoshPeaks();
    expect("session" in p).toBe(false);
  });

  it("`session` stricat dispare, vârful rămâne", () => {
    put([{ ...good, session: { measuredMs: "x" } }]);
    const [p] = loadMoshPeaks();
    expect(p.score).toBe(80);
    expect("session" in p).toBe(false);
  });
});

describe("attachMoshSong (D4): melodia de final ajunsă după ieșirea din pit", () => {
  const at = new Date(AT);
  const peak = { score: 68, peakG: 2.5, at, song: null, source: "live" as const };
  it("se pune pe vârful live salvat fără melodie, marcată estimată și „pe final”", () => {
    saveMoshPeak({ ...peak, score: 30, at: new Date("2026-07-09T20:00:00Z") });
    saveMoshPeak(peak);
    expect(attachMoshSong(at, { artist: "A", title: "T" })).toBe(true);
    const all = loadMoshPeaks();
    expect(all[1].song).toEqual({ artist: "A", title: "T", estimated: true });
    expect(all[1].songAtEnd).toBe(true);
    expect(all[1].score).toBe(68);
    expect(all[0].song).toBeNull(); // celălalt vârf neatins
    expect(bestMoshPeak()?.songAtEnd).toBe(true);
  });
  it("nu suprascrie o melodie știută la vârf", () => {
    saveMoshPeak({ ...peak, song: { artist: "X", title: "Y", estimated: false } });
    expect(attachMoshSong(at, { artist: "A", title: "T" })).toBe(false);
    expect(loadMoshPeaks()[0].song?.title).toBe("Y");
    expect(loadMoshPeaks()[0].songAtEnd).toBeUndefined();
  });
  it("niciun vârf potrivit: nimic", () => {
    expect(attachMoshSong(at, { artist: "A", title: "T" })).toBe(false);
  });
});
