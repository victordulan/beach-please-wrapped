import { describe, expect, it } from "vitest";
import { DEMO, reviveSets } from "@/lib/demo";
import { FESTIVAL_BRAND } from "@/lib/festival";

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

describe("numele festivalului dintr-un singur loc (#12)", () => {
  it("demo-ul ia numele, ediția următoare și presale-ul din data/festival.json", () => {
    expect(DEMO.festivalName).toBe(FESTIVAL_BRAND.name);
    expect(DEMO.nextEdition).toBe(FESTIVAL_BRAND.nextEdition);
    expect(DEMO.presaleUrl).toBe(FESTIVAL_BRAND.presaleUrl);
  });
});

describe("demo-ul arată feature-urile noi (juriul vede doar ?demo)", () => {
  // import local: buildSlides trage lib/festival, ca și restul testului
  it("mosh cu sesiune (moshMore), quiz pe seturi și card-rezumat", async () => {
    const { buildSlides } = await import("@/lib/slides");
    const slides = buildSlides(DEMO.stats, "front_row_warrior", null, {
      festivalName: DEMO.festivalName,
      nextEdition: DEMO.nextEdition,
    });
    expect(slides.find((s) => s.key === "mosh")?.moshMore).toEqual({ minutesInPit: 14, longestSec: 38, waves: 6 });
    expect(slides.find((s) => s.key === "sets")?.quiz?.options).toHaveLength(3);
    expect(slides.find((s) => s.summary)?.summary?.topSets.length).toBeGreaterThan(0);
  });
});
