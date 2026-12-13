// Punctele 5 și 6 (Victor, 12 dec): „Vezi un Wrapped demo” arată minute și scor de mosh aleatorii, regenerate la
// fiecare rulare. DEMO (folosit de /qa/story) rămâne fix; fluxurile reale nu trec pe aici.
import { topArtistOf } from "@/lib/rank";
import { describe, expect, it } from "vitest";
import {
  DEMO,
  DEMO_AI_KEY,
  DEMO_MOSH_MAX,
  DEMO_MOSH_MIN,
  demoAIBuckets,
  demoRun,
  demoSetBounds,
  demoSlideAI,
} from "@/lib/demo";
import { personaFromStats } from "@/lib/ai/personas";
import { MAIN_STAGE_ID } from "@/lib/festival";
import { buildSlides } from "@/lib/slides";
import { buildStoryExtras } from "@/lib/storyExtras";
import { slotById } from "@/lib/timetable";
import type { WrappedAI } from "@/lib/ai/schema";
import type { MoshPeak } from "@/lib/types";

const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };
const MIN = 60_000;

/** RNG determinist (mulberry32), ca testele să nu depindă de Math.random. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const constant = (v: number) => () => v;
const peak = (score: number): MoshPeak => ({ score, peakG: 3.1, at: new Date("2026-12-12T12:00:00Z"), source: "live", song: null });
const slotLen = (slotId: string) => {
  const s = slotById(slotId)!;
  return (new Date(s.end).getTime() - new Date(s.start).getTime()) / MIN;
};

describe("demoSetBounds", () => {
  it("15 .. setul întreg − 7", () => {
    expect(demoSetBounds(60)).toEqual([15, 53]);
    expect(demoSetBounds(35)).toEqual([15, 28]);
  });
  it("set scurt (< 22 min): min(15, len − 7) .. len − 7, niciodată sub 5", () => {
    expect(demoSetBounds(20)).toEqual([13, 13]);
    expect(demoSetBounds(10)).toEqual([5, 5]);
    expect(demoSetBounds(3)).toEqual([5, 5]);
  });
});

describe("demoRun: minute aleatorii pe set (punctul 5)", () => {
  it("fiecare set: minute întregi între 15 și (setul întreg − 7), în interiorul setului din program", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { stats } = demoRun(undefined, seeded(seed));
      expect(stats.sets).toHaveLength(DEMO.stats.sets.length);
      for (const x of stats.sets) {
        const slot = slotById(x.slotId)!;
        const [lo, hi] = demoSetBounds(slotLen(x.slotId));
        expect(Number.isInteger(x.minutes)).toBe(true);
        expect(x.minutes).toBeGreaterThanOrEqual(lo);
        expect(x.minutes).toBeLessThanOrEqual(hi);
        expect(x.lastAt.getTime() - x.firstAt.getTime()).toBe(x.minutes * MIN);
        expect(x.firstAt.getTime()).toBeGreaterThanOrEqual(new Date(slot.start).getTime());
        expect(x.lastAt.getTime()).toBeLessThanOrEqual(new Date(slot.end).getTime());
      }
    }
  });

  it("capetele intervalului: rng 0 → minimul, rng ~1 → maximul", () => {
    const lo = demoRun(undefined, constant(0)).stats.sets;
    const hi = demoRun(undefined, constant(0.999999)).stats.sets;
    lo.forEach((x) => expect(x.minutes).toBe(demoSetBounds(slotLen(x.slotId))[0]));
    hi.forEach((x) => expect(x.minutes).toBe(demoSetBounds(slotLen(x.slotId))[1]));
  });

  it("se regenerează la fiecare rulare (și cu Math.random implicit)", () => {
    const a = demoRun(undefined, seeded(1)).stats.sets.map((x) => x.minutes);
    const b = demoRun(undefined, seeded(2)).stats.sets.map((x) => x.minutes);
    expect(a).not.toEqual(b);
    const c = demoRun(undefined).stats.sets.map((x) => x.minutes);
    const d = demoRun(undefined).stats.sets.map((x) => x.minutes);
    expect(c).not.toEqual(d);
  });

  it("nu atinge DEMO (folosit de /qa/story, determinist)", () => {
    const before = DEMO.stats.sets.map((x) => [x.minutes, x.firstAt.getTime(), x.lastAt.getTime()]);
    const score = DEMO.stats.topMosh!.score;
    demoRun(undefined, constant(0));
    demoRun(undefined, constant(0.99));
    expect(DEMO.stats.sets.map((x) => [x.minutes, x.firstAt.getTime(), x.lastAt.getTime()])).toEqual(before);
    expect(DEMO.stats.topMosh!.score).toBe(score);
  });

  it("totalurile derivate rămân consecvente: scena principală, rezumatul, „La concerte”, top5", () => {
    const { stats } = demoRun(undefined, seeded(7));
    const total = stats.sets.reduce((n, x) => n + x.minutes, 0);
    expect(stats.mainStageMinutes).toBe(stats.sets.filter((x) => x.stageId === MAIN_STAGE_ID).reduce((n, x) => n + x.minutes, 0));
    const extras = buildStoryExtras(stats, personaFromStats(stats, NO_FACES), "Demo Fest");
    const byArtist = new Map<string, number>();
    for (const x of stats.sets) byArtist.set(x.artist, (byArtist.get(x.artist) ?? 0) + x.minutes);
    for (const [name, m] of Object.entries(extras.minutesByArtist ?? {})) expect(m).toBe(byArtist.get(name));
    const top = extras.top5!;
    expect(top[0].minutes).toBe(Math.max(...byArtist.values()));
    const slides = buildSlides(stats, personaFromStats(stats, NO_FACES), null, { festivalName: "Demo Fest", nextEdition: "2027" });
    const summary = slides.find((s) => s.summary)!.summary!;
    expect(summary.stats.find((x) => x.label === "La concerte")?.value).toBe(
      `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m`,
    );
  });

  it("quiz-ul „La ce concert ai stat cel mai mult?” există la fiecare rulare (fără egalitate pe locul 1)", () => {
    for (let seed = 1; seed <= 400; seed++) {
      const { stats } = demoRun(undefined, seeded(seed));
      const slides = buildSlides(stats, personaFromStats(stats, NO_FACES), null, { festivalName: "Demo Fest", nextEdition: "2027" });
      expect(slides.find((s) => s.key === "sets")?.quiz, `seed ${seed}`).toBeDefined();
    }
  });

  it("artistul de top = clasamentul comun din lib/rank (minute, apoi poze, apoi numele), ca pe ecran și în PNG", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { stats } = demoRun(undefined, seeded(seed));
      expect(stats.topArtist, `seed ${seed}`).toBe(topArtistOf(stats.sets));
    }
  });
});

describe("demoRun: scor de mosh aleatoriu (punctul 6)", () => {
  it("scor întreg în [35, 95], cu capetele atinse", () => {
    expect([DEMO_MOSH_MIN, DEMO_MOSH_MAX]).toEqual([35, 95]);
    for (let seed = 1; seed <= 60; seed++) {
      const s = demoRun(undefined, seeded(seed)).stats.topMosh!.score;
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(35);
      expect(s).toBeLessThanOrEqual(95);
    }
    expect(demoRun(undefined, constant(0)).stats.topMosh!.score).toBe(35);
    expect(demoRun(undefined, constant(0.999999)).stats.topMosh!.score).toBe(95);
  });

  it("se regenerează (Math.random implicit): în 20 de rulări apar mai multe scoruri", () => {
    const scores = new Set(Array.from({ length: 20 }, () => demoRun(undefined).stats.topMosh!.score));
    expect(scores.size).toBeGreaterThan(1);
  });

  it("sesiunea, vârful în g, slide-ul, rezumatul și faptele persona folosesc același scor", () => {
    for (const v of [0, 0.4, 0.95]) {
      const r = demoRun(undefined, constant(v));
      const m = r.stats.topMosh as MoshPeak & { session: { peak: number } };
      expect(m.session.peak).toBe(m.score);
      expect(m.peakG).toBeGreaterThan(1);
      expect(m.peakG).toBeLessThanOrEqual(5);
      const persona = personaFromStats(r.stats, NO_FACES);
      const slides = buildSlides(r.stats, persona, null, { festivalName: "Demo Fest", nextEdition: "2027" });
      expect(slides.find((s) => s.key === "mosh")!.big).toBe(String(m.score));
      expect(slides.find((s) => s.summary)!.summary!.stats.find((x) => x.label === "Mosh")?.value).toBe(String(m.score));
      const facts = buildStoryExtras(r.stats, persona, "Demo Fest").personaFacts ?? [];
      const moshFact = facts.find((f) => f.label.startsWith("Mosh "));
      if (m.score >= 85) expect(moshFact?.label).toBe(`Mosh ${m.score}`);
      else expect(moshFact).toBeUndefined();
    }
    // vârful în g crește cu scorul
    expect(demoRun(undefined, constant(0.9)).stats.topMosh!.peakG).toBeGreaterThan(demoRun(undefined, constant(0.1)).stats.topMosh!.peakG);
  });

  it("vârful real din Mosh Mode câștigă (pitch): scorul lui, cheia AI fixă", () => {
    const r = demoRun(peak(40), constant(0.999));
    expect(r.stats.topMosh!.score).toBe(40);
    expect(r.liveMosh).toBe(true);
    expect(r.aiKey).toBe(DEMO_AI_KEY);
    expect(r.aiStats.topMosh!.score).toBe(DEMO.stats.topMosh!.score);
  });

  it("textul AI: persona AI = persona locală, cheia AI e a unui „bucket” (cache cald), nu a scorului", () => {
    const keys = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const r = demoRun(undefined, seeded(seed));
      keys.add(r.aiKey);
      expect(personaFromStats(r.aiStats, NO_FACES)).toBe(personaFromStats(r.stats, NO_FACES));
      expect(demoAIBuckets().map((b) => b.key)).toContain(r.aiKey);
    }
    expect(keys.size).toBe(2);
    expect(keys).toContain(DEMO_AI_KEY); // bucket-ul mare = cheia veche, pe care repetiția a umplut-o deja
  });

  it("textul AI nu citează alt scor decât cel de pe ecran", () => {
    const r = demoRun(undefined, constant(0.9)); // 35 + floor(0.9 * 61) = 89, bucket-ul mare (94)
    expect(r.stats.topMosh!.score).toBe(89);
    const aiScore = r.aiStats.topMosh!.score;
    const ai: WrappedAI = {
      persona: "mosh_pit_menace",
      personaLine: `Scor ${aiScore} în pit.`,
      captions: { intro: "i", sets: "s", night: "n", mosh: `Scor ${aiScore}, legendar.`, moments: "m", outro: `Ai bătut ${aiScore}!` },
    };
    const t = demoSlideAI(ai, r.liveMosh, r.scoreSwap)!;
    expect(t.personaLine).toBe("Scor 89 în pit.");
    expect(t.captions!.mosh).toBe("Scor 89, legendar.");
    expect(t.captions!.outro).toBe("Ai bătut 89!");
    // alte cifre rămân neatinse
    expect(demoSlideAI({ ...ai, personaLine: "La 04:12, 194 de poze" }, false, r.scoreSwap)!.personaLine).toBe("La 04:12, 194 de poze");
  });

  it("scor departe de cel scris de AI → caption-ul de mosh se golește (slide-ul își scrie textul local)", () => {
    const r = demoRun(undefined, constant(0)); // 35, bucket-ul mic
    const aiScore = r.aiStats.topMosh!.score;
    const ai: WrappedAI = {
      persona: "night_shift",
      personaLine: "Linie",
      captions: { intro: "i", sets: "s", night: "n", mosh: `Scor ${aiScore}, solid.`, moments: "m", outro: "o" },
    };
    expect(demoSlideAI(ai, r.liveMosh, r.scoreSwap)!.captions!.mosh).toBe("");
  });
});
