// Cifre cinetice (#22): fiecare caracter urcă din mască, cifrele se rotesc ca o ruletă.
// Ritm din docs/design-direction.md: pas 120 ms între caractere, 320 ms pe caracter, un singur easing.
import { Easing, interpolate } from "remotion";

export const KINETIC = { stepMs: 120, durMs: 320, ease: [0.23, 1, 0.32, 1] as const };
const EASE = Easing.bezier(...KINETIC.ease);

export type KineticToken = { ch: string; digit: boolean; k: number };

/** k = al câtelea caracter vizibil (spațiile nu se animă: k = -1). */
export function kineticTokens(text: string): KineticToken[] {
  let k = 0;
  return [...text].map((ch) => (ch === " " ? { ch, digit: false, k: -1 } : { ch, digit: /\d/.test(ch), k: k++ }));
}

/** Progresul 0→1 al caracterului `k`, care pornește la cadrul `start` + k × 120 ms. */
export function charProgress(frame: number, fps: number, start: number, k: number, reduced = false): number {
  if (reduced || k < 0) return 1;
  const from = start + (k * KINETIC.stepMs * fps) / 1000;
  const to = from + (KINETIC.durMs * fps) / 1000;
  return interpolate(frame, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE });
}
