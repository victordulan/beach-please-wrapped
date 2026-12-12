// Scorul de mosh: eșantioane de accelerometru → 0–100.
// Constantele sunt exportate pentru calibrare (plan, Task 1 Step 7).

import type { Vec3 } from "@/lib/types";

export const MOSH_RMS_FLOOR = 0.5; // m/s² → scor 0 (calibrat pe iPhone, 12 dec)
export const MOSH_RMS_CEIL = 22; // m/s² → scor 100: doar mosh foarte tare
export const GRAVITY = 9.81;
export const G = GRAVITY;
export const GRAVITY_ALPHA = 0.8; // filtrul vechi, pe eșantion (doar când nu avem dt)
// Low-pass pe timp pentru calea fără `acceleration`: tau 0,5 s (≈ 0,3 Hz) urmărește doar gravitația, nu săritura,
// la orice rată (review-mosh M2: cu alpha pe eșantion, la 200 Hz scorul ieșea de ~4 ori mai mic).
export const GRAVITY_TAU_S = 0.5;

type MotionLike = {
  acceleration: Partial<Vec3> | null;
  accelerationIncludingGravity: Partial<Vec3> | null;
};

const num = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const hasAxes = (v: Partial<Vec3> | null): v is Partial<Vec3> =>
  !!v && [v.x, v.y, v.z].some((a) => typeof a === "number" && Number.isFinite(a));

/**
 * Magnitudinea accelerației fără gravitație, în m/s².
 * @param dt secunde de la eșantionul trecut; cu el, filtrul gravitației nu mai depinde de rata senzorului
 * @param seed primul eșantion al sesiunii: gravitația pornește din el (telefon vertical → fără vârf fals la start)
 */
export function linearMagnitude(
  e: MotionLike,
  gravityEstimate: Vec3,
  dt?: number,
  seed = false,
): { magnitude: number; gravityEstimate: Vec3 } {
  if (hasAxes(e.acceleration)) {
    const { x, y, z } = e.acceleration;
    return { magnitude: Math.hypot(num(x), num(y), num(z)), gravityEstimate };
  }
  if (hasAxes(e.accelerationIncludingGravity)) {
    const raw = e.accelerationIncludingGravity;
    if (seed) return { magnitude: 0, gravityEstimate: { x: num(raw.x), y: num(raw.y), z: num(raw.z) } };
    const a =
      typeof dt === "number" && Number.isFinite(dt) && dt > 0
        ? GRAVITY_TAU_S / (GRAVITY_TAU_S + Math.min(dt, 1))
        : GRAVITY_ALPHA;
    const g: Vec3 = {
      x: a * gravityEstimate.x + (1 - a) * num(raw.x),
      y: a * gravityEstimate.y + (1 - a) * num(raw.y),
      z: a * gravityEstimate.z + (1 - a) * num(raw.z),
    };
    const magnitude = Math.hypot(num(raw.x) - g.x, num(raw.y) - g.y, num(raw.z) - g.z);
    return { magnitude, gravityEstimate: g };
  }
  return { magnitude: 0, gravityEstimate };
}

/** RMS-ul ferestrei → scor 0–100, liniar între podea și plafon. */
export function windowScore(magnitudes: number[]): number {
  if (magnitudes.length === 0) return 0;
  const rms = Math.sqrt(magnitudes.reduce((s, m) => s + m * m, 0) / magnitudes.length);
  const t = (rms - MOSH_RMS_FLOOR) / (MOSH_RMS_CEIL - MOSH_RMS_FLOOR);
  return Math.max(0, Math.min(100, Math.round(t * 100)));
}

/** Media mobilă exponențială. */
export function smooth(prev: number, next: number, alpha = 0.3): number {
  return prev + alpha * (next - prev);
}

/** Vârful ferestrei în g, cu o zecimală. */
export function peakG(magnitudes: number[]): number {
  if (magnitudes.length === 0) return 0;
  return Math.round((Math.max(...magnitudes) / GRAVITY) * 10) / 10;
}
