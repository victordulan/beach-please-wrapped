// Poză → JPEG base64 micșorat, cu fețele acoperite (Task 5, treapta 2, Art. 9.5).
// Blur-ul se face pe telefon, înainte de encodare. Fără detector, poza NU pleacă (aruncăm eroare).
import { AI_IMAGE_SIDE } from "@/lib/ai/guards";
import { decode, detectFaces, faceDetectorWithin } from "@/lib/media/signals";
import { fitWithin } from "@/lib/media/signalsPure";

const PAD = 0.25; // mărim cutia feței cu 25% pe fiecare parte (păr, urechi, bărbie)

export async function downscaleToJpegBase64(file: File, maxSide = AI_IMAGE_SIDE, quality = 0.7, blurFaces = true): Promise<string> {
  const img = await decode(file);
  if (!img) throw new Error("decode");
  try {
    const s = Math.min(1, maxSide / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);

    if (blurFaces) {
      const detector = await faceDetectorWithin(15000);
      if (!detector) throw new Error("no_face_detector");
      const tiny = document.createElement("canvas");
      tiny.width = tiny.height = 4;
      const tctx = tiny.getContext("2d")!;
      for (const f of detectFaces(detector, img)) {
        const x = Math.max(0, (f.x - f.w * PAD) * s);
        const y = Math.max(0, (f.y - f.h * PAD) * s);
        const w = Math.min(c.width - x, f.w * (1 + 2 * PAD) * s);
        const h = Math.min(c.height - y, f.h * (1 + 2 * PAD) * s);
        if (w < 1 || h < 1) continue;
        // zona → 4×4 px → înapoi la mărime: blur ireversibil, merge și pe Safari (fără ctx.filter)
        tctx.clearRect(0, 0, 4, 4);
        tctx.drawImage(c, x, y, w, h, 0, 0, 4, 4);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(tiny, 0, 0, 4, 4, x, y, w, h);
      }
    }

    const url = c.toDataURL("image/jpeg", quality);
    c.width = c.height = 0;
    return url.slice(url.indexOf(",") + 1);
  } finally {
    img.close();
  }
}

/**
 * Poză → JPEG micșorat (implicit 1080 px pe latura lungă), pentru colajul din story. Pe iPhone, 6 originale
 * de 12–24 MP decodate odată (story + PNG-uri) pot reîncărca tab-ul. null dacă poza nu se poate decoda.
 */
export async function shrinkToJpeg(file: File, maxSide = 1080, quality = 0.85): Promise<Blob | null> {
  const img = await decode(file, maxSide);
  if (!img) return null;
  try {
    const { w, h } = fitWithin(img.width, img.height, maxSide);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", quality));
    c.width = c.height = 0;
    return blob;
  } finally {
    img.close();
  }
}
