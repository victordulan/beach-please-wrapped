// Momentele concrete pentru cardul „Festivalul tău, povestit de AI” (juriu, 13 dec: „contribuția AI-ului mai
// evidentă; replica personalizată trebuie să folosească momente concrete din festivalul utilizatorului”).
//
// momentsPayload: ce pleacă la Claude, pe lângă statisticile de bază. Doar cifre, ore HH:MM, zile ale săptămânii
// și nume din program (artiști, titluri de piese din setlist-uri): fără poze, fără id-uri, fără date calendaristice,
// fără nimic despre om (Art. 9.5). Aceleași reguli ca pe ecran: clasamentul din lib/rank, piesa doar dacă titlul e
// permis și, pentru un vârf din afara festivalului, doar melodia exactă (ca pe cardul mosh, lib/storyExtras).
//
// factsOf + checkLine: verificarea din /api/analyze. Un moment (sau replica tipului) trece doar dacă fiecare cifră,
// oră, zi, artist din program și titlu între ghilimele din el se regăsește în datele trimise. Modelul n-are voie să
// inventeze; aici ne asigurăm că, dacă o face, textul nu ajunge pe card.
import { PERSONAS } from "@/lib/ai/personas";
import { MAX_MOMENT_CHARS, type AnalyzeRequest, type MomentsPayload } from "@/lib/ai/schema";
import { FESTIVAL, festivalDay } from "@/lib/festival";
import { rankArtists } from "@/lib/rank";
import { calendarAt, weekdayRo } from "@/lib/ro";
import { isTitleAllowed } from "@/lib/storyExtras";
import type { WrappedStats } from "@/lib/types";

export type { MomentsPayload };

const TZ = "Europe/Bucharest";
const HM = new Intl.DateTimeFormat("ro-RO", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
const toDate = (d: Date | string | number) => (d instanceof Date ? d : new Date(d));
const ok = (d: Date) => Number.isFinite(d.getTime());
/** „01:22”, la București (iarna +2, vara +3). */
const hm = (d: Date) => HM.format(d);
const hourOf = (d: Date) => Number(hm(d).slice(0, 2));
const round1 = (n: number) => Math.round(n * 10) / 10;

/** „vineri” / „vineri noaptea” (ziua de festival; înainte de 08:00 = noaptea zilei de dinainte). null în afara festivalului. */
function dayWord(at: Date): string | null {
  if (!ok(at)) return null;
  const d = festivalDay(at);
  if (d === null) return null;
  return `${weekdayRo(d)}${hourOf(at) < FESTIVAL.dayEndHour ? " noaptea" : ""}`;
}

function sameCalendarDay(a: Date, b: Date): boolean {
  const x = calendarAt(a);
  const y = calendarAt(b);
  return !!x && !!y && x.y === y.y && x.m === y.m && x.d === y.d;
}

/**
 * Momentele concrete din statistici (anonime). `now` doar pentru un vârf de mosh măsurat azi, în Mosh Mode („azi”);
 * se citește abia atunci.
 */
export function momentsPayload(s: WrappedStats, now?: Date): MomentsPayload {
  const sets = (s.sets ?? []).map((x) => ({ ...x, firstAt: toDate(x.firstAt), lastAt: toDate(x.lastAt) })).filter((x) => ok(x.firstAt));
  const byStart = [...sets].sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime());

  const topSets = rankArtists(sets)
    .filter((r) => r.minutes >= 1)
    .slice(0, 3)
    .map((r) => {
      const first = byStart.find((x) => x.artist === r.artist)!;
      return { artist: r.artist, minutes: r.minutes, day: dayWord(first.firstAt), firstPhoto: hm(first.firstAt) };
    });

  const f = byStart[0];
  const firstSet = f ? { artist: f.artist, day: dayWord(f.firstAt), firstPhoto: hm(f.firstAt) } : null;

  let lastShot: MomentsPayload["lastShot"] = null;
  if (s.latestShot) {
    const at = toDate(s.latestShot.at);
    if (ok(at)) {
      const t = at.getTime();
      // ce cânta atunci: setul omului care cuprinde ultima poză (nu ghicim din program)
      const playing = sets.find((x) => x.firstAt.getTime() <= t && t <= x.lastAt.getTime());
      lastShot = { day: dayWord(at), at: hm(at), artist: playing?.artist ?? null };
    }
  }

  let longestDay: MomentsPayload["longestDay"] = null;
  const ld = s.longestDay;
  if (ld && Number.isFinite(ld.hours) && ld.hours > 0) {
    const a = ld.firstAt ? toDate(ld.firstAt) : null;
    const b = ld.lastAt ? toDate(ld.lastAt) : null;
    longestDay = {
      day: Number.isInteger(ld.day) && ld.day >= 1 && ld.day <= 5 ? weekdayRo(ld.day) : null,
      hours: round1(ld.hours),
      from: a && ok(a) ? hm(a) : null,
      to: b && ok(b) ? hm(b) : null,
    };
  }

  let mosh: MomentsPayload["mosh"] = null;
  const m = s.topMosh;
  if (m && Number.isFinite(m.score) && Math.round(m.score) >= 1) {
    const at = toDate(m.at);
    const fest = dayWord(at);
    const day = fest ?? (ok(at) && sameCalendarDay(at, now ?? new Date()) ? "azi" : null);
    const exact = m.song?.estimated === false;
    // ca pe cardul mosh: în afara festivalului (Mosh Mode), doar melodia exactă de pe ecranul mare
    const songOk = !!m.song && (fest !== null || exact);
    const title = songOk && typeof m.song!.title === "string" ? m.song!.title.trim() : "";
    const artist = songOk && typeof m.song!.artist === "string" ? m.song!.artist.trim() : "";
    const song = title && isTitleAllowed(title) ? title.slice(0, 120) : null;
    mosh = {
      score: Math.min(100, Math.round(m.score)),
      day,
      at: ok(at) ? hm(at) : null,
      artist: artist ? artist.slice(0, 80) : null,
      song,
      songEstimated: song ? !exact : false,
    };
  }

  return {
    setsCount: sets.length,
    daysCount: Math.min(5, (s.daysPresent ?? []).length),
    firstSet,
    topSets,
    lastShot,
    longestDay,
    mosh,
    goldenHour: Math.max(0, Math.round(s.goldenHourCount ?? 0)),
  };
}

// ── Verificarea faptelor (server) ─────────────────────────────────────────────────────────────────────────────

export type Facts = { nums: Set<string>; times: Set<string>; names: Set<string>; days: Set<string> };

/** Literă mică, fără diacritice: „Sâmbătă” → „sambata”. */
const plain = (t: string) => t.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().trim();
const num = (n: number) => String(Number(n));
const TIME = /(?<!\d)(\d{1,2})[:.](\d{2})(?!\d)/g;
const NUM = /\d+(?:[.,]\d+)?/g;
const DAY_WORDS = /(?<!\p{L})(luni|marti|miercuri|joi|vineri|sambata|duminica)(?!\p{L})/gu;
// „…”, «…», "…", “…”: titlurile de piese stau între ghilimele (cerut în prompt)
const QUOTED = /[„«"“]([^„”«»"“]{1,120})[”»"“]/g;
const PERSONA_NAMES = new Set(Object.values(PERSONAS).map((p) => plain(p.name)));
const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Cifrele, orele, zilele și numele din statisticile trimise (deja curățate de sanitizeStats). */
export function factsOf(st: AnalyzeRequest["stats"]): Facts {
  const f: Facts = { nums: new Set(), times: new Set(), names: new Set(), days: new Set() };
  const addNum = (n: number | null | undefined) => {
    if (typeof n === "number" && Number.isFinite(n)) f.nums.add(num(n));
  };
  const addTime = (t: string | null | undefined) => {
    const m = t ? /^(\d{1,2}):(\d{2})$/.exec(t) : null;
    if (!m) return;
    f.times.add(`${Number(m[1])}:${m[2]}`);
    addNum(Number(m[1])); // „după ora 4”
  };
  const addMinutes = (m: number) => {
    addNum(m);
    if (m >= 60) [Math.floor(m / 60), m % 60, Math.round(m / 60), round1(m / 60)].forEach(addNum); // „1h 10m”, „o oră și 10 minute”
  };
  const addHours = (h: number) => [round1(h), Math.floor(h), Math.round(h)].forEach(addNum);
  const addName = (n: string | null | undefined) => {
    if (!n) return;
    f.names.add(plain(n));
    for (const d of n.match(NUM) ?? []) f.nums.add(num(Number(d.replace(",", "."))));
  };
  const addDay = (d: string | null | undefined) => {
    const w = d ? plain(d).split(/\s+/)[0] : "";
    if (w && w !== "azi") f.days.add(w);
  };

  st.sets.forEach(addName);
  addName(st.topArtist);
  addTime(st.latestShot);
  addNum(st.goldenHourCount);
  addNum(st.daysPresent);
  addNum(st.sets.length);
  if (st.topMoshScore !== null) {
    addNum(st.topMoshScore);
    addNum(100); // „94 din 100”
  }

  const m = st.moments;
  if (m) {
    addNum(m.setsCount);
    addNum(m.daysCount);
    addNum(m.goldenHour);
    for (const t of [m.firstSet, ...m.topSets]) {
      if (!t) continue;
      addName(t.artist);
      addDay(t.day);
      addTime(t.firstPhoto);
    }
    m.topSets.forEach((t) => addMinutes(t.minutes));
    if (m.lastShot) {
      addDay(m.lastShot.day);
      addTime(m.lastShot.at);
      addName(m.lastShot.artist);
    }
    if (m.longestDay) {
      addDay(m.longestDay.day);
      addHours(m.longestDay.hours);
      addTime(m.longestDay.from);
      addTime(m.longestDay.to);
    }
    if (m.mosh) {
      addNum(m.mosh.score);
      addNum(100);
      addDay(m.mosh.day);
      addTime(m.mosh.at);
      addName(m.mosh.artist);
      addName(m.mosh.song);
    }
  }
  return f;
}

/**
 * Textul scris de AI folosește doar fapte din date? Fiecare oră și cifră, fiecare zi a săptămânii, fiecare artist din
 * program (`known`) pomenit și fiecare text între ghilimele trebuie să fie în `facts`. Gol sau peste
 * MAX_MOMENT_CHARS → nu.
 */
export function checkLine(text: string, facts: Facts, known: readonly string[]): boolean {
  const t = typeof text === "string" ? text.trim() : "";
  if (!t || t.length > MAX_MOMENT_CHARS) return false;

  for (const q of t.matchAll(QUOTED)) {
    const name = plain(q[1].replace(/[.,!?…:;]+$/u, ""));
    if (!facts.names.has(name) && !PERSONA_NAMES.has(name)) return false;
  }

  let bad = false;
  const rest = t.replace(TIME, (_, h: string, mm: string) => {
    if (!facts.times.has(`${Number(h)}:${mm}`)) bad = true;
    return " ";
  });
  if (bad) return false;
  for (const n of rest.match(NUM) ?? []) if (!facts.nums.has(num(Number(n.replace(",", "."))))) return false;

  const low = plain(t);
  for (const d of low.matchAll(DAY_WORDS)) if (!facts.days.has(d[1])) return false;

  for (const a of known) {
    const name = plain(a);
    if (name.length < 3 || facts.names.has(name)) continue;
    if (new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name)}(?![\\p{L}\\p{N}])`, "u").test(low)) return false;
  }
  return true;
}
