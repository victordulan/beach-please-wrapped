import { describe, expect, it } from "vitest";
import { CROWD_LIVE_MS, CROWD_ONLINE_MS, crossedUp, crowdStats, HYPE_AT, hypeStep, HYPE_COOLDOWN_MS, HYPE_REARM_BELOW, INITIAL_HYPE, INITIAL_SHOWCASE, nextRecord, SHOWCASE_AFTER_MS, showcaseOn, showcaseStep, toggleShowcase } from "@/lib/crowd";

const now = 100_000;
const p = (score: number, ageMs: number) => ({ score, receivedAt: now - ageMs });

describe("crowdStats", () => {
  it("3 telefoane cu 20, 40, 90 → media 50", () => {
    const s = crowdStats([p(20, 100), p(40, 500), p(90, 1000)], now);
    expect(s.avg).toBe(50);
    expect(s.live).toBe(3);
    expect(s.max).toBe(90);
  });
  it("ferestrele: 3,5 s pentru gauge, 7 s pentru sală (= „în pit acum” din header) (#23)", () => {
    expect(CROWD_LIVE_MS).toBe(3500);
    expect(CROWD_ONLINE_MS).toBe(7000);
  });
  it("#23: un telefon nemișcat auzit acum 5 s intră în număr și în medie", () => {
    const s = crowdStats([p(90, 100), p(2, 5000)], now);
    expect(s.live).toBe(2);
    expect(s.avg).toBe(46);
  });
  it("un telefon mai vechi de 7 s nu intră în medie", () => {
    const s = crowdStats([p(20, 100), p(40, 500), p(90, 7100)], now);
    expect(s.avg).toBe(30);
    expect(s.live).toBe(2);
  });
  it("nimeni live → media 0", () => {
    expect(crowdStats([], now)).toEqual({ live: 0, avg: 0, max: 0 });
  });
});

describe("recordul sălii", () => {
  it("crește doar când media îl depășește", () => {
    expect(nextRecord(60, 87)).toBe(87);
    expect(nextRecord(87, 50)).toBe(87);
  });
});

describe("SALA FACE MOSH", () => {
  it("se declanșează doar la trecerea peste prag", () => {
    expect(crossedUp(65, 72)).toBe(true);
    expect(crossedUp(72, 80)).toBe(false);
    expect(crossedUp(80, 60)).toBe(false);
    expect(HYPE_AT).toBe(70);
  });
});

describe("histerezis la SALA FACE MOSH (#16)", () => {
  const run = (seq: [number, number][]) => {
    let st = INITIAL_HYPE;
    const fired: number[] = [];
    for (const [t, avg] of seq) {
      const r = hypeStep(st, avg, t);
      st = r.state;
      if (r.fire) fired.push(t);
    }
    return fired;
  };
  it("constante: rearm sub 50, minim 8 s", () => {
    expect(HYPE_REARM_BELOW).toBe(50);
    expect(HYPE_COOLDOWN_MS).toBe(8000);
  });
  it("prima trecere peste 70 declanșează", () => {
    expect(run([[0, 40], [150, 75]])).toEqual([150]);
  });
  it("o cădere scurtă la 65 și revenirea peste 70 NU redeclanșează", () => {
    expect(run([[0, 75], [1000, 65], [2000, 80], [20000, 60], [30000, 90]])).toEqual([0]);
  });
  it("redeclanșează după ce a coborât sub 50 și a trecut iar de 70, după 8 s", () => {
    expect(run([[0, 75], [3000, 40], [10000, 72]])).toEqual([0, 10000]);
  });
  it("sub 50 și înapoi peste 70 în mai puțin de 8 s → așteaptă cooldown-ul", () => {
    expect(run([[0, 75], [1000, 40], [2000, 75], [5000, 80], [8000, 80]])).toEqual([0, 8000]);
  });
  it("20 s de sărit continuu peste 70 → un singur flash", () => {
    const seq: [number, number][] = [];
    for (let t = 0; t <= 20000; t += 150) seq.push([t, 70 + ((t / 150) % 3) * 10]);
    expect(run(seq)).toEqual([0]);
  });
});

describe("mod vitrină (#20)", () => {
  const run = (seq: [number, number][], s0 = INITIAL_SHOWCASE) => {
    let s = s0;
    for (const [t, online] of seq) s = showcaseStep(s, online, t);
    return s;
  };
  it("pornește după 20 s fără niciun telefon", () => {
    expect(SHOWCASE_AFTER_MS).toBe(20_000);
    expect(showcaseOn(run([[0, 0], [19_000, 0]]))).toBe(false);
    expect(showcaseOn(run([[0, 0], [20_000, 0]]))).toBe(true);
  });
  it("primul telefon îl oprește imediat", () => {
    expect(showcaseOn(run([[0, 0], [25_000, 0], [25_150, 1]]))).toBe(false);
  });
  it("după ce pleacă telefoanele, numără iar 20 s de la zero", () => {
    const s = run([[0, 0], [25_000, 0], [26_000, 2], [30_000, 0], [45_000, 0]]);
    expect(showcaseOn(s)).toBe(false);
    expect(showcaseOn(showcaseStep(s, 0, 50_000))).toBe(true);
  });
  it("V pornește manual vitrina chiar cu telefoane în pit; o oprește tot V", () => {
    let s = run([[0, 3]]);
    s = toggleShowcase(s, 1000);
    expect(showcaseOn(showcaseStep(s, 3, 2000))).toBe(true);
    s = toggleShowcase(showcaseStep(s, 3, 2000), 3000);
    expect(showcaseOn(showcaseStep(s, 3, 4000))).toBe(false);
  });
  it("V pornit în liniște: primul telefon care intră îl oprește", () => {
    let s = toggleShowcase(run([[0, 0]]), 1000);
    expect(showcaseOn(s)).toBe(true);
    s = showcaseStep(s, 1, 2000);
    expect(showcaseOn(s)).toBe(false);
  });
  it("V oprit în vitrina automată: nu revine imediat, ci după alte 20 s de liniște", () => {
    let s = run([[0, 0], [21_000, 0]]);
    s = toggleShowcase(s, 22_000);
    expect(showcaseOn(showcaseStep(s, 0, 30_000))).toBe(false);
    expect(showcaseOn(showcaseStep(s, 0, 42_000))).toBe(true);
  });
});

describe("#23: un telefon nemișcat permanent în sală", () => {
  it("numărul nu pâlpâie și flash-ul nu se rearmează la fiecare 8 s", () => {
    // A sare (95, trimite la 2 s), B stă (3, heartbeat la 5 s); /stage calculează la 150 ms, timp de 60 s
    let hype = INITIAL_HYPE;
    let fired = 0;
    const lives = new Set<number>();
    for (let t = 10_000; t <= 70_000; t += 150) {
      const lastA = Math.floor(t / 2000) * 2000;
      const lastB = Math.floor(t / 5000) * 5000;
      const c = crowdStats([{ score: 95, receivedAt: lastA }, { score: 3, receivedAt: lastB }], t);
      lives.add(c.live);
      const h = hypeStep(hype, c.avg, t);
      hype = h.state;
      if (h.fire) fired++;
    }
    expect([...lives]).toEqual([2]);
    expect(fired).toBeLessThanOrEqual(1);
  });
});
