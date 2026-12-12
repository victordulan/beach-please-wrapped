import { describe, expect, it } from "vitest";
import { leaveOutcome, type SessionBest } from "@/lib/mosh/leave";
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
