// Mosh din clipurile vechi (Task 7), în browser. Partea pură e în videoMoshPure.ts.
// Cadre 64×36 grayscale la ~3 fps din primele 60 s (mediabunny/WebCodecs; fallback <video> + seek),
// audio decodat cu mediabunny; dacă audio-ul nu merge, scorul e doar din mișcare.
import { loudnessFromSamples, motionFromFrames, motionOnlyScore, videoMoshScore } from "@/lib/media/videoMoshPure";
import type { CapturedMedia, MoshPeak, SongGuess } from "@/lib/types";

const W = 64;
const H = 36;
const STEP_S = 0.3;
const MAX_S = 60;
const FRAMES_BUDGET_MS = 6000; // după atât ne oprim și calculăm din cadrele citite deja
const AUDIO_BUDGET_MS = 3000;
const CLIP_TIMEOUT_MS = 12000; // plasă de siguranță pe tot clipul

export type VideoMoshDetail = {
  score: number;
  motion: number;
  loudnessDb: number | null;
  frames: number;
  via: "mediabunny" | "video";
  durationS: number | null;
  partial: boolean;
};

function grayOf(src: CanvasImageSource): Uint8ClampedArray {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const g = new Uint8ClampedArray(W * H);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
  c.width = c.height = 0;
  return g;
}

const timestamps = (dur: number) => {
  const end = Math.min(MAX_S, Math.max(0, dur - 0.05));
  const t: number[] = [];
  for (let x = 0; x <= end; x += STEP_S) t.push(Math.round(x * 1000) / 1000);
  return t;
};

type Raw = { frames: Uint8ClampedArray[]; loudnessDb: number | null; durationS: number | null; partial: boolean };

async function viaMediabunny(file: File): Promise<Raw> {
  const { Input, BlobSource, ALL_FORMATS, CanvasSink, AudioBufferSink } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video || !(await video.canDecode())) throw new Error("no_video_decode");
    const durationS = await input.computeDuration().catch(() => null);

    // Citire în ordine (decodare secvențială, rapidă) și păstrăm un cadru la ~0,3 s.
    // Fără salturi: pe iPhone, salturile în clipuri lungi HEVC depășeau 15 s.
    const sink = new CanvasSink(video, { width: W, height: H, fit: "fill" });
    const frames: Uint8ClampedArray[] = [];
    const t0 = performance.now();
    let next = 0;
    let partial = false;
    for await (const wc of sink.canvases(0, MAX_S)) {
      if (wc.timestamp + 1e-3 >= next) {
        frames.push(grayOf(wc.canvas));
        next = wc.timestamp + STEP_S;
      }
      if (performance.now() - t0 > FRAMES_BUDGET_MS) {
        partial = true;
        break;
      }
    }

    let loudnessDb: number | null = null;
    try {
      const audio = await input.getPrimaryAudioTrack();
      if (audio && (await audio.canDecode())) {
        // RMS cumulat, fără să ținem tot semnalul în memorie
        let sum = 0;
        let n = 0;
        const a0 = performance.now();
        for await (const b of new AudioBufferSink(audio).buffers(0, MAX_S)) {
          const ch = b.buffer.getChannelData(0);
          for (let j = 0; j < ch.length; j++) sum += ch[j] * ch[j];
          n += ch.length;
          if (performance.now() - a0 > AUDIO_BUDGET_MS) break;
        }
        loudnessDb = n ? loudnessFromSamples(new Float32Array([Math.sqrt(sum / n)])) : null;
      }
    } catch {
      loudnessDb = null; // iOS vechi: fără audio, scorul rămâne din mișcare
    }
    return { frames, loudnessDb, durationS, partial };
  } finally {
    input.dispose();
  }
}

const once = (el: HTMLVideoElement, ev: string, ms: number) =>
  new Promise<boolean>((ok) => {
    const t = setTimeout(() => ok(false), ms);
    el.addEventListener(
      ev,
      () => {
        clearTimeout(t);
        ok(true);
      },
      { once: true },
    );
  });

async function viaVideoElement(file: File): Promise<Raw> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "metadata";
  v.src = url;
  try {
    // iPhone nu trimite mereu `loadeddata` fără gest; `loadedmetadata` vine.
    if (!(await once(v, "loadedmetadata", 4000))) throw new Error("video_load");
    const durationS = Number.isFinite(v.duration) ? v.duration : null;
    const frames: Uint8ClampedArray[] = [];
    const t0 = performance.now();
    let partial = false;
    for (const t of timestamps(durationS ?? 0)) {
      v.currentTime = t;
      if (!(await once(v, "seeked", 1500))) continue;
      frames.push(grayOf(v));
      if (performance.now() - t0 > FRAMES_BUDGET_MS) {
        partial = true;
        break;
      }
    }
    return { frames, loudnessDb: null, durationS, partial };
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, bad) => setTimeout(() => bad(new Error("timeout")), ms))]);

const detail = (r: Raw, via: VideoMoshDetail["via"]): VideoMoshDetail | null => {
  if (r.frames.length < 2) return null;
  const motion = motionFromFrames(r.frames);
  const score = r.loudnessDb === null ? motionOnlyScore(motion) : videoMoshScore(motion, r.loudnessDb);
  return { score, motion, loudnessDb: r.loudnessDb, frames: r.frames.length, via, durationS: r.durationS, partial: r.partial };
};

export async function analyzeVideoDetail(file: File): Promise<VideoMoshDetail | null> {
  try {
    const d = detail(await withTimeout(viaMediabunny(file), CLIP_TIMEOUT_MS), "mediabunny");
    if (d) return d;
  } catch {
    // cădem pe <video>
  }
  try {
    return detail(await withTimeout(viaVideoElement(file), CLIP_TIMEOUT_MS), "video");
  } catch {
    return null;
  }
}

/** `songFor` vine din `songAt` (Task 6, laptopul 2) când e gata. */
export async function analyzeVideoMosh(
  media: CapturedMedia,
  songFor?: (at: Date) => SongGuess | null,
): Promise<MoshPeak | null> {
  if (media.kind !== "video") return null;
  const d = await analyzeVideoDetail(media.file);
  if (!d) return null;
  const at = media.capturedAt ?? new Date(media.file.lastModified);
  return { score: d.score, peakG: 0, at, song: songFor?.(at) ?? null, source: "video", mediaId: media.id };
}
