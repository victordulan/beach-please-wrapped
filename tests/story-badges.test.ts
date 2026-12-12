import { describe, expect, it } from "vitest";
import { splitBadges } from "@/lib/wrapped/story";
import type { CapturedMedia } from "@/lib/types";

const media = (id: string, at: string): CapturedMedia => ({ id, file: new File([""], id), kind: "photo", capturedAt: new Date(at), timeSource: "exif" });
const badge = { id: "carti", title: "Ai rezistat până la Carti", start: "2026-07-11T04:45:00+03:00", end: "2026-07-11T05:35:00+03:00" };

describe("splitBadges (W2 e2e: badge-ul Carti nu se pierde când noaptea lui nu e cea mai lungă zi)", () => {
  const ms = [
    media("a", "2026-07-09T15:00:00+03:00"),
    media("b", "2026-07-10T06:30:00+03:00"), // ziua 2: 15,5 h, cea mai lungă
    media("c", "2026-07-10T14:00:00+03:00"),
    media("d", "2026-07-11T05:00:00+03:00"), // Carti, ziua 3
  ];
  it("badge-ul din altă zi trece în `other`, nu dispare", () => {
    const stats = { longestDay: { firstAt: new Date("2026-07-09T15:00:00+03:00"), lastAt: new Date("2026-07-10T06:30:00+03:00") } };
    expect(splitBadges(stats, ms, [badge])).toEqual({ night: [], other: ["Ai rezistat până la Carti"] });
  });
  it("badge-ul din cea mai lungă zi rămâne pe slide-ul zilei", () => {
    const stats = { longestDay: { firstAt: new Date("2026-07-10T14:00:00+03:00"), lastAt: new Date("2026-07-11T05:00:00+03:00") } };
    expect(splitBadges(stats, ms, [badge])).toEqual({ night: ["Ai rezistat până la Carti"], other: [] });
  });
});
