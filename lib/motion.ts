// Mișcarea poveștii v2 „Spotlight Keynote” (docs/design-v2/spec.md §3): arcurile Apple convertite în Remotion,
// grila de 15 cadre (120 BPM la 30 fps), ieșirea standard și fade-ul de reduced motion.
// Pur (fără React): îl folosesc kit-ul (components/story/remotion/kit.tsx), scenele și testele.
import { Easing, interpolate, spring } from "remotion";

/** Numele arcurilor din spec §3. */
export type SpringPreset = "snappy" | "smooth" | "hero" | "flip" | "celebrate" | "slow";

/** Arcurile Remotion (masă 1), din Apple durată/bounce. Depășiri simulate: snappy .3%, hero 1,1%, flip 1,5%, celebrate 5,4%. */
export const SPRINGS = {
  snappy: { mass: 1, stiffness: 322, damping: 31.6 }, // .35 / .12: puncte, chip-uri, apăsări, zborul insignei
  smooth: { mass: 1, stiffness: 158, damping: 25.1 }, // .5 / 0: implicit (urcări, Magic Move, bare, coloane)
  hero: { mass: 1, stiffness: 110, damping: 17.2 }, // .6 / .18: UN singur element pe card (singura depășire)
  flip: { mass: 1, stiffness: 81, damping: 14.4 }, // .7 / .2: doar rotateY pe insigna persona
  celebrate: { mass: 1, stiffness: 81, damping: 12.2 }, // .7 / .32: o dată pe poveste, la insigna persona
  slow: { mass: 1, stiffness: 49, damping: 14 }, // .9 / 0: linii desenate, pull-back
} as const satisfies Record<SpringPreset, { mass: number; stiffness: number; damping: number }>;

/** Un beat = 15 cadre (120 BPM la 30 fps): grila pe care se aliniază beat-urile unui card. */
export const BEAT = 15;

// Easing.out(Easing.exp) se oprește la 1 − 2⁻¹⁰ (692 ar ateriza pe 691): îl normalizăm, ca să ajungă exact la 1.
const EXPO_END = 1 - 2 ** -10;
const tick = (t: number) => (t >= 1 ? 1 : (1 - 2 ** (-10 * t)) / EXPO_END);

/** Easing-urile din spec §3: exit (ieșiri), time (tot ce înseamnă timp: playhead, soare, cue), tick (numărători, ease-out expo). */
export const EASE = {
  exit: Easing.in(Easing.cubic),
  time: Easing.inOut(Easing.cubic),
  tick,
} as const;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Arcul `preset` 0 → 1 pornit la cadrul `delay`, cu timp fizic (nu întins pe o durată). `clampOvershoot` pentru opacitate și umpleri. */
export function springAt(frame: number, fps: number, preset: SpringPreset = "smooth", delay = 0, clampOvershoot = false): number {
  return spring({ frame: frame - delay, fps, config: { ...SPRINGS[preset], overshootClamping: clampOvershoot } });
}

/** Ieșirea standard (spec §3): Easing.in(cubic) în 6 cadre de la `start`, urcă 24 px și dispare. */
export function exitAt(frame: number, start: number): { y: number; opacity: number } {
  const p = interpolate(frame, [start, start + 6], [0, 1], { ...clamp, easing: EASE.exit });
  return { y: -24 * p || 0, opacity: 1 - p };
}

/** Reduced motion: fiecare beat devine o apariție de 200 ms (opacitate 0 → 1) la cadrul lui. */
export function fadeAt(frame: number, fps: number, at: number): number {
  return interpolate(frame, [at, at + 0.2 * fps], [0, 1], clamp);
}

/** Valoarea unei numărători (TICK = ease-out expo) de la `from` la `to`, între cadrele `at` și `at + duration`. Nerotunjită. */
export function countAt(frame: number, from: number, to: number, at: number, duration = 30): number {
  return interpolate(frame, [at, at + Math.max(1, duration)], [from, to], { ...clamp, easing: EASE.tick });
}
