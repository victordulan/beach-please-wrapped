import { describe, expect, it } from "vitest";
import { applyEdits, badgesFor, matchFromSlot, runPipeline, spreadOrder, SIGNALS_BUDGET_MS, VIDEO_BUDGET_MS, withDayRange, type PipelineDeps } from "@/lib/wrapped/flow";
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

describe("bugete de timp (review #2)", () => {
  const vids = Array.from({ length: 8 }, (_, k) => new File([""], `v${k}.mov`));
  const pics = Array.from({ length: 60 }, (_, k) => new File([""], `p${k}.jpg`));
  const at = "2026-07-09T22:10:00+03:00";

  function fakeDeps(costMs: { video?: number; signal?: number }) {
    let t = 0;
    const deps: PipelineDeps = {
      now: () => t,
      readCapturedAt: async (f) => media(f.name, at, f.name.endsWith(".mov") ? "video" : "photo"),
      inWindow: () => true,
      matchMedia: () => [],
      buildWrappedStats: () => ({}) as unknown as WrappedStats,
      computeSignals: async (m) => {
        t += costMs.signal ?? 0;
        return { mediaId: m.id, faces: 0, largestFaceRatio: null, brightness: 0.5, sharpness: 1 };
      },
      analyzeVideoMosh: async (m) => {
        t += costMs.video ?? 0;
        return { score: 50, peakG: 0, at: m.capturedAt!, song: null, source: "video", mediaId: m.id };
      },
    };
    return deps;
  }

  it("clipurile se opresc după bugetul total (20 s), nu după 8 × 24 s", async () => {
    expect(VIDEO_BUDGET_MS).toBe(20_000);
    const r = await runPipeline(vids, fakeDeps({ video: 8000 }), [], () => {});
    expect(r.videoPeaks).toHaveLength(3); // pornește la 0, 8, 16 s; la 24 s bugetul s-a dus
  });

  it("semnalele se opresc după buget, iar cele calculate sunt răspândite pe toată galeria", async () => {
    const r = await runPipeline(pics, fakeDeps({ signal: 500 }), [], () => {});
    const n = Math.ceil(SIGNALS_BUDGET_MS / 500);
    expect(r.signals).toHaveLength(n);
    const idx = r.signals.map((x) => Number(x.mediaId.slice(1, -4))).sort((a, b) => a - b);
    expect(idx[0]).toBeLessThan(10);
    expect(idx.at(-1)).toBeGreaterThan(50);
  });
});

describe("clipul abandonat de buget primește abort (review: <video> ținut ocupat pe iPhone)", () => {
  it("când expiră bugetul clipurilor, analyzeVideoMosh primește semnalul de abort", async () => {
    const seq = [0, VIDEO_BUDGET_MS - 10]; // al doilea apel al ceasului: mai sunt 10 ms din buget
    let k = 0;
    let aborted = false;
    const deps: PipelineDeps = {
      now: () => seq[Math.min(k++, seq.length - 1)],
      readCapturedAt: async (f) => media(f.name, "2026-07-09T22:10:00+03:00", "video"),
      inWindow: () => true,
      matchMedia: () => [],
      buildWrappedStats: () => ({}) as unknown as WrappedStats,
      // un clip care nu se termină singur, doar la abort
      analyzeVideoMosh: (_m, signal) =>
        new Promise((resolve) =>
          signal?.addEventListener("abort", () => {
            aborted = true;
            resolve(null);
          }),
        ),
    };
    const r = await runPipeline([new File([""], "v.mov")], deps, [], () => {});
    expect(r.videoPeaks).toEqual([]);
    expect(aborted).toBe(true);
  });
});

describe("semnale: un computeSignals blocat nu blochează fluxul", () => {
  it("fiecare apel are plafonul rămas din buget, iar bucla se termină", async () => {
    const seq = [0, SIGNALS_BUDGET_MS - 10, SIGNALS_BUDGET_MS]; // 10 ms pentru prima poză, apoi bugetul s-a dus
    let k = 0;
    const deps: PipelineDeps = {
      now: () => seq[Math.min(k++, seq.length - 1)],
      readCapturedAt: async (f) => media(f.name, "2026-07-09T22:10:00+03:00"),
      inWindow: () => true,
      matchMedia: () => [],
      buildWrappedStats: () => ({}) as unknown as WrappedStats,
      computeSignals: () => new Promise<never>(() => {}), // nu se termină niciodată
    };
    const r = await runPipeline([new File([""], "p1.jpg"), new File([""], "p2.jpg")], deps, [], () => {});
    expect(r.signals).toEqual([]);
  }, 2000);
});

describe("spreadOrder", () => {
  it("e o permutare, iar orice început acoperă toată lista", () => {
    const o = spreadOrder(16);
    expect([...o].sort((a, b) => a - b)).toEqual(Array.from({ length: 16 }, (_, k) => k));
    expect(o.slice(0, 4).sort((a, b) => a - b)).toEqual([0, 4, 8, 12]);
    expect(spreadOrder(0)).toEqual([]);
    expect(spreadOrder(5).length).toBe(5);
  });
});

describe("fix-uri fx1 (review wrapped)", () => {
  const base = (over: Partial<PipelineDeps> = {}): PipelineDeps => ({
    readCapturedAt: async (f) => media(f.name, f.name.startsWith("m") ? "2026-07-10T10:00:00+03:00" : "2026-07-10T22:00:00+03:00", f.name.endsWith(".mov") ? "video" : "photo"),
    inWindow: () => true,
    matchMedia: () => [],
    buildWrappedStats: () => ({}) as unknown as WrappedStats,
    ...over,
  });

  it("W3: pozele de dimineață (08–12, între zilele de festival) nu intră în inWindowMedia, ca la statistici", async () => {
    const r = await runPipeline([new File([""], "m1.jpg"), new File([""], "n1.jpg")], base(), [], () => {});
    expect(r.inWindowMedia.map((m) => m.id)).toEqual(["n1.jpg"]);
  });

  it("W8: un clip cu scor 0 nu devine „cel mai mare mosh: 0”", async () => {
    const deps = base({
      analyzeVideoMosh: async (m) => ({ score: m.id === "n0.mov" ? 0 : 42, peakG: 0, at: m.capturedAt!, song: null, source: "video", mediaId: m.id }),
    });
    const r = await runPipeline([new File([""], "n0.mov"), new File([""], "n1.mov")], deps, [], () => {});
    expect(r.videoPeaks.map((p) => p.score)).toEqual([42]);
  });

  it("W2: încărcarea detectorului nu consumă bugetul semnalelor", async () => {
    let t = 0;
    let ready = false;
    const deps = base({
      now: () => t,
      prepareSignals: async () => {
        t += 6000; // detectorul s-a încărcat greu (wifi lent), mai mult decât tot bugetul
        ready = true;
      },
      computeSignals: async (m) => {
        if (!ready) {
          t += 6000; // fără pregătire, prima poză așteaptă ea detectorul și mănâncă bugetul
          ready = true;
        }
        return { mediaId: m.id, faces: 1, largestFaceRatio: 0.1, brightness: 0.5, sharpness: 5 };
      },
    });
    const r = await runPipeline([new File([""], "n1.jpg"), new File([""], "n2.jpg")], deps, [], () => {});
    expect(r.signals).toHaveLength(2);
  });

  it("W2: un prepareSignals care aruncă nu oprește fluxul", async () => {
    const deps = base({
      prepareSignals: () => Promise.reject(new Error("wasm")),
      computeSignals: async (m) => ({ mediaId: m.id, faces: null, largestFaceRatio: null, brightness: 0.5, sharpness: 5 }),
    });
    const r = await runPipeline([new File([""], "n1.jpg")], deps, [], () => {});
    expect(r.signals).toHaveLength(1);
  });

  it("W9: cu semnalul abortat, fluxul se oprește (AbortError) și nu mai citește fișiere", async () => {
    const ac = new AbortController();
    let reads = 0;
    const deps = base({
      readCapturedAt: async (f) => {
        reads++;
        if (reads === 2) ac.abort();
        return media(f.name, "2026-07-10T22:00:00+03:00");
      },
    });
    const files = Array.from({ length: 5 }, (_, k) => new File([""], `n${k}.jpg`));
    await expect(runPipeline(files, deps, [], () => {}, ac.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(reads).toBe(2);
  });

  it("W9: abort în timpul unui clip → clipul primește abort și fluxul se oprește", async () => {
    const ac = new AbortController();
    let clipAborted = false;
    const deps = base({
      analyzeVideoMosh: (_m, signal) =>
        new Promise((resolve) => {
          signal?.addEventListener("abort", () => {
            clipAborted = true;
            resolve(null);
          });
          setTimeout(() => ac.abort(), 0);
        }),
    });
    await expect(runPipeline([new File([""], "n1.mov"), new File([""], "n2.mov")], deps, [], () => {}, ac.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(clipAborted).toBe(true);
  }, 2000);

  it("W9: abort în timpul semnalelor → fluxul nu mai așteaptă poza blocată", async () => {
    const ac = new AbortController();
    const deps = base({
      computeSignals: () => {
        setTimeout(() => ac.abort(), 0);
        return new Promise<never>(() => {});
      },
    });
    await expect(runPipeline([new File([""], "n1.jpg")], deps, [], () => {}, ac.signal)).rejects.toMatchObject({ name: "AbortError" });
  }, 2000);
});
