// Victor, 13 dec: în „Vezi un Wrapped demo” TOTUL e aleatoriu la fiecare rulare (poze, seturi, minute, badge-ul de
// festivalier, mosh, brățara), printr-o galerie fictivă trecută prin pipeline-ul real. Fluxurile reale nu trec pe aici.
import { describe, expect, it } from "vitest";
import { DEMO_PERSONAS, demoGalleryRun } from "@/lib/demoRandom";
import { personaFromStats } from "@/lib/ai/personas";
import { MAIN_STAGE_ID } from "@/lib/festival";
import { buildSlides } from "@/lib/slides";
import { buildStoryExtras, isDemoStats } from "@/lib/storyExtras";
import { slotById } from "@/lib/timetable";

const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };
const MIN = 60_000;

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

const runs = Array.from({ length: 120 }, (_, k) => demoGalleryRun(seeded(k + 1)));

describe("demoGalleryRun", () => {
  it("seturi reale din program, fără suprapuneri, minute între 15 și (setul întreg − 7)", () => {
    for (const { stats } of runs) {
      expect(stats.sets.length).toBeGreaterThanOrEqual(4);
      const sorted = [...stats.sets].sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime());
      for (let k = 0; k < sorted.length; k++) {
        const x = sorted[k];
        const slot = slotById(x.slotId)!;
        expect(slot).toBeTruthy();
        expect(x.artist).toBe(slot.artist);
        const len = (new Date(slot.end).getTime() - new Date(slot.start).getTime()) / MIN;
        expect(x.minutes).toBeGreaterThanOrEqual(Math.min(15, Math.max(5, len - 7)));
        expect(x.minutes).toBeLessThanOrEqual(Math.max(5, len - 7));
        expect(x.firstAt.getTime()).toBeGreaterThanOrEqual(new Date(slot.start).getTime());
        expect(x.lastAt.getTime()).toBeLessThanOrEqual(new Date(slot.end).getTime());
        expect(x.lastAt.getTime() - x.firstAt.getTime()).toBe(x.minutes * MIN);
        if (k > 0) expect(x.firstAt.getTime()).toBeGreaterThanOrEqual(sorted[k - 1].lastAt.getTime());
      }
    }
  });

  it("cifrele se leagă: main stage = Σ minute acolo, artiști ≥ 3, fără egalitate pe locul 1", () => {
    for (const { stats } of runs) {
      expect(stats.mainStageMinutes).toBe(stats.sets.filter((x) => x.stageId === MAIN_STAGE_ID).reduce((n, x) => n + x.minutes, 0));
      const by = new Map<string, number>();
      for (const x of stats.sets) by.set(x.artist, (by.get(x.artist) ?? 0) + x.minutes);
      expect(by.size).toBeGreaterThanOrEqual(3);
      const [a, b] = [...by.values()].sort((p, q) => q - p);
      expect(a).not.toBe(b);
      expect(stats.photoCount + stats.videoCount).toBeGreaterThanOrEqual(stats.inWindowCount);
      expect(stats.daysPresent.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("variază de la o rulare la alta: poze, seturi, scor, persona, brățara", () => {
    const uniq = <T,>(f: (r: (typeof runs)[number]) => T) => new Set(runs.map((r) => JSON.stringify(f(r)))).size;
    expect(uniq((r) => r.stats.photoCount)).toBeGreaterThan(30);
    expect(uniq((r) => r.stats.sets.map((x) => x.slotId))).toBeGreaterThan(100);
    expect(uniq((r) => r.stats.topMosh?.score)).toBeGreaterThan(30);
    expect(uniq((r) => r.wristband)).toBeGreaterThan(30);
    const personas = new Set(runs.map((r) => personaFromStats(r.stats, NO_FACES)));
    for (const p of DEMO_PERSONAS) expect(personas.has(p)).toBe(true);
  });

  it("mosh 35–95, melodia din setul în care erai, vârful în g crește cu scorul", () => {
    for (const { stats } of runs) {
      const m = stats.topMosh!;
      expect(m.score).toBeGreaterThanOrEqual(35);
      expect(m.score).toBeLessThanOrEqual(95);
      expect(m.peakG).toBeGreaterThan(1);
      const inSet = stats.sets.find((x) => m.at.getTime() >= x.firstAt.getTime() && m.at.getTime() <= x.lastAt.getTime());
      expect(inSet).toBeTruthy();
      expect(m.song?.artist).toBe(inSet!.artist);
    }
  });

  it("e recunoscut ca demo (eticheta „Simulat”) și construiește story-ul fără erori", () => {
    for (const r of runs.slice(0, 30)) {
      expect(isDemoStats(r.stats)).toBe(true);
      const persona = personaFromStats(r.stats, NO_FACES);
      expect(() => buildStoryExtras(r.stats, persona, "Demo")).not.toThrow();
      const slides = buildSlides(r.stats, persona, null, { festivalName: "Demo", nextEdition: "2027", badges: r.badges.night, otherBadges: r.badges.other, wristband: r.wristband });
      expect(slides.find((s) => s.key === "wristband")).toBeTruthy();
    }
  });

  it("brățara: intrări cel puțin cât zilele, reîncărcări ≥ 1", () => {
    for (const { stats, wristband } of runs) {
      expect(wristband.entries).toBeGreaterThanOrEqual(stats.daysPresent.length);
      expect(wristband.topUps).toBeGreaterThanOrEqual(1);
      expect(typeof wristband.topSpend).toBe("string");
    }
  });
});
