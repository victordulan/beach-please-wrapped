// design-v2 (docs/design-v2/spec.md §2.1, §5, §7): fundalurile („wash”), cerneala și chrome-ul pe fiecare card.
// Regulile v2 (înlocuiesc vechea regulă „o culoare plină diferită pe fiecare slide”):
//   - toate culorile vin din tokenii BRAND sau MIX; lime nu e niciodată fundal;
//   - cerneala are contrast ≥ 4,5 pe fundalul ei, chrome-ul la fel pe marginile de sus și de jos;
//   - regula de vecinătate: fundalul de la finalul unui card nu e niciodată culoarea cue-ului următorului.
import { describe, expect, it } from "vitest";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { AURA_STOPS, auraEdges } from "@/lib/aura";
import { BRAND as B, MIX } from "@/lib/brand";
import { ORDER } from "@/lib/quizFlow";
import {
  auraTheme,
  chromeOf,
  contrast,
  deckTheme,
  edgeAt,
  ink2On,
  inkOn,
  NIGHT_SCRUB,
  PERSONA_EDGE_AT,
  SKIES,
  SLIDE_THEME,
  slideTheme,
  TOP5_EDGE_AT,
} from "@/lib/slideTheme";

const TOKENS = new Set<string>([...Object.values(B), ...Object.values(MIX)]);
const colorsOf = (t: (typeof SLIDE_THEME)[string]) => [t.from, t.to, t.edgeTop, t.edgeBottom, t.ink, t.accent, t.mark, t.chromeInk, t.cue, t.wash, t.end, ...t.stops.map(([, c]) => c)];

/** Ziua cea mai lungă din demo (spec §10): vineri 16:42 → sâmbătă 04:12, cu ghicitoarea. */
const NIGHT: NonNullable<StoryExtras["night"]> = {
  dateLabel: "Vineri, 10 iulie",
  hours: "11,5",
  hoursNum: 11.5,
  from: "16:42",
  to: "04:12",
  fromMs: Date.parse("2026-07-10T13:42:00Z"),
  toMs: Date.parse("2026-07-11T01:12:00Z"),
  blocks: [],
  guess: { options: ["02:12", "04:12", "00:30"], answer: 1 },
};
const X = { persona: "mosh_pit_menace", night: NIGHT } as const;

/** Deck-urile din spec §5 (cele trei din teste) și deck-ul demo de azi (fără crowd, după buget). */
const DECKS: Record<string, string[]> = {
  demoToday: ["intro", "minutes", "quiz", "sets", "top5", "ontime", "firstlast", "golden", "night", "mosh", "wristband", "persona", "summary", "outro"],
  demoSpec: ["intro", "minutes", "quiz", "sets", "top5", "firstlast", "golden", "night", "crowd", "mosh", "wristband", "persona", "summary", "outro"],
  phoneA: ["intro", "minutes", "quiz", "sets", "top5", "stage", "golden", "night", "crowd", "mosh", "moments", "persona", "summary", "outro"],
  lineup: ["minutes", "quiz", "sets", "top5", "firstlast", "mosh", "persona", "summary", "outro"],
};

describe("v2: tema fiecărui card", () => {
  it("fiecare cheie din ORDER are tema ei; cheile necunoscute (și cele din prototipul lui Object) primesc tema night", () => {
    for (const k of ORDER) expect(Object.prototype.hasOwnProperty.call(SLIDE_THEME, k), k).toBe(true);
    for (const k of ["echo", "constructor", "toString", "__proto__"]) expect(slideTheme(k), k).toBe(SLIDE_THEME.night);
  });

  it("toate culorile vin din tokenii BRAND sau MIX (spec §2.1)", () => {
    for (const [k, t] of Object.entries(SLIDE_THEME)) for (const c of colorsOf(t)) expect(TOKENS.has(c), `${k}: ${c}`).toBe(true);
  });

  it("lime nu e niciodată fundal (nici în gradiente, nici pe margini, nici cue)", () => {
    for (const [k, t] of Object.entries(SLIDE_THEME)) {
      expect(t.css.toUpperCase(), k).not.toContain(B.lime.toUpperCase());
      for (const c of [t.from, t.to, t.edgeTop, t.edgeBottom, t.cue, t.wash, t.end, ...t.stops.map(([, c]) => c)]) expect(c, k).not.toBe(B.lime);
    }
  });

  it("cerneala are contrast ≥ 4,5 pe fundalul ei; chrome-ul ≥ 4,5 pe marginea de sus", () => {
    for (const [k, t] of Object.entries(SLIDE_THEME)) {
      expect(contrast(t.wash, t.ink), `${k}: ink`).toBeGreaterThanOrEqual(4.5);
      expect(t.chromeInk, k).toBe(inkOn(t.edgeTop));
      expect(contrast(t.edgeTop, t.chromeInk), `${k}: chrome sus`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.edgeBottom, inkOn(t.edgeBottom)), `${k}: chrome jos`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("stop-urile canvas (PNG-urile din lib/share.ts) sunt în ordine, în [0, 1], cu from/to la capete", () => {
    for (const [k, t] of Object.entries(SLIDE_THEME)) {
      const at = t.stops.map(([a]) => a);
      expect(at[0], k).toBe(0);
      expect(at[at.length - 1], k).toBe(1);
      for (let i = 1; i < at.length; i++) expect(at[i], k).toBeGreaterThanOrEqual(at[i - 1]);
      expect(t.from, k).toBe(t.stops[0][1]);
      expect(t.to, k).toBe(t.stops[t.stops.length - 1][1]);
    }
  });

  it("fundalurile plate din spec §5 (firstlast rămâne night, cum îl folosește scena)", () => {
    const flat: Record<string, string> = {
      minutes: B.magenta,
      quiz: B.mist,
      sets: B.night,
      ontime: B.pink,
      stage: B.mist,
      firstlast: B.night,
      clock: B.magenta,
      crowd: B.deep,
      mosh: B.night,
      wristband: B.plum,
      moments: B.deep,
      persona: B.night,
    };
    for (const [k, bg] of Object.entries(flat)) {
      const t = slideTheme(k);
      expect([t.css, t.from, t.to, t.edgeTop, t.edgeBottom, t.cue, t.wash], k).toEqual([bg, bg, bg, bg, bg, bg, bg]);
    }
    // top5: plum, apoi flood-ul magenta (fundalul de la final)
    const top5 = slideTheme("top5");
    expect([top5.css, top5.cue, top5.wash, top5.end]).toEqual([B.plum, B.plum, B.plum, B.magenta]);
  });

  it("cerneala și accentul pe fundal (spec §2.1): night pe mist/pink/magenta, alb pe rest; lime doar pe închis", () => {
    const want: Record<string, [string, string]> = {
      minutes: [B.night, B.white],
      quiz: [B.night, B.plum],
      sets: [B.white, B.lime],
      top5: [B.white, B.pink],
      ontime: [B.night, B.plum],
      stage: [B.night, B.plum],
      golden: [B.night, B.plum],
      night: [B.white, B.lime],
      clock: [B.night, B.white],
      crowd: [B.white, B.lime],
      mosh: [B.white, B.lime],
      wristband: [B.white, B.pink],
      moments: [B.white, B.lime],
      persona: [B.white, B.pink],
      intro: [B.white, B.lime],
      outro: [B.white, B.lime],
    };
    for (const [k, [ink, accent]] of Object.entries(want)) {
      expect([slideTheme(k).ink, slideTheme(k).accent], k).toEqual([ink, accent]);
      // accentul (punctul-cue de 20 px, nodurile) are ≥ 3:1 pe fundal
      expect(contrast(slideTheme(k).wash, slideTheme(k).accent), k).toBeGreaterThanOrEqual(3);
    }
  });

  it("cerurile: intro (SUNSET + marea night), outro (SUNRISE + marea), golden (plum sus, roz, marea), noaptea (plum, apoi DUSK)", () => {
    const intro = slideTheme("intro");
    expect([intro.edgeTop, intro.edgeBottom, intro.cue]).toEqual([B.night, B.night, B.night]);
    expect(intro.css).toMatch(/^linear-gradient\(180deg/);
    expect(intro.css).toContain(`${B.night} 81.25%`); // marea începe la orizont (y 1560)
    expect(intro.stops).toEqual(SKIES.sunset); // PNG-ul: doar cerul (night → deep)
    expect([intro.from, intro.to]).toEqual([B.night, B.deep]);

    const outro = slideTheme("outro");
    expect([outro.edgeTop, outro.edgeBottom, outro.cue]).toEqual([B.night, B.night, B.night]);
    expect(outro.css).toContain(`${B.night} 81.25%`);
    expect(outro.stops).toEqual(SKIES.sunrise);
    expect([outro.from, outro.to]).toEqual([B.night, B.pink]);

    const golden = slideTheme("golden");
    expect([golden.edgeTop, golden.edgeBottom, golden.cue, golden.wash]).toEqual([B.plum, B.night, B.pink, B.pink]);

    const night = slideTheme("night");
    expect([night.css, night.edgeTop, night.edgeBottom, night.cue]).toEqual([B.plum, B.plum, B.deep, B.plum]);
    expect(night.stops).toEqual(SKIES.dusk); // PNG-ul nopții: plum → deep, textul alb trece (4,7 pe deep)
  });

  it("rezumatul: aura tipului de festivalier (implicit mosh_pit_menace), nu cerul outro-ului", () => {
    expect(slideTheme("summary")).toEqual(auraTheme("mosh_pit_menace"));
  });
});

describe("v2: cerneala după fundal (inkOn, ink2On, contrast)", () => {
  it("contrastul WCAG: alb pe night ≈ 18,8, night pe mist ≈ 16,5, alb pe deep ≈ 4,7, alb pe magenta ≈ 3,2", () => {
    expect(contrast(B.white, B.night)).toBeCloseTo(18.8, 0);
    expect(contrast(B.mist, B.night)).toBeCloseTo(16.5, 0);
    expect(contrast(B.deep, B.white)).toBeCloseTo(4.7, 1);
    expect(contrast(B.magenta, B.white)).toBeCloseTo(3.2, 1);
    expect(contrast(B.night, B.white)).toBe(contrast(B.white, B.night));
  });
  it("inkOn: alb pe fundalurile închise, night pe cele deschise", () => {
    for (const c of [B.night, B.night800, B.plum, B.deep, MIX.np, MIX.pd]) expect(inkOn(c), c).toBe(B.white);
    for (const c of [B.mist, B.pink, B.magenta, B.white, MIX.mp, MIX.pm, MIX.dm]) expect(inkOn(c), c).toBe(B.night);
  });
  it("ink2On: alfa cea mai mică ce ține 4,5:1 (deep: fără alfa; magenta: cel puțin .80)", () => {
    for (const c of [B.night, B.plum, B.magenta, B.deep, B.pink, B.mist, MIX.np, MIX.pd, MIX.mp, MIX.pm]) {
      const { ink, alpha } = ink2On(c);
      expect(ink, c).toBe(inkOn(c));
      expect(alpha, c).toBeGreaterThanOrEqual(0.72);
      expect(alpha, c).toBeLessThanOrEqual(1);
    }
    expect(ink2On(B.deep).alpha).toBe(1);
    expect(ink2On(B.magenta).alpha).toBeGreaterThanOrEqual(0.8);
    expect(ink2On(B.night).alpha).toBe(0.72);
  });
  it("chromeOf: cerneala sus/jos după margini; scrim doar pe marginile închise", () => {
    expect(chromeOf({ top: B.night, bottom: B.night, css: B.night })).toEqual({ ink: B.white, inkBottom: B.white, darkTop: true, darkBottom: true });
    expect(chromeOf({ top: B.mist, bottom: B.mist, css: B.mist })).toEqual({ ink: B.night, inkBottom: B.night, darkTop: false, darkBottom: false });
    expect(chromeOf({ top: B.plum, bottom: B.night, css: "" })).toEqual({ ink: B.white, inkBottom: B.white, darkTop: true, darkBottom: true });
    expect(chromeOf({ top: B.night, bottom: B.pink, css: "" })).toEqual({ ink: B.white, inkBottom: B.night, darkTop: true, darkBottom: false });
  });
});

describe("v2: aurele (spec §2.1 „Auras”)", () => {
  it("fiecare aură: gradient 180deg din AURA_STOPS, marginile = auraEdges, cerneala cu ≥ 4,5 pe mijlocul aurei", () => {
    for (const p of Object.keys(AURA_STOPS)) {
      const t = auraTheme(p);
      expect(t.css, p).toBe(`linear-gradient(180deg, ${AURA_STOPS[p].join(", ")})`);
      expect([t.edgeTop, t.edgeBottom], p).toEqual([auraEdges(p).top, auraEdges(p).bottom]);
      expect(contrast(t.wash, t.ink), p).toBeGreaterThanOrEqual(4.5);
      expect(t.chromeInk, p).toBe(inkOn(t.edgeTop));
    }
    // cerneala din spec: night pe aurele deschise, alb pe night_shift, headliner_hunter, main_character
    expect(auraTheme("mosh_pit_menace").ink).toBe(B.night);
    expect(auraTheme("beach_bum").ink).toBe(B.night);
    expect(auraTheme("night_shift").ink).toBe(B.white);
    expect(auraTheme("headliner_hunter").ink).toBe(B.white);
    expect(auraTheme("main_character").ink).toBe(B.white);
    // necunoscut → aura implicită
    expect(auraTheme("constructor")).toEqual(auraTheme("mosh_pit_menace"));
  });
});

describe("v2: deckTheme (cue-uri, vecinătate, schimbările din mijlocul cardului)", () => {
  it("regula de vecinătate pe deck-ul demo (azi și cel din spec): niciun cue nu are culoarea de final a cardului dinainte", () => {
    for (const name of ["demoToday", "demoSpec", "phoneA"]) {
      const cards = deckTheme(DECKS[name], X);
      for (let k = 0; k < cards.length - 1; k++) {
        const [a, b] = [cards[k], cards[k + 1]];
        if (a.key === "persona" && b.key === "summary") continue; // insigna zboară în rezumat, fără cue
        if (a.key === "summary") continue; // rezumat → outro doar la tap
        expect(a.end, `${name}: ${a.key} → ${b.key}`).not.toBe(b.cue);
        expect(a.sunCue, `${name}: ${a.key} → ${b.key}`).toBe(b.cue);
      }
    }
  });

  it("fără cue: persona → rezumat (insigna), rezumat → outro (tap), ultimul card", () => {
    const cards = deckTheme(DECKS.demoToday, X);
    const by = (k: string) => cards.find((c) => c.key === k)!;
    expect(by("persona").sunCue).toBeNull();
    expect(by("summary").sunCue).toBeNull();
    expect(cards[cards.length - 1].sunCue).toBeNull();
    // golden: cue-ul e rozul dominant al primului cadru (nu banda plum de sus)
    expect(by("firstlast").sunCue).toBe(B.pink);
    // noaptea începe pe plum plat
    expect(by("golden").sunCue).toBe(B.plum);
  });

  it("persona.alt = plum când cardul dinainte se termină pe night (deck-ul doar din lineup); altfel night", () => {
    const demo = deckTheme(DECKS.demoToday, X).find((c) => c.key === "persona")!;
    expect([demo.c.css, demo.cue]).toEqual([B.night, B.night]);
    const lineup = deckTheme(DECKS.lineup, X);
    const p = lineup.find((c) => c.key === "persona")!;
    expect([p.c.css, p.c.from, p.c.edgeTop, p.cue]).toEqual([B.plum, B.plum, B.plum, B.plum]);
    expect(lineup.find((c) => c.key === "mosh")!.sunCue).toBe(B.plum);
    // firstlast (night) → mosh (night): tăietură tolerată în deck-ul rar, fără cue
    expect(lineup.find((c) => c.key === "firstlast")!.sunCue).toBeNull();
  });

  it("top5: marginile trec pe magenta exact la f82 (flood-ul)", () => {
    const top5 = deckTheme(["sets", "top5", "firstlast"], X)[1];
    expect(TOP5_EDGE_AT).toBe(82);
    expect(edgeAt(top5, 0)).toEqual({ top: B.plum, bottom: B.plum, css: B.plum });
    expect(edgeAt(top5, 81).top).toBe(B.plum);
    expect(edgeAt(top5, 82)).toEqual({ top: B.magenta, bottom: B.magenta, css: B.magenta });
    expect(edgeAt(top5, 209).top).toBe(B.magenta);
    expect(top5.end).toBe(B.magenta);
  });

  it("persona: marginile trec pe aură la dezvăluire; rezumatul stă pe aură", () => {
    for (const persona of ["mosh_pit_menace", "night_shift", "sunset_chaser"]) {
      const cards = deckTheme(["wristband", "persona", "summary", "outro"], { persona });
      const p = cards[1];
      const e = auraEdges(persona);
      expect(edgeAt(p, PERSONA_EDGE_AT - 1).top, persona).toBe(B.night);
      expect([edgeAt(p, PERSONA_EDGE_AT).top, edgeAt(p, PERSONA_EDGE_AT).bottom], persona).toEqual([e.top, e.bottom]);
      expect([edgeAt(cards[2], 0).top, edgeAt(cards[2], 149).bottom], persona).toEqual([e.top, e.bottom]);
      expect(cards[2].c, persona).toEqual(auraTheme(persona));
    }
    expect(PERSONA_EDGE_AT).toBeGreaterThan(84); // după oprirea de la f84: doar după tap sau după 4 s
  });

  it("noaptea: DUSK → NIGHT → DAWN după ora playhead-ului, în fereastra scrub-ului (cu ghicitoare: f56–116)", () => {
    const card = deckTheme(["golden", "night", "mosh"], X)[1];
    expect(card.looks.map((l) => l.edge.top)).toEqual([B.plum, B.night, B.night]);
    expect(card.looks.map((l) => l.edge.bottom)).toEqual([B.deep, MIX.np, B.pink]);
    const [, n, d] = card.looks;
    expect(n.at).toBeGreaterThan(NIGHT_SCRUB.guess[0]);
    expect(d.at).toBeGreaterThan(n.at);
    expect(d.at).toBeLessThanOrEqual(NIGHT_SCRUB.guess[1]);
    expect(edgeAt(card, 40).top).toBe(B.plum); // oprirea ghicitorii: încă amurg
    expect(edgeAt(card, 194).bottom).toBe(B.pink);
    expect(card.end).toBe(B.plum); // mijlocul cerului DAWN
    // fără ghicitoare: același drum, în f30–90
    const plain = deckTheme(["golden", "night", "mosh"], { ...X, night: { ...NIGHT, guess: undefined } })[1];
    expect(plain.looks).toHaveLength(3);
    expect(plain.looks[1].at).toBeGreaterThan(NIGHT_SCRUB.plain[0]);
    expect(plain.looks[2].at).toBeLessThanOrEqual(NIGHT_SCRUB.plain[1]);
    // fără capetele zilei: fără scrub, rămâne amurgul
    const none = deckTheme(["night"], { night: { ...NIGHT, fromMs: undefined, toMs: undefined } })[0];
    expect(none.looks).toHaveLength(1);
    // o zi care se termină la 01:00: NIGHT, fără zori; finalul e night
    const early = deckTheme(["night"], { night: { ...NIGHT, toMs: Date.parse("2026-07-10T22:00:00Z") } })[0];
    expect(early.looks.map((l) => l.edge.bottom)).toEqual([B.deep, MIX.np]);
    expect(early.end).toBe(B.night);
  });

  it("tema scenei: cardurile obișnuite primesc exact slideTheme(key)", () => {
    const cards = deckTheme(DECKS.demoToday, X);
    for (const c of cards) if (c.key !== "persona" && c.key !== "summary") expect(c.c, c.key).toBe(slideTheme(c.key));
  });
});
