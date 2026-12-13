import { describe, it, expect } from "vitest";
import { buildWrappedStats } from "@/lib/stats";
import { matchMedia } from "@/lib/timetable";
import type { CapturedMedia, MoshPeak } from "@/lib/types";

const f = {} as File;
const photo = (id: string, iso: string | null): CapturedMedia => ({
  id,
  file: f,
  kind: "photo",
  capturedAt: iso ? new Date(iso) : null,
  timeSource: iso ? "exif" : "none",
});
const peak = (score: number): MoshPeak => ({ score, peakG: 3, at: new Date("2026-07-10T00:10:00+03:00"), song: null, source: "live" });

describe("buildWrappedStats", () => {
  const media = [
    photo("a", "2026-07-09T20:30:00+03:00"),
    photo("b", "2026-07-09T22:40:00+03:00"),
    photo("c", "2026-07-10T04:12:00+03:00"),
    photo("aug", "2026-08-02T15:00:00+03:00"),
    photo("x", null),
  ];
  const s = buildWrappedStats(media, matchMedia(media), []);

  it("numără pozele", () => {
    expect(s.photoCount).toBe(5);
    expect(s.videoCount).toBe(0);
    expect(s.inWindowCount).toBe(3);
    expect(s.undatedCount).toBe(1);
  });
  it("ziua 2 (04:12 pe 10 iulie ține de 9 iulie)", () => expect(s.daysPresent).toEqual([2]));
  it("cea mai târzie poză e 04:12, cea mai devreme 20:30", () => {
    expect(s.latestShot?.label).toBe("04:12");
    expect(s.earliestShot?.label).toBe("20:30");
  });
  it("golden hour: o poză între 20:00 și 21:15", () => expect(s.goldenHourCount).toBe(1));
  it("cea mai lungă zi: 20:30 → 04:12 = 7.7 ore", () => expect(s.longestDay).toEqual({ day: 2, hours: 7.7 }));
  it("seturile vin din potrivire", () => {
    expect(s.sets.length).toBeGreaterThan(0);
    expect(s.topArtist).not.toBeNull();
  });
});

describe("cazuri limită", () => {
  it("listă goală → fără excepții", () => {
    const s = buildWrappedStats([], [], []);
    expect(s.inWindowCount).toBe(0);
    expect(s.topArtist).toBeNull();
    expect(s.latestShot).toBeNull();
    expect(s.earliestShot).toBeNull();
    expect(s.longestDay).toBeNull();
    expect(s.daysPresent).toEqual([]);
    expect(s.topMosh).toBeNull();
  });
  it("cel mai mare mosh: 72 și 91 → 91", () => {
    expect(buildWrappedStats([], [], [peak(72), peak(91)]).topMosh?.score).toBe(91);
  });
  it("topArtist: după minute (lib/rank), nu după poze; la egalitate de minute, mai multe poze", () => {
    const mk = (artist: string, n: number, minutes: number, stageId = "essence") => ({
      slotId: artist, artist, stageId, day: 2, mediaIds: Array.from({ length: n }, (_, i) => `${artist}${i}`),
      firstAt: new Date("2026-07-09T22:00:00+03:00"), lastAt: new Date("2026-07-09T22:30:00+03:00"), minutes,
    });
    const s = buildWrappedStats([], [mk("X", 2, 20), mk("Y", 2, 50, "main"), mk("Z", 1, 90)], []);
    expect(s.topArtist).toBe("Z");
    expect(s.mainStageMinutes).toBe(50);
    expect(buildWrappedStats([], [mk("X", 2, 50), mk("Y", 5, 50)], []).topArtist).toBe("Y");
  });
});
