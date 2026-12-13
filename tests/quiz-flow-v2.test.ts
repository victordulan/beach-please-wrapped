// design-v2 (docs/design-v2/spec.md §5, §7): timeline-ul poveștii. ORDER, actele, cardurile virtuale noi (expandStory),
// bugetul de carduri (MAX_CARDS + ordinea tăierilor), opririle (HOLDS, holdFrame), duratele (Series: tăieturi, fără
// suprapunere), geometria (fitStory) și momentele de accent ale butonului principal. Fundalurile: tests/slide-theme.test.ts.
import { describe, expect, it } from "vitest";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import {
  ACT_OF,
  actsOf,
  barGaps,
  CARD_FRAMES,
  cardAria,
  CUE_FRAMES,
  DROP_ORDER,
  EMPHASIS,
  expandStory,
  expandWithQuiz,
  fitStory,
  framesOf,
  hasNightGuess,
  holdFrame,
  holdOf,
  HOLDS,
  HOLD_LOOKAHEAD_MAX,
  MAX_CARDS,
  ORDER,
  PERSONA_HOLD,
  QUIZ_FRAMES,
  QUIZ_HOLD,
  shouldArmHold,
  storyTimeline,
} from "@/lib/quizFlow";
import type { SlideData } from "@/lib/types";

const s = (key: string, extra: Partial<SlideData> = {}): SlideData => ({ key, title: key, big: "", ...extra });
const quiz = { question: "La ce concert ai stat cel mai mult?", options: ["Artist A", "Artist B", "Artist C"], answer: 0 };
const summary = { festival: "Demo Fest", persona: "Tipul X", topSets: ["Artist A", "Artist B", "Artist C"], stats: [{ label: "Seturi", value: "14" }] };

/** Deck-ul demo de la L1 (buildSlides): intro, seturi (cu quiz), ziua, mosh, brățara, tipul, outro (cu rezumat). */
const demoDeck = () => [s("intro"), s("sets", { quiz }), s("night"), s("mosh"), s("wristband"), s("persona"), s("outro", { summary })];
/** Wrapped doar din lineup (0 poze): fără intro, primul slide = seturile. */
const lineupDeck = () => [s("sets", { quiz }), s("mosh"), s("persona"), s("outro", { summary })];

/** Câmpurile v2, făcute de mână (valorile demo din spec, nume fictive). */
const X: Partial<StoryExtras> = {
  minutes: {
    total: 692,
    h: 11,
    m: 32,
    perDay: [
      { day: 1, weekday: "miercuri", minutes: 40, sets: 1 },
      { day: 3, weekday: "vineri", minutes: 216, sets: 4 },
    ],
    fullest: { weekday: "vineri", sets: 4 },
  },
  top5: [
    { name: "Artist A", minutes: 70, label: "1h 10m" },
    { name: "Artist B", minutes: 67, label: "1h 07m" },
    { name: "Artist C", minutes: 61, label: "1h 01m" },
    { name: "Artist D", minutes: 60, label: "1h" },
    { name: "Artist E", minutes: 55, label: "55 min" },
  ],
  ontime: { hits: 11, eligible: 13, best: { artist: "Artist B", at: "01:20", delta: 0 } },
  firstLast: {
    first: { artist: "Artist F", when: "Miercuri", at: "22:25", x: 0.05 },
    last: { artist: "Artist C", when: "Duminică noaptea", at: "01:09", x: 0.95 },
    between: 12,
  },
  golden: { count: 7, from: "20:00", to: "21:15" },
  clock: { peakHour: "23:00", peakMinutes: 150, afterMidnightPct: 42, byHour: Array.from({ length: 24 }, () => 0) },
};
/** Ghicitoarea nopții din demo (spec §10): 02:12 / 04:12 / 00:30, răspunsul = indexul 1. */
const GUESS = { options: ["02:12", "04:12", "00:30"], answer: 1 };
const NIGHT: NonNullable<StoryExtras["night"]> = {
  dateLabel: "Vineri, 10 iulie",
  hours: "11,5",
  hoursNum: 11.5,
  from: "16:42",
  to: "04:12",
  fromMs: Date.parse("2026-07-10T13:42:00Z"),
  toMs: Date.parse("2026-07-11T01:12:00Z"),
  blocks: [{ a: 0.4, b: 0.5 }],
  guess: GUESS,
};

const keys = (r: { slides: SlideData[] }) => r.slides.map((x) => x.key);
const at = (k: string) => ORDER.indexOf(k as (typeof ORDER)[number]);

describe("design-v2: ORDER și actele (spec §5)", () => {
  it("ordinea canonică din spec: 21 de carduri (+ aimoments, juriu 13 dec; + musicage și crewtop, 13 dec), fiecare o singură dată", () => {
    expect([...ORDER]).toEqual([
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
    ]);
    expect(new Set(ORDER).size).toBe(ORDER.length);
  });
  it("minutele, apoi quiz-ul imediat înaintea seturilor (nimic nu strică răspunsul), Top 5 după seturi, rezumatul imediat înaintea outro-ului", () => {
    expect(at("minutes")).toBeLessThan(at("quiz"));
    expect(at("sets") - at("quiz")).toBe(1);
    expect(at("top5")).toBeGreaterThan(at("sets"));
    expect(at("outro") - at("summary")).toBe(1);
  });
  it("fiecare cheie are un act; actele nu scad pe ORDER; actele 2, 3, 4 se deschid cu firstlast, crowd, persona", () => {
    const acts = ORDER.map((k) => ACT_OF[k]);
    for (const a of acts) expect([1, 2, 3, 4]).toContain(a);
    for (let i = 1; i < acts.length; i++) expect(acts[i]).toBeGreaterThanOrEqual(acts[i - 1]);
    expect(ORDER.find((k) => ACT_OF[k] === 2)).toBe("firstlast");
    expect(ORDER.find((k) => ACT_OF[k] === 3)).toBe("crowd");
    expect(ORDER.find((k) => ACT_OF[k] === 4)).toBe("persona");
    expect([ACT_OF.stage, ACT_OF.crowd, ACT_OF.mosh]).toEqual([1, 3, 3]);
  });
  it("actsOf: cheile necunoscute țin de actul cardului dinainte (prima necunoscută: actul 1)", () => {
    const deck = ["echo", "intro", "week", "sets", "firstlast", "week", "mosh", "echo", "persona", "outro"].map((k) => ({ key: k }));
    expect(actsOf(deck)).toEqual([1, 1, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(actsOf([])).toEqual([]);
  });
  it("barGaps: 0 înaintea primului card, 4 px în același act, 10 px între acte", () => {
    const deck = ["intro", "quiz", "sets", "firstlast", "night", "mosh", "persona", "outro"].map((k) => ({ key: k }));
    expect(barGaps(deck)).toEqual([0, 4, 4, 10, 4, 10, 10, 4]);
    expect(barGaps([])).toEqual([]);
  });
});

describe("design-v2: expandStory (cardurile virtuale noi, după ORDER)", () => {
  it("fără extras (sau fără câmpurile v2): exact ca expandWithQuiz", () => {
    for (const deck of [demoDeck(), lineupDeck(), [s("intro"), s("mosh"), s("persona"), s("outro")]]) {
      expect(expandStory(deck)).toEqual(expandWithQuiz(deck));
      expect(expandStory(deck, {})).toEqual(expandWithQuiz(deck));
      expect(expandStory(deck, { festival: "Demo Fest", lastShot: "04:12" })).toEqual(expandWithQuiz(deck));
    }
  });

  it("fără buget (max = Infinity): toate cardurile cu date, la locul lor din ORDER", () => {
    expect(keys(expandStory(demoDeck(), X, Infinity))).toEqual([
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
      "persona",
      "summary",
      "outro",
    ]);
  });

  it("orig: slide-urile L1 își păstrează indexul (quiz → seturile, rezumat → slides.length), cardurile noi au -1", () => {
    const deck = demoDeck();
    const r = expandStory(deck, X, Infinity);
    expect(r.orig).toEqual([0, -1, 1, 1, -1, -1, -1, -1, 2, -1, 3, 4, 5, deck.length, 6]);
    expect(r.orig).toHaveLength(r.slides.length);
    // fiecare slide L1 e exact obiectul primit (aceleași date, aceleași poze)
    r.slides.forEach((sl, k) => {
      const o = r.orig[k];
      if (o >= 0 && o < deck.length && sl.key === deck[o].key) expect(sl).toBe(deck[o]);
    });
  });

  it("cardurile virtuale sunt SlideData goale, cu cheia cardului", () => {
    const r = expandStory(demoDeck(), X, Infinity);
    for (const k of ["minutes", "top5", "ontime", "firstlast", "golden", "clock"]) {
      expect(r.slides.find((x) => x.key === k)).toEqual({ key: k, title: "", big: "" });
    }
  });

  it("quiz-ul și rezumatul rămân exact ca la expandWithQuiz", () => {
    const r = expandStory(demoDeck(), X);
    const q = r.slides[r.slides.findIndex((x) => x.key === "sets") - 1];
    expect(q).toEqual({ key: "quiz", title: quiz.question, big: "", quiz });
    const sum = r.slides[r.slides.findIndex((x) => x.key === "outro") - 1];
    expect(sum).toEqual({ key: "summary", title: "Rezumatul tău", big: "", summary });
  });

  it("fiecare poartă, separat: doar cardul ei, la locul lui", () => {
    const gates: [keyof StoryExtras, string][] = [
      ["minutes", "minutes"],
      ["top5", "top5"],
      ["ontime", "ontime"],
      ["firstLast", "firstlast"],
      ["golden", "golden"],
      ["clock", "clock"],
    ];
    const base = keys(expandWithQuiz(demoDeck()));
    for (const [field, key] of gates) {
      const got = keys(expandStory(demoDeck(), { [field]: X[field] } as Partial<StoryExtras>));
      expect(got, key).toHaveLength(base.length + 1);
      expect(got.filter((k) => k !== key), key).toEqual(base);
      const i = got.indexOf(key);
      // vecinii cunoscuți respectă ORDER
      if (i > 0) expect(at(got[i - 1]), key).toBeLessThan(at(key));
      if (i < got.length - 1) expect(at(got[i + 1]), key).toBeGreaterThan(at(key));
    }
  });

  it("Top 5 apare doar cu cel puțin 3 artiști", () => {
    expect(keys(expandStory(demoDeck(), { top5: X.top5!.slice(0, 2) }))).not.toContain("top5");
    expect(keys(expandStory(demoDeck(), { top5: [] }))).not.toContain("top5");
    expect(keys(expandStory(demoDeck(), { top5: X.top5!.slice(0, 3) }))).toContain("top5");
  });

  it("câmpurile lipsă sau null nu adaugă carduri", () => {
    const nulls = { minutes: undefined, golden: null, clock: null, top5: null } as unknown as Partial<StoryExtras>;
    expect(expandStory(demoDeck(), nulls)).toEqual(expandWithQuiz(demoDeck()));
  });

  it("ordinea finală e o subsecvență din ORDER", () => {
    const got = keys(expandStory(demoDeck(), X, Infinity)).map(at);
    for (let i = 1; i < got.length; i++) expect(got[i]).toBeGreaterThan(got[i - 1]);
  });

  it("deck doar din lineup (0 poze, fără intro, primul slide = seturile): exact deck-ul din spec", () => {
    const deck = lineupDeck();
    const r = expandStory(deck, { minutes: X.minutes, top5: X.top5, firstLast: X.firstLast });
    expect(keys(r)).toEqual(["minutes", "quiz", "sets", "top5", "firstlast", "mosh", "persona", "summary", "outro"]);
    expect(r.orig).toEqual([-1, 0, 0, -1, -1, 1, 2, deck.length, 3]);
    // fără extras: quiz-ul deschide povestea, ca înainte
    expect(keys(expandStory(deck))).toEqual(["quiz", "sets", "mosh", "persona", "summary", "outro"]);
  });

  it("stage și crowd (când vin de la L1) intră la locul lor din ORDER", () => {
    const deck = [s("intro"), s("stage"), s("sets", { quiz }), s("night"), s("mosh"), s("crowd"), s("persona"), s("outro", { summary })];
    const r = expandStory(deck, { minutes: X.minutes, top5: X.top5 });
    expect(keys(r)).toEqual(["intro", "minutes", "quiz", "sets", "top5", "stage", "night", "crowd", "mosh", "persona", "summary", "outro"]);
    expect(r.orig[r.slides.findIndex((x) => x.key === "stage")]).toBe(1);
    expect(r.orig[r.slides.findIndex((x) => x.key === "crowd")]).toBe(5);
  });

  it("cheile L1 necunoscute rămân imediat după slide-ul cunoscut de dinainte", () => {
    const deck = [s("intro"), s("echo"), s("sets", { quiz }), s("night"), s("mosh"), s("week"), s("persona"), s("outro", { summary })];
    const r = expandStory(deck, X, Infinity);
    expect(keys(r)).toEqual([
      "intro",
      "echo",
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
      "week",
      "persona",
      "summary",
      "outro",
    ]);
    expect(r.orig[1]).toBe(1);
    expect(r.orig[12]).toBe(5);
    // necunoscută la început (niciun slide cunoscut înainte): rămâne prima
    expect(keys(expandStory([s("echo"), s("sets"), s("outro")], { minutes: X.minutes }))).toEqual(["echo", "minutes", "sets", "outro"]);
  });

  it("un card pe care L1 îl trimite deja nu se dublează", () => {
    const r = expandStory([s("intro"), s("minutes"), s("sets"), s("outro")], { minutes: X.minutes });
    expect(keys(r)).toEqual(["intro", "minutes", "sets", "outro"]);
    expect(r.orig).toEqual([0, 1, 2, 3]);
  });
});

describe("design-v2: bugetul de carduri (MAX_CARDS = 14, spec §5)", () => {
  it("constantele din spec: 14 carduri; se taie clock → ontime → firstlast → crowd → golden → stage", () => {
    expect(MAX_CARDS).toBe(14);
    expect([...DROP_ORDER]).toEqual(["clock", "ontime", "firstlast", "crowd", "golden", "stage"]);
  });

  it("/wrapped?demo (cu crowd de la L1): 16 carduri → clock și ontime tăiate → exact deck-ul din spec", () => {
    const deck = [s("intro"), s("sets", { quiz }), s("night"), s("crowd"), s("mosh"), s("wristband"), s("persona"), s("outro", { summary })];
    const r = expandStory(deck, X);
    expect(keys(r)).toEqual(["intro", "minutes", "quiz", "sets", "top5", "firstlast", "golden", "night", "crowd", "mosh", "wristband", "persona", "summary", "outro"]);
    expect(r.slides).toHaveLength(MAX_CARDS);
    expect(r.orig).toEqual([0, -1, 1, 1, -1, -1, -1, 2, 3, 4, 5, 6, deck.length, 7]);
  });

  it("deck-ul demo de azi (fără crowd): 15 carduri → doar clock iese", () => {
    const r = expandStory(demoDeck(), X);
    expect(keys(r)).toEqual(["intro", "minutes", "quiz", "sets", "top5", "ontime", "firstlast", "golden", "night", "mosh", "wristband", "persona", "summary", "outro"]);
    expect(r.orig).toEqual([0, -1, 1, 1, -1, -1, -1, -1, 2, 3, 4, 5, demoDeck().length, 6]);
  });

  it("pachetul de pe telefonul A (fără brățară, cu stage, crowd și moments): exact deck-ul din spec", () => {
    const deck = [s("intro"), s("stage"), s("sets", { quiz }), s("night"), s("crowd"), s("mosh"), s("moments"), s("persona"), s("outro", { summary })];
    const r = expandStory(deck, X);
    expect(keys(r)).toEqual(["intro", "minutes", "quiz", "sets", "top5", "stage", "golden", "night", "crowd", "mosh", "moments", "persona", "summary", "outro"]);
  });

  it("cardurile protejate nu ies niciodată, chiar dacă deck-ul rămâne peste buget", () => {
    const protectedKeys = ["intro", "minutes", "quiz", "sets", "top5", "night", "mosh", "wristband", "moments", "persona", "summary", "outro"];
    const deck = [s("intro"), s("sets", { quiz }), s("stage"), s("night"), s("crowd"), s("mosh"), s("wristband"), s("moments"), s("persona"), s("outro", { summary })];
    const r = expandStory(deck, X);
    for (const k of protectedKeys) expect(keys(r), k).toContain(k);
    // 18 carduri cu date: se taie toate cele 6 tăiabile, mai mult nu se poate
    expect(keys(expandStory(deck, X, 1))).toEqual(protectedKeys);
  });

  it("orig rămâne aliniat după tăieri (fiecare slide L1 e tot obiectul lui)", () => {
    const deck = [s("intro"), s("sets", { quiz }), s("stage"), s("night"), s("crowd"), s("mosh"), s("wristband"), s("moments"), s("persona"), s("outro", { summary })];
    const r = expandStory(deck, X);
    expect(r.orig).toHaveLength(r.slides.length);
    r.slides.forEach((sl, k) => {
      const o = r.orig[k];
      if (sl.key === "quiz") expect(deck[o].quiz).toBe(sl.quiz);
      else if (sl.key === "summary") expect(o).toBe(deck.length);
      else if (o >= 0) expect(sl).toBe(deck[o]);
    });
  });

  it("un deck sub buget nu se schimbă", () => {
    expect(expandStory(lineupDeck(), X)).toEqual(expandStory(lineupDeck(), X, Infinity));
  });
});

describe("design-v2: opririle (HOLDS, holdFrame; spec §7)", () => {
  it("tabelul: quiz 40 / 8 s, night 40 / 8 s (doar cu ghicitoare), persona 84 / 8 s (timp să atingi), summary pe ultimul cadru, doar tap", () => {
    expect(HOLDS.quiz).toEqual({ at: QUIZ_HOLD, autoMs: 8000 });
    expect(QUIZ_HOLD).toBe(40);
    expect(HOLDS.night).toEqual({ at: 40, autoMs: 8000 });
    expect(HOLDS.persona).toEqual({ at: 84, autoMs: 8000 });
    expect(PERSONA_HOLD).toBe(HOLDS.persona.at);
    expect(HOLDS.summary).toEqual({ at: -1, autoMs: null });
  });
  it("shouldArmHold: oprirea se armează înainte ca un telefon lent să sară peste ea (pasul observat între cadre)", () => {
    // fără istoric sau în ritmul normal (1 cadru): exact ca înainte, oprirea pornește la `at`
    expect(shouldArmHold(84, 84, null)).toBe(true);
    expect(shouldArmHold(83, 84, null)).toBe(false);
    expect(shouldArmHold(83, 84, 82)).toBe(false);
    expect(shouldArmHold(90, 84, 70)).toBe(true); // deja trecut: se oprește oricum
    // telefonul sare câte 3 cadre: 82 → 85 ar picta dezvăluirea, deci ne oprim la 82
    expect(shouldArmHold(82, 84, 79)).toBe(true);
    expect(shouldArmHold(81, 84, 79)).toBe(false); // pas 2: următorul cadru e 83, încă înainte de oprire
    expect(shouldArmHold(83, 84, 81)).toBe(true); // pas 2: următorul ar fi 85
  });
  it("shouldArmHold: salturile care nu sunt ritm de redare (seek, tab adormit, înapoi) nu armează devreme", () => {
    expect(shouldArmHold(83, 84, 83)).toBe(false); // același cadru
    expect(shouldArmHold(83, 84, 90)).toBe(false); // înapoi (seek)
    expect(shouldArmHold(60, 84, 10)).toBe(false); // salt mare (seek pe bare, tab revenit): pasul nu e ritm
    expect(shouldArmHold(84 - HOLD_LOOKAHEAD_MAX, 84, 84 - 2 * HOLD_LOOKAHEAD_MAX)).toBe(false); // pas maxim: aterizează exact pe at
    expect(shouldArmHold(84 - HOLD_LOOKAHEAD_MAX + 1, 84, 84 - 2 * HOLD_LOOKAHEAD_MAX + 1)).toBe(true);
    expect(shouldArmHold(Number.NaN, 84, 80)).toBe(false);
  });
  it("quiz-ul are 135 de cadre și se oprește la QUIZ_HOLD", () => {
    expect(QUIZ_FRAMES).toBe(135);
    expect(QUIZ_HOLD).toBeLessThan(QUIZ_FRAMES);
    expect(CARD_FRAMES.quiz).toBe(QUIZ_FRAMES);
  });
  it("cadrul absolut al opririi: start + at; at = -1 → ultimul cadru al cardului (rezumatul: f149)", () => {
    expect(holdFrame({ key: "quiz", start: 300, frames: QUIZ_FRAMES })).toBe(300 + QUIZ_HOLD);
    expect(holdFrame({ key: "persona", start: 1000, frames: 225 })).toBe(1000 + 84);
    expect(holdFrame({ key: "summary", start: 2000, frames: CARD_FRAMES.summary })).toBe(2000 + 149);
  });
  it("noaptea se oprește doar cu ghicitoarea validă (≥ 3 variante, răspuns în listă)", () => {
    const t = { key: "night", start: 900, frames: CARD_FRAMES.night };
    expect(holdFrame(t)).toBeNull();
    expect(holdFrame(t, {})).toBeNull();
    expect(holdFrame(t, { night: { ...NIGHT, guess: undefined } })).toBeNull();
    expect(holdFrame(t, { night: NIGHT })).toBe(900 + 40);
    expect(holdFrame(t, { night: { ...NIGHT, guess: { options: ["02:12", "04:12"], answer: 1 } } })).toBeNull();
    expect(holdFrame(t, { night: { ...NIGHT, guess: { options: GUESS.options, answer: 3 } } })).toBeNull();
    expect(hasNightGuess({ night: NIGHT })).toBe(true);
    expect(hasNightGuess(undefined)).toBe(false);
  });
  it("holdOf: oprirea cardului (sau null), cu aceeași poartă pentru noapte", () => {
    expect(holdOf("quiz")).toEqual(HOLDS.quiz);
    expect(holdOf("night")).toBeNull();
    expect(holdOf("night", { night: NIGHT })).toEqual(HOLDS.night);
    expect(holdOf("sets")).toBeNull();
    expect(holdOf("constructor")).toBeNull();
  });
  it("cardurile fără oprire → null (și cheile din prototipul lui Object)", () => {
    for (const key of ["intro", "sets", "top5", "outro", "necunoscut", "toString", "constructor", "__proto__"]) {
      expect(holdFrame({ key, start: 10, frames: 150 }), key).toBeNull();
    }
  });
  it("o oprire după finalul cardului se lipește de ultimul cadru; card fără cadre → null", () => {
    expect(holdFrame({ key: "persona", start: 10, frames: 50 })).toBe(10 + 49);
    expect(holdFrame({ key: "quiz", start: 10, frames: 0 })).toBeNull();
  });
  it("pe deck-ul demo: quiz, night (cu ghicitoare), persona și rezumatul se opresc în interiorul cardului lor", () => {
    const x = { ...X, night: NIGHT };
    const tl = storyTimeline(expandStory(demoDeck(), x).slides);
    const holds = tl.map((t) => ({ key: t.key, at: holdFrame(t, x), start: t.start, end: t.start + t.frames }));
    const on = holds.filter((h) => h.at !== null);
    expect(on.map((h) => h.key)).toEqual(["quiz", "night", "persona", "summary"]);
    for (const h of on) {
      expect(h.at!).toBeGreaterThanOrEqual(h.start);
      expect(h.at!).toBeLessThan(h.end);
      // opririle stau înaintea cue-ului (ultimele 9 cadre), în afară de rezumat (care nu are cue)
      if (h.key !== "summary") expect(h.at!).toBeLessThan(h.end - CUE_FRAMES);
    }
  });
});

describe("design-v2: timeline (Series: tăieturi, fără suprapunere)", () => {
  it("duratele pe card (cu cele 9 cadre de cue incluse)", () => {
    expect(CUE_FRAMES).toBe(9);
    expect(CARD_FRAMES).toEqual({
      intro: 150,
      minutes: 165,
      quiz: 135,
      sets: 165,
      top5: 210,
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
      crewtop: 195,
      aimoments: 285,
      persona: 225,
      summary: 150,
      outro: 150,
    });
    for (const k of ORDER) expect(framesOf(k), k).toBe(CARD_FRAMES[k]);
  });
  it("cheile necunoscute iau durata scenei de rezervă (night)", () => {
    expect(framesOf("echo")).toBe(CARD_FRAMES.night);
    expect(framesOf("constructor")).toBe(CARD_FRAMES.night);
  });
  it("începutul fiecărui card = suma duratelor de dinainte; deck-ul demo cu buget: 2310 cadre (77 s)", () => {
    const tl = storyTimeline(expandStory(demoDeck(), X).slides);
    expect(tl[0].start).toBe(0);
    for (let i = 1; i < tl.length; i++) expect(tl[i].start).toBe(tl[i - 1].start + tl[i - 1].frames);
    for (const t of tl) expect(t.frames).toBe(framesOf(t.key));
    const total = tl[tl.length - 1].start + tl[tl.length - 1].frames;
    expect(total).toBe(2310);
  });
  it("lista goală → timeline gol", () => {
    expect(storyTimeline([])).toEqual([]);
  });
});

describe("design-v2: accentul butonului principal (spec §7 „Peak emphasis”)", () => {
  it("o dată pe card: top5 f100, mosh f110, persona la dezvăluire + 66, rezumatul f120; toate în interiorul cardului", () => {
    expect(EMPHASIS).toEqual({ top5: 100, mosh: 110, persona: 84 + 66, summary: 120 });
    for (const [k, f] of Object.entries(EMPHASIS)) expect(f, k).toBeLessThan(CARD_FRAMES[k]);
  });
});

describe("design-v2: fitStory (spec §7 „Fit”)", () => {
  const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-6);
  it("s = min(vw/1080, vh/1720); cardul 1080×1920 centrat; top poate fi negativ (taie până la 100 px de compoziție)", () => {
    for (const [vw, vh] of [
      [390, 844],
      [360, 640],
      [430, 932],
      [320, 568],
      [1280, 720],
    ]) {
      const f = fitStory(vw, vh);
      close(f.s, Math.min(vw / 1080, vh / 1720));
      close(f.w, 1080 * f.s);
      close(f.h, 1920 * f.s);
      close(f.left, (vw - f.w) / 2);
      close(f.top, (vh - f.h) / 2);
      // niciodată nu se taie mai mult de 100 px de compoziție sus (zona chrome-ului)
      expect(-f.top / f.s).toBeLessThanOrEqual(100 + 1e-6);
    }
    // laptopul juriului: lățimea nu limitează, înălțimea taie exact 100 px sus și jos
    const lap = fitStory(1280, 720);
    close(-lap.top / lap.s, 100);
    expect(lap.left).toBeGreaterThan(0);
    // telefon îngust: lățimea limitează, cardul ocupă tot ecranul pe orizontală
    const ph = fitStory(390, 844);
    close(ph.left, 0);
    expect(ph.top).toBeGreaterThan(0);
  });
  it("dimensiuni invalide → scară 0, fără NaN", () => {
    for (const [vw, vh] of [
      [0, 800],
      [390, 0],
      [-1, 100],
      [Number.NaN, 844],
    ]) {
      const f = fitStory(vw, vh);
      expect(f.s).toBe(0);
      for (const v of [f.w, f.h, f.left, f.top]) expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe("design-v2: cardAria (regiunea aria-live, spec §7)", () => {
  const x: Partial<StoryExtras> = { ...X, photos: 287, nickname: "Vlad", night: NIGHT };
  it("„Cardul i din n.” + propoziția cardului, cu datele reale", () => {
    expect(cardAria(s("intro", { sub: "Ultima: 04:12." }), x, 0, 14)).toBe("Cardul 1 din 14. Wrapped-ul tău, Vlad. 287 de poze și clipuri.");
    expect(cardAria({ key: "top5", title: "", big: "" }, x, 4, 14)).toBe("Cardul 5 din 14. Seturile tale de top. Numărul 1: Artist A, 1h 10m.");
    expect(cardAria({ key: "minutes", title: "", big: "" }, x, 1, 14)).toBe("Cardul 2 din 14. 692 de minute la concerte, estimate din orele pozelor.");
    expect(cardAria({ key: "golden", title: "", big: "" }, x, 7, 14)).toBe("Cardul 8 din 14. 7 poze la ora de aur, între 20:00 și 21:15.");
    expect(cardAria(s("mosh", { title: "Cel mai mare mosh al tău", big: "94", sub: "La „Piesa” – Artist" }), x, 9, 14)).toBe("Cardul 10 din 14. Cel mai mare mosh al tău: 94.");
  });
  it("fără spoilere: intro fără ora ultimei poze, quiz-ul și noaptea își spun variantele până la răspuns, persona abia după tap", () => {
    expect(cardAria(s("intro", { sub: "Ultima: 04:12." }), x, 0, 14)).not.toContain("04:12");
    const q = { key: "quiz", title: quiz.question, big: "", quiz };
    expect(cardAria(q, x, 2, 14)).toBe("Cardul 3 din 14. Întrebare rapidă. La ce concert ai stat cel mai mult? Variante: Artist A, Artist B, Artist C.");
    expect(cardAria(q, x, 2, 14, { quiz: 0 })).toBe("Cardul 3 din 14. Ai ghicit. Răspunsul: Artist A.");
    expect(cardAria(q, x, 2, 14, { quiz: -1 })).toBe("Cardul 3 din 14. Răspunsul: Artist A.");
    const n = s("night", { title: "Cea mai lungă zi", big: "11,5 ore" });
    expect(cardAria(n, x, 7, 14)).toContain("Variante: 02:12, 04:12, 00:30.");
    expect(cardAria(n, x, 7, 14)).not.toContain("Ultima poză");
    expect(cardAria(n, x, 7, 14, { night: 1 })).toBe("Cardul 8 din 14. Cea mai lungă zi: 11,5 ore. Ultima poză: 04:12.");
    const p = s("persona", { title: "Tipul tău de festivalier", big: "⚡ Mosh Pit Menace", sub: "Primul în pit." });
    expect(cardAria(p, x, 11, 14)).toBe("Cardul 12 din 14. Există 8 tipuri de festivalieri. Atinge ca să afli.");
    expect(cardAria(p, x, 11, 14, { revealed: true })).toBe("Cardul 12 din 14. Tu ești Mosh Pit Menace. Primul în pit.");
  });
  it("rezumatul și cardurile fără date proprii", () => {
    expect(cardAria({ key: "summary", title: "Rezumatul tău", big: "", summary }, x, 12, 14)).toBe(
      "Cardul 13 din 14. Cardul tău. Tipul X. Seturile tale de top: Artist A, Artist B, Artist C.",
    );
    expect(cardAria({ key: "golden", title: "", big: "" }, {}, 0, 1)).toBe("Cardul 1 din 1.");
  });
});
