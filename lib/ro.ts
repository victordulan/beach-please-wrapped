// Româna din povestea v2 (docs/design-v2/spec.md §2.2): pluralul cu „de”, durate, cifre și zilele festivalului.
// Pur și testat (tests/ro.test.ts). Regula lui „de” e aceeași ca plural() din lib/crew (testul le compară).
import { FESTIVAL, OFFSET_MS } from "@/lib/festival";

/** „de” intră când ultimele două cifre fac 0 sau ≥ 20, dar nu la 0..19 (0 poze, 19 poze, 20 de poze, 101 poze, 120 de poze). */
const takesDe = (n: number) => {
  const a = Math.abs(Math.round(n));
  return a >= 20 && (a % 100 === 0 || a % 100 >= 20);
};

/** Întreg cu punct la mii, ca ro-RO: 287 → „287”, 155000 → „155.000”. */
export function fmtInt(n: number): string {
  const r = Math.round(n);
  return `${r < 0 ? "−" : ""}${String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

/** Zecimal cu virgulă: 11.5 → „11,5”, fmtDec(4.83, 1) → „4,8”. */
export function fmtDec(n: number, decimals = 1): string {
  const [int, dec] = Math.abs(n).toFixed(decimals).split(".");
  return `${n < 0 && Number(n.toFixed(decimals)) !== 0 ? "−" : ""}${fmtInt(Number(int))}${dec ? `,${dec}` : ""}`;
}

/** Pluralul românesc: deRo(287, "poză", "poze") → „287 de poze”; deRo(287) → „de ” (doar cuvântul, pentru unitatea de lângă o cifră-erou). */
export function deRo(n: number): "de " | "";
export function deRo(n: number, one: string, many: string): string;
export function deRo(n: number, one?: string, many?: string): string {
  if (one === undefined || many === undefined) return takesDe(n) ? "de " : "";
  return `${fmtInt(n)} ${unitRo(n, one, many)}`;
}

/** Doar unitatea, fără cifră (cifra e eroul separat): 1 → „poză”, 14 → „seturi”, 692 → „de minute”. */
export function unitRo(n: number, one: string, many: string): string {
  return Math.round(n) === 1 ? one : `${deRo(n)}${many}`;
}

/** Durată scurtă, formatul L1 (lib/slides.ts): 70 → „1h 10m”, 65 → „1h 05m”, 55 → „55 min”. */
export function durShort(min: number): string {
  const m = Math.max(0, Math.round(min));
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`;
}

/** Durată în cuvinte: 692 → „11 ore și 32 de minute”, 60 → „1 oră”, 45 → „45 de minute”. */
export function durLong(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return deRo(r, "minut", "minute");
  if (r === 0) return deRo(h, "oră", "ore");
  return `${deRo(h, "oră", "ore")} și ${deRo(r, "minut", "minute")}`;
}

const WEEKDAYS = ["duminică", "luni", "marți", "miercuri", "joi", "vineri", "sâmbătă"] as const;
const MONTHS = ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"] as const;

/** Data locală (câmpurile UTC) a zilei de festival `day` (1 = prima zi din FESTIVAL.windowStart). */
function festivalDate(day: number): Date {
  const start = new Date(new Date(FESTIVAL.windowStart).getTime() + OFFSET_MS);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + Math.round(day) - 1));
}

/** Ziua săptămânii pentru ziua de festival, cu literă mică: 1 → „miercuri” … 5 → „duminică”. */
export function weekdayRo(day: number): string {
  return WEEKDAYS[festivalDate(day).getUTCDay()];
}

/** Data zilei de festival: 3 → „10 iulie”. */
export function dateRo(day: number): string {
  const d = festivalDate(day);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** Sentence case pentru începutul unui eyebrow: „vineri, 01:22” → „Vineri, 01:22”. */
export function capRo(s: string): string {
  return s ? s[0].toLocaleUpperCase("ro-RO") + s.slice(1) : s;
}

// Data din calendar la București, pentru momente din afara festivalului (vârful din Mosh Mode, măsurat azi):
// Intl ține cont de ora de iarnă (UTC+2) și de vară (UTC+3); OFFSET_MS (fix +03:00) e doar pentru festivalul din iulie.
const YMD = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Bucharest", year: "numeric", month: "numeric", day: "numeric" });

/** Ziua din calendar la București a momentului `at` ({ y, m: 1–12, d }); null pentru o dată invalidă. */
export function calendarAt(at: Date): { y: number; m: number; d: number } | null {
  if (!Number.isFinite(at.getTime())) return null;
  const parts = YMD.formatToParts(at);
  const n = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const [y, m, d] = [n("year"), n("month"), n("day")];
  return Number.isInteger(y) && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? { y, m, d } : null;
}

/** Data de la București: „12 decembrie”; cu `withYear`: „12 decembrie 2025”. Gol pentru o dată invalidă. */
export function dateAtRo(at: Date, withYear = false): string {
  const c = calendarAt(at);
  return c ? `${c.d} ${MONTHS[c.m - 1]}${withYear ? ` ${c.y}` : ""}` : "";
}

/** Ziua săptămânii la București, cu literă mică: „sâmbătă”. Gol pentru o dată invalidă. */
export function weekdayAtRo(at: Date): string {
  const c = calendarAt(at);
  return c ? WEEKDAYS[new Date(Date.UTC(c.y, c.m - 1, c.d)).getUTCDay()] : "";
}
