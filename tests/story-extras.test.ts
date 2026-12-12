import { describe, expect, it } from "vitest";
import { setTimesOf } from "@/lib/storyExtras";

const set = (firstAt: string) => ({ firstAt: new Date(firstAt) });

describe("setTimesOf", () => {
  it("sortează cronologic: Ziua 3 la 01:00 vine înaintea Zilei 4 la 20:40", () => {
    const sets = [
      set("2026-07-11T20:40:00+03:00"), // Ziua 4, 20:40
      set("2026-07-11T01:00:00+03:00"), // Ziua 3, după miezul nopții
      set("2026-07-10T22:50:00+03:00"), // Ziua 3, 22:50
    ];
    expect(setTimesOf(sets)).toEqual(["22:50", "01:00", "20:40"]);
  });
  it("același moment nu apare de două ori", () => {
    expect(setTimesOf([set("2026-07-10T20:00:00+03:00"), set("2026-07-10T20:00:00+03:00")])).toEqual(["20:00"]);
  });
});

import { buildStoryExtras } from "@/lib/storyExtras";
import type { WrappedStats } from "@/lib/types";

const base: WrappedStats = {
  photoCount: 10,
  videoCount: 1,
  undatedCount: 0,
  inWindowCount: 10,
  daysPresent: [3],
  sets: [],
  topArtist: null,
  mainStageMinutes: 0,
  latestShot: { at: new Date("2026-07-11T04:12:00+03:00"), label: "04:12" },
  earliestShot: null,
  goldenHourCount: 0,
  longestDay: null,
  topMosh: null,
};

describe("buildStoryExtras · mosh", () => {
  it("mosh din clip: fără „0,0 g”, cu „din clip · HH:MM”", () => {
    const x = buildStoryExtras(
      { ...base, topMosh: { score: 80, peakG: 0, at: new Date("2026-07-11T01:22:00+03:00"), song: null, source: "video", mediaId: "v1" } },
      "night_shift",
      "Demo Fest",
    );
    expect(x.moshMeta).toBe("din clip · 01:22");
    expect(x.moshMeta).not.toContain("g");
  });
  it("mosh live: păstrează vârful în g", () => {
    const x = buildStoryExtras(
      { ...base, topMosh: { score: 94, peakG: 4.8, at: new Date("2026-07-11T01:22:00+03:00"), song: null, source: "live" } },
      "night_shift",
      "Demo Fest",
    );
    expect(x.moshMeta).toBe("vârf 4,8 g · 01:22");
  });
});

describe("buildStoryExtras · bara zilei", () => {
  it("ora estimată nu ajunge niciodată la „HH:60”", () => {
    // 04:12 minus 11,205 ore = 16:59,7 → trebuie „17:00”, nu „16:60”
    const x = buildStoryExtras({ ...base, longestDay: { day: 3, hours: 11.205 } }, "night_shift", "Demo Fest");
    expect(x.day?.first).toBe("17:00");
    expect(x.day?.first).not.toMatch(/:60$/);
  });
});

describe("buildStoryExtras · recap (#18)", () => {
  it("0 poze → fără chip de poze", () => {
    const x = buildStoryExtras({ ...base, inWindowCount: 0 }, "night_shift", "Demo Fest");
    expect((x.recap ?? []).some((r) => /poz/.test(r))).toBe(false);
  });
  it("1 poză → singular", () => {
    const x = buildStoryExtras({ ...base, inWindowCount: 1 }, "night_shift", "Demo Fest");
    expect(x.recap).toContain("1 poză");
  });
  it("10 poze → plural", () => {
    expect(buildStoryExtras(base, "night_shift", "Demo Fest").recap).toContain("10 poze");
  });
});

describe("#21 ora în format HH:MM peste tot", () => {
  it("ultima poză la 05:00 rămâne „05:00”, nu „5:00”", () => {
    const x = buildStoryExtras({ ...base, latestShot: { at: new Date("2026-07-11T05:00:00+03:00"), label: "05:00" } }, "night_shift", "Demo Fest");
    expect(x.lastShot).toBe("05:00");
  });
  it("și ora din mosh e cu zero în față", () => {
    const x = buildStoryExtras(
      { ...base, topMosh: { score: 80, peakG: 3.1, at: new Date("2026-07-11T01:05:00+03:00"), song: null, source: "live" } },
      "night_shift",
      "Demo Fest",
    );
    expect(x.moshMeta).toMatch(/· 01:05$/);
  });
});

import { moshMoreRows } from "@/lib/storyExtras";

describe("#22.5 moshMore pe slide-ul mosh", () => {
  it("demo: 14 min, 38 s, 6 valuri", () => {
    expect(moshMoreRows({ minutesInPit: 14, longestSec: 38, waves: 6 })).toEqual([
      { value: "14", label: "minute în pit" },
      { value: "38 s", label: "cel mai lung mosh" },
      { value: "6", label: "valuri" },
    ]);
  });
  it("doar câmpurile > 0; singular la 1", () => {
    expect(moshMoreRows({ minutesInPit: 1, longestSec: 0, waves: 1 })).toEqual([
      { value: "1", label: "minut în pit" },
      { value: "1", label: "val" },
    ]);
  });
  it("lipsă sau tot 0 → nimic", () => {
    expect(moshMoreRows(undefined)).toEqual([]);
    expect(moshMoreRows({ minutesInPit: 0, longestSec: 0, waves: 0 })).toEqual([]);
  });
});
