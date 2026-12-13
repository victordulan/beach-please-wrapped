// Juriu, 13 dec: „contribuția AI-ului mai evidentă, cu momente concrete din festivalul omului”.
// momentsPayload (ce pleacă la Claude, anonim: Art. 9.5) și verificarea faptelor din textele întoarse (checkLine).
import { describe, expect, it } from "vitest";
import { checkLine, factsOf, momentsPayload } from "@/lib/ai/moments";
import { DEMO } from "@/lib/demo";
import { demoGalleryRun } from "@/lib/demoRandom";
import { rankArtists } from "@/lib/rank";
import { SLOTS } from "@/lib/timetable";
import type { AnalyzeRequest } from "@/lib/ai/schema";
import type { SetMatch, WrappedStats } from "@/lib/types";

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = /^(luni|marți|miercuri|joi|vineri|sâmbătă|duminică)( noaptea)?$/;
const ARTISTS = [...new Set(SLOTS.map((s) => s.artist))];

/** Un set la ora locală dată (iulie = UTC+3). */
const set = (artist: string, day: number, startUtc: string, endUtc: string, minutes: number, photos = 3): SetMatch => ({
  slotId: `s-${artist}-${day}`,
  artist,
  stageId: "main",
  day,
  mediaIds: Array.from({ length: photos }, (_, k) => `m-${artist}-${k}`),
  firstAt: new Date(startUtc),
  lastAt: new Date(endUtc),
  minutes,
});

const [A, B, C, D] = ARTISTS;
const STATS: WrappedStats = {
  photoCount: 40,
  videoCount: 2,
  undatedCount: 0,
  inWindowCount: 42,
  daysPresent: [2, 3],
  sets: [
    set(A, 2, "2026-07-09T18:40:00Z", "2026-07-09T19:20:00Z", 40),
    set(B, 3, "2026-07-10T20:10:00Z", "2026-07-10T21:20:00Z", 70),
    set(C, 3, "2026-07-10T22:00:00Z", "2026-07-10T22:30:00Z", 30),
  ],
  topArtist: B,
  mainStageMinutes: 140,
  latestShot: { at: new Date("2026-07-10T22:25:00Z"), label: "01:25" },
  earliestShot: { at: new Date("2026-07-09T18:40:00Z"), label: "21:40" },
  goldenHourCount: 4,
  longestDay: { day: 3, hours: 11.5, firstAt: new Date("2026-07-10T13:55:00Z"), lastAt: new Date("2026-07-10T22:25:00Z") },
  topMosh: { score: 93.6, peakG: 4.1, at: new Date("2026-07-10T22:22:00Z"), song: { artist: C, title: "Breathe", estimated: false }, source: "live" },
};

describe("momentsPayload: momentele concrete, doar cifre, ore și nume din program", () => {
  const p = momentsPayload(STATS);

  it("seturile de top după minute (același clasament ca pe ecran), cu ziua și ora primei poze", () => {
    expect(p.topSets.map((t) => t.artist)).toEqual(rankArtists(STATS.sets).slice(0, 3).map((r) => r.artist));
    expect(p.topSets[0]).toEqual({ artist: B, minutes: 70, day: "vineri", firstPhoto: "23:10" });
  });

  it("primul set, ultima poză (cu ce cânta atunci), cea mai lungă zi, ora de aur, numărători", () => {
    expect(p.firstSet).toEqual({ artist: A, day: "joi", firstPhoto: "21:40" });
    expect(p.lastShot).toEqual({ day: "vineri noaptea", at: "01:25", artist: C });
    expect(p.longestDay).toEqual({ day: "vineri", hours: 11.5, from: "16:55", to: "01:25" });
    expect(p.goldenHour).toBe(4);
    expect(p.setsCount).toBe(3);
    expect(p.daysCount).toBe(2);
  });

  it("mosh: scor rotunjit, ziua și ora, artistul și piesa exactă", () => {
    expect(p.mosh).toEqual({ score: 94, day: "vineri noaptea", at: "01:22", artist: C, song: "Breathe", songEstimated: false });
  });

  it("vârf din Mosh Mode măsurat azi: „azi”; piesa estimată nu se spune (ca pe card)", () => {
    const now = new Date("2026-12-13T01:00:00Z");
    const today = { ...STATS, topMosh: { ...STATS.topMosh!, at: new Date("2026-12-13T00:31:00Z"), song: { artist: C, title: "Breathe", estimated: true } } };
    expect(momentsPayload(today, now).mosh).toEqual({ score: 94, day: "azi", at: "02:31", artist: null, song: null, songEstimated: false });
    const exact = { ...today, topMosh: { ...today.topMosh, song: { artist: C, title: "Breathe", estimated: false } } };
    expect(momentsPayload(exact, now).mosh).toMatchObject({ day: "azi", artist: C, song: "Breathe" });
  });

  it("fără mosh (sau scor 0), fără poze, fără seturi: câmpurile goale, nu inventate", () => {
    const empty: WrappedStats = { ...STATS, sets: [], latestShot: null, longestDay: null, topMosh: null, goldenHourCount: 0, daysPresent: [] };
    const q = momentsPayload(empty);
    expect(q).toEqual({ setsCount: 0, daysCount: 0, firstSet: null, topSets: [], lastShot: null, longestDay: null, mosh: null, goldenHour: 0 });
    expect(momentsPayload({ ...STATS, topMosh: { ...STATS.topMosh!, score: 0.4 } }).mosh).toBeNull();
  });

  it("titlul de piesă blocat (înjurătură) nu pleacă", () => {
    const bad = { ...STATS, topMosh: { ...STATS.topMosh!, song: { artist: C, title: "F*ck", estimated: false } } };
    expect(momentsPayload(bad).mosh).toMatchObject({ song: null, artist: C });
  });

  it("anonim (Art. 9.5): fără id-uri de poze, fișiere sau date calendaristice; formate fixe", () => {
    for (const st of [DEMO.stats, demoGalleryRun(() => 0.37).stats, demoGalleryRun(() => 0.81).stats, STATS]) {
      const q = momentsPayload(st);
      const json = JSON.stringify(q);
      expect(json).not.toMatch(/demo-|m-|\.jpe?g|2026|iulie/i);
      for (const t of [q.firstSet, ...q.topSets]) if (t) expect(t.day === null || DAY.test(t.day)).toBe(true);
      for (const t of [q.firstSet?.firstPhoto, ...q.topSets.map((x) => x.firstPhoto), q.lastShot?.at, q.mosh?.at, q.longestDay?.from, q.longestDay?.to]) {
        if (t != null) expect(t).toMatch(HHMM);
      }
      expect(q.topSets.length).toBeLessThanOrEqual(3);
      expect(json.length).toBeLessThan(1500);
    }
  });
});

describe("checkLine: un moment scris de AI folosește doar ce e în date", () => {
  const stats = {
    sets: [A, B, C],
    topArtist: B,
    latestShot: "01:25",
    goldenHourCount: 4,
    topMoshScore: 94,
    daysPresent: 2,
    selfieShare: null,
    groupShare: null,
    suggestedPersona: "night_shift",
    moments: momentsPayload(STATS),
  } satisfies AnalyzeRequest["stats"];
  const facts = factsOf(stats);
  const ok = (t: string) => checkLine(t, facts, ARTISTS);

  it("acceptă momentele adevărate (ore, scoruri, minute în mai multe forme, zile, nume și piese din date)", () => {
    expect(ok(`Vineri noaptea, la 01:22, pe „Breathe”, ai dat 94 în pit.`)).toBe(true);
    expect(ok(`Ai stat cam 1h 10m la ${B}, cel mai lung set al tău.`)).toBe(true);
    expect(ok(`Cam 70 de minute la ${B}, vineri.`)).toBe(true);
    expect(ok(`O oră și 10 minute la ${B}.`)).toBe(true);
    expect(ok("Ultima poză: 01:25, vineri noaptea.")).toBe(true);
    expect(ok("Vineri ai ținut 11,5 ore, de la 16:55 la 1:25.")).toBe(true);
    expect(ok("Aproape 12 ore în picioare vineri.")).toBe(true);
    expect(ok("4 poze la ora de aur și 3 seturi în 2 zile.")).toBe(true);
    expect(ok("94 din 100 în pit.")).toBe(true);
    expect(ok("Ai început joi, la 21:40, fără să știi ce urmează.")).toBe(true);
  });

  it("respinge cifrele, orele și zilele inventate", () => {
    expect(ok("Vineri noaptea ai dat 97 în pit.")).toBe(false);
    expect(ok("Ultima poză: 03:40, vineri noaptea.")).toBe(false);
    expect(ok("Sâmbătă, la 01:22, ai dat 94 în pit.")).toBe(false);
    expect(ok("Ai fost la 9 seturi.")).toBe(false);
    expect(ok("Ediția din 2026 a fost a ta.")).toBe(false);
  });

  it("respinge artiștii din program care nu sunt în datele omului și piesele inventate (între ghilimele)", () => {
    expect(ok(`Ai stat cam 1h 10m la ${D}.`)).toBe(false);
    expect(ok("Pe „Alt Titlu”, ai dat 94 în pit.")).toBe(false);
    expect(ok(`Pe „${C}”, ai dat 94.`)).toBe(true); // artistul din date, între ghilimele: ok
  });

  it("respinge textele goale sau prea lungi", () => {
    expect(ok("")).toBe(false);
    expect(ok("   ")).toBe(false);
    expect(ok("a".repeat(121))).toBe(false);
  });

  it("fără `moments` (client vechi): faptele vin din statisticile de bază", () => {
    const { moments: _m, ...base } = stats;
    const f = factsOf(base);
    expect(checkLine("Ultima poză la 01:25 și 94 în pit.", f, ARTISTS)).toBe(true);
    expect(checkLine("Ai dat 95 în pit.", f, ARTISTS)).toBe(false);
  });
});
