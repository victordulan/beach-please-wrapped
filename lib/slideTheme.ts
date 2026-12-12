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
};

const GLOW = `radial-gradient(circle at 85% 8%, rgba(238,67,223,0.85) 0%, rgba(238,67,223,0) 45%), radial-gradient(circle at 10% 95%, rgba(115,249,76,0.35) 0%, rgba(115,249,76,0) 40%), ${B.night}`;
const NIBIRU = `linear-gradient(160deg, ${B.pink} 0%, ${B.magenta} 55%, ${B.deep} 100%)`;

const RAW: Record<string, Omit<SlideColors, "from" | "to">> = {
  intro: {
    css: `linear-gradient(180deg, ${B.night} 0%, ${B.plum} 45%, ${B.deep} 82%, ${B.magenta} 100%)`,
    stops: [[0, B.night], [0.45, B.plum], [0.82, B.deep], [1, B.magenta]],
    ink: B.white,
    accent: B.magenta,
    mark: B.magenta,
  },
  sets: { css: B.magenta, stops: [[0, B.magenta], [1, B.magenta]], ink: B.night, accent: B.white, mark: B.white },
  night: { css: GLOW, stops: [[0, B.plum], [0.4, B.night], [1, B.night]], ink: B.white, accent: B.lime, mark: B.magenta },
  mosh: { css: GLOW, stops: [[0, B.plum], [0.4, B.night], [1, B.night]], ink: B.white, accent: B.lime, mark: B.magenta },
  wristband: { css: NIBIRU, stops: [[0, B.pink], [0.55, B.magenta], [1, B.deep]], ink: B.night, accent: B.lime, mark: B.night },
  moments: { css: B.night, stops: [[0, B.night], [1, B.night]], ink: B.white, accent: B.lime, mark: B.magenta },
  persona: { css: NIBIRU, stops: [[0, B.pink], [0.55, B.magenta], [1, B.deep]], ink: B.night, accent: B.white, mark: B.night },
  outro: {
    css: `linear-gradient(180deg, ${B.night} 0%, ${B.plum} 50%, ${B.deep} 72%, ${B.pink} 100%)`,
    stops: [[0, B.night], [0.5, B.plum], [0.72, B.deep], [1, B.pink]],
    ink: B.white,
    accent: B.lime,
    mark: B.magenta,
  },
};
export const SLIDE_THEME: Record<string, SlideColors> = Object.fromEntries(
  Object.entries(RAW).map(([k, v]) => [k, { ...v, from: v.stops[0][1], to: v.stops[v.stops.length - 1][1] }]),
);
const FALLBACK = SLIDE_THEME.night;

export const slideTheme = (key: string) => SLIDE_THEME[key] ?? FALLBACK;
