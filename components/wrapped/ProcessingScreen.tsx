"use client";

// Procesarea pe telefon (Task 4 Step 1): pașii vizibili (status, nu doar o bară), mesaje care se schimbă cu
// fade, bară care avansează lin. Fără bucle care pulsează: ecranul ăsta poate sta deschis zeci de secunde.
import { useEffect, useState } from "react";
import { Eyebrow, Screen } from "@/components/wrapped/ui";
import type { Progress } from "@/lib/wrapped/flow";

const MESSAGES = [
  "Numărăm câte poze ai cu scena…",
  "Căutăm ora la care ai plecat acasă…",
  "Verificăm dacă ai prins apusul…",
  "Măsurăm cât de tare ai sărit în clipuri…",
  "Punem seturile în ordine…",
  "Nicio poză nu pleacă de pe telefon. Promitem.",
];

const STEPS: { phase: Exclude<Progress["phase"], "done">; label: string }[] = [
  { phase: "times", label: "Citim ora pozelor" },
  { phase: "signals", label: "Ne uităm la poze" },
  { phase: "videos", label: "Măsurăm mosh-ul din clipuri" },
];
const ORDER: Progress["phase"][] = ["times", "signals", "videos", "done"];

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
    const t = window.setInterval(() => setK((x) => (x + 1) % MESSAGES.length), 2400);
    return () => window.clearInterval(t);
  }, []);

  const [a, b] = progress ? PHASE_SPAN[progress.phase] : [0, 0];
  const frac = progress && progress.total ? progress.done / progress.total : 0;
  const pct = Math.round(100 * (a + (b - a) * frac));
  const cur = progress ? ORDER.indexOf(progress.phase) : -1;
  const generating = !!label; // a doua etapă: textele și colajul

  return (
    <Screen className="flex flex-col justify-center gap-8 px-6 py-[max(2rem,env(safe-area-inset-top))]">
      <div className="space-y-3">
        <Eyebrow>{generating ? "Aproape gata" : "Pe telefonul tău"}</Eyebrow>
        {/* key = mesajul: fiecare mesaj nou intră cu fade, pe loc */}
        <p
          key={generating ? label : k}
          aria-live="polite"
          className="fade min-h-[6.5rem] text-[2.5rem] leading-[0.95] font-black tracking-[-0.01em] uppercase"
          style={{ fontFamily: "var(--font-display)", fontStretch: "75%", fontVariationSettings: '"wdth" 75' }}
        >
          {generating ? label : MESSAGES[k]}
        </p>
      </div>

      <div
        className="h-2 w-full overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={generating ? 100 : pct}
      >
        <div
          className="bar-fill h-full rounded-full"
          style={{ width: `${generating ? 100 : Math.max(4, pct)}%`, background: "linear-gradient(90deg, #D12696, #EE43DF, #FD7FD2)" }}
        />
      </div>

      <ol className="space-y-3">
        {STEPS.map((s, i) => {
          const done = generating || cur > ORDER.indexOf(s.phase);
          const active = !generating && progress?.phase === s.phase;
          return (
            <li key={s.phase} className={`flex items-center gap-3 text-[17px] transition-opacity duration-300 ${done || active ? "" : "opacity-40"}`}>
              <span
                aria-hidden
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black ${
                  done ? "bg-[#73F94C] text-[#001030]" : active ? "bg-[#EE43DF] text-white" : "ring-2 ring-white/25 ring-inset"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              <span className="flex-1">{s.label}</span>
              {active && progress && progress.total > 1 && (
                <span className="text-sm text-white/60 tabular-nums">
                  {progress.done}/{progress.total}
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <p className="text-sm text-white/50">Stai pe ecran până termină. Dacă închizi pagina, o luăm de la capăt.</p>
    </Screen>
  );
}
