// WrappedStats → datele în plus pe care le cer machetele (orele seturilor, bara zilei, recap-ul de pe outro) și
// câmpurile design-v2 (docs/design-v2.md). Regula v2: câmpul există ⇔ poarta lui de date trece ⇔ cardul apare.
// Nume de festival sau artiști nu se scriu aici: vin din WrappedStats și din data/ (Art. 9.1).
import artistYears from "@/data/artist-years.json";
import titleBlocklist from "@/data/title-blocklist.json";
import { PERSONAS } from "@/lib/ai/personas";
import { plural } from "@/lib/crew";
import { DEMO } from "@/lib/demo";
import { FESTIVAL, FESTIVAL_BRAND, festivalDay, inWindow, localHHMM, OFFSET_MS } from "@/lib/festival";
import { musicAgeOf, type YearsData } from "@/lib/musicAge";
import { rankArtists } from "@/lib/rank";
import { calendarAt, capRo, dateAtRo, dateRo, deRo, fmtDec, weekdayAtRo, weekdayRo } from "@/lib/ro";
import { slotById } from "@/lib/timetable";
import type { PersonaId, SetMatch, SongGuess, WrappedStats } from "@/lib/types";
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
 * `now` (opțional): doar pentru „Măsurat azi” (moshToday și mosh.variant today/other); apelurile vechi, cu 3 argumente, merg la fel.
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
  // ceasul: citit o singură dată și abia când chiar e nevoie (vârf live în afara festivalului), vezi mai sus
  let clockAt: Date | null = null;
  const today = () => clockAt ?? (clockAt = now ?? new Date());

  const v2: Partial<StoryExtras> = {
    photos: s.inWindowCount > 0 ? s.inWindowCount : undefined,
    atConcerts: atConcertsOf(s.sets),
    minutes: minutesOf(s),
    minutesByArtist: artists.length ? Object.fromEntries(artists.map((a) => [a.name, a.minutes])) : undefined,
    top5: artists.length >= 3 ? artists.slice(0, 5).map((a) => ({ name: a.name, minutes: a.minutes, label: durShort(a.minutes) })) : undefined,
    mine: mineOf(s.sets),
    ontime: ontimeOf(s.sets),
    firstLast: firstLastOf(s.sets),
    golden: goldenOf(s),
    night: nightOf(s),
    clock: clockOf(s.sets),
    moshToday: moshTodayOf(m, today),
    mosh: moshOf(s, today),
    personaFacts: personaFactsOf(s, persona),
    musicAge: musicAgeOf(s.sets, artistYears as unknown as YearsData) ?? undefined,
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
      m && m.score >= 1 ? `mosh ${moshScore(m.score)}` : null,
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

/**
 * Minute pe artist (artiștii cu mai multe sloturi adunați), desc; egalitate → mai multe poze, apoi numele (colațiune ro).
 * Clasamentul comun din lib/rank: același ca rezumatul, quiz-ul și PNG-urile (lib/slides), stats.topArtist și AI-ul.
 */
function byArtist(sets: SetMatch[]): ArtistTotal[] {
  return rankArtists(sets).map((a) => ({ name: a.artist, minutes: a.minutes, photos: a.photos }));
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
  return {
    hits: hits.length,
    eligible: rows.length,
    best: { artist: best.x.artist, at: localHHMM(new Date(best.x.firstAt)), delta: best.delta },
    // valul 2: punctele de pe axă, fiecare set eligibil în ordine cronologică (seturile pot veni amestecate)
    rows: [...rows].sort((a, b) => ms(a.x.firstAt) - ms(b.x.firstAt)).map((r) => ({ delta: r.delta })),
  };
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
function moshTodayOf(m: WrappedStats["topMosh"], today: () => Date): StoryExtras["moshToday"] {
  if (!m || m.source !== "live") return undefined;
  const at = new Date(m.at);
  if (!valid(at) || inWindow(at)) return undefined;
  const t = today(); // abia aici, nu ca valoare implicită (vezi buildStoryExtras)
  if (!valid(t) || ymd.format(at) !== ymd.format(t)) return undefined;
  return { at: hm(at) };
}

// ── design-v2, valul 2: intro (atConcerts), constelația (mine), noaptea, mosh, persona (spec §6.1, 6.4, 6.10, 6.13, 6.16) ──

/** Poze și clipuri făcute la concerte: Σ sets[].mediaIds (seturile din lineup n-au). Poarta: > 0. */
function atConcertsOf(sets: SetMatch[]): number | undefined {
  const n = sets.reduce((k, x) => k + x.mediaIds.length, 0);
  return n > 0 ? n : undefined;
}

/** Ordinea primei poze; o dată stricată merge la coadă (comparatorul nu dă NaN). */
const byFirstAt = (a: SetMatch, b: SetMatch) => {
  const ta = ms(a.firstAt);
  const tb = ms(b.firstAt);
  return (Number.isFinite(ta) ? ta : Infinity) - (Number.isFinite(tb) ? tb : Infinity) || 0;
};

/** Seturile omului pe program, în ordinea primei poze. Doar sloturi din SLOTS (altfel n-au pastilă), fără dubluri. */
function mineOf(sets: SetMatch[]): string[] | undefined {
  const ids = [...new Set([...sets].sort(byFirstAt).map((x) => x.slotId))].filter((id) => slotById(id));
  return ids.length ? ids : undefined;
}

const GUESS_GAP = 20 * MIN; // variantele ghicitorii: la cel puțin 20 de minute una de alta și de răspuns

/**
 * Cardul nopții (spec §6.10): cea mai lungă zi, axa ei de timp și ghicitoarea „La ce oră ai făcut ultima poză?”.
 * hours: „11,5” (o zecimală, ca longestDay); o valoare întreagă rămâne fără zecimală („11”, ca slide-ul L1).
 * from/to/fromMs/toMs, blocks cu fracții și guess: doar când știm sigur capetele zilei (dayRangeOf).
 */
function nightOf(s: WrappedStats): StoryExtras["night"] {
  const ld = s.longestDay;
  if (!ld || !Number.isInteger(ld.day) || ld.day < 1 || ld.day > 5 || !(ld.hours >= 0)) return undefined;
  const h = Math.round(ld.hours * 10) / 10;
  const base = { dateLabel: `${capRo(weekdayRo(ld.day))}, ${dateRo(ld.day)}`, hours: fmtDec(h, Number.isInteger(h) ? 0 : 1), hoursNum: h };
  const range = dayRangeOf(s, ld);
  if (!range) return { ...base, blocks: [] };
  const [fromMs, toMs] = range;
  const ofDay = s.sets.filter((x) => x.day === ld.day);
  const guess = guessOf(ofDay, toMs);
  return {
    ...base,
    from: hm(new Date(fromMs)),
    to: hm(new Date(toMs)),
    fromMs,
    toMs,
    blocks: blocksOf(ofDay, fromMs, toMs),
    ...(guess ? { guess } : {}),
  };
}

/**
 * Capetele zilei: longestDay.firstAt/lastAt (fluxul real, withDayRange); altfel earliestShot/latestShot, doar dacă
 * amândouă sunt din ziua lui longestDay (ele sunt extremele din tot festivalul). Fără interval (o singură poză) → null.
 */
function dayRangeOf(s: WrappedStats, ld: NonNullable<WrappedStats["longestDay"]>): [number, number] | null {
  const a = ld.firstAt ? ms(ld.firstAt) : NaN;
  const b = ld.lastAt ? ms(ld.lastAt) : NaN;
  if (Number.isFinite(a) && Number.isFinite(b)) return b > a ? [a, b] : null;
  const e = s.earliestShot ? new Date(s.earliestShot.at) : null;
  const l = s.latestShot ? new Date(s.latestShot.at) : null;
  if (!e || !l || festivalDay(e) !== ld.day || festivalDay(l) !== ld.day) return null;
  return l.getTime() > e.getTime() ? [e.getTime(), l.getTime()] : null;
}

/**
 * Seturile zilei pe axă: fracții din [from, to], tăiate la 0..1, în ordine. Sfârșitul unui set = max(lastAt,
 * firstAt + minutes): minutele estimate din „La concerte” (un set cu o singură poză are tot 15 minute).
 * Un set (din lineup) cu totul în afara intervalului n-are bloc: ar fi un punct lipit de capăt.
 */
function blocksOf(sets: SetMatch[], fromMs: number, toMs: number): { a: number; b: number }[] {
  const frac = (t: number) => Math.min(1, Math.max(0, (t - fromMs) / (toMs - fromMs)));
  return sets
    .map((x) => {
      const a = ms(x.firstAt);
      return { a, b: Math.max(ms(x.lastAt), Number.isFinite(x.minutes) ? a + x.minutes * MIN : a) };
    })
    .filter(({ a, b }) => Number.isFinite(a) && Number.isFinite(b) && b >= fromMs && a <= toMs)
    .map(({ a, b }) => ({ a: frac(a), b: frac(b) }))
    .sort((p, q) => p.a - q.a || p.b - q.b);
}

/**
 * Ghicitoarea: răspunsul = `to`. Variantele false = lastAt-ul celor mai târzii două seturi cu poze din ziua aceea,
 * terminate înainte de răspuns, fiecare la ≥ 20 min de celelalte și de răspuns (un set prea aproape e sărit).
 * Variantele: în ordinea orei, apoi rotite la stânga cu (suma cifrelor răspunsului) mod 3. Doar cu 2 variante false.
 */
function guessOf(sets: SetMatch[], toMs: number): { options: string[]; answer: number } | undefined {
  const picks: number[] = [];
  const ends = sets
    .filter((x) => x.mediaIds.length > 0)
    .map((x) => ms(x.lastAt))
    .filter((t) => Number.isFinite(t) && t < toMs)
    .sort((a, b) => b - a);
  for (const t of ends) {
    if (picks.length === 2) break;
    if ([toMs, ...picks].every((p) => Math.abs(p - t) >= GUESS_GAP)) picks.push(t);
  }
  if (picks.length < 2) return undefined;
  const answer = hm(new Date(toMs));
  const sorted = [toMs, ...picks].sort((a, b) => a - b).map((t) => hm(new Date(t)));
  const k = [...answer].reduce((n, c) => n + (/\d/.test(c) ? Number(c) : 0), 0) % 3;
  const options = [...sorted.slice(k), ...sorted.slice(0, k)];
  return { options, answer: options.indexOf(answer) };
}

type MoshCard = NonNullable<StoryExtras["mosh"]>;

/** Scorul afișat: rotunjit, cel mult 100 (gauge-ul are 42 de LED-uri pentru 0–100). */
const moshScore = (score: number) => Math.round(Math.min(100, score));

/**
 * Cardul mosh (spec §6.13): varianta, eyebrow-ul cu ora reală, scorul, piesa și eticheta „Simulat”.
 * festival = vârf live în fereastra festivalului; clip = din clip; today / other = vârf live în afara festivalului,
 * din ziua de azi la București sau din altă zi; empty = fără vârf sau cu scor sub 1 (ca slide-ul L1, W8).
 * Orele vin din Intl, cu Europe/Bucharest (decembrie = UTC+2), nu din localHHMM (fix +03:00, pentru iulie).
 */
function moshOf(s: WrappedStats, today: () => Date): MoshCard {
  const m = s.topMosh;
  if (!m || !(m.score >= 1)) return { variant: "empty", eyebrow: "", simulated: false };
  const at = new Date(m.at);
  const ok = valid(at);
  let variant: MoshCard["variant"];
  let eyebrow: string;
  if (m.source === "video") {
    variant = "clip";
    eyebrow = ok ? `Din clipul tău · ${inWindow(at) ? dayWordAt(at) : dateAtRo(at)}, ${hm(at)}` : "Din clipul tău";
  } else if (ok && inWindow(at)) {
    variant = "festival";
    eyebrow = `${capRo(dayWordAt(at))} · ${hm(at)}`;
  } else if (!ok) {
    variant = "other"; // o dată stricată: nu spunem nici „azi”, nici o dată
    eyebrow = "Măsurat în Mosh Mode";
  } else {
    const c = calendarAt(at);
    const t = calendarAt(today()); // ceasul, abia aici
    const same = !!c && !!t && c.y === t.y && c.m === t.m && c.d === t.d;
    variant = same ? "today" : "other";
    eyebrow = same
      ? `Măsurat azi, la ${hm(at)}, în Mosh Mode`
      : `Măsurat pe ${dateAtRo(at, !!c && !!t && c.y !== t.y)}, la ${hm(at)}, în Mosh Mode`; // alt an: cu anul
  }
  const song = songOf(m.song, variant);
  const peakG = m.source === "live" && Number.isFinite(m.peakG) && m.peakG > 0 ? fmtDec(m.peakG, 1) : undefined;
  return {
    variant,
    eyebrow,
    score: moshScore(m.score),
    ...(song ? { song } : {}),
    ...(peakG ? { peakG } : {}),
    // „Simulat”: vârful de festival al Wrapped-ului demo e fictiv; un vârf live adăugat de jurat (today/other) e real
    simulated: variant === "festival" && isDemoStats(s),
  };
}

/** „vineri noaptea” (ziua de festival; „noaptea” înainte de 08:00); între două zile de festival, ziua din calendar. */
function dayWordAt(at: Date): string {
  const d = festivalDay(at);
  if (d === null) return weekdayAtRo(at);
  return `${weekdayRo(d)}${localHour(at.getTime()) < FESTIVAL.dayEndHour ? " noaptea" : ""}`;
}

/**
 * Piesa: titlul doar dacă trece de isTitleAllowed (altfel rămâne artistul: „în timpul setului”); exact = melodia de pe
 * ecranul mare (estimated: false). Azi / altă zi: doar melodia exactă, un vârf de azi nu se leagă de programul din iulie.
 */
function songOf(g: SongGuess | null | undefined, variant: MoshCard["variant"]): MoshCard["song"] {
  if (!g) return undefined;
  const exact = g.estimated === false;
  if ((variant === "today" || variant === "other") && !exact) return undefined;
  const artist = typeof g.artist === "string" ? g.artist.trim() : "";
  const raw = typeof g.title === "string" ? g.title.trim() : "";
  const title = raw && isTitleAllowed(raw) ? raw : "";
  if (!artist && !title) return undefined;
  return title ? { title, artist, exact } : { artist, exact };
}

/** Persona-urile fără regulă verificabilă (fețe, grupuri, plajă): fără chip-uri, ca să nu inventăm un motiv. */
const NO_FACTS: readonly PersonaId[] = ["squad_captain", "main_character", "beach_bum"];

/**
 * Chip-urile de pe persona (spec §6.16): doar regulile adevărate, cu aceleași praguri și în aceeași ordine ca
 * personaFromStats (lib/ai/personas.ts); regula persona-ului întâi (own), maxim 3. front_row_warrior n-are regulă proprie.
 * În modul bilet (0 poze) latestShot e ora ieșirii și goldenHourCount numără zile: fără „Ultima poză”, fără „poze”.
 */
function personaFactsOf(s: WrappedStats, persona: PersonaId): StoryExtras["personaFacts"] {
  if (NO_FACTS.includes(persona)) return undefined;
  const facts: { rule: PersonaId; label: string }[] = [];
  const m = s.topMosh;
  if (m && m.score >= 85) facts.push({ rule: "mosh_pit_menace", label: `Mosh ${moshScore(m.score)}` });
  const last = s.latestShot;
  const h = last ? Number(last.label.slice(0, 2)) : NaN; // ca hourOf din personaFromStats
  if (last && s.inWindowCount > 0 && h >= 3 && h < 8) facts.push({ rule: "night_shift", label: `Ultima poză la ${last.label}` });
  const g = s.goldenHourCount;
  if (g >= 5 && g <= s.inWindowCount) facts.push({ rule: "sunset_chaser", label: `${deRo(g, "poză", "poze")} la ora de aur` });
  if (s.sets.length >= 10) facts.push({ rule: "headliner_hunter", label: deRo(s.sets.length, "set", "seturi") });
  const out = [...facts.filter((f) => f.rule === persona), ...facts.filter((f) => f.rule !== persona)]
    .slice(0, 3)
    .map((f) => ({ label: f.label, own: f.rule === persona }));
  return out.length ? out : undefined;
}

// Doar slotul și id-urile fictive „demo-…”: demoRun regenerează minutele pe set (firstAt/lastAt se schimbă la fiecare rulare).
const sameSet = (a: SetMatch, b: SetMatch) =>
  a.slotId === b.slotId &&
  Array.isArray(a.mediaIds) &&
  a.mediaIds.length === b.mediaIds.length &&
  a.mediaIds.every((id, k) => id === b.mediaIds[k]);

/**
 * Statisticile Wrapped-ului demo (date fictive, data/demo-wrapped.json). /qa/story trece DEMO.stats, /wrapped?demo
 * trece demoRun(…).stats (aceleași seturi, minute aleatoare, alt vârf). O copie (structuredClone, JSON reînviat) se
 * recunoaște după seturi: aceleași sloturi, aceleași id-uri fictive „demo-…”. Alt slot sau alte poze = nu e demo.
 */
export function isDemoStats(s: WrappedStats): boolean {
  const d = DEMO.stats.sets;
  if (s.sets === d) return true;
  // galeria aleatorie din „Vezi un Wrapped demo” (lib/demoRandom): toate id-urile sunt fictive, „demo-r-…”
  if (Array.isArray(s.sets) && s.sets.length > 0 && s.sets.every((x) => Array.isArray(x.mediaIds) && x.mediaIds.length > 0 && x.mediaIds.every((id) => typeof id === "string" && id.startsWith("demo-r-")))) return true;
  return d.length > 0 && Array.isArray(s.sets) && s.sets.length === d.length && s.sets.every((x, k) => sameSet(x, d[k]));
}

// ── titlurile de piese pe cardul mosh (spec §6.13, data/title-blocklist.json) ──

const TITLE_TERMS: readonly string[] = titleBlocklist.terms;
const fold = (t: string) => t.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();
const split = (t: string) => t.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", $: "s", "@": "a" };
/** Un cuvânt cenzurat cu steluță („F*ck”, „N****”): blocat oricum, ce ascunde steluța e aproape mereu o înjurătură. */
const MASKED = /[\p{L}\p{N}]\*|\*[\p{L}\p{N}]/u;

type TitleForm = { words: string[]; text: string };
type TitleMatcher = (f: TitleForm) => boolean;

/** Literele despărțite, lipite la loc: „F.U.C.K” → „fuck” (doar rânduri de ≥ 2 cuvinte dintr-o literă). */
function lettersRuns(ws: string[]): string[] {
  const out: string[] = [];
  let run = "";
  for (const w of [...ws, ""]) {
    if (w.length === 1) run += w;
    else {
      if (run.length >= 2) out.push(run);
      run = "";
    }
  }
  return out;
}

/** Titlul ca text normalizat (litere mici, fără diacritice) și în citirea „leet” (b!tch, $hit, 5h1t). */
function titleForms(title: string): TitleForm[] {
  const base = fold(title);
  const leet = base.replace(/[013457$@]/g, (c) => LEET[c] ?? c).replace(/!(?=[\p{L}\p{N}])/gu, "i"); // „Pink!” rămâne „pink”
  return [base, leet].map((t) => {
    const ws = split(t);
    return { words: [...ws, ...lettersRuns(ws)], text: ` ${ws.join(" ")} ` };
  });
}

/** „x” = cuvânt întreg (cu spații: expresie); „x*” = începe cu x; „*x” = se termină cu x; „*x*” = conține x. */
function matcherOf(term: string): TitleMatcher | null {
  const t = fold(term).trim();
  const inside = t.length > 2 && t.startsWith("*") && t.endsWith("*");
  const prefix = !inside && t.endsWith("*");
  const suffix = !inside && t.startsWith("*");
  const parts = split(t);
  if (!parts.length) return null;
  if (parts.length > 1) {
    const phrase = ` ${parts.join(" ")} `;
    return (f) => f.text.includes(phrase);
  }
  const [w0] = parts;
  if (inside) return (f) => f.words.some((w) => w.includes(w0));
  if (prefix) return (f) => f.words.some((w) => w.startsWith(w0));
  if (suffix) return (f) => f.words.some((w) => w.endsWith(w0));
  return (f) => f.words.includes(w0);
}

const compileTerms = (terms: readonly string[]) => terms.map(matcherOf).filter((x): x is TitleMatcher => x !== null);
const DEFAULT_MATCHERS = compileTerms(TITLE_TERMS);

/**
 * Titlul unei piese poate apărea pe cardul oficial? Nu, dacă are o înjurătură sau o insultă din blocklist
 * (data/title-blocklist.json; testele pot injecta alți termeni) sau un cuvânt cenzurat cu steluță.
 */
export function isTitleAllowed(title: string, terms: readonly string[] = TITLE_TERMS): boolean {
  if (MASKED.test(title)) return false;
  const matchers = terms === TITLE_TERMS ? DEFAULT_MATCHERS : compileTerms(terms);
  return !titleForms(title).some((f) => matchers.some((match) => match(f)));
}

// ── juriu, 13 dec: cardul „Festivalul tău, povestit de AI” (aimoments) ──

/** Câte caractere poate avea un moment pe card (ca MAX_MOMENT_CHARS din lib/ai/schema; peste, îl lăsăm deoparte). */
const AI_MOMENT_MAX = 120;

/**
 * Momentele scrise de AI (răspunsul /api/analyze, deja verificate pe server) → `extras.aiMoments`: texte curate, fără
 * goluri și dubluri, cel mult 3. Sub 2 → undefined (fără card). Fără AI nu există momente: nu le scriem local.
 */
export function aiMomentsOf(ai: { moments?: readonly unknown[] } | null | undefined): string[] | undefined {
  const raw = ai?.moments;
  if (!Array.isArray(raw)) return undefined;
  const out = [...new Set(raw.filter((m): m is string => typeof m === "string").map((m) => m.trim()))]
    .filter((m) => m.length > 0 && m.length <= AI_MOMENT_MAX)
    .slice(0, 3);
  return out.length >= 2 ? out : undefined;
}

// ── 13 dec: cardul „Crew: cu cine ai stat cel mai mult” (crewtop) ──

/**
 * Lista crew-ului pentru card: doar cei cu minute > 0, descrescător, cel mult 5, cu eticheta „9h 40m”.
 * Goală → undefined (fără listă; cardul arată invitația dacă e `crewInvite`).
 */
export function crewTopOf(list: readonly { name: string; minutes: number }[] | null | undefined): StoryExtras["crewTop"] {
  const rows = (list ?? [])
    .filter((r) => r && typeof r.name === "string" && r.name.trim() && Number.isFinite(r.minutes) && r.minutes > 0)
    .map((r) => ({ name: r.name.trim(), minutes: Math.round(r.minutes) }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 5);
  return rows.length ? rows.map((r) => ({ ...r, label: durShort(r.minutes) })) : undefined;
}
