// Quiz-ul Wrapped (#22): „La ce concert ai stat cel mai mult?”, ca slide separat înaintea seturilor.
// Datele vin de la laptopul 1 (`quiz` pe slide-ul `sets`); aici doar ordinea, oprirea și verdictul.
import { fmtInt, unitRo } from "@/lib/ro";
import type { SlideData } from "@/lib/types";
import type { StoryExtras } from "@/components/story/remotion/scenes";

/** Cadrul (din scena quiz) la care player-ul se oprește și așteaptă tap-ul: variantele au intrat toate. */
export const QUIZ_HOLD = 40;
/** Durata scenei quiz: oprirea + dezvăluirea (design-v2: barele se umplu cu minutele reale, apoi verdictul). */
export const QUIZ_FRAMES = 135;

type Quiz = NonNullable<SlideData["quiz"]>;
const valid = (q: SlideData["quiz"]): q is Quiz =>
  !!q && q.options.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length;

/** Inserează slide-ul „quiz” înaintea slide-ului cu quiz și „summary” înaintea outro-ului cu rezumat. `orig[k]` = indexul slide-ului original (Salvează/Distribuie). */
export function expandWithQuiz(slides: SlideData[]): { slides: SlideData[]; orig: number[] } {
  const out: SlideData[] = [];
  const orig: number[] = [];
  slides.forEach((sl, k) => {
    if (valid(sl.quiz)) {
      out.push({ key: "quiz", title: sl.quiz.question, big: "", quiz: sl.quiz });
      orig.push(k);
    }
    // #22.4: rezumatul (ca la Spotify) intră ca ultim slide înainte de outro; datele vin de la L1 pe outro
    const sum = sl.summary;
    if (sum && (sum.persona || sum.topSets.length || sum.stats.length)) {
      out.push({ key: "summary", title: "Rezumatul tău", big: "", summary: sum });
      orig.push(slides.length); // PNG-ul rezumatului e ultimul fișier din buildStoryFiles, după toate slide-urile
    }
    out.push(sl);
    orig.push(k);
  });
  return { slides: out, orig };
}

export function shouldHoldQuiz(t: { key: string; start: number }, frame: number, answer: number | null): boolean {
  return t.key === "quiz" && answer === null && frame >= t.start + QUIZ_HOLD;
}

export function quizVerdict(answer: number | null, q: Quiz): { correct: boolean; line: string } {
  const right = q.options[q.answer];
  if (answer === null) return { correct: false, line: `Răspunsul: ${right}.` };
  return answer === q.answer ? { correct: true, line: "Ai ghicit!" } : { correct: false, line: `Aproape. Era ${right}.` };
}

/** Numele PNG-ului pentru indexul din story (Salvează): slide-urile după cheie, iar `slides.length` = rezumatul. */
export function storyFileName(slides: SlideData[], i: number): string | null {
  if (i >= 0 && i < slides.length) return `wrapped-${slides[i].key}.png`;
  if (i === slides.length && slides.some((s) => s.summary)) return "wrapped-rezumat.png";
  return null;
}

/** „Ultimul” ecran (Distribuie tot, Presale): outro-ul sau rezumatul de după el. */
export const isLastStoryIndex = (i: number, count: number) => i >= count - 1;

// ── design-v2 (docs/design-v2/spec.md §5, §7) ──

/**
 * Ordinea canonică a cardurilor (spec §5). Cardurile virtuale (fără slide de la L1) apar doar când au date în
 * StoryExtras; stage și crowd intră doar când vin ca slide-uri (încă fără scenă și fără date).
 */
export const ORDER = [
  "intro",
  "minutes",
  "quiz",
  "sets",
  "top5",
  "musicage",
  "ontime",
  "stage",
  "firstlast",
  "golden",
  "night",
  "clock",
  "crowd",
  "mosh",
  "wristband",
  "moments",
  "crewtop",
  "aimoments",
  "persona",
  "summary",
  "outro",
] as const;

/** Actele poveștii (barele de progres au goluri mai mari între acte). Cheile necunoscute țin de actul cardului dinainte. */
export const ACT_OF: Record<string, 1 | 2 | 3 | 4> = {
  intro: 1, minutes: 1, quiz: 1, sets: 1, top5: 1, musicage: 1, ontime: 1, stage: 1,
  firstlast: 2, golden: 2, night: 2, clock: 2,
  crowd: 3, mosh: 3, wristband: 3, moments: 3, crewtop: 3, aimoments: 3,
  persona: 4, summary: 4, outro: 4,
};

/**
 * Cadrul la care persona așteaptă tap-ul: grila, spotul pe insigna ta, „Tu ești…” și „Atinge ca să afli”. Dezvăluirea
 * curge strict după el; în player, scena nu trece de el până la tap (x.personaHold, Persona.tsx).
 */
export const PERSONA_HOLD = 84;

/**
 * Opririle (spec §7): la cadrul `at` al cardului (-1 = ultimul cadru), până la tap sau după `autoMs` (null = doar tap).
 * Noaptea se oprește doar când are ghicitoarea (holdOf / holdFrame cu extras). Persona: 8 s, ca omul să apuce să atingă
 * (dezvăluirea e a lui, nu a timer-ului).
 */
export const HOLDS: Record<string, { at: number; autoMs: number | null }> = {
  quiz: { at: QUIZ_HOLD, autoMs: 8000 },
  night: { at: 40, autoMs: 8000 },
  persona: { at: PERSONA_HOLD, autoMs: 8000 },
  summary: { at: -1, autoMs: null },
};

/** Cel mai mare pas între două cadre consecutive pe care îl luăm drept ritm de redare (peste = seek / tab revenit). */
export const HOLD_LOOKAHEAD_MAX = 6;

/**
 * Se armează oprirea acum? Pe un telefon lent, Player-ul sare cadre (82 → 85), iar `frameupdate` vine după ce cadrul
 * s-a pictat: fără predicție, dezvăluirea de după oprire apare o clipă, apoi player-ul sare înapoi și așteaptă tap-ul.
 * Regula: oprirea pornește când cadrul următor (cadrul + pasul observat de la `prev`) ar trece de `at`. Pasul 1 = exact
 * ca înainte (frame ≥ at); pașii care nu sunt ritm (≤ 0, > HOLD_LOOKAHEAD_MAX, fără istoric) contează ca 1.
 */
export function shouldArmHold(frame: number, at: number, prev: number | null): boolean {
  if (!Number.isFinite(frame) || !Number.isFinite(at)) return false;
  if (frame >= at) return true;
  const step = prev == null || !Number.isFinite(prev) ? 1 : frame - prev;
  return frame + (step >= 1 && step <= HOLD_LOOKAHEAD_MAX ? step : 1) > at;
}

/** Doar cheile proprii: „constructor”, „toString” sau „__proto__” nu sunt carduri. */
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Ghicitoarea nopții e validă: cel puțin 3 ore (răspunsul + ≥ 2 variante false), răspunsul e una dintre ele. */
export function hasNightGuess(x?: Partial<Pick<StoryExtras, "night">> | null): boolean {
  const g = x?.night?.guess;
  return !!g && Array.isArray(g.options) && g.options.length >= 3 && Number.isInteger(g.answer) && g.answer >= 0 && g.answer < g.options.length;
}

/** Oprirea cardului `key` (sau null). Noaptea: doar cu ghicitoarea validă în `x`. */
export function holdOf(key: string, x?: Partial<Pick<StoryExtras, "night">> | null): { at: number; autoMs: number | null } | null {
  if (!own(HOLDS, key)) return null;
  if (key === "night" && !hasNightGuess(x)) return null;
  return HOLDS[key];
}

/** Actul fiecărui card din story (barele de progres pe acte). Cheile necunoscute țin de actul cardului dinainte. */
export function actsOf(cards: readonly { key: string }[]): (1 | 2 | 3 | 4)[] {
  let act: 1 | 2 | 3 | 4 = 1;
  return cards.map(({ key }) => (act = own(ACT_OF, key) ? ACT_OF[key] : act));
}

/** Golul dinaintea fiecărei bare de progres (spec §7): 0 la prima, 4 px în același act, 10 px între acte. */
export function barGaps(cards: readonly { key: string }[]): number[] {
  const acts = actsOf(cards);
  return acts.map((a, k) => (k === 0 ? 0 : a !== acts[k - 1] ? 10 : 4));
}

/** Cue-ul de soare: ultimele 9 cadre ale cardului, doar la auto-avans (tap-ul sare direct la cadrul 0 al următorului). */
export const CUE_FRAMES = 9;

/**
 * Durata fiecărui card, în cadre la 30 fps (grila de 15 cadre = 120 BPM), cu cele 9 cadre de cue incluse. Același
 * tabel pentru scene (WrappedComposition) și pentru timeline (bare, tap, opriri).
 */
export const CARD_FRAMES: Record<string, number> = {
  intro: 150,
  minutes: 165,
  quiz: QUIZ_FRAMES,
  sets: 165,
  top5: 210,
  // 13 dec: vârsta muzicală (ruleta cifrei f12–f40, axa anilor f50–f95, liniile f100–f120; restul = timp de citit)
  musicage: 195,
  ontime: 150,
  stage: 135,
  firstlast: 135,
  golden: 135,
  night: 195,
  clock: 165,
  crowd: 120,
  mosh: 195,
  wristband: 150,
  moments: 165,
  // 13 dec: crew-ul (#5 → #2 pe rând, #1 erou la f84, minutele numără până la ~f110) sau invitația
  crewtop: 195,
  // juriu, 13 dec: 2–3 propoziții scrise de AI, care intră pe rând (f15, f60, f105); restul cardului e timp de citit
  aimoments: 285,
  persona: 225,
  summary: 150,
  outro: 150,
};

/** Accentul butonului principal (spec §7 „Peak emphasis”), o dată pe vizită: cadrul cardului la care pulsează. */
export const EMPHASIS: Record<string, number> = { top5: 100, mosh: 110, persona: PERSONA_HOLD + 66, summary: 120 };

/** Bugetul poveștii (spec §5): cel mult 14 carduri; peste, se taie în ordinea asta. Restul nu se taie niciodată. */
export const MAX_CARDS = 14;
export const DROP_ORDER = ["clock", "ontime", "firstlast", "crowd", "golden", "stage"] as const;

/** Scara poveștii: tot cardul pe lățime, iar pe înălțime până la 1720 (pe ecrane late se taie 100 px sus și jos). */
export const FIT_H = 1720;
/**
 * Geometria canvas-ului 1080×1920 în viewport (spec §7 „Fit”): s = min(vw/1080, vh/1720), centrat. `top` poate fi
 * negativ: se taie până la 100 px de compoziție sus și jos, unde stă chrome-ul. Pur (îl folosesc și alte ecrane).
 */
export function fitStory(vw: number, vh: number): { s: number; w: number; h: number; left: number; top: number } {
  const ok = Number.isFinite(vw) && Number.isFinite(vh) && vw > 0 && vh > 0;
  const s = ok ? Math.min(vw / 1080, vh / FIT_H) : 0;
  const w = 1080 * s;
  const h = 1920 * s;
  return { s, w, h, left: ok ? (vw - w) / 2 : 0, top: ok ? (vh - h) / 2 : 0 };
}

/** Cheile necunoscute primesc scena de rezervă (night), deci și durata ei. */
export const framesOf = (key: string): number => (own(CARD_FRAMES, key) ? CARD_FRAMES[key] : CARD_FRAMES.night);

/** Timeline-ul poveștii (Series): o scenă după alta, tăieturi, fără suprapunere. `start` = suma duratelor de dinainte. */
export function storyTimeline(cards: readonly { key: string }[]): { key: string; start: number; frames: number }[] {
  let at = 0;
  return cards.map(({ key }) => {
    const frames = framesOf(key);
    const t = { key, start: at, frames };
    at += frames;
    return t;
  });
}

/**
 * Cadrul absolut la care player-ul se oprește pe cardul ăsta (HOLDS), sau null fără oprire. `at` = -1 → ultimul cadru.
 * `x` (opțional): extras-ul poveștii; fără el, noaptea nu se oprește (ghicitoarea cere x.night.guess).
 */
export function holdFrame(t: { key: string; start: number; frames: number }, x?: Partial<Pick<StoryExtras, "night">> | null): number | null {
  const h = holdOf(t.key, x);
  if (!h || !(t.frames >= 1)) return null;
  return t.start + (h.at < 0 ? t.frames - 1 : Math.min(h.at, t.frames - 1));
}

/** Cardurile virtuale noi (fără slide de la L1) și poarta lor. Contractul din scenes/shared.tsx: câmpul există ⇔ poarta trece. */
const VIRTUAL: Record<string, (x: Partial<StoryExtras>) => boolean> = {
  minutes: (x) => x.minutes != null,
  top5: (x) => Array.isArray(x.top5) && x.top5.length >= 3,
  ontime: (x) => x.ontime != null,
  stage: (x) => x.stage != null && Array.isArray(x.stage.rows) && x.stage.rows.length > 0,
  firstlast: (x) => x.firstLast != null,
  golden: (x) => x.golden != null,
  clock: (x) => x.clock != null,
  // doar momentele scrise de AI (verificate pe server); fără AI nu există card, nu scriem noi „AI” local
  aimoments: (x) => Array.isArray(x.aiMoments) && x.aiMoments.length >= 2,
  // 13 dec: vârsta muzicală (≥ 3 seturi cu an, lib/musicAge) și crew-ul (listă sau invitație)
  musicage: (x) => !!x.musicAge && Number.isFinite(x.musicAge.age) && x.musicAge.sets?.length >= 3,
  crewtop: (x) => (Array.isArray(x.crewTop) && x.crewTop.length >= 1) || x.crewInvite === true,
};
const RANK: Record<string, number> = Object.fromEntries(ORDER.map((k, i) => [k, i]));

/**
 * design-v2: expandWithQuiz (quiz înaintea seturilor, rezumatul înaintea outro-ului) + cardurile virtuale noi
 * (minutes, top5, ontime, firstlast, golden, clock) când au date în `extras`, totul în ordinea din ORDER, apoi bugetul:
 * peste `max` carduri (implicit MAX_CARDS = 14) se taie în ordinea DROP_ORDER (clock → ontime → firstlast → crowd →
 * golden → stage); restul nu se taie niciodată. `max = Infinity` = fără buget (ex. galeria de QA).
 * Cheile L1 care nu sunt în ORDER rămân imediat după slide-ul cunoscut de dinainte.
 * `orig[k]` = indexul slide-ului L1 (Salvează/Distribuie); cardurile virtuale noi au `orig` = -1 (fără PNG de la L1).
 * Merge și pe Wrapped-ul doar din lineup (fără intro, primul slide = seturile).
 */
export function expandStory(slides: SlideData[], extras?: Partial<StoryExtras>, max: number = MAX_CARDS): { slides: SlideData[]; orig: number[] } {
  const base = expandWithQuiz(slides);
  const x = extras ?? {};
  let rank = -1;
  const items = base.slides.map((sl, i) => {
    if (own(RANK, sl.key)) rank = RANK[sl.key];
    return { sl, orig: base.orig[i], rank, tie: i };
  });
  const present = new Set(base.slides.map((sl) => sl.key));
  for (const key of ORDER) {
    if (!own(VIRTUAL, key) || present.has(key) || !VIRTUAL[key](x)) continue;
    items.push({ sl: { key, title: "", big: "" }, orig: -1, rank: RANK[key], tie: base.slides.length + RANK[key] });
  }
  items.sort((a, b) => a.rank - b.rank || a.tie - b.tie);
  let kept = items;
  for (const key of DROP_ORDER) {
    if (kept.length <= max) break;
    kept = kept.filter((t) => t.sl.key !== key);
  }
  return { slides: kept.map((t) => t.sl), orig: kept.map((t) => t.orig) };
}

/**
 * De unde vin minutele la concerte, pentru etichete și cititoare de ecran: pozele (implicit), scanările simulate
 * ale brățării sau intervalele GPS (reale sau simulate). Fluxurile fără poze nu spun „din orele pozelor”.
 */
/** Eticheta ultimei ore din noapte, după sursă: poze → „Ultima poză”, bilet → „Ai plecat la”, GPS → „Ultima ieșire”. */
export function lastLabelRo(source: StoryExtras["source"]): string {
  return source === "ticket" ? "Ai plecat la" : source === "gps" || source === "replay" ? "Ultima ieșire" : "Ultima poză";
}

export function minutesSourceRo(source?: StoryExtras["source"]): string {
  if (source === "ticket") return "estimate din scanările simulate ale brățării";
  if (source === "gps") return "estimate din intervalele GPS";
  if (source === "replay") return "estimate din simularea GPS";
  return "estimate din orele pozelor";
}

// ── Accesibilitate (spec §7): ce anunță regiunea aria-live la fiecare card ──

/** Numele fără emoji-ul din față („⚡ Mosh Pit Menace” → „Mosh Pit Menace”). */
const bare = (t: string) => t.replace(/^[^\p{L}\p{N}]+/u, "").trim();
const dot = (t: string) => (/[.!?…”]$/.test(t) ? t : `${t}.`);

/**
 * Propoziția pentru cititoarele de ecran: „Cardul 5 din 14. Seturile tale de top. Numărul 1: {artist}, 1h 10m.”
 * Fără spoilere: quiz-ul și ghicitoarea nopții își spun variantele până la răspuns, persona își spune numele abia după
 * dezvăluire; pe intro și pe seturi nu citim `sub` (ora ultimei poze și artistul cel mai pozat sunt întrebări mai încolo).
 */
export function cardAria(
  slide: SlideData,
  x: Partial<StoryExtras>,
  i: number,
  n: number,
  st: { quiz?: number | null; night?: number | null; revealed?: boolean } = {},
): string {
  const plain = () => {
    const t = [slide.title, bare(slide.big)].filter(Boolean).join(": ");
    return t ? dot(t) : "";
  };
  let body: string;
  switch (slide.key) {
    case "intro": {
      const p = x.photos;
      body = `Wrapped-ul tău${x.nickname ? `, ${x.nickname}` : ""}.${p ? ` ${fmtInt(p)} ${p === 1 ? "poză sau clip" : `${unitRo(p, "poză", "poze")} și clipuri`}.` : ""}`;
      break;
    }
    case "minutes":
      body = x.minutes ? `${fmtInt(x.minutes.total)} ${unitRo(x.minutes.total, "minut", "minute")} la concerte, ${minutesSourceRo(x.source)}.` : plain();
      break;
    case "quiz": {
      const q = slide.quiz;
      if (!q) body = plain();
      else if (st.quiz == null) body = `Întrebare rapidă. ${dot(q.question)} Variante: ${q.options.join(", ")}.`;
      else body = `${st.quiz === q.answer ? "Ai ghicit. " : ""}Răspunsul: ${q.options[q.answer]}.`;
      break;
    }
    case "top5": {
      const t = x.top5?.[0];
      body = t ? `Seturile tale de top. Numărul 1: ${t.name}, ${t.label}.` : "Seturile tale de top.";
      break;
    }
    case "stage": {
      const g = x.stage;
      body = g ? `Scena ta: ${g.hero}. ${dot(g.totalLine)}${g.line ? ` ${dot(g.line)}` : ""} ${dot(g.sourceLabel)}` : plain();
      break;
    }
    case "ontime":
      body = x.ontime ? `De la primul minut: ${x.ontime.hits} din ${x.ontime.eligible} seturi.` : plain();
      break;
    case "firstlast": {
      const f = x.firstLast;
      const when = (b: { when: string; at: string }) => `${b.when}${b.at && !b.when.includes(b.at) ? `, ${b.at}` : ""}`;
      body = f ? `Primul set: ${f.first.artist}, ${when(f.first)}. Ultimul: ${f.last.artist}, ${when(f.last)}.` : plain();
      break;
    }
    case "golden":
      body = x.golden ? `${fmtInt(x.golden.count)} ${unitRo(x.golden.count, "poză", "poze")} la ora de aur, între ${x.golden.from} și ${x.golden.to}.` : plain();
      break;
    case "night": {
      const nt = x.night;
      if (nt && hasNightGuess(x) && st.night == null) body = `${nt.dateLabel}, cea mai lungă zi. La ce oră ai făcut ultima poză? Variante: ${nt.guess!.options.join(", ")}.`;
      else body = `${plain()}${nt?.to ? ` ${lastLabelRo(x.source)}: ${nt.to}.` : ""}`;
      break;
    }
    case "clock":
      body = x.clock ? `Ora ta de vârf: ${x.clock.peakHour}.` : plain();
      break;
    case "aimoments": {
      const m = (x.aiMoments ?? []).map(dot);
      body = `Festivalul tău, povestit de AI.${m.length ? ` ${m.join(" ")}` : ""} Text generat cu AI din cifrele tale.`;
      break;
    }
    case "musicage": {
      const a = x.musicAge;
      body = a ? `Vârsta ta muzicală: ${a.age} ${unitRo(a.age, "an", "ani")}, după anii pieselor din seturile tale. Cel mai vechi: ${a.oldest.artist}, ${a.oldest.year}. Cel mai nou: ${a.newest.artist}, ${a.newest.year}.` : plain();
      break;
    }
    case "crewtop": {
      const t = x.crewTop;
      if (t?.length) body = `Crew-ul tău. Cel mai mult ai stat cu ${t[0].name}, ${t[0].label}.${t.length > 1 ? ` Apoi: ${t.slice(1).map((r) => `${r.name}, ${r.label}`).join("; ")}.` : ""}${x.demo ? " Date fictive." : ""}`;
      else body = "Fă-ți crew-ul și află cu cine ai stat cel mai mult.";
      break;
    }
    case "persona":
      body = st.revealed ? `Tu ești ${bare(slide.big)}.${slide.sub ? ` ${dot(slide.sub)}` : ""}` : "Există 8 tipuri de festivalieri. Atinge ca să afli.";
      break;
    case "summary": {
      const sum = slide.summary;
      body = sum ? `Cardul tău.${sum.persona ? ` ${bare(sum.persona)}.` : ""}${sum.topSets.length ? ` Seturile tale de top: ${sum.topSets.join(", ")}.` : ""}` : "Cardul tău.";
      break;
    }
    default:
      body = plain();
  }
  return body ? `Cardul ${i + 1} din ${n}. ${body}` : `Cardul ${i + 1} din ${n}.`;
}
