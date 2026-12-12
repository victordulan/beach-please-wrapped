// Gărzile pentru /api/analyze (endpoint public care plătește apeluri la Claude). Funcții pure, testate.
import type { AnalyzeRequest } from "@/lib/ai/schema";

/** Body-ul doar cu statistici: ~5 KB în practică. */
export const MAX_TEXT_BODY = 25 * 1024;
/** Cu poze: 24 × ~100 KB base64 + statisticile. Sub limita de 4,5 MB a funcțiilor Vercel. */
export const MAX_IMAGES_BODY = 4 * 1024 * 1024;
export const MAX_IMAGES = 24;
/** Latura mare a pozelor pentru AI, micșorate pe telefon (lib/media/downscale.ts). /privacy citește tot de aici. */
export const AI_IMAGE_SIDE = 512;
/** O poză de 512 px la calitate 0,7 iese ~40–110 KB în base64; 200 KB e plafonul. */
export const MAX_IMAGE_B64 = 200_000;

/** IP-ul clientului: prima adresă din x-forwarded-for (pe Vercel o pune platforma), apoi x-real-ip. */
export function clientIp(h: Headers): string {
  const first = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim();
  return (first || "unknown").slice(0, 64);
}

export type BodyResult = { ok: true; text: string; bytes: number } | { ok: false; reason: "too_large" | "empty" };

/**
 * Citește body-ul cu plafon de octeți, înainte de orice parsare. Refuză direct din Content-Length
 * și, dacă acesta lipsește sau minte, se oprește din citit imediat ce trece de plafon.
 */
export async function readBodyCapped(req: Request, maxBytes: number): Promise<BodyResult> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, reason: "too_large" };
  if (!req.body) return { ok: false, reason: "empty" };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      void reader.cancel().catch(() => undefined);
      return { ok: false, reason: "too_large" };
    }
    chunks.push(value);
  }
  if (!bytes) return { ok: false, reason: "empty" };

  const all = new Uint8Array(bytes);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(all), bytes };
}

const DATA_PREFIX = "data:image/jpeg;base64,";
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Scoate prefixul `data:image/jpeg;base64,`, dacă există. */
export const stripJpegPrefix = (s: string) => (s.startsWith(DATA_PREFIX) ? s.slice(DATA_PREFIX.length) : s);

/** Base64 curat, care începe cu antetul JPEG (FF D8 FF → „/9j/”), sub MAX_IMAGE_B64 caractere. */
export function isJpegBase64(s: string): boolean {
  const b = stripJpegPrefix(s);
  return b.length >= 8 && b.length <= MAX_IMAGE_B64 && b.length % 4 === 0 && b.startsWith("/9j/") && B64.test(b);
}

export type ImagesProblem = "no_images" | "too_many_images" | "bad_image";

/** null dacă lotul e bun; altfel motivul. O singură poză greșită strică tot lotul. */
export function imagesProblem(images: string[]): ImagesProblem | null {
  if (!images.length) return "no_images";
  if (images.length > MAX_IMAGES) return "too_many_images";
  return images.every(isJpegBase64) ? null : "bad_image";
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * La Claude pleacă doar valori cunoscute (Art. 9.5, fără prompt injection): artiștii din `sets` și `topArtist`
 * trebuie să fie din program (`known`), `latestShot` doar HH:MM. Restul dispare (topArtist / latestShot → null).
 * Clientul normal trimite exact numele din program, deci pentru el nu se schimbă nimic.
 */
export function sanitizeStats(stats: AnalyzeRequest["stats"], known: ReadonlySet<string>): AnalyzeRequest["stats"] {
  return {
    ...stats,
    sets: [...new Set(stats.sets.filter((a) => known.has(a)))],
    topArtist: stats.topArtist !== null && known.has(stats.topArtist) ? stats.topArtist : null,
    latestShot: stats.latestShot !== null && HHMM.test(stats.latestShot) ? stats.latestShot : null,
  };
}
