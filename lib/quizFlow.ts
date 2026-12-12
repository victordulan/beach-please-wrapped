// Quiz-ul Wrapped (#22): „La ce concert ai stat cel mai mult?”, ca slide separat înaintea seturilor.
// Datele vin de la laptopul 1 (`quiz` pe slide-ul `sets`); aici doar ordinea, oprirea și verdictul.
import type { SlideData } from "@/lib/types";
import type { StoryExtras } from "@/components/story/remotion/scenes";

/** Cadrul (din scena quiz) la care player-ul se oprește și așteaptă tap-ul: variantele au intrat toate. */
export const QUIZ_HOLD = 40;
/** Durata scenei quiz: oprirea + dezvăluirea (design-v2: barele se umplu cu minutele reale, apoi verdictul). */
export const QUIZ_FRAMES = 150;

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

// ── design-v2 (docs/design-v2.md) ──

/** Ordinea canonică a cardurilor. Cardurile virtuale (fără slide de la L1) apar doar când au date în StoryExtras. */
export const ORDER = [
  "intro",
  "minutes",
  "quiz",
  "sets",
  "top5",
  "ontime",
  "firstlast",
  "golden",
  "night",
  "clock",
  "mosh",
  "wristband",
  "moments",
  "persona",
  "summary",
  "outro",
] as const;

/** Actele poveștii (barele de progres au goluri mai mari între acte). Cheile necunoscute țin de actul cardului dinainte. */
export const ACT_OF: Record<string, 1 | 2 | 3 | 4> = {
  intro: 1, minutes: 1, quiz: 1, sets: 1, top5: 1, ontime: 1,
  firstlast: 2, golden: 2, night: 2, clock: 2,
  mosh: 3, wristband: 3, moments: 3,
  persona: 4, summary: 4, outro: 4,
};

/** Opririle: la cadrul `at` al cardului (-1 = ultimul cadru), până la tap sau după `autoMs` (null = doar tap). */
export const HOLDS: Record<string, { at: number; autoMs: number | null }> = {
  quiz: { at: QUIZ_HOLD, autoMs: 10000 },
  persona: { at: 84, autoMs: 4000 },
  summary: { at: -1, autoMs: null },
};

/** Doar cheile proprii: „constructor”, „toString” sau „__proto__” nu sunt carduri. */
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Actul fiecărui card din story (barele de progres pe acte). Cheile necunoscute țin de actul cardului dinainte. */
export function actsOf(cards: readonly { key: string }[]): (1 | 2 | 3 | 4)[] {
  let act: 1 | 2 | 3 | 4 = 1;
  return cards.map(({ key }) => (act = own(ACT_OF, key) ? ACT_OF[key] : act));
}

/**
 * Durata fiecărui card, în cadre la 30 fps (grila de 15 cadre = 120 BPM). Același tabel pentru scene
 * (WrappedComposition) și pentru timeline (bare, tap, opriri).
 */
export const CARD_FRAMES: Record<string, number> = {
  intro: 150,
  minutes: 150,
  quiz: QUIZ_FRAMES,
  sets: 165,
  top5: 210,
  ontime: 150,
  firstlast: 135,
  golden: 135,
  night: 180,
  clock: 165,
  mosh: 195,
  wristband: 150,
  moments: 165,
  persona: 225,
  summary: 180,
  outro: 150,
};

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

/** Cadrul absolut la care player-ul se oprește pe cardul ăsta (HOLDS), sau null fără oprire. `at` = -1 → ultimul cadru. */
export function holdFrame(t: { key: string; start: number; frames: number }): number | null {
  if (!own(HOLDS, t.key) || !(t.frames >= 1)) return null;
  const { at } = HOLDS[t.key];
  return t.start + (at < 0 ? t.frames - 1 : Math.min(at, t.frames - 1));
}

/** Cardurile virtuale noi (fără slide de la L1) și poarta lor. Contractul din scenes/shared.tsx: câmpul există ⇔ poarta trece. */
const VIRTUAL: Record<string, (x: Partial<StoryExtras>) => boolean> = {
  minutes: (x) => x.minutes != null,
  top5: (x) => Array.isArray(x.top5) && x.top5.length >= 3,
  ontime: (x) => x.ontime != null,
  firstlast: (x) => x.firstLast != null,
  golden: (x) => x.golden != null,
  clock: (x) => x.clock != null,
};
const RANK: Record<string, number> = Object.fromEntries(ORDER.map((k, i) => [k, i]));

/**
 * design-v2: expandWithQuiz (quiz înaintea seturilor, rezumatul înaintea outro-ului) + cardurile virtuale noi
 * (minutes, top5, ontime, firstlast, golden, clock) când au date în `extras`, totul în ordinea din ORDER.
 * Cheile L1 care nu sunt în ORDER rămân imediat după slide-ul cunoscut de dinainte.
 * `orig[k]` = indexul slide-ului L1 (Salvează/Distribuie); cardurile virtuale noi au `orig` = -1 (fără PNG de la L1).
 * Merge și pe Wrapped-ul doar din lineup (fără intro, primul slide = seturile).
 */
export function expandStory(slides: SlideData[], extras?: Partial<StoryExtras>): { slides: SlideData[]; orig: number[] } {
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
  return { slides: items.map((t) => t.sl), orig: items.map((t) => t.orig) };
}
