"use client";

// Procesarea pe telefon: bară de progres + mesaje care se rotesc (Task 4 Step 1).
import { useEffect, useState } from "react";
import type { Progress } from "@/lib/wrapped/flow";

const MESSAGES = [
  "Numărăm câte poze ai cu scena…",
  "Căutăm ora la care ai plecat acasă…",
  "Verificăm dacă ai prins apusul…",
  "Măsurăm cât de tare ai sărit în clipuri…",
  "Punem seturile în ordine…",
  "Nicio poză nu pleacă de pe telefon. Promitem.",
];

const PHASE_LABEL: Record<Progress["phase"], string> = {
  times: "Citim ora pozelor",
  signals: "Ne uităm la poze (pe telefon)",
  videos: "Analizăm clipurile",
  done: "Gata",
};

// fiecare fază are o felie din bară, ca progresul să nu sară înapoi
const PHASE_SPAN: Record<Progress["phase"], [number, number]> = {
  times: [0, 0.45],
  signals: [0.45, 0.8],
  videos: [0.8, 0.98],
  done: [1, 1],
};

export default function ProcessingScreen({ progress, label }: { progress: Progress | null; label?: string }) {
  const [k, setK] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setK((x) => (x + 1) % MESSAGES.length), 2200);
    return () => window.clearInterval(t);
  }, []);

  const [a, b] = progress ? PHASE_SPAN[progress.phase] : [0, 0];
  const frac = progress && progress.total ? progress.done / progress.total : 0;
  const pct = Math.round(100 * (a + (b - a) * frac));

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-6 bg-black p-6 text-white">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-zinc-400">
        {label ?? (progress ? PHASE_LABEL[progress.phase] : "Pornim")}
        {progress && progress.total > 1 && progress.phase !== "done" ? ` · ${progress.done}/${progress.total}` : ""}
      </p>
      <p className="min-h-24 text-4xl font-black leading-tight">{MESSAGES[k]}</p>
      <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 to-orange-400 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-sm text-zinc-500">Stai pe ecran până termină. Dacă închizi pagina, o luăm de la capăt.</p>
    </main>
  );
}
