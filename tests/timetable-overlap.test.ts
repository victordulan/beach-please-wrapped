// #29: pe aceeași scenă nu pot cânta doi artiști în același timp.
// Verifică programul real din data/, nu sloturi de test.
import { describe, it, expect } from "vitest";
import timetable from "@/data/bp2026-timetable.json";
import type { SetSlot } from "@/lib/types";

const SLOTS = timetable.slots as SetSlot[];
const ms = (iso: string) => new Date(iso).getTime();
const label = (s: SetSlot) => `${s.id} (${s.start.slice(11, 16)}–${s.end.slice(11, 16)}, ${s.confidence})`;

describe("programul pe scene (#29)", () => {
  it("fiecare slot are ore valide și se termină după ce începe", () => {
    const bad = SLOTS.filter((s) => Number.isNaN(ms(s.start)) || Number.isNaN(ms(s.end)) || ms(s.end) <= ms(s.start)).map(label);
    expect(bad).toEqual([]);
  });

  it("niciun slot nu se suprapune cu altul de pe aceeași scenă", () => {
    const overlaps: string[] = [];
    for (let i = 0; i < SLOTS.length; i++) {
      for (let j = i + 1; j < SLOTS.length; j++) {
        const a = SLOTS[i];
        const b = SLOTS[j];
        if (a.stageId !== b.stageId) continue;
        // capetele care se ating (unul se termină exact când începe celălalt) sunt în regulă
        if (ms(a.start) < ms(b.end) && ms(b.start) < ms(a.end)) overlaps.push(`${a.stageId}: ${label(a)} × ${label(b)}`);
      }
    }
    expect(overlaps).toEqual([]);
  });

  it("slotul sigur (high) rămâne neatins, cel incert (low) se termină când începe el", () => {
    const low = SLOTS.find((s) => s.id === "d3-main-0420");
    const high = SLOTS.find((s) => s.id === "d3-main-0445");
    expect(high).toMatchObject({ start: "2026-07-11T04:45:00+03:00", end: "2026-07-11T05:35:00+03:00", confidence: "high" });
    expect(low).toMatchObject({ start: "2026-07-11T04:20:00+03:00", end: "2026-07-11T04:45:00+03:00", confidence: "low" });
  });
});
