"use client";

// Verificare Task 5 Step 2 pe telefon: semnale + blur pe fețe. Totul rămâne pe telefon.
import { useState } from "react";
import { downscaleToJpegBase64 } from "@/lib/media/downscale";
import { computeSignals } from "@/lib/media/signals";
import type { PhotoSignals } from "@/lib/types";

type Row = { name: string; sig: PhotoSignals; ms: number; blurred: string | null; err?: string };

export default function SignalsProbe() {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState("");

  async function onFiles(list: FileList | null) {
    if (!list) return;
    setRows([]);
    const files = [...list].slice(0, 12);
    for (const [i, file] of files.entries()) {
      setBusy(`${i + 1}/${files.length}: ${file.name}`);
      const t = performance.now();
      const sig = await computeSignals({ id: String(i), file, kind: "photo", capturedAt: null, timeSource: "none" });
      const ms = Math.round(performance.now() - t);
      let blurred: string | null = null;
      let err: string | undefined;
      try {
        blurred = "data:image/jpeg;base64," + (await downscaleToJpegBase64(file));
      } catch (e) {
        err = e instanceof Error ? e.message : "eroare";
      }
      setRows((r) => [...r, { name: file.name, sig, ms, blurred, err }]);
    }
    setBusy("");
  }

  return (
    <main className="min-h-dvh space-y-4 bg-black p-4 text-white">
      <h1 className="text-2xl font-black">Semnale + blur fețe</h1>
      <p className="text-sm text-zinc-400">Primul rând durează mai mult (se încarcă detectorul). Nimic nu pleacă de pe telefon.</p>
      <input type="file" accept="image/*" multiple onChange={(e) => onFiles(e.target.files)} className="block w-full" />
      {busy && <p className="text-yellow-300">Procesez {busy}…</p>}
      {rows.map((r) => (
        <div key={r.name + r.sig.mediaId} className="space-y-1 rounded-xl bg-zinc-900 p-3 text-sm">
          <p className="font-bold">{r.name}</p>
          <p>
            fețe: <b>{r.sig.faces ?? "n/a"}</b> · cea mai mare: {r.sig.largestFaceRatio?.toFixed(2) ?? "n/a"} · lumină:{" "}
            {r.sig.brightness.toFixed(2)} · claritate: {Math.round(r.sig.sharpness)} · {r.ms} ms
          </p>
          {r.err && <p className="text-red-400">blur: {r.err}</p>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {r.blurred && <img src={r.blurred} alt="" className="w-full rounded-lg" />}
        </div>
      ))}
    </main>
  );
}
