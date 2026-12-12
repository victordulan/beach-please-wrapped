// Partea pură din mosh-ul din clipuri (Task 7). Constantele se recalibrează pe clipurile echipei.
export const MOTION_MIN = 0.02;
export const MOTION_MAX = 0.25;
export const LOUD_MIN_DB = -40;
export const LOUD_MAX_DB = -6;
const SILENCE_DB = -120;

const norm = (v: number, lo: number, hi: number) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)));

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
}

/** Cadre grayscale (ex. 64×36). Diferența absolută medie între cadre consecutive / 255, percentila 90. */
export function motionFromFrames(frames: Uint8ClampedArray[]): number {
  if (frames.length < 2) return 0;
  const diffs: number[] = [];
  for (let k = 1; k < frames.length; k++) {
    const a = frames[k - 1];
    const b = frames[k];
    const n = Math.min(a.length, b.length);
    let sum = 0;
    for (let j = 0; j < n; j++) sum += Math.abs(a[j] - b[j]);
    diffs.push(n ? sum / n / 255 : 0);
  }
  return percentile(diffs, 0.9);
}

/** RMS în dBFS; liniștea dă un minim finit. */
export function loudnessFromSamples(samples: Float32Array): number {
  if (!samples.length) return SILENCE_DB;
  let sum = 0;
  for (let j = 0; j < samples.length; j++) sum += samples[j] * samples[j];
  const rms = Math.sqrt(sum / samples.length);
  return rms > 0 ? Math.max(SILENCE_DB, 20 * Math.log10(rms)) : SILENCE_DB;
}

export function videoMoshScore(motion: number, loudnessDb: number): number {
  return Math.round(100 * (0.7 * norm(motion, MOTION_MIN, MOTION_MAX) + 0.3 * norm(loudnessDb, LOUD_MIN_DB, LOUD_MAX_DB)));
}

/** Când audio-ul nu se poate decoda (iOS vechi): scor doar din mișcare. */
export function motionOnlyScore(motion: number): number {
  return Math.round(100 * norm(motion, MOTION_MIN, MOTION_MAX));
}
