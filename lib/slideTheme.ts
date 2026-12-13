// Fundalurile și culorile pe card (design-v2 „Spotlight Keynote”, docs/design-v2/spec.md §2.1 și §5).
// Le folosesc scenele Remotion (DOM), chrome-ul poveștii (RemotionStory: marginile ecranului, cerneala barelor,
// cue-ul de soare) și PNG-urile din lib/share.ts (canvas: from/to/stops/ink/accent/mark).
// Pur: fără React, fără remotion (lib/share.ts intră și în /mosh și /crew).
import { AURA_STOPS } from "@/lib/aura";
import { BRAND as B, MIX } from "@/lib/brand";
import { minutesIntoFestivalDay } from "@/lib/festival";
import { hasNightGuess } from "@/lib/quizFlow";
import type { StoryExtras } from "@/components/story/remotion/scenes";

export type SlideColors = {
  /** compat (share.ts, SlideView): primul și ultimul stop al gradientului canvas */
  from: string;
  to: string;
  /** stop-urile gradientului vertical din PNG (la ceruri: doar cerul, fără mare) */
  stops: [number, string][];
  /** fundalul DOM al cardului (la ceruri: cerul peste marea night) */
  css: string;
  /** cerneala textului pe fundalul cardului (≥ 4,5:1 pe `wash`) */
  ink: string;
  /** accentul cardului (unul pe card, ≥ 3:1 pe `wash`) */
  accent: string;
  /** culoarea „A"-ului din logo pe acest fundal */
  mark: string;
  /** culorile de sus și de jos ale cardului: ecranul se vopsește cu ele în jurul canvas-ului, ca să nu apară benzi */
  edgeTop: string;
  edgeBottom: string;
  /** cerneala chrome-ului de sus (bare, închide) pe edgeTop: night pe fundalurile deschise, alb pe cele închise */
  chromeInk: string;
  /** culoarea dominantă a primului cadru = culoarea discului (SunCue) din finalul cardului de dinainte */
  cue: string;
  /** fundalul pe care stă textul la începutul cardului (cerneala se măsoară pe el) */
  wash: string;
  /** fundalul dominant de la finalul cardului (regula de vecinătate: ≠ cue-ul următorului) */
  end: string;
};

// ── Contrast (WCAG 2.x) ─────────────────────────────────────────────────────────────────────────────────

const HEX = /^#([0-9a-f]{6})$/i;
function rgb(hex: string): [number, number, number] | null {
  const m = HEX.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const lum = ([r, g, b]: [number, number, number]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

/** Contrastul WCAG dintre două culori #RRGGBB (1 … 21). Culorile care nu sunt hex → 1. */
export function contrast(a: string, b: string): number {
  const x = rgb(a);
  const y = rgb(b);
  if (!x || !y) return 1;
  const [hi, lo] = [lum(x), lum(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/** Cerneala pe un fundal: alb sau night, care are contrastul mai mare (spec §2.1: night pe mist, pink, magenta). */
export function inkOn(bg: string): string {
  return contrast(bg, B.night) > contrast(bg, B.white) ? B.night : B.white;
}

const ALPHAS = [0.72, 0.8, 0.85, 1] as const;
/** Cerneala secundară (ink2) pe un fundal: cea mai mică alfa din .72/.80/.85/1 care ține 4,5:1 (deep: fără alfa). */
export function ink2On(bg: string): { ink: string; alpha: number } {
  const ink = inkOn(bg);
  const b = rgb(bg);
  const i = rgb(ink)!;
  if (!b) return { ink, alpha: 1 };
  for (const a of ALPHAS) {
    const mix = i.map((v, k) => Math.round(a * v + (1 - a) * b[k])) as [number, number, number];
    const hex = `#${mix.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    if (contrast(hex, bg) >= 4.5) return { ink, alpha: a };
  }
  return { ink, alpha: 1 };
}

// ── Cerurile (spec §2.1 „Skies”): gradiente statice; se schimbă doar prin crossfade de opacitate ─────────

type Stops = [number, string][];
const pct = (a: number) => `${Number((a * 100).toFixed(2))}%`;
/** CSS: linear-gradient(180deg, …) din stop-uri [poziție 0..1, culoare]. */
export const gradientCss = (stops: Stops) => `linear-gradient(180deg, ${stops.map(([a, c]) => `${c} ${pct(a)}`).join(", ")})`;

/** Orizontul intro-ului și al outro-ului: y 1560 din 1920. Sub el, marea night, plată. */
export const HORIZON = 1560 / 1920;
/** Cerul (y 0–1560) peste marea night (y 1560–1920), pentru DOM. */
const overSea = (sky: Stops): Stops => [...sky.map(([a, c]) => [a * HORIZON, c] as [number, string]), [HORIZON, B.night], [1, B.night]];

/** Cerurile din spec §2.1, sus → jos. DUSK/NIGHT/DAWN sunt cele trei straturi ale cardului nopții (tot cardul). */
export const SKIES = {
  sunset: [[0, B.night], [0.25, MIX.np], [0.55, B.plum], [0.8, MIX.pd], [1, B.deep]] as Stops,
  dusk: [[0, B.plum], [0.5, B.plum], [0.78, MIX.pd], [1, B.deep]] as Stops,
  night: [[0, B.night], [0.7, B.night], [1, MIX.np]] as Stops,
  dawn: [[0, B.night], [0.35, MIX.np], [0.6, B.plum], [0.8, MIX.pd], [0.92, MIX.mp], [1, B.pink]] as Stops,
  sunrise: [[0, B.night], [0.3, MIX.np], [0.55, B.plum], [0.75, MIX.pd], [0.88, B.deep], [1, B.pink]] as Stops,
} as const;

/** Ora de aur (scena golden): plum sus (chrome-ul alb rămâne lizibil), roz, mai cald spre orizont (y 1600), marea night. */
const GOLDEN_HORIZON = 1600 / 1920;
const GOLDEN: Stops = [
  [0, B.plum],
  [0.06, B.deep],
  [0.11, MIX.mp],
  [0.16, B.pink],
  [0.62, B.pink],
  [GOLDEN_HORIZON, MIX.pm],
  [GOLDEN_HORIZON, B.night],
  [1, B.night],
];

// ── Tema pe cheie ──────────────────────────────────────────────────────────────────────────────────────

type Def = Omit<SlideColors, "from" | "to" | "chromeInk" | "end"> & { end?: string };

const flat = (bg: string, ink: string, accent: string, mark: string): Def => ({
  css: bg,
  stops: [[0, bg], [1, bg]],
  ink,
  accent,
  mark,
  edgeTop: bg,
  edgeBottom: bg,
  cue: bg,
  wash: bg,
});

// Fundalurile din spec §5 (cu ce folosesc deja scenele terminate: firstlast night, golden cu plum sus și mare night,
// noaptea pe plum înainte de cerul ei). Cerneala și accentul după contrastul măsurat (spec §2.1): lime = realizat/acțiune
// (doar pe închis), pink = accent pe plum/night, plum = accent pe fundalurile deschise, alb = accent pe magenta (non-text).
const night = (accent: string = B.lime) => flat(B.night, B.white, accent, B.magenta); // alb 18,8; lime 13,8
const plum = () => flat(B.plum, B.white, B.pink, B.magenta); // alb 14,6; pink 6,4
const magenta = () => flat(B.magenta, B.night, B.white, B.white); // night 5,8; alb 3,2 (doar non-text)
const deep = () => flat(B.deep, B.white, B.lime, B.white); // alb 4,7 (fără alfa); lime 3,5 (doar non-text)
const pink = () => flat(B.pink, B.night, B.plum, B.night); // night 8,2; plum 6,4
const mist = () => flat(B.mist, B.night, B.plum, B.magenta); // night 16,5; plum 12,8

const DEFAULT_PERSONA = "mosh_pit_menace";
const auraStops = (persona: string) => (Object.prototype.hasOwnProperty.call(AURA_STOPS, persona) ? AURA_STOPS[persona] : AURA_STOPS[DEFAULT_PERSONA]);

/** Aura tipului de festivalier (spec §2.1 „Auras”), ca temă: wash-ul rezumatului și finalul cardului persona. */
export function auraTheme(persona: string = DEFAULT_PERSONA): SlideColors {
  const s = auraStops(persona);
  const stops: Stops = s.map((c, k) => [s.length > 1 ? k / (s.length - 1) : 0, c]);
  const wash = s[Math.floor(s.length / 2)];
  const ink = inkOn(wash);
  return {
    from: s[0],
    to: s[s.length - 1],
    stops,
    css: `linear-gradient(180deg, ${s.join(", ")})`,
    ink,
    accent: ink === B.night ? B.plum : B.lime,
    mark: ink,
    edgeTop: s[0],
    edgeBottom: s[s.length - 1],
    chromeInk: inkOn(s[0]),
    cue: s[0],
    wash,
    end: wash,
  };
}

const RAW: Record<string, Def> = {
  // Apusul (intro): cerul SUNSET peste marea night. PNG-ul (drawSlide: from/to) păstrează doar cerul: night → deep.
  intro: { ...night(), css: gradientCss(overSea(SKIES.sunset)), stops: SKIES.sunset },
  minutes: magenta(),
  quiz: mist(),
  sets: night(),
  // Top 5: plum, apoi flood-ul magenta de la f70–82 (singurul din poveste): se termină pe magenta.
  top5: { ...plum(), end: B.magenta },
  ontime: pink(),
  stage: mist(),
  firstlast: night(B.magenta), // nodurile și linia magenta pe night (scena terminată)
  // Ora de aur: textul stă pe roz (night ink, accent plum); sus banda plum, jos marea night. Cue-ul = rozul dominant.
  golden: { ...pink(), css: gradientCss(GOLDEN), stops: GOLDEN, mark: B.magenta, edgeTop: B.plum, edgeBottom: B.night },
  // Cea mai lungă zi: bază plum plată, apoi straturile DUSK → NIGHT → DAWN după ora playhead-ului (deckTheme).
  // PNG-ul nopții (drawSlide) ia DUSK: plum → deep (alb 4,7 pe deep).
  night: { ...flat(B.plum, B.white, B.lime, B.magenta), stops: SKIES.dusk, edgeBottom: B.deep },
  clock: magenta(),
  crowd: deep(),
  mosh: night(),
  wristband: plum(),
  moments: deep(), // nu night: tipul (persona) de după el începe pe night
  musicage: night(B.lime), // 13 dec: vârsta muzicală, după top5 (care se termină pe magenta); punctele lime
  crewtop: mist(), // 13 dec: crew-ul, între momente (deep) și cardul AI (plum)
  aimoments: plum(), // cardul AI (juriu, 13 dec): stă înaintea tipului; nu night, ca persona să înceapă pe night
  // Persona: întuneric până la dezvăluire (plum când cardul dinainte se termină pe night), apoi aura (deckTheme).
  persona: night(B.pink),
  // Răsăritul (outro): cerul SUNRISE peste marea night. PNG-urile (outro, rezumat, premiile găștii) iau doar cerul.
  outro: { ...night(), css: gradientCss(overSea(SKIES.sunrise)), stops: SKIES.sunrise },
};

const build = (v: Def): SlideColors => ({
  ...v,
  from: v.stops[0][1],
  to: v.stops[v.stops.length - 1][1],
  chromeInk: inkOn(v.edgeTop),
  end: v.end ?? v.wash,
});

export const SLIDE_THEME: Record<string, SlideColors> = {
  ...Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k, build(v)])),
  // Rezumatul stă pe aura tipului de festivalier; fără persona, aura implicită (deckTheme pune aura reală).
  summary: auraTheme(DEFAULT_PERSONA),
};
const FALLBACK = SLIDE_THEME.night;

/** Tema cardului; cheile necunoscute (și cele din prototipul lui Object) primesc tema de rezervă (night). */
export const slideTheme = (key: string): SlideColors => (Object.prototype.hasOwnProperty.call(SLIDE_THEME, key) ? SLIDE_THEME[key] : FALLBACK);

// ── Marginile ecranului pe parcursul unui card (chrome-ul) ─────────────────────────────────────────────

/** Ce vopsește chrome-ul în jurul canvas-ului: culoarea de sus, de jos și fundalul benzii laterale (ecrane late). */
export type Edge = { top: string; bottom: string; css: string };
/** Un card din poveste, cu tema lui în context (vecinii, persona, ghicitoarea nopții). */
export type CardTheme = {
  key: string;
  /** tema pentru scenă (`c`): persona.alt = plum după un card care se termină pe night; rezumatul pe aura reală */
  c: SlideColors;
  /** culoarea primului cadru (cue-ul cardului dinainte) */
  cue: string;
  /** fundalul de la final (regula de vecinătate) */
  end: string;
  /** marginile pe parcursul cardului: `at` = cadrul cardului de la care se aplică (primul are at = 0) */
  looks: { at: number; edge: Edge }[];
  /** culoarea discului de soare din ultimele 9 cadre; null = fără cue (tăietură, insigna persona, rezumat, ultimul card) */
  sunCue: string | null;
};
export type DeckExtras = { persona?: string; night?: StoryExtras["night"] };

/** Top 5: marginile trec pe magenta când flood-ul a acoperit cardul (spec §6.5). */
export const TOP5_EDGE_AT = 82;
/** Persona: oprirea e la f84; aura începe la +2 (spec §6.16), deci marginile trec pe aură la f86. */
export const PERSONA_EDGE_AT = 86;
/** Scrub-ul nopții (spec §6.10): f56–116 după răspunsul la ghicitoare, f30–90 fără ghicitoare. */
export const NIGHT_SCRUB = { guess: [56, 116], plain: [30, 90] } as const;

const edgeOf = (t: Pick<SlideColors, "edgeTop" | "edgeBottom" | "css">): Edge => ({ top: t.edgeTop, bottom: t.edgeBottom, css: t.css });
const skyEdge = (s: Stops): Edge => ({ top: s[0][1], bottom: s[s.length - 1][1], css: gradientCss(s) });
const MAGENTA_EDGE: Edge = { top: B.magenta, bottom: B.magenta, css: B.magenta };
const NIGHT_SKY = skyEdge(SKIES.night);
const DAWN_SKY = skyEdge(SKIES.dawn);
const DUSK_SKY = skyEdge(SKIES.dusk);

/** TIME (Easing.inOut(Easing.cubic)), fără remotion: playhead-ul nopții. */
const easeTime = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
// spec §6.10: NIGHT = clamp((t − 20:30) / 90 min), DAWN = clamp((t − 03:00) / 60 min); minute de la 12:00 (ziua de festival)
const phaseAt = (ms: number): 0 | 1 | 2 => {
  const m = minutesIntoFestivalDay(new Date(ms));
  if (clamp01((m - 900) / 60) >= 0.5) return 2;
  if (clamp01((m - 510) / 90) >= 0.5) return 1;
  return 0;
};
const PHASE_EDGE = [DUSK_SKY, NIGHT_SKY, DAWN_SKY] as const;
// mijlocul cerului (regula de vecinătate): DUSK și DAWN au plum la mijloc, NIGHT e night
const PHASE_END = [B.plum, B.night, B.plum] as const;

/** Marginile cardului nopții: amurg, apoi noapte și zori când playhead-ul trece de 21:15 și de 03:30 (straturile la 50%). */
function nightLooks(n: DeckExtras["night"], guess: boolean): { looks: CardTheme["looks"]; end: string; cue: string } {
  const from = n?.fromMs;
  const to = n?.toMs;
  if (!n || typeof from !== "number" || typeof to !== "number" || !Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
    return { looks: [{ at: 0, edge: DUSK_SKY }], end: B.plum, cue: B.plum };
  }
  const [a, b] = guess ? NIGHT_SCRUB.guess : NIGHT_SCRUB.plain;
  let phase = phaseAt(from);
  const looks: CardTheme["looks"] = [{ at: 0, edge: PHASE_EDGE[phase] }];
  for (let f = a; f <= b; f++) {
    const p = phaseAt(from + (to - from) * easeTime((f - a) / (b - a)));
    if (p > phase) {
      phase = p;
      looks.push({ at: f, edge: PHASE_EDGE[p] });
    }
  }
  return { looks, end: PHASE_END[phase], cue: looks[0].edge === NIGHT_SKY || looks[0].edge === DAWN_SKY ? B.night : B.plum };
}

const PERSONA_ALT: SlideColors = build({ ...plum(), accent: B.pink });

/**
 * Tema fiecărui card din poveste, în context (spec §5): tema scenei (persona.alt, aura rezumatului), cue-ul, finalul,
 * marginile pe parcursul cardului (top5 la f82, noaptea după scrub, persona la dezvăluire) și discul de soare.
 * Fără cue: persona → rezumat (insigna zboară), rezumatul (doar tap), ultimul card și când culoarea cue-ului
 * e chiar fundalul de la finalul cardului (tăietură, tolerată în deck-urile rare).
 */
export function deckTheme(keys: readonly string[], x: DeckExtras = {}): CardTheme[] {
  const cards: CardTheme[] = [];
  const aura = auraTheme(x.persona);
  keys.forEach((key, k) => {
    const base = slideTheme(key);
    const card: CardTheme = { key, c: base, cue: base.cue, end: base.end, looks: [{ at: 0, edge: edgeOf(base) }], sunCue: null };
    if (key === "top5") card.looks.push({ at: TOP5_EDGE_AT, edge: MAGENTA_EDGE });
    else if (key === "night") Object.assign(card, nightLooks(x.night, hasNightGuess(x)));
    else if (key === "persona") {
      if (k > 0 && cards[k - 1].end === B.night) card.c = PERSONA_ALT;
      card.cue = card.c.cue;
      card.looks = [{ at: 0, edge: edgeOf(card.c) }, { at: PERSONA_EDGE_AT, edge: edgeOf(aura) }];
      card.end = aura.end;
    } else if (key === "summary") {
      card.c = aura;
      card.cue = aura.cue;
      card.end = aura.end;
      card.looks = [{ at: 0, edge: edgeOf(aura) }];
    }
    cards.push(card);
  });
  for (let k = 0; k < cards.length - 1; k++) {
    const [a, b] = [cards[k], cards[k + 1]];
    if (a.key === "summary" || (a.key === "persona" && b.key === "summary")) continue;
    if (a.end === b.cue) continue;
    a.sunCue = b.cue;
  }
  return cards;
}

/** Marginile cardului la cadrul `frame` (al cardului): ultimul „look” început până atunci. */
export function edgeAt(card: Pick<CardTheme, "looks">, frame: number): Edge {
  return card.looks[lookIndexAt(card, frame)].edge;
}
/** Indexul „look”-ului activ la cadrul `frame` (chrome-ul schimbă culorile doar când se schimbă indexul). */
export function lookIndexAt(card: Pick<CardTheme, "looks">, frame: number): number {
  let i = 0;
  for (let k = 1; k < card.looks.length; k++) if (frame >= card.looks[k].at) i = k;
  return i;
}

/** Cerneala chrome-ului pe niște margini: sus (bare, închide) și jos (rândul de butoane); scrim doar pe marginile închise. */
export function chromeOf(edge: Edge): { ink: string; inkBottom: string; darkTop: boolean; darkBottom: boolean } {
  const ink = inkOn(edge.top);
  const inkBottom = inkOn(edge.bottom);
  return { ink, inkBottom, darkTop: ink === B.white, darkBottom: inkBottom === B.white };
}
