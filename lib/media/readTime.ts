// Ora (și locul) fiecărui fișier din galerie (plan, Task 3).
// Note din Task 0 (iPhone): la poze EXIF + lastModified sunt corecte; la clipuri creationTime =
// momentul selecției, iar lastModified = ora filmării. Orice oră la ±10 min de „acum” e ignorată.

import type { CapturedMedia, TimeSource } from "@/lib/types";

const DEFAULT_OFFSET = "+03:00";
const NOW_GUARD_MS = 10 * 60 * 1000;

/** „YYYY:MM:DD HH:MM:SS” (+ offset opțional) → Date. Fără offset = ora festivalului (+03:00). */
export function parseExifDate(v: unknown, offset?: unknown): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v !== "string") return null;
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(v.trim());
  if (!m || m[1] === "0000") return null;
  const off = typeof offset === "string" && /^[+-]\d{2}:\d{2}$/.test(offset.trim()) ? offset.trim() : DEFAULT_OFFSET;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}${off}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const nearNow = (d: Date, now: Date) => Math.abs(d.getTime() - now.getTime()) <= NOW_GUARD_MS;

/** Alege ora: metadate (dacă nu sunt „acum”) → lastModified (dacă nu e „acum”) → nimic. */
export function pickCapturedAt(o: {
  kind: "photo" | "video";
  meta: Date | null;
  lastModified: number;
  now: Date;
}): { capturedAt: Date | null; timeSource: TimeSource } {
  if (o.meta && !nearNow(o.meta, o.now)) return { capturedAt: o.meta, timeSource: o.kind === "photo" ? "exif" : "video-meta" };
  if (o.lastModified > 0) {
    const lm = new Date(o.lastModified);
    if (!nearNow(lm, o.now)) return { capturedAt: lm, timeSource: "file-modified" };
  }
  return { capturedAt: null, timeSource: "none" };
}

const isVideo = (f: File) => f.type.startsWith("video/") || /\.(mov|mp4|m4v|3gp|webm)$/i.test(f.name);

let seq = 0;
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `m${Date.now().toString(36)}-${seq++}`);

/** Citește ora unui fișier. Nu aruncă: la orice eroare întoarce timeSource „none” sau lastModified. */
export async function readCapturedAt(file: File): Promise<CapturedMedia> {
  const kind = isVideo(file) ? "video" : "photo";
  let meta: Date | null = null;
  let lat: number | undefined;
  let lon: number | undefined;
  try {
    if (kind === "video") {
      const { Input, BlobSource, ALL_FORMATS } = await import("mediabunny");
      const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      try {
        const tags = await input.getMetadataTags();
        const now = new Date();
        const candidates = [tags.date, tags.creationTime].filter((d): d is Date => d instanceof Date && !Number.isNaN(d.getTime()));
        meta = candidates.find((d) => !nearNow(d, now)) ?? null;
      } finally {
        input.dispose?.();
      }
    } else {
      const exifr = (await import("exifr")).default;
      const t = await exifr.parse(file, {
        pick: ["DateTimeOriginal", "OffsetTimeOriginal", "CreateDate", "OffsetTime"],
        reviveValues: false,
      });
      meta = parseExifDate(t?.DateTimeOriginal, t?.OffsetTimeOriginal) ?? parseExifDate(t?.CreateDate, t?.OffsetTime);
      const g = await exifr.gps(file).catch(() => undefined); // ca în /probe (merge pe iPhone)
      if (g && Number.isFinite(g.latitude) && Number.isFinite(g.longitude)) {
        lat = g.latitude;
        lon = g.longitude;
      }
    }
  } catch {
    // fișier fără metadate sau format necunoscut: trecem la lastModified
  }
  const picked = pickCapturedAt({ kind, meta, lastModified: file.lastModified, now: new Date() });
  return { id: newId(), file, kind, ...picked, ...(lat !== undefined ? { lat, lon } : {}) };
}

/** Citește pe rând (nu în paralel: memoria pe iPhone), cu progres. */
export async function readAllCaptured(
  files: File[],
  onProgress?: (done: number, total: number) => void,
): Promise<CapturedMedia[]> {
  const out: CapturedMedia[] = [];
  for (let i = 0; i < files.length; i++) {
    out.push(await readCapturedAt(files[i]));
    onProgress?.(i + 1, files.length);
  }
  return out;
}
