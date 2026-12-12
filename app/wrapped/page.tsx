"use client";

// Fluxul Wrapped: selecție → procesare pe telefon → „Am ghicit bine?” → generare (AI cu fallback) → story.
import { useEffect, useRef, useState } from "react";
import ConfirmScreen from "@/components/wrapped/ConfirmScreen";
import ProcessingScreen from "@/components/wrapped/ProcessingScreen";
import StoryScreen from "@/components/wrapped/StoryScreen";
import { AI_IMAGES_ENABLED, fetchWrappedAI, toAnalyzeStats } from "@/lib/ai/client";
import { personaFromStats } from "@/lib/ai/personas";
import { DEMO } from "@/lib/demo";
import { deviceId, track } from "@/lib/events";
import { FESTIVAL } from "@/lib/festival";
import { preloadFaceDetector } from "@/lib/media/signals";
import { loadMoshPeaks } from "@/lib/mosh/sessions";
import { buildSlides } from "@/lib/slides";
import type { SetSlot, SlideData } from "@/lib/types";
import { realDeps } from "@/lib/wrapped/deps";
import { applyEdits, type PipelineResult, type Progress, runPipeline } from "@/lib/wrapped/flow";
import { generateStory, META } from "@/lib/wrapped/story";

type Phase = "pick" | "processing" | "confirm" | "generating" | "story";
const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };
const MONTHS = ["ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"];

/** „8–12 iulie 2026”, din fereastra festivalului (ultima zi = ziua de dinaintea dimineții de final). */
function windowLabel(): string {
  const off = 3 * 3600 * 1000;
  const a = new Date(new Date(FESTIVAL.windowStart).getTime() + off);
  const b = new Date(new Date(FESTIVAL.windowEnd).getTime() + off - 12 * 3600 * 1000);
  return `${a.getUTCDate()}–${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
}

export default function WrappedPage() {
  const [phase, setPhase] = useState<Phase>("pick");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [status, setStatus] = useState("");
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [slides, setSlides] = useState<SlideData[]>([]);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function showDemo() {
    // Date fictive (data/demo-wrapped.json). Dacă telefonul are un vârf real din Mosh Mode, îl punem în demo.
    const live = loadMoshPeaks().sort((a, b) => b.score - a.score)[0];
    const st = { ...DEMO.stats, topMosh: live ?? DEMO.stats.topMosh };
    setPhase("generating");
    setStatus("Îți scriem Wrapped-ul…");
    track("wrapped_generated", "demo");
    const local = personaFromStats(st, NO_FACES);
    const ai = await Promise.race([
      fetchWrappedAI(toAnalyzeStats(st, local, NO_FACES)),
      new Promise<null>((r) => setTimeout(() => r(null), 9000)),
    ]);
    setSlides(
      buildSlides(st, ai?.persona ?? local, ai ? { personaLine: ai.personaLine, captions: ai.captions } : null, {
        festivalName: DEMO.festivalName,
        nextEdition: DEMO.nextEdition,
        badges: DEMO.badges,
      }),
    );
    setPhase("story");
  }

  useEffect(() => {
    preloadFaceDetector(); // ~15 MB: pornim acum, ca să fie gata când omul termină de ales pozele
    const p = new URLSearchParams(location.search);
    // Cine vine dintr-o invitație: numărăm click-ul o singură dată per sesiune.
    const ref = p.get("ref");
    if (ref && ref !== deviceId() && !sessionStorage.getItem("bpw.invited")) {
      sessionStorage.setItem("bpw.invited", "1");
      track("invite_click", ref);
    }
    // /wrapped?demo → direct demo-ul (pentru pitch)
    if (p.has("demo")) void showDemo(); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  async function onFiles(list: FileList | null) {
    const files = list ? [...list] : [];
    if (input.current) input.current.value = "";
    if (!files.length) return;
    setError("");
    setProgress(null);
    setPhase("processing");
    try {
      const r = await runPipeline(files, realDeps, loadMoshPeaks(), setProgress);
      setResult(r);
      setPhase("confirm");
    } catch {
      setError("Ceva n-a mers la citirea pozelor. Încearcă cu mai puține poze odată.");
      setPhase("pick");
    }
  }

  function lineupOnly() {
    setResult({
      media: [],
      inWindowMedia: [],
      matches: [],
      signals: [],
      videoPeaks: [],
      stats: realDeps.buildWrappedStats([], [], []),
    });
    setPhase("confirm");
  }

  async function onConfirm(removed: Set<string>, added: SetSlot[], consent: boolean) {
    if (!result) return;
    setPhase("generating");
    setStatus("Îți scriem Wrapped-ul…");
    const matches = applyEdits(result.matches, removed, added);
    const peaks = [...loadMoshPeaks(), ...result.videoPeaks].sort((a, b) => b.score - a.score);
    try {
      const out = await generateStory({
        media: result.media,
        inWindowMedia: result.inWindowMedia,
        matches,
        signals: result.signals,
        peaks,
        buildWrappedStats: realDeps.buildWrappedStats,
        consentImages: consent,
        onStatus: setStatus,
      });
      setSlides(out.slides);
      track("wrapped_generated");
      setPhase("story");
    } catch {
      setError("N-am reușit să generăm Wrapped-ul. Mai încearcă o dată.");
      setPhase("confirm");
    }
  }

  if (phase === "story" && slides.length) {
    return (
      <StoryScreen
        slideData={slides}
        festivalName={META.festivalName}
        nextEdition={META.nextEdition}
        presaleUrl={META.presaleUrl}
        onClose={() => setPhase("pick")}
      />
    );
  }

  if (phase === "processing") return <ProcessingScreen progress={progress} />;
  if (phase === "generating") return <ProcessingScreen progress={{ phase: "done", done: 1, total: 1 }} label={status} />;

  if (phase === "confirm" && result) {
    return (
      <ConfirmScreen
        matches={result.matches}
        inWindowCount={result.inWindowMedia.length}
        totalCount={result.media.length}
        windowLabel={windowLabel()}
        showConsent={AI_IMAGES_ENABLED}
        onDone={onConfirm}
        onBack={() => setPhase("pick")}
      />
    );
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-5 bg-black p-6 text-white">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-fuchsia-400">{META.festivalName} · Wrapped</p>
      <h1 className="text-6xl font-black leading-[0.9]">
        Vara ta,
        <br />
        în cifre.
      </h1>
      <p className="text-lg text-zinc-300">
        Alege pozele și clipurile de la festival. Le citim ora pe telefonul tău și aflăm la ce concerte ai fost.{" "}
        <b className="text-white">Nicio poză nu pleacă de aici.</b>
      </p>
      {error && <p className="rounded-xl bg-red-950 p-3 text-red-200">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => onFiles(e.target.files)}
      />
      <button
        onClick={() => input.current?.click()}
        className="rounded-2xl bg-gradient-to-r from-fuchsia-600 to-orange-500 p-6 text-2xl font-black"
      >
        Alege pozele de la festival
      </button>
      <p className="text-xs text-zinc-500">
        Pe iPhone, alegerea multor poze durează puțin: stai pe ecran. Sfat: în selector, Opțiuni → „Actual”, ca să
        păstrezi ora clipurilor.
      </p>
      <div className="flex gap-2">
        <button onClick={showDemo} className="flex-1 rounded-2xl bg-zinc-900 p-4 font-bold">
          Vezi un demo
        </button>
        <button onClick={lineupOnly} className="flex-1 rounded-2xl bg-zinc-900 p-4 font-bold">
          N-am poze, aleg din lineup
        </button>
      </div>
    </main>
  );
}
