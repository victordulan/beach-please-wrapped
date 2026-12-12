// Nopțile tale cu prietenul nr. 1, gata de desenat: pe fiecare zi de festival, seturile tale și ale lui pe axa nopții
// (minute de la 12:00, ca 01:00 să vină după 23:00), iar cele comune (același slotId) aprinse.
// Datele vin din payload-urile de crew (slotId + minute); orele și numele artiștilor, din program (data/).
import type { CrewSet } from "@/lib/crew";
import { localHHMM, minutesIntoFestivalDay } from "@/lib/festival";
import { slotById } from "@/lib/timetable";

export type Bar = { id: string; from: number; to: number; on: boolean };
export type SharedSet = { slotId: string; artist: string; time: string; at: number; minutes: number };
export type Night = {
  day: number;
  mine: Bar[];
  theirs: Bar[];
  shared: SharedSet[];
  /** Minute împreună în noaptea asta (suma minimelor, ca în lib/crew sharedWith). */
  together: number;
};

function bars(sets: CrewSet[], on: Set<string>, day: number): Bar[] {
  const out: Bar[] = [];
  for (const s of sets) {
    const slot = slotById(s.slotId);
    if (!slot || slot.day !== day) continue;
    const from = minutesIntoFestivalDay(new Date(slot.start));
    const to = minutesIntoFestivalDay(new Date(slot.end));
    if (to > from) out.push({ id: slot.id, from, to, on: on.has(slot.id) });
  }
  return out.sort((a, b) => a.from - b.from);
}

export function overlapNights(mine: CrewSet[], theirs: CrewSet[]): Night[] {
  const theirMin = new Map(theirs.map((s) => [s.slotId, s.minutes]));
  const common = new Set(mine.filter((s) => theirMin.has(s.slotId)).map((s) => s.slotId));
  const days = new Set<number>();
  for (const s of [...mine, ...theirs]) {
    const d = slotById(s.slotId)?.day;
    if (d) days.add(d);
  }
  return [...days]
    .sort((a, b) => a - b)
    .map((day) => {
      const shared: SharedSet[] = [];
      let together = 0;
      for (const s of mine) {
        const slot = slotById(s.slotId);
        const t = theirMin.get(s.slotId);
        if (!slot || slot.day !== day || t === undefined) continue;
        const m = Math.min(s.minutes, t);
        together += m;
        const start = new Date(slot.start);
        shared.push({ slotId: slot.id, artist: slot.artist, time: localHHMM(start), at: minutesIntoFestivalDay(start), minutes: m });
      }
      shared.sort((a, b) => a.at - b.at);
      return { day, mine: bars(mine, common, day), theirs: bars(theirs, common, day), shared, together };
    });
}

/** Noaptea de arătat prima: cele mai multe minute împreună, apoi cele mai multe seturi comune, apoi cea mai plină. */
export function bestNight(nights: Night[]): number | null {
  const best = [...nights].sort(
    (a, b) =>
      b.together - a.together ||
      b.shared.length - a.shared.length ||
      b.mine.length + b.theirs.length - (a.mine.length + a.theirs.length) ||
      a.day - b.day,
  )[0];
  return best ? best.day : null;
}

/** Axa nopții: de la ora întreagă dinaintea primului set la cea de după ultimul, minim 6 ore. */
export function nightAxis(n: Night): { from: number; to: number; ticks: { at: number; label: string }[] } {
  const all = [...n.mine, ...n.theirs];
  const lo = all.length ? Math.min(...all.map((b) => b.from)) : 9 * 60;
  const hi = all.length ? Math.max(...all.map((b) => b.to)) : 16 * 60;
  const from = Math.floor(lo / 60) * 60;
  const to = Math.max(Math.ceil(hi / 60) * 60, from + 6 * 60);
  const step = to - from > 8 * 60 ? 3 : 2;
  const ticks: { at: number; label: string }[] = [];
  for (let m = from; m <= to; m += 60) {
    const h = (12 + m / 60) % 24;
    if (h % step === 0) ticks.push({ at: m, label: `${String(h).padStart(2, "0")}:00` });
  }
  return { from, to, ticks };
}
