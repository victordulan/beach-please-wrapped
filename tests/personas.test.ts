import { describe, expect, it } from "vitest";
import { personaFromStats, PERSONA_IDS, PERSONAS } from "@/lib/ai/personas";
import { WrappedAI } from "@/lib/ai/schema";
import type { MoshPeak, SetMatch, WrappedStats } from "@/lib/types";

const at = (iso: string) => new Date(iso);
const shot = (hhmm: string) => ({ at: at(`2026-07-10T${hhmm}:00+03:00`), label: hhmm });

function stats(over: Partial<WrappedStats> = {}): WrappedStats {
  return {
    photoCount: 10,
    videoCount: 0,
    undatedCount: 0,
    inWindowCount: 10,
    daysPresent: [2],
    sets: [],
    topArtist: null,
    mainStageMinutes: 0,
    latestShot: shot("23:00"),
    earliestShot: shot("18:00"),
    goldenHourCount: 0,
    longestDay: null,
    topMosh: null,
    ...over,
  };
}
const mosh = (score: number): MoshPeak => ({ score, peakG: 3, at: at("2026-07-10T23:00:00+03:00"), song: null, source: "live" });
const set = (i: number): SetMatch => ({
  slotId: `s${i}`,
  artist: `A${i}`,
  stageId: "main",
  day: 2,
  mediaIds: [`m${i}`],
  firstAt: at("2026-07-09T22:00:00+03:00"),
  lastAt: at("2026-07-09T22:30:00+03:00"),
  minutes: 30,
});
const noFaces = { selfieShare: 0, groupShare: 0, facesAvailable: false };
const faces = (selfieShare: number, groupShare: number) => ({ selfieShare, groupShare, facesAvailable: true });

describe("personaFromStats", () => {
  it("mosh ≥ 85 → mosh_pit_menace", () => expect(personaFromStats(stats({ topMosh: mosh(85) }), noFaces)).toBe("mosh_pit_menace"));
  it("mosh 84 nu e menace", () => expect(personaFromStats(stats({ topMosh: mosh(84) }), noFaces)).not.toBe("mosh_pit_menace"));
  it("ultima poză 04:12 → night_shift", () => expect(personaFromStats(stats({ latestShot: shot("04:12") }), noFaces)).toBe("night_shift"));
  it("ultima poză 02:59 nu e night_shift", () =>
    expect(personaFromStats(stats({ latestShot: shot("02:59") }), noFaces)).not.toBe("night_shift"));
  it("gașcă ≥ 0.3 → squad_captain", () => expect(personaFromStats(stats(), faces(0, 0.3))).toBe("squad_captain"));
  it("selfie ≥ 0.3 → main_character", () => expect(personaFromStats(stats(), faces(0.3, 0))).toBe("main_character"));
  it("golden hour ≥ 5 → sunset_chaser", () => expect(personaFromStats(stats({ goldenHourCount: 5 }), noFaces)).toBe("sunset_chaser"));
  it("≥ 10 seturi → headliner_hunter", () =>
    expect(personaFromStats(stats({ sets: Array.from({ length: 10 }, (_, i) => set(i)) }), noFaces)).toBe("headliner_hunter"));
  it("altfel → front_row_warrior", () => expect(personaFromStats(stats(), noFaces)).toBe("front_row_warrior"));
  it("precedență: mosh 90 + ultima poză 04:00 → mosh_pit_menace", () =>
    expect(personaFromStats(stats({ topMosh: mosh(90), latestShot: shot("04:00") }), noFaces)).toBe("mosh_pit_menace"));
  it("fără fețe, groupShare 0.9 nu dă squad_captain", () =>
    expect(personaFromStats(stats(), { selfieShare: 0, groupShare: 0.9, facesAvailable: false })).not.toBe("squad_captain"));
  it("statistici goale (fără poze) nu aruncă excepții", () =>
    expect(personaFromStats(stats({ latestShot: null, earliestShot: null, inWindowCount: 0 }), noFaces)).toBe("front_row_warrior"));
});

describe("PERSONAS", () => {
  it("are toate cele 8 id-uri, cu text ≤ 90 caractere", () => {
    expect(PERSONA_IDS).toHaveLength(8);
    for (const id of PERSONA_IDS) expect(PERSONAS[id].defaultLine.length).toBeLessThanOrEqual(90);
  });
});

describe("WrappedAI schema", () => {
  const ok = {
    persona: "night_shift",
    personaLine: "Ultima ta poză e de la ora la care alții se trezesc.",
    captions: { intro: "a", sets: "b", night: "c", mosh: "d", moments: "e", outro: "f" },
  };
  it("acceptă un răspuns valid", () => expect(WrappedAI.safeParse(ok).success).toBe(true));
  it("respinge persona din afara listei", () =>
    expect(WrappedAI.safeParse({ ...ok, persona: "dj_legend" }).success).toBe(false));
  it("respinge personaLine de 120 de caractere", () =>
    expect(WrappedAI.safeParse({ ...ok, personaLine: "x".repeat(120) }).success).toBe(false));
  it("respinge o legendă de 81 de caractere", () =>
    expect(WrappedAI.safeParse({ ...ok, captions: { ...ok.captions, intro: "x".repeat(81) } }).success).toBe(false));
});
