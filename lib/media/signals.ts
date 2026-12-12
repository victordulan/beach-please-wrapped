// Semnalele pozelor, calculate pe telefon (Task 5 Step 2). Nicio poză nu pleacă de aici.
// Fețe: MediaPipe Face Detector "short range" pe CPU. Pe iPhone (probe 12 dec) fețele mici din pozele
// de grup nu ies la 512 px, așa că detectăm la 640 px și, sub 2 fețe, încă o dată pe 4 bucăți suprapuse.
import type { FaceDetector } from "@mediapipe/tasks-vision";
import {
  brightnessOf,
  dedupeBoxes,
  laplacianVariance,
  type Rect,
  tileRects,
  toGray,
} from "@/lib/media/signalsPure";
import type { CapturedMedia, PhotoSignals } from "@/lib/types";

// wasm-ul (15 MB) e servit de pe domeniul nostru (copiat din node_modules la build), nu de pe un CDN străin:
// e aceeași versiune ca JS-ul și vine prin CDN-ul Vercel, mai rapid pe wifi-ul de la eveniment.
const WASM = "/mediapipe";
const LOAD_TIMEOUT_MS = 8000; // peste atât, fluxul merge mai departe fără fețe (faces: null)
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

const DETECT_SIDE = 640;
const TILE_SIDE = 512;
const STATS_SIDE = 256;

let detectorP: Promise<FaceDetector | null> | null = null;

/** Pornește încărcarea devreme (la deschiderea paginii), ca detectorul să fie gata când vin pozele. */
export function preloadFaceDetector(): void {
  void loadFaceDetector();
}

let loaded: FaceDetector | null | undefined; // undefined = încă se încarcă
let gaveUpAt = 0; // după un timeout, nu mai așteptăm la fiecare poză (doar verificăm dacă între timp a venit)

/**
 * Ca loadFaceDetector, dar așteaptă cel mult `ms`, și o singură dată: după un timeout, următoarele
 * apeluri întorc imediat (null sau detectorul, dacă a apucat să se încarce). Fluxul nu se blochează.
 */
export async function faceDetectorWithin(ms = LOAD_TIMEOUT_MS): Promise<FaceDetector | null> {
  const p = loadFaceDetector();
  if (loaded !== undefined) return loaded;
  if (gaveUpAt) return null;
  const r = await Promise.race([p, new Promise<"timeout">((res) => setTimeout(() => res("timeout"), ms))]);
  if (r === "timeout") {
    gaveUpAt = Date.now();
    return null;
  }
  return r;
}

/** Detectorul se încarcă o singură dată. null = nu merge pe telefonul ăsta (fețele rămân `null`). */
export function loadFaceDetector(): Promise<FaceDetector | null> {
  if (!detectorP) {
    detectorP = (async () => {
      try {
        const { FilesetResolver, FaceDetector } = await import("@mediapipe/tasks-vision");
        const vision = await FilesetResolver.forVisionTasks(WASM);
        loaded = await FaceDetector.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
          runningMode: "IMAGE",
          minDetectionConfidence: 0.3,
        });
      } catch {
        loaded = null;
      }
      return loaded;
    })();
  }
  return detectorP;
}

function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Desenează (o bucată din) imagine într-un canvas cu latura maximă `side`. */
function draw(img: ImageBitmap, side: number, src: Rect = { x: 0, y: 0, w: img.width, h: img.height }) {
  const s = Math.min(1, side / Math.max(src.w, src.h));
  const c = canvasOf(src.w * s, src.h * s);
  c.getContext("2d", { willReadFrequently: true })!.drawImage(img, src.x, src.y, src.w, src.h, 0, 0, c.width, c.height);
  return { canvas: c, scale: s };
}

/** Cutiile fețelor în coordonatele imaginii originale. */
export function detectFaces(detector: FaceDetector, img: ImageBitmap, tiles = true): Rect[] {
  const boxes: Rect[] = [];
  const run = (src: Rect, side: number) => {
    const { canvas, scale } = draw(img, side, src);
    for (const d of detector.detect(canvas).detections) {
      const b = d.boundingBox;
      if (!b) continue;
      boxes.push({ x: src.x + b.originX / scale, y: src.y + b.originY / scale, w: b.width / scale, h: b.height / scale });
    }
    canvas.width = canvas.height = 0;
  };
  run({ x: 0, y: 0, w: img.width, h: img.height }, DETECT_SIDE);
  if (tiles && boxes.length < 2) for (const t of tileRects(img.width, img.height)) run(t, TILE_SIDE);
  return dedupeBoxes(boxes);
}

/**
 * Decodează poza. Cu `resizeWidth`, browserul o micșorează la decodare (12 MP → ~1 MP), deci memorie
 * și timp mult mai mici; unde opțiunea nu e suportată, e ignorată și primim poza întreagă.
 * Dacă browserul respinge opțiunile (Safari), reîncercăm fără ele: poza întreagă, o micșorează apelantul.
 */
export async function decode(file: File, resizeWidth?: number): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(
      file,
      resizeWidth ? { imageOrientation: "from-image", resizeWidth, resizeQuality: "high" } : { imageOrientation: "from-image" },
    );
  } catch {
    try {
      return await createImageBitmap(file);
    } catch {
      return null;
    }
  }
}

/** Decodarea pentru semnale: 1024 px lățime ajung pentru detecția la 640 px și pentru bucățile 2×2 de 512 px. */
export const SIGNALS_DECODE_W = 1024;

/** `tiles: false` pentru galerii mari (detecție de 5× mai rapidă, ratează fețele mici). */
export async function computeSignals(media: CapturedMedia, opts: { tiles?: boolean } = {}): Promise<PhotoSignals> {
  const empty: PhotoSignals = { mediaId: media.id, faces: null, largestFaceRatio: null, brightness: 0, sharpness: 0 };
  if (media.kind !== "photo") return empty;
  const img = await decode(media.file, SIGNALS_DECODE_W);
  if (!img) return empty;
  try {
    const { canvas } = draw(img, STATS_SIDE);
    const px = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    const gray = toGray(px);
    const brightness = brightnessOf(gray);
    const sharpness = laplacianVariance(gray, canvas.width, canvas.height);
    canvas.width = canvas.height = 0;

    const detector = await faceDetectorWithin();
    if (!detector) return { ...empty, brightness, sharpness };
    const faces = detectFaces(detector, img, opts.tiles ?? true);
    const largestFaceRatio = faces.length ? Math.max(...faces.map((f) => f.w / img.width)) : 0;
    return { mediaId: media.id, faces: faces.length, largestFaceRatio, brightness, sharpness };
  } catch {
    return empty;
  } finally {
    img.close();
  }
}
