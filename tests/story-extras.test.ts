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
