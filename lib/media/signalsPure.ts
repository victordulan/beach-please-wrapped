// Partea pură din semnalele pozelor (testată în Node). Partea de browser e în signals.ts.
import type { SignalSummary } from "@/lib/ai/personas";
import type { CapturedMedia, PhotoSignals, SetMatch } from "@/lib/types";

export const SELFIE_MIN_RATIO = 0.15;
export const GROUP_MIN_FACES = 3;
export const DARK_BRIGHTNESS = 0.08;

export function summarizeSignals(signals: PhotoSignals[]): SignalSummary {
  const known = signals.filter((s) => s.faces !== null);
  if (!signals.length || !known.length) return { selfieShare: 0, groupShare: 0, facesAvailable: false };
  const selfies = known.filter((s) => s.faces === 1 && (s.largestFaceRatio ?? 0) >= SELFIE_MIN_RATIO).length;
  const groups = known.filter((s) => (s.faces ?? 0) >= GROUP_MIN_FACES).length;
  return { selfieShare: selfies / signals.length, groupShare: groups / signals.length, facesAvailable: true };
}

export function pickCollage(media: CapturedMedia[], signals: PhotoSignals[], matches: SetMatch[], n = 6): string[] {
  const byId = new Map(signals.map((s) => [s.mediaId, s]));
  const photos = new Set(media.filter((m) => m.kind === "photo").map((m) => m.id));
  const topSets = [...matches].sort((a, b) => b.mediaIds.length - a.mediaIds.length || b.minutes - a.minutes);
  const picks: PhotoSignals[] = [];
  for (const set of topSets) {
    const best = set.mediaIds
      .filter((id) => photos.has(id))
      .map((id) => byId.get(id))
      .filter((s): s is PhotoSignals => !!s && s.brightness >= DARK_BRIGHTNESS)
      .sort((a, b) => b.sharpness - a.sharpness)[0];
    if (best) picks.push(best);
    if (picks.length >= n) break;
  }
  return picks.sort((a, b) => b.sharpness - a.sharpness).map((s) => s.mediaId);
}

// --- pixeli (folosite de signals.ts în browser, testate aici) ---

export type Rect = { x: number; y: number; w: number; h: number };

/** RGBA → luminanță 0–255 (Rec. 601). */
export function toGray(rgba: Uint8ClampedArray): Float32Array {
  const g = new Float32Array(rgba.length / 4);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j++) g[j] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  return g;
}

/** Media luminanței, 0–1. */
export function brightnessOf(gray: Float32Array): number {
  if (!gray.length) return 0;
  let s = 0;
  for (const v of gray) s += v;
  return s / gray.length / 255;
}

/** Varianța Laplacianului (4 vecini): mare = poză clară, mică = mișcată. */
export function laplacianVariance(gray: Float32Array, w: number, h: number): number {
  let n = 0;
  let sum = 0;
  let sq = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = gray[i - 1] + gray[i + 1] + gray[i - w] + gray[i + w] - 4 * gray[i];
      sum += l;
      sq += l * l;
      n++;
    }
  if (!n) return 0;
  const mean = sum / n;
  return Math.max(0, sq / n - mean * mean);
}

/** 4 bucăți 2×2 care se suprapun cu `overlap` (fracție din jumătate), ca fețele mici să iasă mai mari. */
export function tileRects(w: number, h: number, overlap = 0.2): Rect[] {
  const tw = Math.min(w, Math.round((w / 2) * (1 + overlap)));
  const th = Math.min(h, Math.round((h / 2) * (1 + overlap)));
  return [
    { x: 0, y: 0, w: tw, h: th },
    { x: w - tw, y: 0, w: tw, h: th },
    { x: 0, y: h - th, w: tw, h: th },
    { x: w - tw, y: h - th, w: tw, h: th },
  ];
}

const iou = (a: Rect, b: Rect) => {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inter = ix * iy;
  return inter / (a.w * a.h + b.w * b.h - inter || 1);
};

/** Aceeași față găsită în două bucăți se păstrează o singură dată. */
export function dedupeBoxes(boxes: Rect[], minIou = 0.3): Rect[] {
  const out: Rect[] = [];
  for (const b of [...boxes].sort((p, q) => q.w * q.h - p.w * p.h)) if (!out.some((o) => iou(o, b) >= minIou)) out.push(b);
  return out;
}

/** Dimensiunea care încape în `maxSide` pe latura lungă, fără mărire. */
export function fitWithin(w: number, h: number, maxSide: number): { w: number; h: number } {
  const s = Math.min(1, maxSide / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}
