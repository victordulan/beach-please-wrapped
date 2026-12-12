"use client";

// Procesarea pe telefon (Task 4 Step 1): o singură bară + pasul curent (status, nu doar o bară), iar mesajul mare
// se schimbă cu fade pe loc. Fără bucle care pulsează: ecranul ăsta poate sta deschis zeci de secunde.
import { useEffect, useState } from "react";
import { displayFont, Eyebrow, Screen } from "@/components/wrapped/ui";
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
  const generating = !!label; // a doua etapă: textele și colajul
  // pasul curent, sub bară; înainte de primul progres arătăm primul pas
  const step = generating ? undefined : progress ? STEPS.find((s) => s.phase === progress.phase) : STEPS[0];

  return (
    <Screen className="flex flex-col justify-center gap-7 px-6 py-[max(2rem,env(safe-area-inset-top))]">
      {/* bloc de înălțime fixă, lipit de bară: mesajele de 2 sau 4 rânduri nu mută bara */}
      <div className="flex min-h-[12rem] flex-col justify-end gap-4">
        <Eyebrow accent>{generating ? "Aproape gata" : "Pe telefonul tău"}</Eyebrow>
        {/* key = mesajul: fiecare mesaj nou intră cu fade, pe loc */}
        <p
          key={generating ? label : k}
          aria-live="polite"
          className="fade text-[40px] leading-[0.9] font-black tracking-[-0.01em] text-balance uppercase"
          style={displayFont()}
        >
          {generating ? label : MESSAGES[k]}
        </p>
      </div>

      <div className="space-y-3">
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={generating ? 100 : pct}
          aria-valuetext={step?.label}
        >
          <div className="bar-fill h-full rounded-full bg-[#73F94C]" style={{ width: `${generating ? 100 : Math.max(4, pct)}%` }} />
        </div>
        <p className="flex min-h-6 items-baseline justify-between gap-3 text-[15px] text-white/65">
          {step && (
            <>
              <span key={step.phase} className="fade">
                {step.label}
              </span>
              {progress && progress.total > 1 && (
                <span className="shrink-0 tabular-nums">
                  {progress.done}/{progress.total}
                </span>
              )}
            </>
          )}
        </p>
      </div>

      <p className="text-[13px] leading-snug text-white/48">Stai pe ecran până termină. Dacă închizi pagina, o luăm de la capăt.</p>
    </Screen>
  );
}
