// Fundalurile și culorile pe slide, din machetele Story1–8 ale brand guide-ului AFTR.
// Le folosesc compozițiile Remotion (DOM) și drawSlide (canvas), ca exportul să arate la fel.
import { BRAND as B } from "@/lib/brand";

export type SlideColors = {
  /** compat (share.ts, SlideView): primul și ultimul stop */
  from: string;
  to: string;
  /** stop-uri pentru gradientul vertical al canvas-ului */
  stops: [number, string][];
  /** CSS background pentru DOM */
  css: string;
  ink: string;
  accent: string;
  /** culoarea „A"-ului din logo pe acest fundal */
  mark: string;
  /** design-v2: culorile cu care se vopsește ecranul în jurul cardului (sus/jos), ca să nu apară benzi */
  edgeTop: string;
  edgeBottom: string;
  /** design-v2: cerneala chrome-ului (bare, butoane) pe acest card: night pe fundaluri deschise */
  chromeInk: string;
};


type Raw = Omit<SlideColors, "from" | "to" | "edgeTop" | "edgeBottom" | "chromeInk"> & Partial<Pick<SlideColors, "edgeTop" | "edgeBottom" | "chromeInk">>;

const solid = (bg: string, ink: string, accent: string, mark: string): Raw => ({
  css: bg,
  stops: [[0, bg], [1, bg]],
  ink,
  accent,
  mark,
});

// design-v2 (docs/design-v2/direction_keynote.json → tokens.color). Fundalurile („wash”): night, plum, magenta, deep,
// pink, mist; lime nu e niciodată fundal. Două carduri vecine în ORDER (lib/quizFlow) nu au același fundal.
// Cerneala și accentul după contrastul măsurat (WCAG); pe fundalurile deschise (mist, pink, magenta) cerneala și
// chrome-ul sunt night. Accentul: lime = realizat/acțiune, pink = accent pe plum/night, plum = accent pe fundaluri
// deschise, alb = accent pe magenta (doar non-text).
const night = (accent: string = B.lime) => solid(B.night, B.white, accent, B.magenta); // alb 18,8; lime 13,8; pink 8,2
const plum = () => solid(B.plum, B.white, B.pink, B.magenta); // alb 14,6; pink 6,4
const magenta = () => solid(B.magenta, B.night, B.white, B.white); // night 5,8; alb 3,2 (doar non-text)
const deep = () => solid(B.deep, B.white, B.lime, B.white); // alb 4,7 (fără alfa); lime 3,5 (doar mare/non-text)
const pink = () => solid(B.pink, B.night, B.plum, B.night); // night 8,2; plum 6,4
const mist = () => solid(B.mist, B.night, B.plum, B.magenta); // night 16,5; plum 12,8

// Cerurile sunt gradiente statice (fără animație pe gradient). Orizontul intro-ului e la y 1560 din 1920, al orei
// de aur la y 1360; sub orizont e marea (night). edgeTop/edgeBottom = culoarea de sus/jos a compoziției, cu care
// ecranul se vopsește în jurul cardului.
const RAW: Record<string, Raw> = {
  // Apusul: night → plum → deep la orizont, marea dedesubt. Canvas-ul (lib/share.ts → drawSlide ia from/to) păstrează
  // doar cerul, ca PNG-ul intro-ului să rămână un gradient night → deep.
  intro: {
    css: `linear-gradient(180deg, ${B.night} 0%, ${B.plum} 55%, ${B.deep} 81.25%, ${B.night} 81.25%, ${B.night} 100%)`,
    stops: [[0, B.night], [0.55, B.plum], [0.8125, B.deep], [1, B.deep]],
    ink: B.white,
    accent: B.lime,
    mark: B.magenta,
    edgeTop: B.night,
    edgeBottom: B.night,
  },
  minutes: magenta(),
  quiz: mist(),
  sets: night(),
  top5: plum(),
  ontime: pink(),
  firstlast: night(B.magenta), // nodurile și linia „de la primul la ultimul set” (magenta 5,8 pe night)
  // Ora de aur: amurgul (plum → deep → pink) peste apă (night). Soarele, stratul de seară și reflexiile le pune scena.
  golden: {
    css: `linear-gradient(180deg, ${B.plum} 0%, ${B.deep} 50%, ${B.pink} 70.83%, ${B.night} 70.83%, ${B.night} 100%)`,
    stops: [[0, B.plum], [0.5, B.deep], [0.7083, B.pink], [0.7083, B.night], [1, B.night]],
    ink: B.white,
    accent: B.lime,
    mark: B.magenta,
  },
  // Cea mai lungă zi: cerul nopții (night sus, plum, deep jos). Jos rămâne deep (alb 4,7), ca textul alb din PNG să se vadă.
  night: {
    css: `linear-gradient(180deg, ${B.night} 0%, ${B.night} 30%, ${B.plum} 70%, ${B.deep} 100%)`,
    stops: [[0, B.night], [0.3, B.night], [0.7, B.plum], [1, B.deep]],
    ink: B.white,
    accent: B.lime,
    mark: B.magenta,
  },
  clock: magenta(),
  mosh: night(),
  wristband: plum(),
  moments: deep(), // nu night: tipul (persona) de după el începe pe night
  persona: night(B.pink), // scena întunecată până la dezvăluire; aura o pune scena (lib/aura.ts)
  // Răsăritul: night → plum → deep → pink jos. Aceleași stop-uri pentru cardul PNG al rezumatului (lib/share.ts).
  outro: {
    css: `linear-gradient(180deg, ${B.night} 0%, ${B.plum} 50%, ${B.deep} 72%, ${B.pink} 100%)`,
    stops: [[0, B.night], [0.5, B.plum], [0.72, B.deep], [1, B.pink]],
    ink: B.white,
    accent: B.lime,
    mark: B.magenta,
  },
};
// #22.4: scena de rezumat folosește exact tokenii cardului PNG din lib/share.ts (drawSummary → slideTheme("outro")).
RAW.summary = RAW.outro;

export const SLIDE_THEME: Record<string, SlideColors> = Object.fromEntries(
  Object.entries(RAW).map(([k, v]) => {
    const from = v.stops[0][1];
    const to = v.stops[v.stops.length - 1][1];
    return [k, { ...v, from, to, edgeTop: v.edgeTop ?? from, edgeBottom: v.edgeBottom ?? to, chromeInk: v.chromeInk ?? v.ink }];
  }),
);
const FALLBACK = SLIDE_THEME.night;

/** Tema cardului; cheile necunoscute (și cele din prototipul lui Object) primesc tema de rezervă (night). */
export const slideTheme = (key: string): SlideColors => (Object.prototype.hasOwnProperty.call(SLIDE_THEME, key) ? SLIDE_THEME[key] : FALLBACK);
