import { describe, expect, it } from "vitest";
import {
  cleanStats,
  endSession,
  formatElapsed,
  GAP_MS,
  gapLine,
  hideSession,
  MAX_GAPS,
  type MoshSession,
  sessionStats,
  shouldBuzz,
  startSession,
  statsLine,
  tickSession,
} from "@/lib/mosh/session";

const T0 = Date.UTC(2026, 6, 10, 23, 0, 0); // 23:00 UTC (testele rulează cu TZ=UTC)
const MIN = 60_000;

/** Ticks la 10 Hz cu senzorul viu (un eșantion la fiecare tick). */
function run(s: MoshSession, from: number, ms: number, score: number | ((t: number) => number)) {
  for (let t = from; t <= from + ms; t += 100) {
    s = tickSession(s, t, typeof score === "number" ? score : score(t - from), t);
  }
  return s;
}

describe("tickSession: minute, cel mai lung mosh, valuri, vârf", () => {
  it("numără doar timpul măsurat", () => {
    let s = startSession(T0);
    s = run(s, T0, 2 * MIN, 20);
    const st = sessionStats(endSession(s, T0 + 2 * MIN));
    expect(st.measuredMs).toBe(2 * MIN);
    expect(st.peak).toBe(20);
    expect(st.longestMoshMs).toBe(0);
    expect(st.waves).toBe(0);
    expect(st.gaps).toEqual([]);
  });

  it("cel mai lung mosh = cea mai lungă serie continuă cu scor ≥ 50", () => {
    let s = startSession(T0);
    s = run(s, T0, 5000, 60); // 5 s
    s = run(s, T0 + 5100, 1000, 30); // pauză
    s = run(s, T0 + 6200, 12_000, 55); // 12 s
    s = run(s, T0 + 18_300, 1000, 49);
    const st = sessionStats(s);
    expect(st.longestMoshMs).toBe(12_000);
    expect(st.peak).toBe(60);
  });

  it("valuri: urcări peste 70, cu histerezis (nu numără tremurul în jurul pragului)", () => {
    let s = startSession(T0);
    const seq = [40, 72, 69, 71, 68, 75, 50, 80, 90, 55, 71, 20];
    seq.forEach((sc, i) => (s = tickSession(s, T0 + i * 100, sc, T0 + i * 100)));
    // 40→72 (1), tremură 69/71/68/75 fără să scadă sub 60, 50 resetează, 80 (2), 55 resetează, 71 (3)
    expect(sessionStats(s).waves).toBe(3);
    expect(sessionStats(s).peak).toBe(90);
  });

  it("70 fix nu e val; trebuie peste 70", () => {
    let s = startSession(T0);
    s = tickSession(s, T0, 70, T0);
    expect(sessionStats(s).waves).toBe(0);
    s = tickSession(s, T0 + 100, 71, T0 + 100);
    expect(sessionStats(s).waves).toBe(1);
  });

  it("înainte de primul eșantion nu se numără nimic și nu e pauză", () => {
    let s = startSession(T0);
    s = tickSession(s, T0 + 100, 0, null);
    s = tickSession(s, T0 + 5000, 0, null);
    s = run(s, T0 + 5100, 1000, 10);
    const st = sessionStats(s);
    expect(st.measuredMs).toBe(1000);
    expect(st.gaps).toEqual([]);
  });
});

describe("pauze: ecran blocat, pagină ascunsă sau înghețată", () => {
  it("pagina înghețată (niciun tick > 3 s) → pauză de la ultimul tick până la revenire", () => {
    let s = startSession(T0);
    s = run(s, T0, 10 * MIN, 60);
    const back = T0 + 24 * MIN;
    s = run(s, back, 1000, 60);
    const st = sessionStats(s);
    expect(st.gaps).toEqual([{ from: T0 + 10 * MIN, to: back }]);
    expect(st.gapCount).toBe(1);
    expect(st.measuredMs).toBe(10 * MIN + 1000);
    // seria de mosh nu trece peste pauză
    expect(st.longestMoshMs).toBe(10 * MIN);
  });

  it("senzorul tace > 3 s, dar tick-urile merg (tab ascuns pe Android) → pauză de la ultimul eșantion", () => {
    let s = startSession(T0);
    s = run(s, T0, 1000, 40);
    const last = T0 + 1000;
    for (let t = last + 1000; t <= last + 20_000; t += 1000) s = tickSession(s, t, 0, last); // 1 Hz, fără eșantioane
    s = run(s, last + 20_100, 500, 40);
    const st = sessionStats(s);
    expect(st.gaps).toEqual([{ from: last, to: last + 20_100 }]);
    // nu numără timpul fără senzor (doar toleranța de ≤ 3 s de dinainte de detectare)
    expect(st.measuredMs).toBeLessThanOrEqual(1000 + GAP_MS + 500);
  });

  it("visibilitychange hidden → pauza pornește exact atunci", () => {
    let s = startSession(T0);
    s = run(s, T0, 1000, 40);
    s = hideSession(s, T0 + 1050);
    // eventual un tick întârziat cât e ascuns: nu se numără
    s = tickSession(s, T0 + 2000, 30, T0 + 1000);
    const back = T0 + 14 * MIN;
    s = run(s, back, 1000, 40);
    expect(sessionStats(s).gaps).toEqual([{ from: T0 + 1050, to: back }]);
    expect(sessionStats(s).measuredMs).toBe(2000);
  });

  it("ascuns sub 3 s (notificare trasă în jos) → nu e pauză în listă", () => {
    let s = startSession(T0);
    s = run(s, T0, 1000, 40);
    s = hideSession(s, T0 + 1050);
    s = run(s, T0 + 2500, 1000, 40);
    expect(sessionStats(s).gaps).toEqual([]);
  });

  it("valul se închide la pauză: urcarea de după revenire e un val nou", () => {
    let s = startSession(T0);
    s = run(s, T0, 1000, 80);
    s = run(s, T0 + MIN, 1000, 80);
    expect(sessionStats(s).waves).toBe(2);
  });

  it("ieșire din pit cu pauza încă deschisă → pauza se închide la ieșire", () => {
    let s = startSession(T0);
    s = run(s, T0, 1000, 40);
    s = hideSession(s, T0 + 1000);
    s = endSession(s, T0 + 10 * MIN);
    expect(sessionStats(s).gaps).toEqual([{ from: T0 + 1000, to: T0 + 10 * MIN }]);
  });

  it(`păstrează doar ultimele ${MAX_GAPS} pauze, dar le numără pe toate`, () => {
    let s = startSession(T0);
    let t = T0;
    for (let i = 0; i < MAX_GAPS + 3; i++) {
      s = run(s, t, 1000, 30);
      t += 1000 + 10_000; // 10 s înghețat
    }
    const st = sessionStats(s);
    expect(st.gapCount).toBe(MAX_GAPS + 2);
    expect(st.gaps).toHaveLength(MAX_GAPS);
    expect(st.gaps.at(-1)!.to).toBe(t - 11_000);
  });
});

describe("statsLine: „X min în pit · cel mai lung mosh Y s · Z valuri”", () => {
  const base = { measuredMs: 12 * MIN, longestMoshMs: 41_000, waves: 3, peak: 90, gaps: [], gapCount: 0 };
  it("forma de bază", () => expect(statsLine(base)).toBe("12 min în pit · cel mai lung mosh 41 s · 3 valuri"));
  it("plurale românești: 1 val, 0 valuri, 20 de valuri, 101 valuri, 120 de valuri", () => {
    expect(statsLine({ ...base, waves: 1 })).toMatch(/· 1 val$/);
    expect(statsLine({ ...base, waves: 0 })).toMatch(/· 0 valuri$/);
    expect(statsLine({ ...base, waves: 20 })).toMatch(/· 20 de valuri$/);
    expect(statsLine({ ...base, waves: 101 })).toMatch(/· 101 valuri$/);
    expect(statsLine({ ...base, waves: 120 })).toMatch(/· 120 de valuri$/);
  });
  it("sub un minut → „sub 1 min”; fără mosh ≥ 50 → fără partea cu cel mai lung", () => {
    expect(statsLine({ ...base, measuredMs: 20_000, longestMoshMs: 0 })).toBe("sub 1 min în pit · 3 valuri");
  });
  it("minute rotunjite", () => expect(statsLine({ ...base, measuredMs: 90 * MIN + 31_000 })).toMatch(/^91 min/));
});

describe("gapLine: rândul onest despre ecranul blocat", () => {
  const st = (gaps: { from: number; to: number }[], gapCount = gaps.length) => ({
    measuredMs: MIN,
    longestMoshMs: 0,
    waves: 0,
    peak: 0,
    gaps,
    gapCount,
  });
  it("fără pauze → null", () => expect(gapLine(st([]))).toBeNull());
  it("o pauză", () =>
    expect(gapLine(st([{ from: T0 + 10 * MIN, to: T0 + 24 * MIN }]))).toBe(
      "Ai blocat ecranul: n-am măsurat între 23:10 și 23:24.",
    ));
  it("în același minut → secunde", () =>
    expect(gapLine(st([{ from: T0 + 5000, to: T0 + 40_000 }]))).toBe("Ai blocat ecranul: n-am măsurat 35 s, la 23:00."));
  it("peste miezul nopții", () =>
    expect(gapLine(st([{ from: T0 + 55 * MIN, to: T0 + 70 * MIN }]))).toBe(
      "Ai blocat ecranul: n-am măsurat între 23:55 și 00:10.",
    ));
  it("mai multe → de câte ori + ultima", () =>
    expect(
      gapLine(
        st(
          [
            { from: T0, to: T0 + 5 * MIN },
            { from: T0 + 10 * MIN, to: T0 + 24 * MIN },
          ],
          2,
        ),
      ),
    ).toBe("Ai blocat ecranul de 2 ori. Ultima dată n-am măsurat între 23:10 și 23:24."));
  it("20 de ori", () => expect(gapLine(st([{ from: T0, to: T0 + MIN }], 20))).toMatch(/^Ai blocat ecranul de 20 de ori\./));
});

describe("formatElapsed", () => {
  it("m:ss și h:mm:ss", () => {
    expect(formatElapsed(0)).toBe("0:00");
    expect(formatElapsed(65_400)).toBe("1:05");
    expect(formatElapsed(59 * MIN + 59_999)).toBe("59:59");
    expect(formatElapsed(2 * 60 * MIN + 3 * MIN + 7000)).toBe("2:03:07");
    expect(formatElapsed(-5)).toBe("0:00");
  });
});

describe("shouldBuzz: vibrație la un record personal nou, în buzunar", () => {
  it("nu sub 40 și nu sub recordul de dinainte", () => {
    expect(shouldBuzz(39, T0, 0, null)).toBe(false);
    expect(shouldBuzz(40, T0, 0, null)).toBe(true);
    expect(shouldBuzz(80, T0, 85, null)).toBe(false);
    expect(shouldBuzz(85, T0, 85, null)).toBe(false);
    expect(shouldBuzz(86, T0, 85, null)).toBe(true);
  });
  it("după o vibrație: doar cu ≥ 5 puncte mai mult și după ≥ 3 s (nu bâzâie cât urcă scorul)", () => {
    const last = { peak: 60, at: T0 };
    expect(shouldBuzz(64, T0 + 10_000, 0, last)).toBe(false);
    expect(shouldBuzz(70, T0 + 1000, 0, last)).toBe(false);
    expect(shouldBuzz(65, T0 + 3000, 0, last)).toBe(true);
  });
});

describe("cleanStats: statisticile citite din localStorage", () => {
  const ok = { measuredMs: 1000, longestMoshMs: 0, waves: 1, peak: 50, gaps: [{ from: 1, to: 5000 }], gapCount: 1 };
  it("acceptă forma corectă", () => expect(cleanStats(ok)).toEqual(ok));
  it("respinge ce nu e obiect sau are numere invalide", () => {
    expect(cleanStats(null)).toBeNull();
    expect(cleanStats("x")).toBeNull();
    expect(cleanStats({ ...ok, waves: "3" })).toBeNull();
    expect(cleanStats({ ...ok, measuredMs: -1 })).toBeNull();
    expect(cleanStats({ ...ok, gaps: "x" })).toBeNull();
  });
  it("aruncă doar pauzele stricate", () =>
    expect(cleanStats({ ...ok, gaps: [{ from: 1, to: 5000 }, { from: "a", to: 2 }, null] })?.gaps).toEqual([{ from: 1, to: 5000 }]));
});
