import { describe, expect, it } from "vitest";
import { makeMoshRef, MOSH_REFS_KEY, pickWrappedPeak } from "@/lib/moshRef";
import type { SavedMoshPeak } from "@/lib/mosh/sessions";

function mem(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}
const peak = (score: number, iso: string, title?: string): SavedMoshPeak => ({
  score, peakG: 3, at: new Date(iso), source: "live", song: title ? { artist: "A", title, estimated: false } : null,
});

describe("moshRef: scorul sesiunii tocmai încheiate, fără scor în URL", () => {
  const old = peak(97, "2026-12-13T00:10:00Z", "Vechi");
  const now = peak(73, "2026-12-13T02:40:00Z", "Acum");

  it("o referință opacă duce la scorul sesiunii, nu la record (73, nu 97)", () => {
    const s = mem();
    const ref = makeMoshRef(now.at, s);
    expect(ref).toMatch(/^[a-z0-9]{8}$/);
    expect(ref).not.toContain("73");
    const got = pickWrappedPeak(ref, [old, now], s);
    expect(got.kind).toBe("session");
    expect(got.peak?.score).toBe(73);
    expect(got.peak?.song?.title).toBe("Acum");
  });

  it("fără referință: recordul de pe telefon, recitit la cerere", () => {
    const s = mem();
    expect(pickWrappedPeak(null, [old, now], s)).toMatchObject({ kind: "record", peak: { score: 97 } });
  });

  it("referință necunoscută sau vârful șters: recordul, nu un scor inventat", () => {
    const s = mem();
    const ref = makeMoshRef(now.at, s);
    expect(pickWrappedPeak(ref, [old], s)).toMatchObject({ kind: "record", peak: { score: 97 } });
    expect(pickWrappedPeak("zzzzzzzz", [old, now], s).kind).toBe("record");
  });

  it("fără niciun scor: nimic (nu inventăm)", () => {
    expect(pickWrappedPeak(null, [], mem())).toEqual({ kind: null, peak: null });
    expect(pickWrappedPeak(null, [peak(0, "2026-12-13T02:40:00Z")], mem())).toEqual({ kind: null, peak: null });
  });

  it("păstrează cel mult 10 referințe și tolerează stocarea stricată", () => {
    const s = mem();
    s.setItem(MOSH_REFS_KEY, "{nu e json");
    for (let k = 0; k < 14; k++) makeMoshRef(new Date(Date.UTC(2026, 11, 13, 2, k)), s);
    expect(Object.keys(JSON.parse(s.getItem(MOSH_REFS_KEY)!))).toHaveLength(10);
  });

  it("fără stocare: referința nu se poate rezolva, cade pe record", () => {
    const ref = makeMoshRef(now.at, null);
    expect(pickWrappedPeak(ref, [old, now], null).kind).toBe("record");
  });
});

describe("referința începe mereu cu o literă (cheile doar din cifre ar fi reordonate de JS)", () => {
  it("200 de referințe noi", () => {
    for (let k = 0; k < 200; k++) expect(makeMoshRef(new Date(1_700_000_000_000 + k), null)).toMatch(/^[a-z][a-z0-9]{7}$/);
  });
});
