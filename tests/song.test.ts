import { describe, it, expect } from "vitest";
import { songAt, guessSongAt } from "@/lib/mosh/song";
import { SETLISTS, slotById } from "@/lib/timetable";
import type { SetSlot } from "@/lib/types";

const slot: SetSlot = { id: "T", artist: "Artist T", stageId: "main", day: 2, start: "2026-07-09T22:00:00+03:00", end: "2026-07-10T00:00:00+03:00", confidence: "high" };
const list = ["S1", "S2", "S3", "S4", "S5"];
const at = (hhmm: string, date = "2026-07-09") => new Date(`${date}T${hhmm}:00+03:00`);

describe("songAt", () => {
  it("22:00 → titlul 1", () => expect(songAt(slot, list, at("22:00"))).toEqual({ artist: "Artist T", title: "S1", estimated: true }));
  it("22:07 → titlul 3", () => expect(songAt(slot, list, at("22:07"))?.title).toBe("S3"));
  it("23:59 → titlul 5 (limitat)", () => expect(songAt(slot, list, at("23:59"))?.title).toBe("S5"));
  it("00:15 a doua zi (după set, peste 10 min) → null", () => expect(songAt(slot, list, at("00:15", "2026-07-10"))).toBeNull());
  it("fără setlist → title gol", () => expect(songAt(slot, undefined, at("22:10"))).toEqual({ artist: "Artist T", title: "", estimated: true }));
  it("21:30 → null", () => expect(songAt(slot, list, at("21:30"))).toBeNull());
  it("21:55 (toleranță) → titlul 1", () => expect(songAt(slot, list, at("21:55"))?.title).toBe("S1"));
});

describe("guessSongAt (programul real)", () => {
  it("#17: 11 iul 23:10 → artistul care cânta atunci, nu setul de pe Main terminat la 23:05", () => {
    const g = guessSongAt(new Date("2026-07-11T23:10:00+03:00"));
    expect(g?.artist).toBeTruthy();
    expect(g?.artist).not.toBe(slotById("d4-main-2205")?.artist);
  });
  it("Sheck Wes, 12 iulie 03:50 → prima piesă din setlist", () => {
    const g = guessSongAt(new Date("2026-07-12T03:50:00+03:00"));
    expect(g?.artist).toBe(slotById("d4-main-0350")?.artist);
    expect(g?.title).toBe(SETLISTS["d4-main-0350"][0]);
    expect(g?.estimated).toBe(true);
  });
  it("10 iulie 10:00 (fără concerte) → null", () => expect(guessSongAt(new Date("2026-07-10T10:00:00+03:00"))).toBeNull());
});
