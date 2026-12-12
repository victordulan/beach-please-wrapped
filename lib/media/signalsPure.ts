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
