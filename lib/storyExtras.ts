// WrappedStats → datele în plus pe care le cer machetele AFTR (orele seturilor, bara zilei, recap-ul de pe outro).
import { PERSONAS } from "@/lib/ai/personas";
import type { PersonaId, WrappedStats } from "@/lib/types";
import type { StoryExtras } from "@/components/story/remotion/scenes";

const TZ = "Europe/Bucharest";
const fmt = new Intl.DateTimeFormat("ro-RO", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
const hm = (d: Date) => fmt.format(d);
const hours = (d: Date) => {
  const [h, m] = hm(d).split(":").map(Number);
  return h + m / 60;
};
// ziua de festival începe la 12:00, deci 01:00 vine după 23:00
const festSort = (h: number) => (h < 12 ? h + 24 : h);

/** Orele seturilor în ordinea reală (după momentul de început), nu după ora din zi: altfel se amestecă zilele. */
export function setTimesOf(sets: { firstAt: Date | string }[], max = 14): string[] {
  const ts = [...new Set(sets.map((x) => new Date(x.firstAt).getTime()))].sort((a, b) => a - b);
  return ts.slice(0, max).map((t) => hm(new Date(t)));
}

export function buildStoryExtras(s: WrappedStats, persona: PersonaId, festival: string): StoryExtras {
  const setTimes = setTimesOf(s.sets);

  let day: StoryExtras["day"];
  if (s.longestDay && (s.longestDay.lastAt || s.latestShot)) {
    // cu firstAt/lastAt (fluxul real): orele exacte ale celei mai lungi zile; altfel (demo) estimăm din ultima poză
    const lastH = hours(new Date(s.longestDay.lastAt ?? s.latestShot!.at));
    const firstH = s.longestDay.firstAt ? hours(new Date(s.longestDay.firstAt)) : (festSort(lastH) - s.longestDay.hours + 24) % 24;
    // rotunjim la minut întâi, apoi despărțim ore/minute: altfel 16,995 h devine „16:60”
    const lab = (h: number) => {
      const t = Math.round(h * 60);
      return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
    };
    day = { label: `Ziua ${s.longestDay.day}`, firstH, lastH, first: lab(firstH), last: lab(lastH) };
  }

  const m = s.topMosh;
  return {
    festival,
    persona,
    lastShot: s.latestShot ? s.latestShot.label : undefined, // HH:MM, ca peste tot (#21)
    setTimes: setTimes.length >= 3 ? setTimes : undefined,
    day,
    // din clip nu avem accelerometru (peakG e mereu 0): „din clip · 01:22”, fără partea cu g
    moshMeta: m
      ? m.source === "video"
        ? `din clip · ${hm(new Date(m.at))}`
        : `vârf ${m.peakG.toFixed(1).replace(".", ",")} g · ${hm(new Date(m.at))}`
      : undefined,
    recap: [
      s.inWindowCount === 0 ? null : s.inWindowCount === 1 ? "1 poză" : `${s.inWindowCount} poze`,
      s.sets.length ? `${s.sets.length} seturi` : null,
      m ? `mosh ${m.score}` : null,
      PERSONAS[persona]?.name ?? null,
    ].filter((x): x is string => !!x),
  };
}

/** #22: rândurile în plus de pe slide-ul mosh (Mod buzunar). Doar ce s-a măsurat (> 0); fără cifre inventate. */
export function moshMoreRows(m: { minutesInPit: number; longestSec: number; waves: number } | undefined): { value: string; label: string }[] {
  if (!m) return [];
  const rows: { value: string; label: string }[] = [];
  if (m.minutesInPit > 0) rows.push({ value: String(m.minutesInPit), label: m.minutesInPit === 1 ? "minut în pit" : "minute în pit" });
  if (m.longestSec > 0) rows.push({ value: `${m.longestSec} s`, label: "cel mai lung mosh" });
  if (m.waves > 0) rows.push({ value: String(m.waves), label: m.waves === 1 ? "val" : "valuri" });
  return rows;
}
