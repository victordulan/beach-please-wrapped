// Programul pe scene și potrivirea media → set (plan, Task 2).

import timetable from "@/data/bp2026-timetable.json";
import setlists from "@/data/setlists.json";
import { FESTIVAL, festivalDay, inWindow, stagePriorityOf } from "@/lib/festival";
import type { SetMatch, SetSlot } from "@/lib/types";

export { FESTIVAL, festivalDay, inWindow };

export const SLOTS = timetable.slots as SetSlot[];
/** slotId → titlurile pieselor, în ordine (setlist.fm, introduse de fani). */
export const SETLISTS = setlists as Record<string, string[]>;

export const TOLERANCE_MIN = 10;
export const MIN_SET_MINUTES = 15;

export type Timetable = {
  slots: SetSlot[];
  slotsAt: (at: Date, toleranceMin?: number) => SetSlot[];
  matchMedia: (media: { id: string; capturedAt: Date | null }[]) => SetMatch[];
};

export function makeTimetable(slots: SetSlot[]): Timetable {
  const parsed = slots.map((s) => ({ s, start: new Date(s.start).getTime(), end: new Date(s.end).getTime() }));

  const slotsAt = (at: Date, toleranceMin = TOLERANCE_MIN): SetSlot[] => {
    const t = at.getTime();
    const tol = toleranceMin * 60_000;
    return parsed
      .filter((p) => t >= p.start - tol && t <= p.end + tol)
      // Câștigă setul care chiar cântă la ora `at` (pe orice scenă) în fața celui prins doar de toleranță (#17);
      // scena departajează doar între seturi care se suprapun efectiv, apoi cel început mai recent.
      .sort((a, b) => {
        const inside = (p: { start: number; end: number }) => (t >= p.start && t < p.end ? 0 : 1);
        return inside(a) - inside(b) || stagePriorityOf(a.s.stageId) - stagePriorityOf(b.s.stageId) || b.start - a.start;
      })
      .map((p) => p.s);
  };

  const matchMedia = (media: { id: string; capturedAt: Date | null }[]): SetMatch[] => {
    const groups = new Map<string, { slot: SetSlot; items: { id: string; t: number }[] }>();
    for (const m of media) {
      if (!m.capturedAt || Number.isNaN(m.capturedAt.getTime())) continue;
      const slot = slotsAt(m.capturedAt)[0];
      if (!slot) continue;
      const g = groups.get(slot.id) ?? { slot, items: [] };
      g.items.push({ id: m.id, t: m.capturedAt.getTime() });
      groups.set(slot.id, g);
    }
    return [...groups.values()]
      .map(({ slot, items }) => {
        items.sort((a, b) => a.t - b.t);
        const first = items[0].t;
        const last = items[items.length - 1].t;
        return {
          slotId: slot.id,
          artist: slot.artist,
          stageId: slot.stageId,
          day: slot.day,
          mediaIds: items.map((i) => i.id),
          firstAt: new Date(first),
          lastAt: new Date(last),
          minutes: Math.max(MIN_SET_MINUTES, Math.round((last - first) / 60_000)),
        };
      })
      .sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime());
  };

  return { slots, slotsAt, matchMedia };
}

const real = makeTimetable(SLOTS);
export const slotsAt = real.slotsAt;
export const matchMedia = real.matchMedia;

export const slotById = (id: string): SetSlot | undefined => SLOTS.find((s) => s.id === id);
export const slotsOfDay = (day: number): SetSlot[] => SLOTS.filter((s) => s.day === day);

// ── Concertul e o estimare (juriul: „36 din 40 de poze cad pe ore în care cântau mai multe scene”) ──────────

type TimedMedia = { id: string; capturedAt: Date | null };
type SlotsAt = (at: Date, toleranceMin?: number) => SetSlot[];
const timeOf = (m: TimedMedia): number | null =>
  m.capturedAt && !Number.isNaN(m.capturedAt.getTime()) ? m.capturedAt.getTime() : null;

/** Un set refăcut din pozele lui (aceeași regulă ca matchMedia): prima, ultima poză și minutele, cu plafonul de jos. */
export function matchFromTimes(slot: { id: string; artist: string; stageId: string; day: number }, items: { id: string; t: number }[]): SetMatch {
  const sorted = [...items].sort((a, b) => a.t - b.t);
  const first = sorted[0]?.t ?? 0;
  const last = sorted[sorted.length - 1]?.t ?? 0;
  return {
    slotId: slot.id,
    artist: slot.artist,
    stageId: slot.stageId,
    day: slot.day,
    mediaIds: sorted.map((i) => i.id),
    firstAt: new Date(first),
    lastAt: new Date(last),
    minutes: Math.max(MIN_SET_MINUTES, Math.round((last - first) / 60_000)),
  };
}

export type SetAlternative = { slot: SetSlot; mediaIds: string[] };

/**
 * Ce mai cânta, pe altă scenă, la ora pozelor unui set: seturile care chiar cântau (fără toleranță) la cel puțin o
 * poză. Ordine: mai multe poze în comun întâi, apoi ordinea din slotsAt (scena mai mare). Un set fără poze n-are.
 */
export function setAlternatives(match: SetMatch, media: TimedMedia[], at: SlotsAt = slotsAt): SetAlternative[] {
  const times = new Map(media.map((m) => [m.id, timeOf(m)]));
  const found = new Map<string, { slot: SetSlot; mediaIds: string[]; rank: number }>();
  for (const id of match.mediaIds) {
    const t = times.get(id);
    if (t == null) continue;
    at(new Date(t), 0).forEach((s, rank) => {
      if (s.id === match.slotId || s.stageId === match.stageId) return;
      const g = found.get(s.id) ?? { slot: s, mediaIds: [], rank };
      g.mediaIds.push(id);
      g.rank = Math.min(g.rank, rank);
      found.set(s.id, g);
    });
  }
  return [...found.values()]
    .sort((a, b) => b.mediaIds.length - a.mediaIds.length || a.rank - b.rank)
    .map(({ slot, mediaIds }) => ({ slot, mediaIds }));
}

/** Câte poze cad la ore în care cântau cel puțin două scene (fără toleranță). */
export function ambiguousMediaCount(media: TimedMedia[], at: SlotsAt = slotsAt): number {
  return media.filter((m) => {
    const t = timeOf(m);
    return t != null && new Set(at(new Date(t), 0).map((s) => s.stageId)).size >= 2;
  }).length;
}
