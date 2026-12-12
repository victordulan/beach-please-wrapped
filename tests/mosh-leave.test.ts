import { describe, expect, it } from "vitest";
import { lateSong, leaveOutcome, SONG_GRACE_MS, type SessionBest, withEndSong } from "@/lib/mosh/leave";
import type { SavedMoshPeak } from "@/lib/mosh/sessions";
import type { MoshSessionStats } from "@/lib/mosh/session";

const stats: MoshSessionStats = { measuredMs: 3000, longestMoshMs: 2000, waves: 1, peak: 68, gaps: [], gapCount: 0 };
const AT = new Date("2026-12-13T11:02:00Z");
const SONG = { artist: "Artist A", title: "Piesa A", startedAt: 1 };
const best = (score: number, song: SessionBest["song"] = null): SessionBest => ({ score, peakG: 2.5, at: AT, song });
const old = (score: number, song: SavedMoshPeak["song"] = null): SavedMoshPeak => ({
  score,
  peakG: 4.1,
  at: new Date("2026-12-12T20:00:00Z"),
  song,
  source: "live",
});

describe("leaveOutcome: regresie (aceeași logică de vârf/scor/record ca leavePit)", () => {
  it("sesiune cu melodie la vârf: salvează vârful cu melodia (estimated false) și e record nou", () => {
    const o = leaveOutcome(best(68, SONG), stats, null);
    expect(o.peak).toEqual({
      score: 68,
      peakG: 2.5,
      at: AT,
      song: { artist: "Artist A", title: "Piesa A", estimated: false },
      source: "live",
      session: stats,
    });
    expect(o.mine).toEqual({ score: 68, peakG: 2.5, song: { artist: "Artist A", title: "Piesa A" } });
    expect(o.record).toEqual(o.mine);
    expect(o.score).toBe(68);
    expect(o.newRecord).toBe(true);
  });
  it("sesiune fără melodie: vârful se salvează cu song null", () => {
    const o = leaveOutcome(best(68), stats, null);
    expect(o.peak?.song).toBeNull();
    expect(o.mine?.song).toBeNull();
  });
  it("sesiune de 0: nu se salvează nimic, nu e record", () => {
    const o = leaveOutcome(best(0), stats, null);
    expect(o.peak).toBeNull();
    expect(o.mine).toEqual({ score: 0, peakG: 2.5, song: null });
    expect(o.newRecord).toBe(false);
    expect(o.score).toBe(0);
  });
  it("fără vârf deloc (bestRef null): nimic salvat, scor 0, recordul vechi rămâne", () => {
    const o = leaveOutcome(null, stats, old(95));
    expect(o.peak).toBeNull();
    expect(o.mine).toBeNull();
    expect(o.score).toBe(0);
    expect(o.newRecord).toBe(false);
    expect(o.record).toEqual({ score: 95, peakG: 4.1, song: null });
  });
  it("recordul vechi mai mare rămâne afișat, cu melodia lui", () => {
    const o = leaveOutcome(best(40), stats, old(95, { artist: "B", title: "T", estimated: false }));
    expect(o.record).toEqual({ score: 95, peakG: 4.1, song: { artist: "B", title: "T" } });
    expect(o.newRecord).toBe(false);
    expect(o.score).toBe(40);
    expect(o.peak?.score).toBe(40);
  });
  it("egal cu recordul vechi: se arată sesiunea, dar nu e record nou", () => {
    const o = leaveOutcome(best(95), stats, old(95));
    expect(o.record).toEqual(o.mine);
    expect(o.newRecord).toBe(false);
  });
});

describe("D4: jurat intrat târziu, melodia ajunge după vârf (retrimiterea /stage e la câteva secunde)", () => {
  it("vârf fără melodie, dar la ieșire se știe una: se atașează, marcată „pe final”", () => {
    const o = leaveOutcome(best(68), stats, null, SONG);
    expect(o.peak?.song).toEqual({ artist: "Artist A", title: "Piesa A", estimated: true });
    expect(o.peak?.songAtEnd).toBe(true);
    expect(o.mine?.song).toEqual({ artist: "Artist A", title: "Piesa A", atEnd: true });
    expect(o.record).toEqual(o.mine);
    expect(o.awaitSong).toBe(false);
    // restul rămâne identic
    expect(o.score).toBe(68);
    expect(o.newRecord).toBe(true);
    expect(o.peak?.score).toBe(68);
  });
  it("melodia știută la vârf rămâne, chiar dacă la ieșire cântă alta", () => {
    const o = leaveOutcome(best(68, SONG), stats, null, { artist: "C", title: "Alta", startedAt: 2 });
    expect(o.peak?.song).toEqual({ artist: "Artist A", title: "Piesa A", estimated: false });
    expect(o.peak?.songAtEnd).toBeUndefined();
    expect(o.mine?.song).toEqual({ artist: "Artist A", title: "Piesa A" });
    expect(o.awaitSong).toBe(false);
  });
  it("nicio melodie (sau oprită cu „Oprește”, deci null): song null și așteptăm puțin una", () => {
    const o = leaveOutcome(best(68), stats, null, null);
    expect(o.peak?.song).toBeNull();
    expect(o.mine?.song).toBeNull();
    expect(o.awaitSong).toBe(true);
  });
  it("melodie cu titlu gol nu se atașează", () => {
    const o = leaveOutcome(best(68), stats, null, { artist: "", title: "", startedAt: 1 });
    expect(o.peak?.song).toBeNull();
    expect(o.awaitSong).toBe(true);
  });
  it("sesiune de 0: nu așteptăm melodie (nu s-a salvat nimic)", () => {
    expect(leaveOutcome(best(0), stats, null, SONG).awaitSong).toBe(false);
    expect(leaveOutcome(best(0), stats, null, SONG).peak).toBeNull();
    expect(leaveOutcome(null, stats, null, SONG).awaitSong).toBe(false);
  });
  it("recordul vechi mai mare rămâne afișat neatins; doar vârful sesiunii primește melodia", () => {
    const o = leaveOutcome(best(40), stats, old(95), SONG);
    expect(o.record).toEqual({ score: 95, peakG: 4.1, song: null });
    expect(o.peak?.song?.title).toBe("Piesa A");
  });
  it("un record vechi salvat cu melodia de final o arată tot ca „pe final”", () => {
    const prev = { ...old(95, { artist: "B", title: "T", estimated: true }), songAtEnd: true as const };
    expect(leaveOutcome(best(40), stats, prev).record?.song).toEqual({ artist: "B", title: "T", atEnd: true });
  });
});

describe("lateSong: now_playing primit imediat după ieșire", () => {
  const LEFT = 1_000_000;
  it("în fereastra de grație: melodia, marcată „pe final”", () => {
    expect(lateSong(SONG, LEFT, LEFT + 4000)).toEqual({ artist: "Artist A", title: "Piesa A", atEnd: true });
    expect(lateSong(SONG, LEFT, LEFT + SONG_GRACE_MS)).not.toBeNull();
  });
  it("după fereastră: nimic", () => {
    expect(lateSong(SONG, LEFT, LEFT + SONG_GRACE_MS + 1)).toBeNull();
  });
  it("„Oprește” (null sau titlu gol): nimic", () => {
    expect(lateSong(null, LEFT, LEFT + 1000)).toBeNull();
    expect(lateSong({ artist: "X", title: "", startedAt: 1 }, LEFT, LEFT + 1000)).toBeNull();
  });
  it("withEndSong pune melodia pe card fără să schimbe scorul", () => {
    const b = { score: 68, peakG: 2.5, song: null };
    expect(withEndSong(b, { artist: "A", title: "T", atEnd: true })).toEqual({
      score: 68,
      peakG: 2.5,
      song: { artist: "A", title: "T", atEnd: true },
    });
  });
});
