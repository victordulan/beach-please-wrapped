// Mosh din clipurile vechi (Task 7), în browser. Partea pură e în videoMoshPure.ts.
// Cadre 64×36 grayscale la ~3 fps din primele 60 s (mediabunny/WebCodecs; fallback <video> + seek),
// audio decodat cu mediabunny; dacă audio-ul nu merge, scorul e doar din mișcare.
import { loudnessFromSamples, motionFromFrames, motionOnlyScore, videoMoshScore } from "@/lib/media/videoMoshPure";
import type { CapturedMedia, MoshPeak, SongGuess } from "@/lib/types";

const W = 64;
const H = 36;
const STEP_S = 0.3;
const MAX_S = 60;
const CLIP_TIMEOUT_MS = 15000;

export type VideoMoshDetail = { score: number; motion: number; loudnessDb: number | null; frames: number; via: "mediabunny" | "video" };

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

async function viaMediabunny(file: File): Promise<{ frames: Uint8ClampedArray[]; loudnessDb: number | null }> {
  const { Input, BlobSource, ALL_FORMATS, CanvasSink, AudioBufferSink } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video || !(await video.canDecode())) throw new Error("no_video_decode");
    const dur = await input.computeDuration();
    const sink = new CanvasSink(video, { width: W, height: H, fit: "fill" });
    const frames: Uint8ClampedArray[] = [];
    for await (const wc of sink.canvasesAtTimestamps(timestamps(dur))) if (wc) frames.push(grayOf(wc.canvas));

    let loudnessDb: number | null = null;
    try {
      const audio = await input.getPrimaryAudioTrack();
      if (audio && (await audio.canDecode())) {
        const parts: Float32Array[] = [];
        let n = 0;
        for await (const b of new AudioBufferSink(audio).buffers(0, MAX_S)) {
          const ch = b.buffer.getChannelData(0);
          parts.push(ch.slice());
          n += ch.length;
        }
        const all = new Float32Array(n);
        let o = 0;
        for (const p of parts) {
          all.set(p, o);
          o += p.length;
        }
        loudnessDb = n ? loudnessFromSamples(all) : null;
      }
    } catch {
      loudnessDb = null; // iOS vechi: fără audio, scorul rămâne din mișcare
    }
    return { frames, loudnessDb };
  } finally {
    input.dispose();
  }
}

async function viaVideoElement(file: File): Promise<Uint8ClampedArray[]> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise<void>((ok, bad) => {
      v.onloadeddata = () => ok();
      v.onerror = () => bad(new Error("video_load"));
    });
    const frames: Uint8ClampedArray[] = [];
    for (const t of timestamps(v.duration || 0)) {
      await new Promise<void>((ok) => {
        v.onseeked = () => ok();
        v.currentTime = t;
      });
      frames.push(grayOf(v));
    }
    return frames;
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, bad) => setTimeout(() => bad(new Error("timeout")), ms))]);

export async function analyzeVideoDetail(file: File): Promise<VideoMoshDetail | null> {
  try {
    const r = await withTimeout(viaMediabunny(file), CLIP_TIMEOUT_MS);
    if (r.frames.length >= 2) {
      const motion = motionFromFrames(r.frames);
      const score = r.loudnessDb === null ? motionOnlyScore(motion) : videoMoshScore(motion, r.loudnessDb);
      return { score, motion, loudnessDb: r.loudnessDb, frames: r.frames.length, via: "mediabunny" };
    }
  } catch {
    // cădem pe <video>
  }
  try {
    const frames = await withTimeout(viaVideoElement(file), CLIP_TIMEOUT_MS);
    if (frames.length < 2) return null;
    const motion = motionFromFrames(frames);
    return { score: motionOnlyScore(motion), motion, loudnessDb: null, frames: frames.length, via: "video" };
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
