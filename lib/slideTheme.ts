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

const RAW: Record<string, Raw> = {
  intro: {
    css: `linear-gradient(180deg, ${B.night} 0%, ${B.plum} 45%, ${B.deep} 82%, ${B.magenta} 100%)`,
    stops: [[0, B.night], [0.45, B.plum], [0.82, B.deep], [1, B.magenta]],
    ink: B.white,
    accent: B.magenta,
    mark: B.magenta,
  },
  // #22: fiecare slide din mijloc are o singură culoare plină, diferită, din tokenii AFTR (ca la Spotify Wrapped).
  sets: solid(B.magenta, B.night, B.white, B.white),
  night: solid(B.plum, B.white, B.lime, B.magenta),
  mosh: solid(B.night, B.white, B.lime, B.magenta),
  wristband: solid(B.lime, B.night, B.magenta, B.night),
  moments: solid(B.deep, B.white, B.lime, B.white),
  persona: solid(B.pink, B.night, B.white, B.night),
  quiz: solid(B.mist, B.night, B.magenta, B.magenta),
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

export const slideTheme = (key: string) => SLIDE_THEME[key] ?? FALLBACK;
