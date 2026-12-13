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

const DAY = /^(luni|marți|miercuri|joi|vineri|sâmbătă|duminică)( noaptea)?$|^azi$/;
const hhmm = (t: string | null | undefined): string | null => (typeof t === "string" && HHMM.test(t) ? t : null);
const dayOk = (d: string | null | undefined): string | null => (typeof d === "string" && DAY.test(d) ? d : null);

type Moments = NonNullable<AnalyzeRequest["stats"]["moments"]>;

/**
 * stats.moments (cardul „Festivalul tău, povestit de AI”): artiștii doar din program, piesa doar din setlist-uri
 * (`songs`, titluri permise), zilele doar „vineri” / „vineri noaptea” / „azi”, orele doar HH:MM. Un set fără artist
 * cunoscut sau fără oră dispare; un câmp opțional stricat devine null.
 */
function sanitizeMoments(m: Moments, known: ReadonlySet<string>, songs: ReadonlySet<string>): Moments {
  const art = (a: string | null | undefined) => (typeof a === "string" && known.has(a) ? a : null);
  const set = <T extends { artist: string; day: string | null; firstPhoto: string }>(t: T | null): T | null =>
    t && art(t.artist) && hhmm(t.firstPhoto) ? { ...t, day: dayOk(t.day) } : null;
  const last = m.lastShot && hhmm(m.lastShot.at) ? { ...m.lastShot, day: dayOk(m.lastShot.day), artist: art(m.lastShot.artist) } : null;
  const ld = m.longestDay ? { ...m.longestDay, day: dayOk(m.longestDay.day), from: hhmm(m.longestDay.from), to: hhmm(m.longestDay.to) } : null;
  const song = m.mosh && typeof m.mosh.song === "string" && songs.has(m.mosh.song) ? m.mosh.song : null;
  const mosh = m.mosh
    ? { ...m.mosh, day: dayOk(m.mosh.day), at: hhmm(m.mosh.at), artist: art(m.mosh.artist), song, songEstimated: song ? m.mosh.songEstimated : false }
    : null;
  return {
    ...m,
    firstSet: set(m.firstSet),
    topSets: m.topSets.map((t) => set(t)).filter((t): t is Moments["topSets"][number] => t !== null),
    lastShot: last,
    longestDay: ld,
    mosh,
  };
}

/**
 * La Claude pleacă doar valori cunoscute (Art. 9.5, fără prompt injection): artiștii din `sets` și `topArtist`
 * trebuie să fie din program (`known`), `latestShot` doar HH:MM. Restul dispare (topArtist / latestShot → null).
 * `moments` (opțional): la fel, plus piesele doar din `songs` (titlurile din setlist-uri). Clientul normal trimite
 * exact numele din program, deci pentru el nu se schimbă nimic.
 */
export function sanitizeStats(
  stats: AnalyzeRequest["stats"],
  known: ReadonlySet<string>,
  songs: ReadonlySet<string> = new Set(),
): AnalyzeRequest["stats"] {
  const { moments, ...rest } = stats;
  return {
    ...rest,
    sets: [...new Set(stats.sets.filter((a) => known.has(a)))],
    topArtist: stats.topArtist !== null && known.has(stats.topArtist) ? stats.topArtist : null,
    latestShot: stats.latestShot !== null && HHMM.test(stats.latestShot) ? stats.latestShot : null,
    ...(moments ? { moments: sanitizeMoments(moments, known, songs) } : {}),
  };
}
