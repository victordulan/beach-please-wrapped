// design-v2 (docs/design-v2.md): timeline-ul poveștii. ORDER, actele, cardurile virtuale noi (expandStory),
// opririle (holdFrame), duratele (Series: tăieturi, fără suprapunere) și fundalurile pe card (slideTheme).
import { describe, expect, it } from "vitest";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { BRAND as B } from "@/lib/brand";
import {
  ACT_OF,
  actsOf,
  CARD_FRAMES,
  expandStory,
  expandWithQuiz,
  framesOf,
  holdFrame,
  HOLDS,
  ORDER,
  QUIZ_FRAMES,
  QUIZ_HOLD,
  storyTimeline,
} from "@/lib/quizFlow";
import { SLIDE_THEME, slideTheme } from "@/lib/slideTheme";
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

const keys = (r: { slides: SlideData[] }) => r.slides.map((x) => x.key);
const at = (k: string) => ORDER.indexOf(k as (typeof ORDER)[number]);

describe("design-v2: ORDER și actele", () => {
  it("fiecare cheie o singură dată; intro primul, outro ultimul", () => {
    expect(new Set(ORDER).size).toBe(ORDER.length);
    expect(ORDER[0]).toBe("intro");
    expect(ORDER[ORDER.length - 1]).toBe("outro");
  });
  it("minutele, apoi quiz-ul imediat înaintea seturilor (nimic nu strică răspunsul), Top 5 după seturi, rezumatul imediat înaintea outro-ului", () => {
    expect(at("minutes")).toBeLessThan(at("quiz"));
    expect(at("sets") - at("quiz")).toBe(1);
    expect(at("top5")).toBeGreaterThan(at("sets"));
    expect(at("outro") - at("summary")).toBe(1);
  });
  it("fiecare cheie are un act; actele nu scad pe ORDER; actele 2, 3, 4 se deschid cu firstlast, mosh, persona", () => {
    const acts = ORDER.map((k) => ACT_OF[k]);
    for (const a of acts) expect([1, 2, 3, 4]).toContain(a);
    for (let i = 1; i < acts.length; i++) expect(acts[i]).toBeGreaterThanOrEqual(acts[i - 1]);
    expect(ORDER.find((k) => ACT_OF[k] === 2)).toBe("firstlast");
    expect(ORDER.find((k) => ACT_OF[k] === 3)).toBe("mosh");
    expect(ORDER.find((k) => ACT_OF[k] === 4)).toBe("persona");
  });
  it("actsOf: cheile necunoscute țin de actul cardului dinainte (prima necunoscută: actul 1)", () => {
    const deck = ["echo", "intro", "stage", "sets", "firstlast", "week", "mosh", "crowd", "persona", "outro"].map((k) => ({ key: k }));
    expect(actsOf(deck)).toEqual([1, 1, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(actsOf([])).toEqual([]);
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

  it("deck-ul demo: cardurile noi intră la locul lor din ORDER", () => {
    expect(keys(expandStory(demoDeck(), X))).toEqual([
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
    const r = expandStory(deck, X);
    expect(r.orig).toEqual([0, -1, 1, 1, -1, -1, -1, -1, 2, -1, 3, 4, 5, deck.length, 6]);
    expect(r.orig).toHaveLength(r.slides.length);
    // fiecare slide L1 e exact obiectul primit (aceleași date, aceleași poze)
    r.slides.forEach((sl, k) => {
      const o = r.orig[k];
      if (o >= 0 && o < deck.length && sl.key === deck[o].key) expect(sl).toBe(deck[o]);
    });
  });

  it("cardurile virtuale sunt SlideData goale, cu cheia cardului", () => {
    const r = expandStory(demoDeck(), X);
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
    const got = keys(expandStory(demoDeck(), X)).map(at);
    for (let i = 1; i < got.length; i++) expect(got[i]).toBeGreaterThan(got[i - 1]);
  });

  it("deck doar din lineup (0 poze, fără intro, primul slide = seturile)", () => {
    const deck = lineupDeck();
    const r = expandStory(deck, { minutes: X.minutes, top5: X.top5, firstLast: X.firstLast });
    expect(keys(r)).toEqual(["minutes", "quiz", "sets", "top5", "firstlast", "mosh", "persona", "summary", "outro"]);
    expect(r.orig).toEqual([-1, 0, 0, -1, -1, 1, 2, deck.length, 3]);
    // fără extras: quiz-ul deschide povestea, ca înainte
    expect(keys(expandStory(deck))).toEqual(["quiz", "sets", "mosh", "persona", "summary", "outro"]);
  });

  it("cheile L1 necunoscute rămân imediat după slide-ul cunoscut de dinainte", () => {
    const deck = [s("intro"), s("stage"), s("sets", { quiz }), s("night"), s("mosh"), s("crowd"), s("persona"), s("outro", { summary })];
    const r = expandStory(deck, X);
    expect(keys(r)).toEqual([
      "intro",
      "stage",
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
      "crowd",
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

describe("design-v2: opririle (holdFrame)", () => {
  it("quiz-ul are 135 de cadre și se oprește la QUIZ_HOLD", () => {
    expect(QUIZ_FRAMES).toBe(135);
    expect(HOLDS.quiz.at).toBe(QUIZ_HOLD);
    expect(QUIZ_HOLD).toBeLessThan(QUIZ_FRAMES);
    expect(CARD_FRAMES.quiz).toBe(QUIZ_FRAMES);
  });
  it("cadrul absolut al opririi: start + at; at = -1 → ultimul cadru al cardului", () => {
    expect(holdFrame({ key: "quiz", start: 300, frames: QUIZ_FRAMES })).toBe(300 + QUIZ_HOLD);
    expect(holdFrame({ key: "persona", start: 1000, frames: 225 })).toBe(1000 + HOLDS.persona.at);
    expect(holdFrame({ key: "summary", start: 2160, frames: 180 })).toBe(2160 + 179);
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
  it("pe deck-ul demo: quiz, persona și rezumatul se opresc în interiorul cardului lor", () => {
    const tl = storyTimeline(expandStory(demoDeck(), X).slides);
    const holds = tl.map((t) => ({ key: t.key, at: holdFrame(t), start: t.start, end: t.start + t.frames }));
    const on = holds.filter((h) => h.at !== null);
    expect(on.map((h) => h.key)).toEqual(["quiz", "persona", "summary"]);
    for (const h of on) {
      expect(h.at!).toBeGreaterThanOrEqual(h.start);
      expect(h.at!).toBeLessThan(h.end);
    }
  });
});

describe("design-v2: timeline (Series: tăieturi, fără suprapunere)", () => {
  it("duratele din spec, pe card", () => {
    expect(CARD_FRAMES).toEqual({
      intro: 150,
      minutes: 165,
      quiz: 135,
      sets: 165,
      top5: 210,
      ontime: 150,
      firstlast: 135,
      golden: 135,
      night: 195,
      clock: 165,
      mosh: 195,
      wristband: 150,
      moments: 165,
      persona: 225,
      summary: 150,
      outro: 150,
    });
    for (const k of ORDER) expect(framesOf(k), k).toBe(CARD_FRAMES[k]);
  });
  it("cheile necunoscute iau durata scenei de rezervă (night)", () => {
    expect(framesOf("stage")).toBe(CARD_FRAMES.night);
    expect(framesOf("constructor")).toBe(CARD_FRAMES.night);
  });
  it("începutul fiecărui card = suma duratelor de dinainte", () => {
    const tl = storyTimeline(expandStory(demoDeck(), X).slides);
    expect(tl[0].start).toBe(0);
    for (let i = 1; i < tl.length; i++) expect(tl[i].start).toBe(tl[i - 1].start + tl[i - 1].frames);
    for (const t of tl) expect(t.frames).toBe(framesOf(t.key));
    const total = tl[tl.length - 1].start + tl[tl.length - 1].frames;
    expect(total).toBe(2475); // 82,5 s la 30 fps
  });
  it("lista goală → timeline gol", () => {
    expect(storyTimeline([])).toEqual([]);
  });
});

describe("design-v2: fundalurile pe card (slideTheme)", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const tokens = new Set<string>(Object.values(B));
  const LIGHT = new Set<string>([B.mist, B.pink, B.magenta]);

  it("fiecare cheie din ORDER are tema ei (nu cea de rezervă); cheile necunoscute primesc tema night", () => {
    for (const k of ORDER) expect(Object.prototype.hasOwnProperty.call(SLIDE_THEME, k), k).toBe(true);
    for (const k of ["stage", "constructor", "toString"]) expect(slideTheme(k), k).toBe(SLIDE_THEME.night);
  });

  it("fundalurile din spec (secvența demo)", () => {
    const solid: Record<string, string> = {
      minutes: B.magenta,
      quiz: B.mist,
      sets: B.night,
      top5: B.plum,
      ontime: B.pink,
      firstlast: B.night,
      clock: B.magenta,
      mosh: B.night,
      wristband: B.plum,
      moments: B.deep,
      persona: B.night,
    };
    for (const [k, bg] of Object.entries(solid)) {
      const t = slideTheme(k);
      expect(t.css, k).toBe(bg);
      expect([t.from, t.to, t.edgeTop, t.edgeBottom], k).toEqual([bg, bg, bg, bg]);
    }
    // cerurile (gradiente statice): culoarea de sus și de jos a compoziției
    expect([slideTheme("intro").edgeTop, slideTheme("intro").edgeBottom]).toEqual([B.night, B.night]); // marea sub orizont
    expect([slideTheme("golden").edgeTop, slideTheme("golden").edgeBottom]).toEqual([B.plum, B.night]); // amurg peste apă
    expect([slideTheme("night").edgeTop, slideTheme("night").edgeBottom]).toEqual([B.night, B.deep]);
    expect([slideTheme("outro").edgeTop, slideTheme("outro").edgeBottom]).toEqual([B.night, B.pink]);
    for (const k of ["intro", "golden", "night", "outro"]) expect(slideTheme(k).css, k).toMatch(/^linear-gradient\(180deg/);
  });

  it("două carduri vecine în ORDER nu au același fundal (excepție: summary = outro, păstrat pentru PNG)", () => {
    for (let i = 1; i < ORDER.length; i++) {
      const [a, b] = [ORDER[i - 1], ORDER[i]];
      if (a === "summary" && b === "outro") continue;
      expect(slideTheme(a).css, `${a} → ${b}`).not.toBe(slideTheme(b).css);
    }
  });

  it("nici pe deck-ul demo două carduri vecine nu au același fundal", () => {
    const deck = keys(expandStory(demoDeck(), X));
    for (let i = 1; i < deck.length; i++) {
      const [a, b] = [deck[i - 1], deck[i]];
      if (a === "summary" && b === "outro") continue;
      expect(slideTheme(a).css, `${a} → ${b}`).not.toBe(slideTheme(b).css);
    }
  });

  it("summary = outro (cardul PNG al rezumatului din lib/share.ts)", () => {
    expect(slideTheme("summary")).toEqual(slideTheme("outro"));
  });

  it("lime nu e niciodată fundal", () => {
    for (const [k, t] of Object.entries(SLIDE_THEME)) {
      expect(t.css.toUpperCase(), k).not.toContain(B.lime.toUpperCase());
      for (const c of [t.from, t.to, t.edgeTop, t.edgeBottom, ...t.stops.map(([, c]) => c)]) expect(c, k).not.toBe(B.lime);
    }
  });

  it("toate culorile de fundal vin din tokenii AFTR, iar stop-urile canvas sunt în ordine, în [0, 1]", () => {
    for (const [k, t] of Object.entries(SLIDE_THEME)) {
      for (const c of [t.from, t.to, t.edgeTop, t.edgeBottom, t.ink, t.accent, t.mark, t.chromeInk]) expect(tokens.has(c), `${k}: ${c}`).toBe(true);
      const at = t.stops.map(([a]) => a);
      expect(at[0], k).toBe(0);
      expect(at[at.length - 1], k).toBe(1);
      for (let i = 1; i < at.length; i++) expect(at[i], k).toBeGreaterThanOrEqual(at[i - 1]);
      expect(t.from, k).toBe(t.stops[0][1]);
      expect(t.to, k).toBe(t.stops[t.stops.length - 1][1]);
    }
    // intro și outro rămân gradiente și în PNG (lib/share.ts → drawSlide ia from/to)
    expect(slideTheme("intro").from).not.toBe(slideTheme("intro").to);
    expect(slideTheme("outro").from).not.toBe(slideTheme("outro").to);
  });

  it("cerneala are contrast pe fundal (≥ 4,5 pe culorile plinilor; pe ceruri, sus și jos unde stă textul alb)", () => {
    for (const [k, t] of Object.entries(SLIDE_THEME)) {
      expect(ratio(t.from, t.ink), k).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t.edgeTop, t.ink), k).toBeGreaterThanOrEqual(4.5);
      // jos e chrome-ul (bara de butoane): cerneala lui trebuie să se vadă (outro: roz jos, chrome-ul are scrim)
      if (k !== "outro" && k !== "summary") expect(ratio(t.edgeBottom, t.chromeInk), k).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("chrome-ul: night pe fundalurile deschise (mist, pink, magenta), alb pe cele închise", () => {
    for (const [k, t] of Object.entries(SLIDE_THEME)) {
      expect(t.chromeInk, k).toBe(LIGHT.has(t.edgeTop) ? B.night : B.white);
      expect(t.ink, k).toBe(t.chromeInk);
    }
  });

  it("accentul: lime pe night/deep/ceruri, pink pe plum (și persona), plum pe fundalurile deschise, alb pe magenta (non-text)", () => {
    const want: Record<string, string> = {
      intro: B.lime,
      minutes: B.white,
      quiz: B.plum,
      sets: B.lime,
      top5: B.pink,
      ontime: B.plum,
      firstlast: B.magenta, // spec: nodurile și linia magenta (5,8 pe night)
      golden: B.lime,
      night: B.lime,
      clock: B.white,
      mosh: B.lime,
      wristband: B.pink,
      moments: B.lime,
      persona: B.pink,
      outro: B.lime,
    };
    for (const [k, a] of Object.entries(want)) expect(slideTheme(k).accent, k).toBe(a);
    // punctul-cue de 20 px folosește accentul doar dacă are ≥ 3:1 pe fundal; altfel cerneala (ex. alb pe magenta = 3,2)
    for (const k of Object.keys(want)) expect(ratio(slideTheme(k).edgeTop, slideTheme(k).accent), k).toBeGreaterThanOrEqual(3);
  });
});
