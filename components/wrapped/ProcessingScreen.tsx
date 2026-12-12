"use client";

// Procesarea pe telefon (Task 4 Step 1): o singură bară + pasul curent (status, nu doar o bară), iar mesajul mare
// se schimbă cu fade pe loc. Fără bucle care pulsează: ecranul ăsta poate sta deschis zeci de secunde.
import { useEffect, useState } from "react";
import { Horizon } from "@/components/brand/Horizon";
import { displayFont, Screen } from "@/components/wrapped/ui";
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

  // soarele răsare odată cu progresul: noaptea se termină când e gata Wrapped-ul
  const sun = generating ? 1 : Math.max(0.04, pct / 100);
  return (
    <Screen className="flex flex-col justify-end gap-6 px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {/* bloc de înălțime fixă: mesajele de 2 sau 4 rânduri nu mută soarele */}
      <div className="flex min-h-[13rem] flex-col justify-end">
        {/* key = mesajul: fiecare mesaj nou intră cu fade, pe loc */}
        <p
          key={generating ? label : k}
          aria-live="polite"
          className="fade text-[48px] leading-[0.95] font-black text-balance uppercase"
          style={displayFont(62)}
        >
          {generating ? label : MESSAGES[k]}
        </p>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={generating ? 100 : pct}
        aria-valuetext={step?.label ?? label}
      >
        <Horizon id="proc" progress={sun} className="-mx-5 w-[calc(100%+2.5rem)] max-w-none" />
      </div>

      <div className="space-y-2">
        <p className="flex min-h-6 items-baseline justify-between gap-3 text-[15px] font-semibold text-white">
          <span key={step?.phase ?? "gen"} className="fade">
            {step ? step.label : "Scriem textele"}
          </span>
          <span className="shrink-0 text-white/65 tabular-nums">
            {generating ? "" : progress && progress.total > 1 && step ? `${progress.done}/${progress.total}` : `${pct}%`}
          </span>
        </p>
        <p className="text-[13px] leading-snug text-white/48">
          {generating
            ? "Textele le scrie AI-ul din statisticile tale, fără numele tău."
            : "Totul se întâmplă pe telefonul tău. Stai pe ecran până termină; dacă închizi pagina, o luăm de la capăt."}
        </p>
      </div>
    </Screen>
  );
}
