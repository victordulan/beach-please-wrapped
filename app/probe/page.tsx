"use client";

// Pagină de probă (Task 0). Se șterge în Task 10.
// Arată ce primește browserul de la telefon: ora pozelor/clipurilor, GPS, senzorul, fețele.

import { useRef, useState } from "react";

type FileRow = {
  name: string;
  type: string;
  size: number;
  lastModified: string;
  lastModifiedAgoSec: number;
  dateTimeOriginal?: string;
  offsetTimeOriginal?: string;
  createDate?: string;
  gps?: string;
  videoDate?: string;
  videoCreationTime?: string;
  videoDurationSec?: number;
  error?: string;
};

type MotionState = {
  acc: string;
  accG: string;
  interval: string;
  measuredHz: string;
  maxLinear: number;
};

const fmt = (v: unknown) => (v === undefined || v === null ? "—" : String(v));
const vec = (a: DeviceMotionEventAcceleration | null) =>
  a ? `${(a.x ?? 0).toFixed(2)}, ${(a.y ?? 0).toFixed(2)}, ${(a.z ?? 0).toFixed(2)}` : "null";

async function readOne(file: File): Promise<FileRow> {
  const row: FileRow = {
    name: file.name,
    type: file.type || "(gol)",
    size: file.size,
    lastModified: new Date(file.lastModified).toISOString(),
    lastModifiedAgoSec: Math.round((Date.now() - file.lastModified) / 1000),
  };
  try {
    if (file.type.startsWith("video/") || /\.(mov|mp4|m4v)$/i.test(file.name)) {
      const { Input, BlobSource, ALL_FORMATS } = await import("mediabunny");
      const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      const tags = await input.getMetadataTags();
      row.videoDate = tags.date ? String(tags.date) : undefined;
      row.videoCreationTime = tags.creationTime ? String(tags.creationTime) : undefined;
      row.videoDurationSec = Math.round(await input.computeDuration());
    } else {
      const exifr = (await import("exifr")).default;
      const t = await exifr.parse(file, {
        pick: ["DateTimeOriginal", "OffsetTimeOriginal", "CreateDate"],
        reviveValues: false,
      });
      row.dateTimeOriginal = t?.DateTimeOriginal;
      row.offsetTimeOriginal = t?.OffsetTimeOriginal;
      row.createDate = t?.CreateDate;
      const g = await exifr.gps(file).catch(() => undefined);
      if (g) row.gps = `${g.latitude.toFixed(4)}, ${g.longitude.toFixed(4)}`;
    }
  } catch (e) {
    row.error = e instanceof Error ? e.message : String(e);
  }
  return row;
}

export default function ProbePage() {
  const [rows, setRows] = useState<FileRow[]>([]);
  const [busy, setBusy] = useState("");
  const [motion, setMotion] = useState<MotionState | null>(null);
  const [motionErr, setMotionErr] = useState("");
  const [faces, setFaces] = useState("");
  const images = useRef<File[]>([]);
  const listening = useRef(false);

  async function onFiles(list: FileList | null) {
    if (!list) return;
    const files = Array.from(list);
    images.current = files.filter((f) => !f.type.startsWith("video/"));
    const out: FileRow[] = [];
    for (let i = 0; i < files.length; i++) {
      setBusy(`Citesc ${i + 1}/${files.length}…`);
      out.push(await readOne(files[i])); // pe rând, nu toate deodată (memoria pe iPhone)
      setRows([...out]);
    }
    setBusy("");
  }

  function startMotion() {
    // Fără await înainte de requestPermission: Safari cere gestul utilizatorului.
    const DME = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } })
      .DeviceMotionEvent;
    if (!DME) {
      setMotionErr("DeviceMotionEvent nu există pe acest dispozitiv.");
      return;
    }
    const begin = () => {
      if (listening.current) return;
      listening.current = true;
      let count = 0;
      let t0 = performance.now();
      let hz = "—";
      let maxLinear = 0;
      window.addEventListener("devicemotion", (e) => {
        count++;
        const now = performance.now();
        if (now - t0 >= 1000) {
          hz = ((count * 1000) / (now - t0)).toFixed(0);
          count = 0;
          t0 = now;
        }
        const a = e.acceleration;
        if (a) maxLinear = Math.max(maxLinear, Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0));
        setMotion({
          acc: vec(e.acceleration),
          accG: vec(e.accelerationIncludingGravity),
          interval: fmt(e.interval),
          measuredHz: hz,
          maxLinear,
        });
      });
      setTimeout(() => {
        if (!count && hz === "—") setMotionErr("Niciun eveniment după 2 s (laptop sau senzor blocat?).");
      }, 2000);
    };
    if (typeof DME.requestPermission === "function") {
      DME.requestPermission()
        .then((r) => (r === "granted" ? begin() : setMotionErr(`Permisiune: ${r}`)))
        .catch((e) => setMotionErr(`Eroare permisiune: ${e?.name ?? e}`));
    } else {
      begin();
    }
  }

  async function runFaces() {
    if (!images.current.length) {
      setFaces("Alege întâi poze.");
      return;
    }
    try {
      setFaces("Încarc modelul…");
      const t0 = performance.now();
      const { FilesetResolver, FaceDetector } = await import("@mediapipe/tasks-vision");
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm",
      );
      const detector = await FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        minDetectionConfidence: 0.3,
      });
      const lines = [`model ${Math.round(performance.now() - t0)} ms`];
      for (const file of images.current) {
        const bmp = await createImageBitmap(file);
        const res: string[] = [];
        for (const side of [512, 1024]) {
          const scale = Math.min(1, side / Math.max(bmp.width, bmp.height));
          const c = document.createElement("canvas");
          c.width = Math.round(bmp.width * scale);
          c.height = Math.round(bmp.height * scale);
          c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
          const t = performance.now();
          const d = detector.detect(c).detections;
          const biggest = d.length
            ? Math.max(...d.map((x) => (x.boundingBox?.width ?? 0) / c.width)).toFixed(2)
            : "-";
          res.push(`${side}px: ${d.length} fețe (cea mai mare ${biggest}) ${Math.round(performance.now() - t)} ms`);
        }
        // 2×2 bucăți cu suprapunere 20%, fiecare la 512px: fețele mici devin „apropiate"
        {
          const t = performance.now();
          const tw = bmp.width * 0.6;
          const th = bmp.height * 0.6;
          let total = 0;
          for (const [ox, oy] of [[0, 0], [0.4, 0], [0, 0.4], [0.4, 0.4]]) {
            const scale = Math.min(1, 512 / Math.max(tw, th));
            const c = document.createElement("canvas");
            c.width = Math.round(tw * scale);
            c.height = Math.round(th * scale);
            c.getContext("2d")!.drawImage(bmp, ox * bmp.width, oy * bmp.height, tw, th, 0, 0, c.width, c.height);
            total += detector.detect(c).detections.length;
          }
          res.push(`bucăți: ${total} fețe (cu dubluri) ${Math.round(performance.now() - t)} ms`);
        }
        bmp.close();
        lines.push(`${file.name} · ${res.join(" · ")}`);
        setFaces(lines.join("\n"));
      }
      detector.close();
    } catch (e) {
      setFaces(`Eroare: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  function copyReport() {
    const report = JSON.stringify(
      { ua: navigator.userAgent, share: "share" in navigator, rows, motion, motionErr, faces },
      null,
      1,
    );
    navigator.clipboard?.writeText(report).then(
      () => setBusy("Copiat în clipboard."),
      () => setBusy("N-am putut copia."),
    );
  }

  return (
    <main className="min-h-screen bg-black p-4 text-sm text-white">
      <h1 className="mb-4 text-2xl font-bold">Probe</h1>

      <section className="mb-6 space-y-2">
        <h2 className="font-semibold">1. Poze și clipuri</h2>
        <input
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={(e) => onFiles(e.target.files)}
          className="block w-full rounded bg-zinc-800 p-3"
        />
        {busy && <p className="text-yellow-300">{busy}</p>}
        {rows.map((r, i) => (
          <pre key={i} className="overflow-x-auto whitespace-pre-wrap rounded bg-zinc-900 p-2 text-xs">
            {Object.entries(r)
              .filter(([, v]) => v !== undefined)
              .map(([k, v]) => `${k}: ${v}`)
              .join("\n")}
          </pre>
        ))}
      </section>

      <section className="mb-6 space-y-2">
        <h2 className="font-semibold">2. Senzor</h2>
        <button onClick={startMotion} className="w-full rounded bg-pink-600 p-4 text-lg font-bold">
          Senzor
        </button>
        {motionErr && <p className="text-red-400">{motionErr}</p>}
        {motion && (
          <pre className="rounded bg-zinc-900 p-2 text-xs">
            {`acceleration: ${motion.acc}\nincludingGravity: ${motion.accG}\ninterval: ${motion.interval}\nHz măsurat: ${
              motion.measuredHz
            }\nmax |acc| (m/s²): ${motion.maxLinear.toFixed(1)}`}
          </pre>
        )}
      </section>

      <section className="mb-6 space-y-2">
        <h2 className="font-semibold">3. Fețe (toate pozele alese)</h2>
        <button onClick={runFaces} className="w-full rounded bg-cyan-700 p-4 text-lg font-bold">
          Fețe
        </button>
        {faces && <pre className="whitespace-pre-wrap text-xs">{faces}</pre>}
      </section>

      <button onClick={copyReport} className="w-full rounded bg-zinc-700 p-4 font-bold">
        Copiază raportul
      </button>
    </main>
  );
}
