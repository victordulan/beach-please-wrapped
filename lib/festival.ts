// Configul festivalului. Numele vin doar din data/ (Art. 9.1): pentru „Demo Fest” se schimbă JSON-ul.

import brand from "@/data/festival.json";
import timetable from "@/data/bp2026-timetable.json";
import type { FestivalConfig, Stage } from "@/lib/types";

/** Numele, ediția, presale-ul: un singur loc, data/festival.json. */
export const FESTIVAL_BRAND = { name: brand.name, edition: brand.edition, nextEdition: brand.nextEdition, presaleUrl: brand.presaleUrl };

export const FESTIVAL = { ...(timetable.festival as FestivalConfig), name: `${brand.name} ${brand.edition}` };

export const OFFSET_MS = 3 * 60 * 60 * 1000; // Europe/Bucharest în iulie = UTC+03:00

const stagePriority = new Map(FESTIVAL.stages.map((s) => [s.id, s.priority]));
export const stagePriorityOf = (stageId: string): number => stagePriority.get(stageId) ?? 99;
export const stageById = (stageId: string): Stage | undefined => FESTIVAL.stages.find((s) => s.id === stageId);
export const MAIN_STAGE_ID: string = FESTIVAL.stages.find((s) => s.priority === 1)?.id ?? "main";

const windowStartMs = new Date(FESTIVAL.windowStart).getTime();
const windowEndMs = new Date(FESTIVAL.windowEnd).getTime();

/** Media din fereastra festivalului (8 iulie 12:00 → 13 iulie 08:00). */
export function inWindow(at: Date): boolean {
  const t = at.getTime();
  return t >= windowStartMs && t < windowEndMs;
}

/** Ziua de festival: 12:00 → a doua zi 08:00. 01:30 pe 11 iulie = ziua 3 (10 iulie). */
export function festivalDay(at: Date): 1 | 2 | 3 | 4 | 5 | null {
  if (!inWindow(at)) return null;
  const local = new Date(at.getTime() + OFFSET_MS); // câmpurile UTC = ora locală a festivalului
  const h = local.getUTCHours();
  let dayStartUtcMidnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  if (h < FESTIVAL.dayEndHour) dayStartUtcMidnight -= 24 * 60 * 60 * 1000;
  else if (h < FESTIVAL.dayStartHour) return null;
  const first = new Date(new Date(FESTIVAL.windowStart).getTime() + OFFSET_MS);
  const firstMidnight = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate());
  const day = Math.round((dayStartUtcMidnight - firstMidnight) / 86400000) + 1;
  return day >= 1 && day <= 5 ? (day as 1 | 2 | 3 | 4 | 5) : null;
}

/** Ora locală a festivalului, „HH:MM”. */
export function localHHMM(at: Date): string {
  const l = new Date(at.getTime() + OFFSET_MS);
  return `${String(l.getUTCHours()).padStart(2, "0")}:${String(l.getUTCMinutes()).padStart(2, "0")}`;
}

/** Minute de la începutul zilei de festival (12:00 = 0, 04:12 = 972). Pentru „cea mai târzie poză”. */
export function minutesIntoFestivalDay(at: Date): number {
  const l = new Date(at.getTime() + OFFSET_MS);
  const m = l.getUTCHours() * 60 + l.getUTCMinutes();
  const start = FESTIVAL.dayStartHour * 60;
  return (m - start + 1440) % 1440;
}
