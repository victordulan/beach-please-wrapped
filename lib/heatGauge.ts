// Instrumentul Moshpit Meter ca geometrie pură (docs/design-v2/spec.md §6.13, §9): 42 de LED-uri pe 240°, golul jos,
// 6 LED-uri pe fiecare treaptă HEAT (rece → lime). Fără React și fără DOM: îl desenează story-ul (scena mosh, SVG),
// iar /stage și /mosh îl pot refolosi cu alt centru și alte raze. Unghiuri în grade, 0° = sus, în sensul acelor de ceas.
// Culorile și pragurile sunt aceleași ca în components/mosh/HeatGauge (testul tests/heat-gauge.test.ts le compară).
import { HEAT } from "@/lib/brand";

/** Numărul de LED-uri: 6 pe fiecare din cele 7 trepte HEAT. */
export const LEDS = 6 * HEAT.length;
/** Arcul instrumentului, în grade (golul de 120° e jos). */
export const SWEEP = 240;
/** Golul dintre două LED-uri vecine, în grade. */
export const LED_GAP = 1.6;

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0);

/** Culoarea scorului pe treptele HEAT (aceleași praguri pe telefon, pe /stage și în story). */
export function heatStep(score: number): string {
  return HEAT[Math.max(0, Math.min(HEAT.length - 1, Math.floor((score / 100) * HEAT.length)))];
}

/**
 * Cerneala cifrei pe night: treptele reci (albastru, violet) nu se citesc, deci până la treapta deep cifra rămâne albă;
 * de acolo ia culoarea treptei (contrast ≥ 3:1 la text mare). Lime de la 86 (treapta de sus).
 */
export function scoreInk(score: number): string {
  return Math.floor((score / 100) * HEAT.length) >= 3 ? heatStep(score) : "#FFFFFF";
}

/** Culoarea LED-ului `i`: treapta HEAT a mijlocului lui. */
export function ledColor(i: number, n = LEDS): string {
  return heatStep(((i + 0.5) / n) * 100);
}

/**
 * Câte LED-uri aprinde scorul: LED-ul i e aprins când scorul trece de mijlocul lui (ca în HeatGauge).
 * Adică round(scor / 100 × n), cu jumătatea fixă rotunjită în jos (25 → 10, nu 11). Limitat la 0..n.
 */
export function litCount(score: number, n = LEDS): number {
  const v = Number.isFinite(score) ? score : 0;
  let lit = 0;
  for (let i = 0; i < n; i++) if (v > ((i + 0.5) / n) * 100) lit++;
  return lit;
}

/** Unghiul unui scor pe arc: 0 → −120°, 50 → 0° (sus), 100 → 120°. */
export function angleOf(score: number, sweep = SWEEP): number {
  return -sweep / 2 + (clamp01(score) / 100) * sweep;
}

/** Un punct pe cerc: unghi în grade, 0° = sus, în sensul acelor de ceas. */
export function polar(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

export type LedSegment = {
  /** indexul, de la 0 (stânga-jos) la n − 1 (dreapta-jos) */
  i: number;
  /** path SVG: segment de inel între rOut și rIn */
  d: string;
  /** culoarea HEAT a LED-ului aprins */
  color: string;
  /** scorul de la care se aprinde (mijlocul LED-ului, 0..100) */
  at: number;
  /** unghiurile de început, sfârșit și mijloc (grade) */
  a0: number;
  a1: number;
  mid: number;
};

export type GaugeGeometry = { cx: number; cy: number; rOut: number; rIn: number; n?: number; sweep?: number; gap?: number };

/** Segmentele instrumentului (path-uri SVG în coordonatele date), de la rece la maxim. */
export function ledSegments({ cx, cy, rOut, rIn, n = LEDS, sweep = SWEEP, gap = LED_GAP }: GaugeGeometry): LedSegment[] {
  const step = sweep / n;
  const f = (v: number) => (Math.round(v * 100) / 100).toString();
  return Array.from({ length: n }, (_, i) => {
    const a0 = -sweep / 2 + i * step + gap / 2;
    const a1 = a0 + step - gap;
    const o0 = polar(cx, cy, rOut, a0);
    const o1 = polar(cx, cy, rOut, a1);
    const i1 = polar(cx, cy, rIn, a1);
    const i0 = polar(cx, cy, rIn, a0);
    return {
      i,
      d: `M${f(o0.x)} ${f(o0.y)}A${rOut} ${rOut} 0 0 1 ${f(o1.x)} ${f(o1.y)}L${f(i1.x)} ${f(i1.y)}A${rIn} ${rIn} 0 0 0 ${f(i0.x)} ${f(i0.y)}Z`,
      color: ledColor(i, n),
      at: ((i + 0.5) / n) * 100,
      a0,
      a1,
      mid: (a0 + a1) / 2,
    };
  });
}

/** Treptele de intensitate (ștampilele din Mosh Mode și de pe /stage). */
export const TIERS = [
  { name: "Încălzire", from: 0 },
  { name: "Mosh", from: 50 },
  { name: "Val", from: 70 },
  { name: "Cutremur", from: 90 },
] as const;

export type Tier = (typeof TIERS)[number];

/** Treapta unui scor: Încălzire 0–49, Mosh 50–69, Val 70–89, Cutremur 90+. */
export function tierOf(score: number): Tier {
  const v = clamp01(score);
  let t: Tier = TIERS[0];
  for (const x of TIERS) if (v >= x.from) t = x;
  return t;
}
