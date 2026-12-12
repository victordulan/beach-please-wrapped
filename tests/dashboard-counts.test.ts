import { describe, expect, it } from "vitest";
import {
  deltaSince,
  fxLabel,
  parseSince,
  readSnapshot,
  realCount,
  realTotals,
  realUnique,
  sinceLabel,
  simRows,
} from "@/lib/dashboardCounts";

describe("realCount: Wrapped-uri reale = n − (n_demo ?? 0) (#30)", () => {
  it("scade rândurile demo", () => expect(realCount({ n: 31, unique_refs: 20, n_demo: 6 })).toBe(25));
  it("fără n_demo (view-ul vechi) → n", () => expect(realCount({ n: 31, unique_refs: 20 })).toBe(31));
  it("n_demo null → n", () => expect(realCount({ n: 31, unique_refs: 20, n_demo: null })).toBe(31));
  it("doar demo-uri → 0, niciodată negativ", () => {
    expect(realCount({ n: 9, unique_refs: 1, n_demo: 9 })).toBe(0);
    expect(realCount({ n: 3, unique_refs: 1, n_demo: 5 })).toBe(0);
  });
  it("rând lipsă → 0", () => expect(realCount(undefined)).toBe(0));
});

describe("realTotals", () => {
  it("un rând cu n_demo > 0 nu intră în cifra „din sală”", () => {
    const { counts } = realTotals({
      wrapped_generated: { type: "wrapped_generated", n: 9, unique_refs: 1, n_24h: 9, n_demo: 9 },
    });
    expect(counts.wrapped_generated).toBe(0);
  });

  it("amestec: rămân doar cele reale, pe fiecare tip", () => {
    const { counts, unique } = realTotals({
      wrapped_generated: { type: "wrapped_generated", n: 40, unique_refs: 30, n_24h: 40, n_demo: 12 },
      story_shared: { type: "story_shared", n: 14, unique_refs: 9, n_24h: 14 },
      mosh_join: { type: "mosh_join", n: 50, unique_refs: 18, n_24h: 50, n_demo: 0 },
    });
    expect(counts).toEqual({ wrapped_generated: 28, story_shared: 14, mosh_join: 50 });
    expect(unique).toEqual({ wrapped_generated: 29, story_shared: 9, mosh_join: 18 });
  });

  it("tabel gol → nimic", () => expect(realTotals({})).toEqual({ counts: {}, unique: {} }));
});

describe("realUnique", () => {
  it("„demo” e un singur ref în unique_refs: −1 când există rânduri demo", () =>
    expect(realUnique({ n: 50, unique_refs: 18, n_demo: 7 })).toBe(17));
  it("fără demo → unique_refs", () => expect(realUnique({ n: 50, unique_refs: 18 })).toBe(18));
  it("doar demo → 0", () => expect(realUnique({ n: 4, unique_refs: 1, n_demo: 4 })).toBe(0));
});

describe("deltaSince (tasta R)", () => {
  it("+N pe fiecare tip", () =>
    expect(deltaSince({ wrapped_generated: 30, story_shared: 4 }, { wrapped_generated: 25, story_shared: 4 })).toEqual({
      wrapped_generated: 5,
      story_shared: 0,
    }));
  it("după golirea tabelului nu arată minus", () =>
    expect(deltaSince({ wrapped_generated: 2 }, { wrapped_generated: 25 }).wrapped_generated).toBe(0));
  it("tip apărut după reper → tot ce are", () => expect(deltaSince({ mosh_join: 3 }, {}).mosh_join).toBe(3));
});

describe("sinceLabel", () => {
  const t0 = 1_765_540_800_000;
  it("sub un minut → „în ultimul minut”", () => expect(sinceLabel(t0, t0 + 20_000)).toBe("în ultimul minut"));
  it("rotunjește în sus, ca să fie mereu adevărat: 61 s → „în ultimele 2 minute”", () =>
    expect(sinceLabel(t0, t0 + 61_000)).toBe("în ultimele 2 minute"));
  it("„de” de la 20: „în ultimele 20 de minute”", () =>
    expect(sinceLabel(t0, t0 + 20 * 60_000)).toBe("în ultimele 20 de minute"));
  it("peste două ore, în ore", () => expect(sinceLabel(t0, t0 + 150 * 60_000)).toBe("în ultimele 3 ore"));
  it("ceas dat înapoi → tot „în ultimul minut”", () => expect(sinceLabel(t0, t0 - 5_000)).toBe("în ultimul minut"));
});

describe("parseSince (?since=<ts>)", () => {
  it("fără parametru → null", () => {
    expect(parseSince("")).toBeNull();
    expect(parseSince("?sim")).toBeNull();
  });
  it("ts în ms", () => expect(parseSince("?since=1765540800000")).toEqual({ at: 1_765_540_800_000 }));
  it("împreună cu alți parametri", () => expect(parseSince("?sim&since=1765540800000")).toEqual({ at: 1_765_540_800_000 }));
  it("parametru gol sau invalid → reper nou (at: null)", () => {
    expect(parseSince("?since")).toEqual({ at: null });
    expect(parseSince("?since=")).toEqual({ at: null });
    expect(parseSince("?since=abc")).toEqual({ at: null });
    expect(parseSince("?since=-5")).toEqual({ at: null });
  });
});

describe("readSnapshot (reperul ținut minte)", () => {
  const snap = { at: 1_765_540_800_000, counts: { wrapped_generated: 25 }, unique: { mosh_join: 18 } };
  it("același ts → reperul", () => expect(readSnapshot(JSON.stringify(snap), snap.at)).toEqual(snap));
  it("alt ts → null", () => expect(readSnapshot(JSON.stringify(snap), snap.at + 1)).toBeNull());
  it("gunoi sau lipsă → null, fără să arunce", () => {
    expect(readSnapshot(null, snap.at)).toBeNull();
    expect(readSnapshot("{nu e json", snap.at)).toBeNull();
    expect(readSnapshot(JSON.stringify({ at: snap.at }), snap.at)).toBeNull();
  });
  it("valori ciudate (negative, text, tip necunoscut) se aruncă", () => {
    const raw = JSON.stringify({
      at: snap.at,
      counts: { wrapped_generated: -3, story_shared: "7", presale_click: 4, hacked: 99 },
      unique: {},
    });
    expect(readSnapshot(raw, snap.at)).toEqual({ at: snap.at, counts: { presale_click: 4 }, unique: {} });
  });
});

describe("fxLabel: cursul dintr-o singură sursă (sim.usdToEur, #28)", () => {
  it("0.86 → „1 $ ≈ 0,86 €”", () => expect(fxLabel(0.86)).toBe("1 $ ≈ 0,86 €"));
  it("două zecimale", () => expect(fxLabel(0.9)).toBe("1 $ ≈ 0,90 €"));
});

describe("simRows (?sim, repetiție fără Supabase)", () => {
  it("cresc în timp", () => {
    const a = simRows(0);
    const b = simRows(60_000);
    expect(b.wrapped_generated!.n).toBeGreaterThan(a.wrapped_generated!.n);
    expect(b.mosh_join!.unique_refs).toBeGreaterThan(a.mosh_join!.unique_refs);
  });
  it("au demo-uri, care nu intră în cifra reală", () => {
    const r = simRows(30_000);
    expect(r.wrapped_generated!.n_demo).toBeGreaterThan(0);
    expect(realCount(r.wrapped_generated)).toBeLessThan(r.wrapped_generated!.n);
    for (const row of Object.values(r)) {
      expect(row!.n_demo ?? 0).toBeLessThanOrEqual(row!.n);
      expect(row!.unique_refs).toBeLessThanOrEqual(row!.n);
    }
  });
});
