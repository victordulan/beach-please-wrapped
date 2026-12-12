"use client";

// Verificare + calibrare Task 7 pe telefon: scorul de mosh din clipuri. Clipurile nu pleacă de pe telefon.
import { useState } from "react";
import { analyzeVideoDetail, type VideoMoshDetail } from "@/lib/media/videoMosh";

type Row = { name: string; d: VideoMoshDetail | null; ms: number; sizeMb: number };

export default function VideoProbe() {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState("");

  async function onFiles(list: FileList | null) {
    if (!list) return;
    setRows([]);
    const files = [...list].slice(0, 8);
    for (const [i, file] of files.entries()) {
      setBusy(`${i + 1}/${files.length}: ${file.name}`);
      const t = performance.now();
      const d = await analyzeVideoDetail(file);
      const ms = Math.round(performance.now() - t);
      setRows((r) => [...r, { name: file.name, d, ms, sizeMb: Math.round(file.size / 1e5) / 10 }]);
    }
    setBusy("");
  }

  const report = rows
    .map((r) =>
      r.d
        ? `${r.name} (${r.sizeMb} MB, ${r.d.durationS?.toFixed(0) ?? "?"} s): scor ${r.d.score}, mișcare ${r.d.motion.toFixed(3)}, volum ${r.d.loudnessDb?.toFixed(1) ?? "n/a"} dB, ${r.d.frames} cadre${r.d.partial ? " (parțial)" : ""}, ${r.d.via}, ${r.ms} ms`
        : `${r.name} (${r.sizeMb} MB): EȘEC, ${r.ms} ms`,
    )
    .join("\n");

  return (
    <main className="min-h-dvh space-y-4 bg-black p-4 text-white">
      <h1 className="text-2xl font-black">Mosh din clipuri</h1>
      <p className="text-sm text-zinc-400">Alege un clip cu sărituri și unul liniștit. Nimic nu pleacă de pe telefon.</p>
      <input type="file" accept="video/*" multiple onChange={(e) => onFiles(e.target.files)} className="block w-full" />
      {busy && <p className="text-yellow-300">Analizez {busy}…</p>}
      {rows.map((r) => (
        <div key={r.name} className="rounded-xl bg-zinc-900 p-3 text-sm">
          <p className="font-bold">
            {r.name} · {r.sizeMb} MB
          </p>
          {r.d ? (
            <p>
              scor <b className="text-2xl">{r.d.score}</b> · mișcare {r.d.motion.toFixed(3)} · volum{" "}
              {r.d.loudnessDb?.toFixed(1) ?? "n/a"} dB · {r.d.frames} cadre{r.d.partial ? " (parțial)" : ""} · {r.d.durationS?.toFixed(0) ?? "?"} s · {r.d.via} ·{" "}
              {r.ms} ms
            </p>
          ) : (
            <p className="text-red-400">n-am putut citi clipul ({r.ms} ms)</p>
          )}
        </div>
      ))}
      {rows.length > 0 && !busy && (
        <button
          onClick={() => navigator.clipboard?.writeText(report)}
          className="w-full rounded-2xl bg-white p-4 font-black text-black"
        >
          Copiază raportul
        </button>
      )}
    </main>
  );
}
