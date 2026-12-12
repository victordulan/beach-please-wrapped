import { describe, it, expect } from "vitest";
import { festivalDay, inWindow, makeTimetable, SLOTS, SETLISTS, FESTIVAL } from "@/lib/timetable";
import type { SetSlot } from "@/lib/types";

const at = (s: string) => new Date(s);

// Sloturi de test (nu programul real).
const A: SetSlot = { id: "A", artist: "Artist A", stageId: "main", day: 2, start: "2026-07-09T22:00:00+03:00", end: "2026-07-09T23:30:00+03:00", confidence: "high" };
const B: SetSlot = { id: "B", artist: "Artist B", stageId: "essence", day: 2, start: "2026-07-09T22:30:00+03:00", end: "2026-07-09T23:30:00+03:00", confidence: "high" };
const C: SetSlot = { id: "C", artist: "Artist C", stageId: "main", day: 3, start: "2026-07-11T00:45:00+03:00", end: "2026-07-11T02:00:00+03:00", confidence: "high" };
const tt = makeTimetable([B, C, A]);

describe("festivalDay", () => {
  it("11 iulie 01:30 → ziua 3", () => expect(festivalDay(at("2026-07-11T01:30:00+03:00"))).toBe(3));
  it("8 iulie 13:00 → ziua 1", () => expect(festivalDay(at("2026-07-08T13:00:00+03:00"))).toBe(1));
  it("13 iulie 09:00 → null", () => expect(festivalDay(at("2026-07-13T09:00:00+03:00"))).toBeNull());
  it("10 iulie 10:00 (între zile) → null", () => expect(festivalDay(at("2026-07-10T10:00:00+03:00"))).toBeNull());
});

describe("inWindow", () => {
  it("8 iulie 11:59 → false", () => expect(inWindow(at("2026-07-08T11:59:00+03:00"))).toBe(false));
  it("13 iulie 07:59 → true", () => expect(inWindow(at("2026-07-13T07:59:00+03:00"))).toBe(true));
});

describe("slotsAt", () => {
  it("#17: setul care cântă efectiv bate setul de pe Main Stage prins doar de toleranță", () => {
    const D: SetSlot = { id: "D", artist: "Artist D", stageId: "main", day: 4, start: "2026-07-11T22:05:00+03:00", end: "2026-07-11T23:05:00+03:00", confidence: "high" };
    const E: SetSlot = { id: "E", artist: "Artist E", stageId: "essence", day: 4, start: "2026-07-11T22:15:00+03:00", end: "2026-07-11T23:15:00+03:00", confidence: "high" };
    expect(makeTimetable([D, E]).slotsAt(at("2026-07-11T23:10:00+03:00"))[0].id).toBe("E");
  });
  it("#17 programul real: 11 iul 23:10 → un set care cânta la 23:10 (nu cel terminat la 23:05)", () => {
    const real = makeTimetable(SLOTS);
    const t = at("2026-07-11T23:10:00+03:00");
    const first = real.slotsAt(t)[0];
    expect(first.id).not.toBe("d4-main-2205");
    expect(new Date(first.start).getTime()).toBeLessThanOrEqual(t.getTime());
    expect(new Date(first.end).getTime()).toBeGreaterThan(t.getTime());
  });
  it("9 iulie 22:45 → [A, B]", () =>
    expect(tt.slotsAt(at("2026-07-09T22:45:00+03:00")).map((s) => s.id)).toEqual(["A", "B"]));
  it("9 iulie 21:51 → [A] (toleranță 10 min)", () =>
    expect(tt.slotsAt(at("2026-07-09T21:51:00+03:00")).map((s) => s.id)).toEqual(["A"]));
  it("9 iulie 21:49 → []", () => expect(tt.slotsAt(at("2026-07-09T21:49:00+03:00"))).toEqual([]));
  it("11 iulie 01:30 → [C]", () =>
    expect(tt.slotsAt(at("2026-07-11T01:30:00+03:00")).map((s) => s.id)).toEqual(["C"]));
});

describe("matchMedia", () => {
  it("poze la 22:40 și 23:20 → un SetMatch pe A, 40 de minute", () => {
    const m = tt.matchMedia([
      { id: "p1", capturedAt: at("2026-07-09T22:40:00+03:00") },
      { id: "p2", capturedAt: at("2026-07-09T23:20:00+03:00") },
    ]);
    expect(m).toHaveLength(1);
    expect(m[0].slotId).toBe("A");
    expect(m[0].minutes).toBe(40);
    expect(m[0].mediaIds).toEqual(["p1", "p2"]);
    expect(m[0].day).toBe(2);
  });
  it("o singură poză → minim 15 minute", () => {
    const m = tt.matchMedia([{ id: "p1", capturedAt: at("2026-07-09T22:40:00+03:00") }]);
    expect(m[0].minutes).toBe(15);
  });
  it("poză fără oră → ignorată", () => {
    expect(tt.matchMedia([{ id: "x", capturedAt: null }])).toEqual([]);
  });
  it("rezultat sortat cronologic", () => {
    const m = tt.matchMedia([
      { id: "c", capturedAt: at("2026-07-11T01:00:00+03:00") },
      { id: "a", capturedAt: at("2026-07-09T22:10:00+03:00") },
    ]);
    expect(m.map((x) => x.slotId)).toEqual(["A", "C"]);
  });
});

describe("programul real", () => {
  it("are sloturi, fără anulări, cu setlist-uri pe sloturi existente", () => {
    expect(SLOTS.length).toBeGreaterThan(100);
    expect(FESTIVAL.stages.map((s) => s.priority)).toEqual([1, 2, 3]);
    const ids = new Set(SLOTS.map((s) => s.id));
    for (const k of Object.keys(SETLISTS)) expect(ids.has(k)).toBe(true);
    for (const s of SLOTS) expect(new Date(s.end).getTime()).toBeGreaterThan(new Date(s.start).getTime());
  });
  it("seturile de după miezul nopții țin de ziua de dinainte", () => {
    for (const s of SLOTS) expect(festivalDay(new Date(s.start))).toBe(s.day);
  });
});
