import { describe, expect, it } from "vitest";
import { expandWithQuiz, isLastStoryIndex, QUIZ_HOLD, quizVerdict, shouldHoldQuiz, storyFileName } from "@/lib/quizFlow";
import type { SlideData } from "@/lib/types";

const s = (key: string, extra: Partial<SlideData> = {}): SlideData => ({ key, title: key, big: "", ...extra });
const quiz = { question: "La ce concert ai stat cel mai mult?", options: ["A", "B", "C"], answer: 1 };

describe("#22.3 quiz-ul înaintea seturilor", () => {
  it("fără quiz: slide-urile rămân la fel, indexul original = indexul", () => {
    const r = expandWithQuiz([s("intro"), s("sets"), s("outro")]);
    expect(r.slides.map((x) => x.key)).toEqual(["intro", "sets", "outro"]);
    expect(r.orig).toEqual([0, 1, 2]);
  });
  it("cu quiz pe seturi: un slide „quiz” intră înainte, iar indexul lui duce la slide-ul seturilor (Salvează = răspunsul)", () => {
    const r = expandWithQuiz([s("intro"), s("sets", { quiz }), s("outro")]);
    expect(r.slides.map((x) => x.key)).toEqual(["intro", "quiz", "sets", "outro"]);
    expect(r.slides[1].quiz).toEqual(quiz);
    expect(r.orig).toEqual([0, 1, 1, 2]);
  });
  it("quiz invalid (răspuns în afara variantelor sau sub 2 variante) → fără slide", () => {
    expect(expandWithQuiz([s("sets", { quiz: { ...quiz, answer: 5 } })]).slides).toHaveLength(1);
    expect(expandWithQuiz([s("sets", { quiz: { ...quiz, options: ["A"], answer: 0 } })]).slides).toHaveLength(1);
  });
  it("auto-avansul se oprește pe quiz până la tap", () => {
    const t = { key: "quiz", start: 100, frames: 115 };
    expect(shouldHoldQuiz(t, 100 + QUIZ_HOLD - 1, null)).toBe(false);
    expect(shouldHoldQuiz(t, 100 + QUIZ_HOLD, null)).toBe(true);
    expect(shouldHoldQuiz(t, 100 + QUIZ_HOLD + 3, null)).toBe(true);
    expect(shouldHoldQuiz(t, 100 + QUIZ_HOLD, 2)).toBe(false); // a răspuns
    expect(shouldHoldQuiz({ ...t, key: "sets" }, 100 + QUIZ_HOLD, null)).toBe(false);
  });
  it("verdictul", () => {
    expect(quizVerdict(1, quiz)).toEqual({ correct: true, line: "Ai ghicit!" });
    expect(quizVerdict(0, quiz)).toEqual({ correct: false, line: "Aproape. Era B." });
    expect(quizVerdict(null, quiz)).toEqual({ correct: false, line: "Răspunsul: B." });
  });
});

describe("#22.4 scena de rezumat înaintea outro-ului", () => {
  const summary = { festival: "Demo Fest", persona: "⚡ Mosh Pit Menace", topSets: ["A", "B", "C"], stats: [{ label: "Seturi", value: "14" }] };
  it("outro cu rezumat → slide „summary” înainte; indexul lui = slides.length (fișierul rezumatului, ultimul din buildStoryFiles)", () => {
    const r = expandWithQuiz([s("sets", { quiz }), s("outro", { summary })]);
    expect(r.slides.map((x) => x.key)).toEqual(["quiz", "sets", "summary", "outro"]);
    expect(r.slides[2].summary).toEqual(summary);
    expect(r.orig).toEqual([0, 0, 2, 1]);
  });
  it("numele PNG-ului pentru Salvează: slide-urile după cheie, rezumatul la indexul slides.length", () => {
    const sl = [s("sets"), s("outro", { summary })];
    expect(storyFileName(sl, 0)).toBe("wrapped-sets.png");
    expect(storyFileName(sl, 1)).toBe("wrapped-outro.png");
    expect(storyFileName(sl, 2)).toBe("wrapped-rezumat.png");
    expect(storyFileName(sl, 3)).toBeNull();
  });
  it("„ultimul” (Distribuie tot, Presale) = outro sau rezumatul", () => {
    expect(isLastStoryIndex(0, 2)).toBe(false);
    expect(isLastStoryIndex(1, 2)).toBe(true);
    expect(isLastStoryIndex(2, 2)).toBe(true);
  });
  it("rezumat gol (fără tip, fără seturi și fără cifre) → fără slide", () => {
    const r = expandWithQuiz([s("outro", { summary: { festival: "X", persona: "", topSets: [], stats: [] } })]);
    expect(r.slides.map((x) => x.key)).toEqual(["outro"]);
  });
});
