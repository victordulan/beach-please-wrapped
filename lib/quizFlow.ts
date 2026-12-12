// Quiz-ul Wrapped (#22): „La ce concert ai stat cel mai mult?”, ca slide separat înaintea seturilor.
// Datele vin de la laptopul 1 (`quiz` pe slide-ul `sets`); aici doar ordinea, oprirea și verdictul.
import type { SlideData } from "@/lib/types";

/** Cadrul (din scena quiz) la care player-ul se oprește și așteaptă tap-ul: variantele au intrat toate. */
export const QUIZ_HOLD = 40;
/** Durata scenei quiz: oprirea + dezvăluirea. */
export const QUIZ_FRAMES = 120;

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
