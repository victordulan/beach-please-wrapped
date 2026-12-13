// Cardul „Vârsta ta muzicală” (musicage): anul mediu al pieselor din seturile tale, ponderat cu minutele.
import { describe, expect, it } from "vitest";
import { eraOf, musicAgeOf, type YearsData } from "@/lib/musicAge";
import years from "@/data/artist-years.json";

const Y: YearsData = {
  artists: {
    A: { coreYear: 2012 },
    B: { coreYear: 2020 },
    C: { coreYear: 2024 },
    D: { coreYear: null },
    E: { coreYear: 2026 },
  },
  songs: {
    "s-b": { "Una": 2018, "Doua": 2022 }, // media 2020, ca B
    "s-e": {},
  },
};
const set = (slotId: string, artist: string, minutes: number) => ({ slotId, artist, minutes });

describe("musicAgeOf", () => {
  it("media ponderată cu minutele: anii pieselor întâi, apoi coreYear, fără ani = sărit", () => {
    const r = musicAgeOf([set("s-a", "A", 60), set("s-b", "B", 30), set("s-c", "C", 30), set("s-d", "D", 90)], Y)!;
    // (2012·60 + 2020·30 + 2024·30) / 120 = 2017
    expect(r.year).toBeCloseTo(2017, 5);
    expect(r.age).toBe(2026 - 2017 + 16); // 25
    expect(r.sets.map((s) => s.artist)).toEqual(["A", "B", "C"]);
    expect(r.oldest).toEqual({ artist: "A", year: 2012 });
    expect(r.newest).toEqual({ artist: "C", year: 2024 });
  });
  it("sub 3 seturi cu an: fără card", () => {
    expect(musicAgeOf([set("s-a", "A", 60), set("s-b", "B", 30), set("s-d", "D", 30)], Y)).toBeNull();
    expect(musicAgeOf([], Y)).toBeNull();
  });
  it("setlist gol → coreYear; vârsta plafonată la 14..60", () => {
    const young = musicAgeOf([set("s-e", "E", 60), set("x1", "E", 60), set("x2", "E", 60)], Y)!;
    expect(young.age).toBe(16); // 2026 − 2026 + 16
    const old = musicAgeOf([set("a", "O", 10), set("b", "O", 10), set("c", "O", 10)], { artists: { O: { coreYear: 1950 } }, songs: {} })!;
    expect(old.age).toBe(60);
    const fut = musicAgeOf([set("a", "F", 10), set("b", "F", 10), set("c", "F", 10)], { artists: { F: { coreYear: 2030 } }, songs: {} })!;
    expect(fut.age).toBe(14);
  });
  it("același artist de două ori: o singură dată la cel mai vechi / nou, oldest ≠ newest", () => {
    const r = musicAgeOf([set("s-a", "A", 10), set("s-a2", "A", 10), set("s-c", "C", 10)], Y)!;
    expect(r.oldest.artist).toBe("A");
    expect(r.newest.artist).toBe("C");
  });
  it("minute stricate nu strică media (pondere minimă 1)", () => {
    const r = musicAgeOf([set("s-a", "A", 0), set("s-b", "B", Number.NaN), set("s-c", "C", -5)], Y)!;
    expect(Number.isFinite(r.age)).toBe(true);
  });
  it("merge pe data/artist-years.json reală", () => {
    const withYear = Object.entries((years as unknown as YearsData).artists).filter(([, a]) => a.coreYear).slice(0, 4);
    const r = musicAgeOf(withYear.map(([name], k) => set(`nope-${k}`, name, 30)), years as unknown as YearsData);
    expect(r).not.toBeNull();
    expect(r!.age).toBeGreaterThanOrEqual(14);
    expect(r!.age).toBeLessThanOrEqual(60);
  });
});

describe("eraOf", () => {
  it("eticheta epocii după anul mediu", () => {
    expect(eraOf(2005)).toMatch(/2000/);
    expect(eraOf(2014)).toMatch(/2010/);
    expect(eraOf(2025.6)).toBe("Muzica de acum");
  });
});
