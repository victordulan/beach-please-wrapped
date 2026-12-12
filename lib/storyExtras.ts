// WrappedStats → datele în plus pe care le cer machetele (orele seturilor, bara zilei, recap-ul de pe outro) și
// câmpurile design-v2 (docs/design-v2.md). Regula v2: câmpul există ⇔ poarta lui de date trece ⇔ cardul apare.
// Nume de festival sau artiști nu se scriu aici: vin din WrappedStats și din data/ (Art. 9.1).
import { PERSONAS } from "@/lib/ai/personas";
import { plural } from "@/lib/crew";
import { FESTIVAL, FESTIVAL_BRAND, inWindow, localHHMM, OFFSET_MS } from "@/lib/festival";
import { slotById } from "@/lib/timetable";
import type { PersonaId, SetMatch, WrappedStats } from "@/lib/types";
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

/**
 * `now` (opțional): doar pentru „Măsurat azi” (moshToday); apelurile vechi, cu 3 argumente, merg la fel.
 * Fără `now`, ceasul se citește abia când chiar e nevoie (vârf live în afara festivalului): /qa/story apelează funcția
 * în render, iar cu cacheComponents un `new Date()` citit în prerender e eroare de build în Next 16.
 * Câmpurile v2 apar doar când trec poarta (fără cheie, nu cu `undefined`).
 */
export function buildStoryExtras(s: WrappedStats, persona: PersonaId, festival: string, now?: Date): StoryExtras {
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
  const mAt = m ? new Date(m.at) : null;
  const mTime = mAt && valid(mAt) ? ` · ${hm(mAt)}` : ""; // o dată stricată nu mai aruncă din Intl
  const artists = byArtist(s.sets);

  const v2: Partial<StoryExtras> = {
    photos: s.inWindowCount > 0 ? s.inWindowCount : undefined,
    minutes: minutesOf(s),
    minutesByArtist: artists.length ? Object.fromEntries(artists.map((a) => [a.name, a.minutes])) : undefined,
    top5: artists.length >= 3 ? artists.slice(0, 5).map((a) => ({ name: a.name, minutes: a.minutes, label: durShort(a.minutes) })) : undefined,
    ontime: ontimeOf(s.sets),
    firstLast: firstLastOf(s.sets),
    golden: goldenOf(s),
    clock: clockOf(s.sets),
    moshToday: moshTodayOf(m, now),
    edition: FESTIVAL_BRAND.edition || undefined,
    nextEdition: FESTIVAL_BRAND.nextEdition || undefined,
  };

  return {
    festival,
    persona,
    lastShot: s.latestShot ? s.latestShot.label : undefined, // HH:MM, ca peste tot (#21)
    setTimes: setTimes.length >= 3 ? setTimes : undefined,
    day,
    // din clip nu avem accelerometru (peakG e mereu 0): „din clip · 01:22”, fără partea cu g
    moshMeta: m ? (m.source === "video" ? `din clip${mTime}` : `vârf ${m.peakG.toFixed(1).replace(".", ",")} g${mTime}`) : undefined,
    // #31 §5: acordul numeric din lib/crew („1 poză”, „287 de poze”, „1 set”, „20 de seturi”); mosh doar cu scor ≥ 1
    recap: [
      s.inWindowCount > 0 ? plural(s.inWindowCount, "poză", "poze") : null,
      s.sets.length ? plural(s.sets.length, "set", "seturi") : null,
      m && m.score >= 1 ? `mosh ${m.score}` : null,
      PERSONAS[persona]?.name ?? null,
    ].filter((x): x is string => !!x),
    ...defined(v2),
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

// ── design-v2: formulele din docs/design-v2/direction_keynote.json (new_slides[*].data_from) ──

const MIN = 60_000;
const ms = (d: Date | string) => new Date(d).getTime();
const valid = (d: Date) => Number.isFinite(d.getTime());
const pad = (n: number) => String(n).padStart(2, "0");
/** Ora locală a festivalului (0–23), cu același fus fix ca localHHMM (iulie = +03:00). */
const localHour = (t: number) => new Date(t + OFFSET_MS).getUTCHours();

/** Doar cheile cu valoare: „câmpul există ⇔ poarta trece” ține și pentru verificări cu `in`. */
function defined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** „1h 10m” / „1h 01m” / „55 min”: formatul L1 (lib/slides.ts). Local, ca să nu depindem de lib/ro.ts (vine în paralel). */
const durShort = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${pad(min % 60)}m` : `${min} min`);

// Zilele săptămânii din FESTIVAL.windowStart: ziua 1 (8 iulie) = miercuri … ziua 5 = duminică.
const WEEKDAYS = ["duminică", "luni", "marți", "miercuri", "joi", "vineri", "sâmbătă"] as const;
const DAY1 = new Date(ms(FESTIVAL.windowStart) + OFFSET_MS).getUTCDay();
const weekdayOf = (day: number) => WEEKDAYS[(((DAY1 + day - 1) % 7) + 7) % 7];
const capFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** „Miercuri, 22:25”; cu „ noaptea” când ora locală e înainte de 08:00: „Duminică noaptea, 01:09”. Ziua = ziua de festival. */
const whenOf = (day: number, at: Date) =>
  `${capFirst(weekdayOf(day))}${localHour(at.getTime()) < FESTIVAL.dayEndHour ? " noaptea" : ""}, ${localHHMM(at)}`;

/** La concerte: Σ sets[].minutes (aceeași cifră ca „La concerte” din rezumat), plus o coloană pe zi. Poarta: ≥ 30. */
function minutesOf(s: WrappedStats): StoryExtras["minutes"] {
  const total = Math.round(s.sets.reduce((n, x) => n + x.minutes, 0));
  if (!(total >= 30)) return undefined;
  const days = [...new Set([...s.daysPresent, ...s.sets.map((x) => x.day)])].sort((a, b) => a - b);
  const perDay = days.map((day) => {
    const of = s.sets.filter((x) => x.day === day);
    return { day, weekday: weekdayOf(day), minutes: Math.round(of.reduce((n, x) => n + x.minutes, 0)), sets: of.length };
  });
  // seara cu cele mai multe seturi; la egalitate, mai multe minute (apoi ziua mai devreme). Sub 2 zile n-are rost.
  const top = perDay.length >= 2 ? [...perDay].sort((a, b) => b.sets - a.sets || b.minutes - a.minutes || a.day - b.day)[0] : undefined;
  return { total, h: Math.floor(total / 60), m: total % 60, perDay, ...(top ? { fullest: { weekday: top.weekday, sets: top.sets } } : {}) };
}

type ArtistTotal = { name: string; minutes: number; photos: number };

/** Minute pe artist (artiștii cu mai multe sloturi adunați), desc; egalitate → mai multe poze, apoi numele (colațiune ro). */
function byArtist(sets: SetMatch[]): ArtistTotal[] {
  const by = new Map<string, ArtistTotal>();
  for (const x of sets) {
    const a = by.get(x.artist) ?? { name: x.artist, minutes: 0, photos: 0 };
    a.minutes += x.minutes;
    a.photos += x.mediaIds.length;
    by.set(x.artist, a);
  }
  return [...by.values()]
    .map((a) => ({ ...a, minutes: Math.round(a.minutes) }))
    .sort((a, b) => b.minutes - a.minutes || b.photos - a.photos || a.name.localeCompare(b.name, "ro"));
}

/** Prima poză la cel mult 10 minute de ora din program (înainte sau după). */
const ONTIME_MIN = 10;

/**
 * „De la primul minut”: seturile cu poză și cu oră confirmată în program (confidence „high”).
 * delta = minute de la ora din program la prima poză, cu semn (negativ = înainte de start). Poarta: ≥ 4 eligibile, ≥ 50% la timp.
 */
function ontimeOf(sets: SetMatch[]): StoryExtras["ontime"] {
  const rows: { x: SetMatch; delta: number }[] = [];
  for (const x of sets) {
    if (!x.mediaIds.length) continue; // set adăugat din lineup: n-are „prima poză”
    const slot = slotById(x.slotId);
    if (!slot || slot.confidence !== "high") continue;
    const raw = (ms(x.firstAt) - ms(slot.start)) / MIN;
    if (!Number.isFinite(raw)) continue;
    rows.push({ x, delta: Math.round(raw) || 0 }); // `|| 0`: fără −0 (poză cu câteva secunde înainte de start)
  }
  const hits = rows.filter((r) => Math.abs(r.delta) <= ONTIME_MIN);
  if (rows.length < 4 || hits.length / rows.length < 0.5) return undefined;
  // cel mai punctual: |delta| minim; la egalitate, setul mai devreme
  const best = [...hits].sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta) || ms(a.x.firstAt) - ms(b.x.firstAt))[0];
  return { hits: hits.length, eligible: rows.length, best: { artist: best.x.artist, at: localHHMM(new Date(best.x.firstAt)), delta: best.delta } };
}

const WIN_START = ms(FESTIVAL.windowStart);
const WIN_SPAN = ms(FESTIVAL.windowEnd) - WIN_START;

/** Un capăt: setul pozat la ora primei poze; setul din lineup la ora din program (lineup: true → meta „ora din program”). */
function bookend(x: SetMatch) {
  const lineup = x.mediaIds.length === 0;
  const at = new Date(lineup ? (slotById(x.slotId)?.start ?? x.firstAt) : x.firstAt);
  const pos = Math.min(1, Math.max(0, (at.getTime() - WIN_START) / WIN_SPAN));
  return { artist: x.artist, when: whenOf(x.day, at), at: localHHMM(at), x: pos, ...(lineup ? { lineup: true } : {}) };
}

/** Primul și ultimul set (după firstAt), între ele n − 2. Poarta: ≥ 2 seturi, primul și ultimul în zile diferite. */
function firstLastOf(sets: SetMatch[]): StoryExtras["firstLast"] {
  if (sets.length < 2) return undefined;
  const sorted = [...sets].sort((a, b) => ms(a.firstAt) - ms(b.firstAt));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first.day === last.day) return undefined;
  return { first: bookend(first), last: bookend(last), between: sorted.length - 2 };
}

// Ora de aur: aceleași valori ca GOLDEN_FROM / GOLDEN_TO din lib/stats.ts (acolo nu sunt exportate);
// testul din tests/story-extras-v2.test.ts verifică fereastra pe buildWrappedStats.
const GOLDEN_FROM = 20 * 60; // 20:00
const GOLDEN_TO = 21 * 60 + 15; // 21:15
const hhmmOf = (minOfDay: number) => `${pad(Math.floor(minOfDay / 60))}:${pad(minOfDay % 60)}`;

/** Poarta: ≥ 3 poze. `count ≤ inWindowCount`: în modul bilet goldenHourCount numără zile, nu poze, iar cardul spune „poze”. */
function goldenOf(s: WrappedStats): StoryExtras["golden"] {
  const count = s.goldenHourCount;
  if (!(count >= 3) || count > s.inWindowCount) return undefined;
  return { count, from: hhmmOf(GOLDEN_FROM), to: hhmmOf(GOLDEN_TO) };
}

/** Orele în ordinea zilei de festival (12:00 … 11:00): la egalitate câștigă ora mai devreme din zi. */
const FEST_HOURS = Array.from({ length: 24 }, (_, k) => (FESTIVAL.dayStartHour + k) % 24);
const MAX_SET_MIN = 24 * 60; // plasă de siguranță pentru o oră stricată (bucla merge minut cu minut)

/**
 * Ceasul: pentru fiecare set cu poze, fiecare minut din [firstAt, lastAt) pe ora lui locală.
 * Vârful = argmax; după miezul nopții = orele 00–07 din total. Poarta: Σ ≥ 60 și ≥ 3 ore cu minute.
 */
function clockOf(sets: SetMatch[]): StoryExtras["clock"] {
  const byHour = Array<number>(24).fill(0);
  for (const x of sets) {
    if (!x.mediaIds.length) continue; // seturile din lineup n-au ore reale
    const start = ms(x.firstAt);
    const end = Math.min(ms(x.lastAt), start + MAX_SET_MIN * MIN);
    for (let t = start; t < end; t += MIN) byHour[localHour(t)] += 1;
  }
  const sum = byHour.reduce((a, b) => a + b, 0);
  if (sum < 60 || byHour.filter((v) => v > 0).length < 3) return undefined;
  const peak = FEST_HOURS.reduce((best, h) => (byHour[h] > byHour[best] ? h : best), FEST_HOURS[0]);
  const after = byHour.slice(0, FESTIVAL.dayEndHour).reduce((a, b) => a + b, 0);
  return { peakHour: `${pad(peak)}:00`, peakMinutes: byHour[peak], afterMidnightPct: Math.round((100 * after) / sum), byHour };
}

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/**
 * „Măsurat azi, la HH:MM”: vârf live (Mosh Mode), în afara festivalului, din ziua de azi la București.
 * Ora vine din Intl (decembrie = UTC+2), nu din localHHMM (fix +03:00, ora festivalului din iulie).
 * Un vârf mai vechi (o probă de ieri) nu primește „azi”.
 */
function moshTodayOf(m: WrappedStats["topMosh"], now: Date | undefined): StoryExtras["moshToday"] {
  if (!m || m.source !== "live") return undefined;
  const at = new Date(m.at);
  if (!valid(at) || inWindow(at)) return undefined;
  const today = now ?? new Date(); // abia aici, nu ca valoare implicită (vezi buildStoryExtras)
  if (!valid(today) || ymd.format(at) !== ymd.format(today)) return undefined;
  return { at: hm(at) };
}
