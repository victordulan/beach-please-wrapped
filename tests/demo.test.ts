import { describe, expect, it } from "vitest";
import { reviveSets } from "@/lib/demo";

const raw = (slotId: string, artist: string, firstAt: string, minutes = 40) => ({
  slotId,
  artist,
  stageId: "main",
  day: 3,
  mediaIds: ["a"],
  firstAt,
  lastAt: new Date(new Date(firstAt).getTime() + minutes * 60_000).toISOString(),
  minutes,
});

describe("reviveSets (demo, #9)", () => {
  it("un singur set în JSON → 14 copii eșalonate (JSON-ul vechi)", () => {
    const sets = reviveSets([raw("d", "Yeat", "2026-07-11T01:00:00+03:00")]);
    expect(sets).toHaveLength(14);
    expect(new Set(sets.map((s) => s.slotId)).size).toBe(14);
    expect(sets[1].firstAt.getTime() - sets[0].firstAt.getTime()).toBe(45 * 60_000);
  });

  it("mai multe seturi în JSON → exact seturile din JSON, cu artiștii și orele lor", () => {
    const sets = reviveSets([
      raw("a", "A", "2026-07-09T20:00:00+03:00"),
      raw("b", "B", "2026-07-10T22:30:00+03:00", 60),
    ]);
    expect(sets.map((s) => s.artist)).toEqual(["A", "B"]);
    expect(sets[1].firstAt).toBeInstanceOf(Date);
    expect(sets[1].firstAt.toISOString()).toBe(new Date("2026-07-10T22:30:00+03:00").toISOString());
    expect(sets[1].lastAt.getTime() - sets[1].firstAt.getTime()).toBe(60 * 60_000);
  });
});
