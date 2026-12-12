import type { Vec3 } from "@/lib/types";

// Calibrare (Task 1 Step 7): RMS-ul accelerației fără gravitație, în m/s².
export const MOSH_RMS_FLOOR = 0.5; // → scor 0 (calibrat pe iPhone, 12 dec)
export const MOSH_RMS_CEIL = 22; // → scor 100: doar mosh foarte tare
export const GRAVITY_ALPHA = 0.8; // filtrul low-pass pentru gravitație
export const G = 9.81;

type MotionLike = { acceleration: Vec3 | null; accelerationIncludingGravity: Vec3 | null };

const norm3 = (v: Vec3) => Math.hypot(v.x, v.y, v.z);

export function linearMagnitude(
  e: MotionLike,
  gravityEstimate: Vec3,
): { magnitude: number; gravityEstimate: Vec3 } {
  if (e.acceleration) return { magnitude: norm3(e.acceleration), gravityEstimate };
  const raw = e.accelerationIncludingGravity;
  if (!raw) return { magnitude: 0, gravityEstimate };
  const a = GRAVITY_ALPHA;
  const g = {
    x: a * gravityEstimate.x + (1 - a) * raw.x,
    y: a * gravityEstimate.y + (1 - a) * raw.y,
    z: a * gravityEstimate.z + (1 - a) * raw.z,
  };
  return { magnitude: norm3({ x: raw.x - g.x, y: raw.y - g.y, z: raw.z - g.z }), gravityEstimate: g };
}

export function windowScore(magnitudes: number[]): number {
  if (!magnitudes.length) return 0;
  const rms = Math.sqrt(magnitudes.reduce((s, m) => s + m * m, 0) / magnitudes.length);
  const t = (rms - MOSH_RMS_FLOOR) / (MOSH_RMS_CEIL - MOSH_RMS_FLOOR);
  return Math.round(Math.min(1, Math.max(0, t)) * 100);
}

export function smooth(prev: number, next: number, alpha = 0.3): number {
  return prev + alpha * (next - prev);
}

export function peakG(magnitudes: number[]): number {
  if (!magnitudes.length) return 0;
  return Math.round((Math.max(...magnitudes) / G) * 10) / 10;
}
