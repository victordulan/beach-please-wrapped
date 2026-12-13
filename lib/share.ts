// Story → PNG 1080×1920 desenat direct pe Canvas 2D (nu screenshot din DOM: html-to-image are bug-uri pe Safari).
import { memoRetry, withTimeout } from "@/lib/async";
import { ESTIMATE_NOTE, type NoteSource, sourceNote } from "@/lib/estimateNote";
import { slideTheme } from "@/lib/slideTheme";
import type { SlideData, WrappedSummary } from "@/lib/types";

/** Badge-ul pus de L1 pe slide-ul persona când textul e de la AI (lib/slides.ts). */
const AI_BADGE = "text generat cu AI";

export const STORY_W = 1080;
export const STORY_H = 1920;
const PAD = 96;
const FONT = `system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif`;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxW || !line) line = test;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function loadImage(blob: Blob): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}

function coverDraw(ctx: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number, r: number) {
  const s = Math.max(w / img.width, h / img.height);
  const sw = w / s;
  const sh = h / s;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}

export type StoryExtras = {
  link?: string;
  qr?: ImageBitmap | null;
  /** Nota de estimare (seturile vin din ora pozelor): pe slide-ul seturilor și pe rezumat. Lipsă = fără notă. */
  estimate?: string;
};

/** Ca pe ecran (components/story/remotion/scenes/shared.tsx): același text, din lib/estimateNote. */
export { ESTIMATE_NOTE };

/**
 * Nota de pe PNG-uri: doar când Wrapped-ul are poze de la festival (are intro). Fără intro, seturile vin din lineup
 * sau din bilet și nu e nicio „oră a pozelor” de citat.
 */
export const estimateNoteOf = (slides: SlideData[], source?: NoteSource): string | undefined =>
  sourceNote(source) ?? (slides.some((s) => s.key === "intro") ? ESTIMATE_NOTE : undefined);

/** Slide-urile care spun la ce concerte ai fost (pe ecran: eticheta „Estimat după ora pozelor.”). */
const ESTIMATE_KEYS = new Set(["sets"]);
const QR_SIZE = 200;

export async function drawSlide(
  ctx: CanvasRenderingContext2D,
  slide: SlideData,
  footer = "",
  extras: StoryExtras = {},
): Promise<void> {
  const t = slideTheme(slide.key);
  const g = ctx.createLinearGradient(0, 0, STORY_W * 0.6, STORY_H);
  g.addColorStop(0, t.from);
  g.addColorStop(1, t.to);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STORY_W, STORY_H);
  ctx.fillStyle = t.ink;
  ctx.textBaseline = "top";
  const maxW = STORY_W - PAD * 2;

  // măsurăm întâi, ca să centrăm vertical
  ctx.font = `600 44px ${FONT}`;
  const titleH = 60;
  const bigSize = slide.big.length > 14 ? 120 : 170;
  ctx.font = `900 ${bigSize}px ${FONT}`;
  const bigLines = slide.big ? wrap(ctx, slide.big, maxW) : [];
  const bigLH = Math.round(bigSize * 0.98);
  ctx.font = `700 62px ${FONT}`;
  const subLines = slide.sub ? wrap(ctx, slide.sub, maxW) : [];
  const subLH = 78;
  // pe rând, nu cu Promise.all: memoria pe iPhone (review #1)
  const photos: ImageBitmap[] = [];
  for (const b of (slide.photos ?? []).slice(0, 6)) {
    const img = await loadImage(b);
    if (img) photos.push(img);
  }
  const cell = (maxW - 24) / 2;
  const photosH = photos.length ? Math.ceil(photos.length / 2) * (cell + 24) : 0;
  const gap = 48;
  const note = extras.estimate && ESTIMATE_KEYS.has(slide.key) ? extras.estimate : "";
  const blocks = [titleH, bigLines.length * bigLH, photosH, subLines.length * subLH, slide.badge ? 80 : 0, note ? 44 : 0].filter((h) => h > 0);
  const total = blocks.reduce((a, b) => a + b, 0) + gap * (blocks.length - 1);
  let y = Math.max(PAD + 40, (STORY_H - total) / 2);

  ctx.globalAlpha = 0.8;
  ctx.font = `600 44px ${FONT}`;
  ctx.fillText(slide.title.toUpperCase(), PAD, y);
  ctx.globalAlpha = 1;
  y += titleH + gap;

  if (bigLines.length) {
    ctx.font = `900 ${bigSize}px ${FONT}`;
    for (const l of bigLines) {
      ctx.fillText(l, PAD, y);
      y += bigLH;
    }
    y += gap;
  }

  if (photos.length) {
    photos.forEach((img, k) => {
      const x = PAD + (k % 2) * (cell + 24);
      const yy = y + Math.floor(k / 2) * (cell + 24);
      coverDraw(ctx, img, x, yy, cell, cell, 28);
      img.close();
    });
    y += photosH + gap;
  }

  if (subLines.length) {
    ctx.font = `700 62px ${FONT}`;
    for (const l of subLines) {
      ctx.fillText(l, PAD, y);
      y += subLH;
    }
    y += gap;
  }

  // marcajul AI (Art. 9.2): mic și discret (24 px, 50%), nu o pastilă; rămâne mereu pe PNG când textul e de la AI
  const aiMark = !!slide.aiNote || slide.badge === AI_BADGE;
  if (slide.badge && slide.badge !== AI_BADGE) {
    ctx.font = `700 40px ${FONT}`;
    const w = ctx.measureText(slide.badge).width + 56;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.roundRect(PAD, y, w, 72, 36);
    ctx.fill();
    ctx.fillStyle = t.ink;
    ctx.fillText(slide.badge, PAD + 28, y + 16);
    y += 72 + 24;
  }

  if (aiMark) {
    ctx.globalAlpha = 0.5;
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText("✦ text generat cu AI", PAD, y);
    ctx.globalAlpha = 1;
    y += 48;
  }

  // juriul: concertul e o estimare (la multe ore cântau mai multe scene), ca eticheta de pe ecran
  if (note) {
    ctx.globalAlpha = 0.7;
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(note, PAD, y, maxW);
    ctx.globalAlpha = 1;
  }

  drawFooter(ctx, t.ink, footer, extras);
}

/** Jos: de unde își face și privitorul Wrapped-ul (link + QR mic în colț). */
function drawFooter(ctx: CanvasRenderingContext2D, ink: string, footer: string, extras: StoryExtras) {
  ctx.textBaseline = "top";
  const qr = extras.qr ?? null;
  const textMaxW = STORY_W - PAD * 2 - (qr ? QR_SIZE + 32 : 0);
  const bottom = STORY_H - PAD;
  if (qr) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(STORY_W - PAD - QR_SIZE - 12, bottom - QR_SIZE - 12, QR_SIZE + 24, QR_SIZE + 24, 20);
    ctx.fill();
    ctx.drawImage(qr, STORY_W - PAD - QR_SIZE, bottom - QR_SIZE, QR_SIZE, QR_SIZE);
  }
  ctx.fillStyle = ink;
  if (extras.link) {
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(`Fă-ți și tu Wrapped-ul:`, PAD, bottom - 92, textMaxW);
    ctx.fillText(extras.link, PAD, bottom - 44, textMaxW);
  }
  if (footer) {
    ctx.globalAlpha = 0.75;
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(footer, PAD, bottom - (extras.link ? 150 : 40), textMaxW);
    ctx.globalAlpha = 1;
  }
}

/** Fontul de titluri al paginii (Archivo, din next/font), condensat dacă browserul știe; altfel fontul sistemului. */
function displayFamily(ctx: CanvasRenderingContext2D): string {
  const fam = typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim();
  if ("fontStretch" in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = "extra-condensed";
  return fam ? `${fam}, ${FONT}` : FONT;
}

/** Textul tăiat cu „…” ca să încapă pe un rând. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/**
 * Cardul-rezumat de la final (ca la Spotify): tipul tău, top seturi și cifrele cheie, pe un singur PNG 1080×1920.
 * Culorile vin din tema slide-ului „outro” (lib/slideTheme.ts), ca să arate ca restul story-ului.
 */
export function drawSummary(ctx: CanvasRenderingContext2D, sum: WrappedSummary, footer = "", extras: StoryExtras = {}): void {
  const t = slideTheme("outro");
  const g = ctx.createLinearGradient(0, 0, 0, STORY_H);
  for (const [at, c] of t.stops) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STORY_W, STORY_H);
  ctx.textBaseline = "top";
  const maxW = STORY_W - PAD * 2;
  const disp = displayFamily(ctx);
  let y = PAD + 24;

  const label = (text: string, color = "rgba(255,255,255,0.6)") => {
    ctx.fillStyle = color;
    ctx.font = `800 32px ${FONT}`;
    ctx.fillText(text.toUpperCase(), PAD, y, maxW);
    y += 56;
  };

  label(`Wrapped · ${sum.festival}`, t.accent);
  y += 24;
  label("Tipul tău");
  ctx.fillStyle = t.ink;
  ctx.font = `900 120px ${disp}`;
  for (const l of wrap(ctx, sum.persona.toUpperCase(), maxW).slice(0, 2)) {
    ctx.fillText(l, PAD, y);
    y += 112;
  }
  y += 64;

  if (sum.topSets.length) {
    label("Top seturi");
    for (const [k, artist] of sum.topSets.entries()) {
      ctx.font = `900 76px ${disp}`;
      ctx.fillStyle = t.accent;
      ctx.fillText(String(k + 1), PAD, y);
      ctx.fillStyle = t.ink;
      ctx.fillText(fit(ctx, artist.toUpperCase(), maxW - 80), PAD + 80, y);
      y += 92;
    }
    y += 48;
  }

  // cifrele, pe două coloane; vârful fictiv al demo-ului poartă „Simulat”, ca pe cardul de pe ecran (lib/slides)
  const colW = maxW / 2;
  const moshSimulated = (sum as WrappedSummary & { moshSimulated?: boolean }).moshSimulated === true;
  sum.stats.forEach((st, k) => {
    const x = PAD + (k % 2) * colW;
    const yy = y + Math.floor(k / 2) * 190;
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = `800 30px ${FONT}`;
    // minutele sunt estimate din ora pozelor (pe ecran: „Estimat după ora pozelor.”), iar mosh-ul demo e fictiv
    const label =
      st.label === "Mosh" && moshSimulated ? `${st.label} · simulat` : st.label === "La concerte" ? `${st.label} · estimat` : st.label;
    ctx.fillText(label.toUpperCase(), x, yy, colW - 24);
    ctx.fillStyle = k === 0 ? t.accent : t.ink;
    // cifra se micșorează până încape (ex. „11h 20m”), nu se taie
    let size = 112;
    do {
      ctx.font = `900 ${size}px ${disp}`;
      size -= 8;
    } while (size >= 64 && ctx.measureText(st.value).width > colW - 24);
    ctx.fillText(st.value, x, yy + 44, colW - 24);
  });

  // nota de estimare (ca pe cardul de pe ecran), sub ultimul rând de cifre
  // (număr impar de cifre: în celula liberă din dreapta, ca să nu ajungă peste footer cu 5 cifre și top 5)
  if (extras.estimate) {
    const n = sum.stats.length;
    const lastY = y + Math.max(0, Math.ceil(n / 2) - 1) * 190;
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = t.ink;
    ctx.font = `700 32px ${FONT}`;
    if (n % 2 === 1) {
      wrap(ctx, extras.estimate, colW - 24)
        .slice(0, 3)
        .forEach((l, i) => ctx.fillText(l, PAD + colW, lastY + 52 + i * 40, colW - 24));
    } else {
      ctx.fillText(extras.estimate, PAD, n ? lastY + 164 : y, maxW);
    }
    ctx.globalAlpha = 1;
  }

  drawFooter(ctx, t.ink, footer, extras);
}

// fz1: plafoanele PNG-urilor de share. Pe Wi-Fi-ul blocat din sală, importul chunk-ului `qrcode` sau un font puteau
// să nu se mai termine, iar „Distribuie” / „Salvează” rămâneau pe „Pregătesc…” (pe /wrapped și pe /mosh).
/** Tot pasul QR (chunk + toDataURL + bitmap); după termen, PNG-urile ies cu linkul scris, fără QR. */
export const QR_TIMEOUT_MS = 7000;
/** Fonturile paginii (Archivo din next/font); după termen desenăm cu ce s-a încărcat. */
export const FONTS_TIMEOUT_MS = 3000;
/**
 * Un PNG de la canvas.toBlob; dacă nu răspunde, encoderul e blocat: ne oprim cu fișierele de până atunci.
 * Trebuie să fie peste ~15 s: Chrome pe Android encodează PNG-ul în idle, pe firul principal, și îl forțează abia
 * după 4 s + 9 s (canvas_async_blob_creator.cc); 10 s tăia un toBlob lent, dar viu (telefon slab, story animat).
 */
export const BLOB_TIMEOUT_MS = 20_000;

/** Ce folosim din biblioteca `qrcode`. */
export type QrLib = { toDataURL: (text: string, o: { width: number; margin: number }) => Promise<string> };
/** Încărcătorul bibliotecii `qrcode` (injectabil în teste). */
export type QrLoader = () => Promise<QrLib>;

/** Chunk-ul `qrcode` (~11 KB gz), cerut o singură dată: încălzirea din idle și desenul împart același import. */
export const loadQrLib: QrLoader = memoRetry(() => import("qrcode").then((m) => m.default));

/**
 * fz1: pornește din timp descărcarea chunk-ului `qrcode` (o singură dată), ca la „Distribuie” QR-ul să fie gata.
 * Nu respinge niciodată: o preîncărcare ratată nu strică nimic (desenul reîncearcă, cu plafon).
 */
export function warmShareAssets(load: QrLoader = loadQrLib): Promise<void> {
  try {
    return load().then(
      () => undefined,
      () => undefined,
    );
  } catch {
    return Promise.resolve();
  }
}

/** QR-ul din colț, sau null (eroare ori peste QR_TIMEOUT_MS). Un QR venit după termen se închide, nu rămâne în memorie. */
export function qrBitmap(url: string, load: QrLoader = loadQrLib, ms = QR_TIMEOUT_MS): Promise<ImageBitmap | null> {
  const make = async (): Promise<ImageBitmap | null> => {
    const QR = await load();
    const data = await QR.toDataURL(url, { width: QR_SIZE * 2, margin: 0 });
    return await createImageBitmap(await (await fetch(data)).blob());
  };
  return withTimeout(make(), ms, null, (late) => late?.close()).catch(() => null);
}

const STUCK = "stuck" as const;
/** PNG-ul de pe canvas; STUCK dacă toBlob nu răspunde în BLOB_TIMEOUT_MS. */
const pngOf = (canvas: HTMLCanvasElement) =>
  withTimeout<Blob | null | typeof STUCK>(new Promise((r) => canvas.toBlob(r, "image/png")), BLOB_TIMEOUT_MS, STUCK);

/** source: sursa poveștii (bilet / GPS / simulare GPS), ca nota de pe PNG să fie cea de pe ecran. */
export type StoryBuildDeps = { loadQr?: QrLoader; source?: NoteSource };

export async function buildStoryFiles(slides: SlideData[], footer = "", deps: StoryBuildDeps = {}): Promise<File[]> {
  // QR-ul pornește odată cu așteptarea fonturilor: în cel mai rău caz ~7 s (nu 3 + 7), apoi PNG-uri fără QR
  const qrP = qrBitmap(`${location.origin}/wrapped`, deps.loadQr);
  try {
    if (typeof document !== "undefined" && document.fonts)
      await withTimeout<unknown>(document.fonts.ready, FONTS_TIMEOUT_MS, null).catch(() => null);
    const canvas = document.createElement("canvas");
    canvas.width = STORY_W;
    canvas.height = STORY_H;
    const ctx = canvas.getContext("2d")!;
    const link = `${location.host}/wrapped`;
    const qr = await qrP;
    const estimate = estimateNoteOf(slides, deps.source);
    const files: File[] = [];
    for (const s of slides) {
      ctx.clearRect(0, 0, STORY_W, STORY_H);
      await drawSlide(ctx, s, footer, { link, qr, estimate });
      const blob = await pngOf(canvas);
      if (blob === STUCK) return files; // restul n-ar face decât să aștepte la rând câte BLOB_TIMEOUT_MS
      if (blob) files.push(new File([blob], `wrapped-${s.key}.png`, { type: "image/png" }));
    }
    // ultimul fișier din „Distribuie tot”: cardul-rezumat (doar când story-ul are outro cu rezumat)
    const sum = slides.find((s) => s.summary)?.summary;
    if (sum) {
      ctx.clearRect(0, 0, STORY_W, STORY_H);
      drawSummary(ctx, sum, footer, { link, qr, estimate });
      const blob = await pngOf(canvas);
      if (blob && blob !== STUCK) files.push(new File([blob], "wrapped-rezumat.png", { type: "image/png" }));
    }
    return files;
  } finally {
    // și la o ieșire mai devreme (STUCK, eroare de canvas): QR-ul se închide când e gata, nu rămâne în memorie
    void qrP.then((qr) => qr?.close());
  }
}

export const canShareFiles = (files: File[]) => {
  if (typeof navigator === "undefined" || !navigator.share) return false;
  try {
    return !navigator.canShare || navigator.canShare({ files });
  } catch {
    return false; // unele browsere aruncă la tipuri de fișier necunoscute
  }
};

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/**
 * Browserele din aplicații (Instagram, Facebook, TikTok, Snapchat) și WebView-urile Android („; wv)”):
 * acolo <a download> cu blob: nu ajunge în galerie, iar navigator.share lipsește de obicei (tehnic-verificat §5a).
 */
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Snapchat|; wv\)/i;
export const isInAppBrowser = (ua: string = typeof navigator === "undefined" ? "" : (navigator.userAgent ?? "")) =>
  IN_APP.test(ua);

/**
 * Se apelează SINCRON din handler-ul de click, fără await înainte (Safari pierde gestul).
 * Trimite DOAR fișierele: unele ținte iau textul și aruncă poza (tehnic-verificat §5, Apple Forum 665812),
 * iar cu text iOS ascunde „Salvează imaginea”. Textul rămâne în semnătură pentru apelanți; linkul e oricum în PNG.
 */
export function shareFiles(files: File[], _text?: string): Promise<"shared" | "cancelled" | "unsupported"> {
  if (!canShareFiles(files)) return Promise.resolve("unsupported");
  return navigator
    .share({ files })
    .then(() => "shared" as const)
    .catch((e: unknown) => (isAbort(e) ? "cancelled" : "unsupported"));
}

/**
 * Pe unde salvează saveToPhotos: foaia nativă de share (telefon), descărcare (desktop, Android în Chrome)
 * sau nicăieri (inapp: browser din aplicație fără foaie, unde descărcarea s-ar pierde fără urmă).
 */
export type SaveVia = "sheet" | "download" | "inapp";
/**
 * sheet = foaia s-a închis cu o acțiune; downloaded = s-a pornit descărcarea; cancelled = foaia închisă fără nimic;
 * unsupported = aici nu se poate salva (browser din aplicație): arată SAVE_HINT.inapp, NU „Salvat”.
 */
export type SaveResult = "sheet" | "downloaded" | "cancelled" | "unsupported";
/** Hint-ul de arătat imediat după click, după `via` (foaia acoperă pagina, deci îl vede când o închide). */
export const SAVE_HINT: Record<SaveVia, string> = {
  sheet: "Apasă «Salvează imaginea» ca s-o pui în galerie.",
  download: "Descărcată.",
  inapp: "Aici nu pot salva poza. Deschide pagina în Safari sau Chrome (meniul ⋯), apoi apasă Salvează.",
};

// Telefon/tabletă: ecranul tactil e intrarea principală. Pe desktop „salvează” = fișier, nu foaia sistemului.
const touchFirst = () => typeof matchMedia !== "function" || matchMedia("(pointer: coarse)").matches;
// Doar iOS: acolo <a download> duce în Fișiere, iar foaia are „Salvează imaginea”. Pe Android descărcarea ajunge
// oricum în galerie, iar foaia de share n-are o opțiune universală de salvare.
const isIOS = () =>
  typeof navigator !== "undefined" &&
  (/iP(hone|ad|od)/.test(navigator.userAgent ?? "") ||
    (navigator.platform === "MacIntel" && (navigator.maxTouchPoints ?? 0) > 1)); // iPad în modul „desktop”

/**
 * Pune imaginile în galeria telefonului. Pe iPhone, <a download> duce în Fișiere (sau deschide poza într-un tab),
 * nu în Poze; singura cale sigură e foaia nativă de share, care are „Salvează imaginea”. Unde foaia nu poate primi
 * fișiere (browsere din aplicații, desktop), descarcă.
 *
 * Se apelează SINCRON din handler-ul de click, fără await înainte (Safari pierde gestul). Întoarce un Promise
 * cu rezultatul și, sincron, `via`, ca apelantul să poată arăta hint-ul potrivit (SAVE_HINT). Se poate și ignora.
 */
export function saveToPhotos(files: File[]): Promise<SaveResult> & { via: SaveVia } {
  if (files.length && isIOS() && touchFirst() && canShareFiles(files)) {
    // doar fișierele, fără text/titlu: cu text, iOS nu mai arată „Salvează imaginea”
    const done = navigator.share({ files }).then(
      () => "sheet" as const,
      (e: unknown): SaveResult => {
        if (isAbort(e)) return "cancelled";
        if (isInAppBrowser()) return "unsupported"; // descărcarea dintr-un WebView nu ajunge nicăieri
        download(files); // ex. NotAllowedError (gestul s-a pierdut): măcar descărcăm
        return "downloaded";
      },
    );
    return Object.assign(done, { via: "sheet" as const });
  }
  if (isInAppBrowser()) return Object.assign(Promise.resolve("unsupported" as const), { via: "inapp" as const });
  download(files);
  return Object.assign(Promise.resolve("downloaded" as const), { via: "download" as const });
}

function download(files: File[]): void {
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

/**
 * shared = foaia a trimis; copied = linkul e în clipboard; cancelled = utilizatorul a închis foaia (tăcut);
 * failed = nici foaie, nici clipboard: arată `url` pe ecran, ca să-l poată copia de mână.
 */
export type InviteResult = "shared" | "copied" | "cancelled" | "failed";

/**
 * Link de invitație: /wrapped?ref=<id scurt>. Sincron din click, ca share-ul de fișiere.
 * `url` e disponibil sincron: la „failed” UI-ul îl afișează (WebView-uri fără share și fără clipboard).
 */
export function shareInvite(ref: string, text: string): Promise<InviteResult> & { url: string } {
  const url = `${location.origin}/wrapped?ref=${encodeURIComponent(ref.slice(0, 16))}`;
  const done: Promise<InviteResult> = navigator.share
    ? navigator
        .share({ url, text })
        .then(() => "shared" as const)
        .catch((e: unknown) => (isAbort(e) ? ("cancelled" as const) : copy(url)))
    : copy(url);
  return Object.assign(done, { url });
}

function copy(url: string): Promise<"copied" | "failed"> {
  const writeText = navigator.clipboard?.writeText?.bind(navigator.clipboard);
  if (!writeText) return Promise.resolve(legacyCopy(url) ? "copied" : "failed");
  return writeText(url).then(
    () => "copied" as const,
    () => (legacyCopy(url) ? ("copied" as const) : ("failed" as const)), // WebView fără permisiune de clipboard
  );
}

/** Copiere veche (execCommand), pentru WebView-urile unde navigator.clipboard lipsește sau e refuzat. */
function legacyCopy(text: string): boolean {
  let ta: HTMLTextAreaElement | null = null;
  try {
    ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    ta?.remove();
  }
}

// ── F14: cardul „Premiile găștii” (doar adăugat la final; refolosește wrap/fit/displayFamily/qrBitmap) ──────────

/** 1080×1920, tema „outro”. Premiile cu cifrele adevărate (scrise de telefon), nominalizații, eticheta AI, presale, QR. */
export function drawCrewAwards(
  ctx: CanvasRenderingContext2D,
  card: import("@/lib/crewAwards").CrewAwardsCard,
  link: string,
  qr: ImageBitmap | null,
): void {
  const t = slideTheme("outro");
  const g = ctx.createLinearGradient(0, 0, 0, STORY_H);
  for (const [at, c] of t.stops) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STORY_W, STORY_H);
  ctx.textBaseline = "top";
  const maxW = STORY_W - PAD * 2;
  const disp = displayFamily(ctx);
  const bottom = STORY_H - PAD;
  let y = PAD + 24;

  ctx.fillStyle = t.accent;
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText(fit(ctx, `PREMIILE GĂȘTII · ${card.festival}`.toUpperCase(), maxW), PAD, y);
  y += 64;

  ctx.fillStyle = t.ink;
  ctx.font = `900 104px ${disp}`;
  for (const l of wrap(ctx, card.crewName.toUpperCase(), maxW).slice(0, 2)) {
    ctx.fillText(fit(ctx, l, maxW), PAD, y);
    y += 100;
  }
  y += 16;
  if (card.crewSetLine) {
    ctx.font = `700 40px ${FONT}`;
    for (const l of wrap(ctx, card.crewSetLine, maxW).slice(0, 2)) {
      ctx.fillText(l, PAD, y);
      y += 52;
    }
  }
  if (card.demo) {
    ctx.globalAlpha = 0.7;
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText("EXEMPLU · DATE SIMULATE", PAD, y + 8);
    ctx.globalAlpha = 1;
    y += 44;
  }
  y += 40;

  // jos: rândurile de final (deasupra QR-ului), apoi footer-ul
  const tail: { text: string; font: string; color: string; alpha: number }[] = [];
  if (card.nominees.length)
    tail.push({ text: `PREMII ÎN AȘTEPTARE: ${card.nominees.join(", ").toUpperCase()}`, font: `700 30px ${FONT}`, color: t.ink, alpha: 0.6 });
  if (card.ai) tail.push({ text: "✦ TEXT GENERAT CU AI DIN CIFRE ANONIME", font: `700 28px ${FONT}`, color: t.ink, alpha: 0.7 });
  tail.push({ text: `Premiul cel mare: toată gașca la ${card.festival} ${card.nextEdition}`, font: `800 36px ${FONT}`, color: t.accent, alpha: 1 });
  const tailTop = bottom - QR_SIZE - 12 - 40 - tail.length * 50;
  const limit = tailTop - 24;

  // câte premii și câte rânduri de motiv încap
  const blockH = (lines: number) => 40 + 66 + lines * 40 + 22;
  let n = card.awards.length;
  let lines = 2;
  while (n > 0 && y + n * blockH(lines) > limit) {
    if (lines > 1) lines = 1;
    else if (n > 4) n -= 1;
    else if (lines > 0) lines = 0;
    else n -= 1;
  }

  for (const a of card.awards.slice(0, n)) {
    ctx.fillStyle = t.accent;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(fit(ctx, a.title.toUpperCase(), maxW), PAD, y);
    y += 40;
    ctx.font = `900 64px ${disp}`;
    const valueW = ctx.measureText(a.value).width;
    ctx.fillStyle = t.ink;
    ctx.fillText(fit(ctx, a.who.toUpperCase(), maxW - valueW - 32), PAD, y);
    ctx.fillStyle = t.accent;
    ctx.fillText(a.value, STORY_W - PAD - valueW, y);
    y += 66;
    if (lines) {
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = `600 32px ${FONT}`;
      const rs = wrap(ctx, a.reason, maxW);
      const shown = rs.length > lines ? [...rs.slice(0, lines - 1), fit(ctx, rs.slice(lines - 1).join(" "), maxW)] : rs;
      for (const l of shown) {
        ctx.fillText(l, PAD, y);
        y += 40;
      }
      y += (lines - shown.length) * 40;
    }
    y += 22;
  }

  let ty = tailTop;
  const tailW = maxW - QR_SIZE - 32;
  for (const r of tail) {
    ctx.globalAlpha = r.alpha;
    ctx.fillStyle = r.color;
    ctx.font = r.font;
    ctx.fillText(fit(ctx, r.text, maxW), PAD, ty);
    ctx.globalAlpha = 1;
    ty += 50;
  }

  // footer: QR alb în colț + „Intră în gașcă:” / link
  if (qr) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(STORY_W - PAD - QR_SIZE - 12, bottom - QR_SIZE - 12, QR_SIZE + 24, QR_SIZE + 24, 20);
    ctx.fill();
    ctx.drawImage(qr, STORY_W - PAD - QR_SIZE, bottom - QR_SIZE, QR_SIZE, QR_SIZE);
  }
  ctx.fillStyle = t.ink;
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText("Intră în gașcă:", PAD, bottom - 92, tailW);
  ctx.fillText(link, PAD, bottom - 44, tailW);
}

/** PNG-ul cu premiile, desenat ÎNAINTE de click (share-ul pleacă sincron din click). null la orice eroare. */
export async function buildCrewAwardsFile(
  card: import("@/lib/crewAwards").CrewAwardsCard,
  deps: StoryBuildDeps = {},
): Promise<File | null> {
  // fz1: ca la buildStoryFiles: QR-ul pornește odată cu fonturile, iar fonturi, QR și toBlob au fiecare plafon
  let qrP: Promise<ImageBitmap | null> = Promise.resolve(null);
  try {
    qrP = qrBitmap(`${location.origin}/crew/${card.code}`, deps.loadQr);
    if (typeof document !== "undefined" && document.fonts)
      await withTimeout<unknown>(document.fonts.ready, FONTS_TIMEOUT_MS, null).catch(() => null);
    const canvas = document.createElement("canvas");
    canvas.width = STORY_W;
    canvas.height = STORY_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    drawCrewAwards(ctx, card, `${location.host}/crew/${card.code}`, await qrP);
    const blob = await pngOf(canvas);
    return blob && blob !== STUCK ? new File([blob], `premiile-gastii-${card.code}.png`, { type: "image/png" }) : null;
  } catch {
    return null;
  } finally {
    void qrP.then((qr) => qr?.close());
  }
}
