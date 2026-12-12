"use client";

// Fluxul Wrapped: selecție → procesare pe telefon → „Am ghicit bine?” → generare (AI cu fallback) → story.
import dynamic from "next/dynamic";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import ConfirmScreen, { type ConfirmDraft, EMPTY_DRAFT } from "@/components/wrapped/ConfirmScreen";
import ProcessingScreen from "@/components/wrapped/ProcessingScreen";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TimeMatch } from "@/components/wrapped/TimeMatch";
import { ErrorDot, haptic, PrimaryButton, Screen, SecondaryButton, Title } from "@/components/wrapped/ui";
import { AI_IMAGES_ENABLED, fetchWrappedAI, toAnalyzeStats } from "@/lib/ai/client";
import { demoAI } from "@/lib/demoAI";
import { inAppBlocksSharing, isIOSDevice } from "@/lib/inApp";
import { openFilePicker } from "@/lib/picker";
import { keepScreenOn } from "@/lib/wakeLock";
import { crewFromSearch } from "@/lib/wrappedParams";
import { personaFromStats } from "@/lib/ai/personas";
import { DEMO, DEMO_FESTIVAL_LABEL, demoRun, demoSlideAI } from "@/lib/demo";
import type { crewAfterWrapped as CrewAfterWrapped } from "@/lib/crewApi";
import type { EventType } from "@/lib/events";
import { FESTIVAL } from "@/lib/festival";
import { preloadFaceDetector } from "@/lib/media/signals";
import { loadMoshPeaks } from "@/lib/mosh/sessions";
import { buildSlides } from "@/lib/slides";
import { buildStoryExtras } from "@/lib/storyExtras";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { AftrLogo } from "@/components/brand/Logo";
import type { SlideData } from "@/lib/types";
import { DEMO_WRISTBAND_CODE, lookupWristband } from "@/lib/wristband";
import { realDeps } from "@/lib/wrapped/deps";
import { faceWarmer, warmShare, whenIdle } from "@/lib/wrapped/warm";
import { applyEdits, type PipelineResult, type Progress, runPipeline } from "@/lib/wrapped/flow";
import { generateStory, META } from "@/lib/wrapped/story";

// Încărcare la cerere (rețea aglomerată la festival): story-ul (Remotion, ~160 KB gz) și lib/events (supabase-js,
// ~60 KB gz) nu intră în prima încărcare. Le cerem când omul pornește fluxul (efectul pe `phase`), deci sunt gata
// până la final; dacă nu, `loading` arată tot ecranul de generare. O reîncercare la eșec de rețea.
const loadStoryScreen = () =>
  import("@/components/wrapped/StoryScreen").catch(() => import("@/components/wrapped/StoryScreen"));
const StoryScreen = dynamic(loadStoryScreen, {
  loading: () => <ProcessingScreen progress={{ phase: "done", done: 1, total: 1 }} label="Îți scriem Wrapped-ul…" />,
});
const loadEvents = () => import("@/lib/events");
const track = (type: EventType, ref?: string) => void loadEvents().then((e) => e.track(type, ref), () => undefined);
// Crew (lib/crewApi trage tot supabase-js): la cerere. Salvează payload-ul local și intră în fundal în crew-uri.
const loadCrewApi = () => import("@/lib/crewApi");
const crewAfterWrapped = (...a: Parameters<typeof CrewAfterWrapped>) =>
  void loadCrewApi().then((c) => c.crewAfterWrapped(...a), () => undefined);
// CR3: detectorul de fețe (~3,9 MB wasm) pornește la intenție (apăsarea pe „Alege pozele” / pozele alese), nu la
// deschiderea paginii, și nu în avans cu Economizor de date.
const warmFaces = faceWarmer(preloadFaceDetector);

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
  const [extras, setExtras] = useState<StoryExtras | null>(null);
  // c1 (Art. 9.2): story-ul de pe ecran e demo-ul (date fictive) → numele vine cu „exemplu · date simulate”
  const [demoStory, setDemoStory] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<ConfirmDraft>(EMPTY_DRAFT); // ce a ales omul pe „Am ghicit bine?”
  const input = useRef<HTMLInputElement>(null);
  // W1: între „Add” în selectorul iPhone și `change` pot trece 1–2 minute; între timp arătăm ecranul de procesare
  const [preparing, setPreparing] = useState(false);
  const closePicker = useRef<(() => void) | null>(null);
  // W9: procesarea pozelor se oprește când omul pleacă (unmount) sau când ecranul nu mai e cel de procesare
  const abortRef = useRef<AbortController | null>(null);
  // C1: venit de pe butonul „Fă-ți Wrapped-ul” din /crew/CODE → după story, înapoi la crew
  const [crewBack, setCrewBack] = useState<string | null>(null);
  const router = useRouter();
  // ?debug: timpii reali pe telefon (selecție → „Am ghicit bine?”, apăsare → primul slide), pentru testul cu 100 de poze
  const [timing, setTiming] = useState<{ files: number; processMs?: number; generateMs?: number } | null>(null);
  const debug = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");

  async function showDemo() {
    try {
      await buildDemo();
    } catch {
      // ex. un vârf de mosh stricat în localStorage: înapoi la alegere, cu mesaj, nu ecran blocat
      setError("Demo-ul nu a pornit. Mai încearcă o dată.");
      setPhase("pick");
    }
  }

  async function buildDemo() {
    // Date fictive (data/demo-wrapped.json). Dacă telefonul are un vârf real din Mosh Mode, îl punem în demo.
    const run = demoRun(loadMoshPeaks().sort((a, b) => b.score - a.score)[0]);
    const st = run.stats;
    setPhase("generating");
    setStatus("Îți scriem Wrapped-ul…");
    track("wrapped_generated", "demo");
    const local = personaFromStats(st, NO_FACES);
    // Textul AI al demo-ului (date fictive, anonime): ținut 36 h pe telefon; prima dată îl așteptăm până la 9 s
    // (un telefon „rece” răspunde în 4–5 s), altfel merge persona locală (lib/demoAI.ts). W3: cerut mereu pentru
    // statisticile fictive, sub o cheie fără scorul live: o probă în Mosh Mode nu mai răcește demo-ul.
    const ai = await demoAI(run.aiKey, () =>
      fetchWrappedAI(toAnalyzeStats(run.aiStats, personaFromStats(run.aiStats, NO_FACES), NO_FACES)),
    );
    setExtras(buildStoryExtras(st, ai?.persona ?? local, DEMO_FESTIVAL_LABEL)); // eticheta în pastila fiecărui slide
    setDemoStory(true); // …și în footer-ul PNG-urilor și în textul de share (festivalName pentru StoryScreen)
    crewAfterWrapped(st, ai?.persona ?? local, { demo: true }); // Crew: payload demo doar local, nu intră în crew-uri reale
    setSlides(
      buildSlides(st, ai?.persona ?? local, demoSlideAI(ai, run.liveMosh), {
        festivalName: DEMO.festivalName,
        nextEdition: DEMO.nextEdition,
        badges: DEMO.badges,
        wristband: lookupWristband(DEMO_WRISTBAND_CODE), // demo = un festivalier complet, cu brățara conectată
      }),
    );
    setPhase("story");
  }

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    setCrewBack(crewFromSearch(location.search)); // eslint-disable-line react-hooks/set-state-in-effect
    // W3: browserul din aplicație (IG, TikTok…) e spus de <InAppBanner> pe ecranul de alegere, nu ca eroare
    // Cine vine dintr-o invitație: numărăm click-ul o singură dată per sesiune.
    const ref = p.get("ref");
    if (ref && !sessionStorage.getItem("bpw.invited")) {
      void loadEvents().then(({ deviceId }) => {
        if (ref === deviceId() || sessionStorage.getItem("bpw.invited")) return;
        sessionStorage.setItem("bpw.invited", "1");
        track("invite_click", ref);
      }, () => undefined);
    }
    // /wrapped?demo → direct demo-ul (pentru pitch)
    if (p.has("demo")) void showDemo();
    // D7: după primul paint, când browserul e liber, aducem exact chunk-urile demo-ului (story/Remotion, events,
    // crew): „Vezi un demo” merge apoi și fără rețea, cât timp tab-ul nu se reîncarcă.
    return whenIdle(() => {
      loadStoryScreen().catch(() => undefined);
      loadEvents().catch(() => undefined);
      loadCrewApi().catch(() => undefined);
      void warmShare(); // fz1: chunk-ul qrcode al PNG-urilor, ca „Distribuie” să nu-l mai aștepte
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- o singură dată, la deschidere

  // preîncărcare: din clipa în care omul a pornit fluxul (poze, lineup sau demo)
  useEffect(() => {
    if (phase === "pick") return;
    loadStoryScreen().catch(() => undefined);
    loadEvents().catch(() => undefined);
  }, [phase]);

  // W4: ecranul aprins cât procesăm și scriem Wrapped-ul (iOS blochează ecranul după 30 s și oprește JS-ul)
  const busy = preparing || phase === "processing" || phase === "generating";
  useEffect(() => (busy ? keepScreenOn() : undefined), [busy]);
  useEffect(() => () => closePicker.current?.(), []);
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (phase !== "processing") abortRef.current?.abort();
  }, [phase]);

  function openPicker() {
    closePicker.current?.();
    closePicker.current = openFilePicker({
      accept: "image/*,video/*",
      multiple: true,
      ios: isIOSDevice(),
      onFiles: (f) => void onFiles(f),
      onPreparing: setPreparing,
    });
    warmFaces(); // CR3: după deschiderea selectorului (gestul rămâne al lui), cât omul alege pozele
  }

  async function onFiles(list: FileList | File[] | null) {
    const files = list ? [...list] : [];
    if (input.current) input.current.value = "";
    if (!files.length) return;
    warmFaces();
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setError("");
    setDraft(EMPTY_DRAFT);
    setProgress(null);
    setPhase("processing");
    try {
      const t0 = performance.now();
      const r = await runPipeline(files, realDeps, loadMoshPeaks(), setProgress, ac.signal);
      if (ac.signal.aborted) return;
      setTiming({ files: files.length, processMs: performance.now() - t0 });
      setResult(r);
      setPhase("confirm");
    } catch {
      if (ac.signal.aborted) return; // W9: oprit de noi (a plecat de pe ecran), nu e o eroare de arătat
      setError("Ceva n-a mers la citirea pozelor. Încearcă cu mai puține poze odată.");
      setPhase("pick");
    }
  }

  function lineupOnly() {
    setError("");
    setDraft(EMPTY_DRAFT);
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

  async function onConfirm(d: ConfirmDraft) {
    if (!result) return;
    setDraft(d);
    setError("");
    setPhase("generating");
    setStatus("Îți scriem Wrapped-ul…");
    const tg = performance.now();
    const matches = applyEdits(result.matches, new Set(d.removed), d.added);
    const peaks = [...loadMoshPeaks(), ...result.videoPeaks].sort((a, b) => b.score - a.score);
    try {
      const out = await generateStory({
        media: result.media,
        inWindowMedia: result.inWindowMedia,
        matches,
        signals: result.signals,
        peaks,
        buildWrappedStats: realDeps.buildWrappedStats,
        consentImages: d.consent,
        wristband: d.wristband,
        onStatus: setStatus,
      });
      setExtras(buildStoryExtras(out.stats, out.persona, META.festivalName));
      setDemoStory(false); // c1: poze sau „Fără poze” (ambele trec pe aici) → numele simplu, ca înainte
      crewAfterWrapped(out.stats, out.persona); // Crew: payload local + intrare în fundal
      setSlides(out.slides);
      track("wrapped_generated");
      setTiming((t) => ({ files: t?.files ?? 0, processMs: t?.processMs, generateMs: performance.now() - tg }));
      setPhase("story");
    } catch {
      // rămânem pe „Am ghicit bine?”, cu alegerile păstrate (draft) și eroarea afișată acolo
      setError("N-am reușit să generăm Wrapped-ul. Alegerile tale sunt păstrate: mai apasă o dată.");
      setPhase("confirm");
    }
  }

  const debugChip =
    debug && timing ? (
      <div className="pointer-events-none fixed top-2 left-2 z-50 rounded-full bg-black/80 px-3 py-1 font-mono text-xs text-[#73F94C]">
        {timing.files} fișiere · procesare {((timing.processMs ?? 0) / 1000).toFixed(1)} s
        {timing.generateMs !== undefined && ` · generare ${(timing.generateMs / 1000).toFixed(1)} s`}
      </div>
    ) : null;

  if (phase === "story" && slides.length) {
    return (
      <>
      {debugChip}
      <StoryScreen
        slideData={slides}
        festivalName={demoStory ? DEMO_FESTIVAL_LABEL : META.festivalName}
        demo={demoStory}
        nextEdition={META.nextEdition}
        presaleUrl={META.presaleUrl}
        extras={extras}
        onClose={() => (crewBack ? router.push(`/crew/${crewBack}`) : setPhase("pick"))}
      />
      </>
    );
  }

  if (phase === "processing") return <ProcessingScreen progress={progress} />;
  if (phase === "pick" && preparing) return <ProcessingScreen progress={null} />;
  if (phase === "generating") return <ProcessingScreen progress={{ phase: "done", done: 1, total: 1 }} label={status} />;

  if (phase === "confirm" && result) {
    return (
      <>
      {debugChip}
      <ConfirmScreen
        matches={result.matches}
        inWindowCount={result.inWindowMedia.length}
        totalCount={result.media.length}
        windowLabel={windowLabel()}
        showConsent={AI_IMAGES_ENABLED}
        initial={draft}
        error={error || undefined}
        onDone={onConfirm}
        onBack={() => {
          setError("");
          setPhase("pick");
        }}
      />
      </>
    );
  }

  // Ecranul de alegere: aceleași piese ca restul ecranelor (design-direction.md): o singură acțiune lime,
  // secundarele „quiet”, eroarea ca card cu punct, textul mic la white/48.
  return (
    <Screen className="flex flex-col justify-between gap-8 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" aria-label="Înapoi la început" className="press -m-2 rounded-xl p-2">
          <AftrLogo height={30} />
        </Link>
        <p className="text-[13px] font-semibold text-white/48">{META.festivalName}</p>
      </header>

      <div className="space-y-6">
        <Title poster>Vara ta, în cifre</Title>
        <InAppBanner otherwise={<TimeMatch />} />
        <p className="max-w-[36ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
          Alege pozele și clipurile de la festival. Punem ora fiecărei poze lângă programul scenelor și aflăm la ce
          concerte ai fost. <b className="font-semibold text-white">Pozele rămân pe telefon.</b>
        </p>
      </div>

      <div className="space-y-3">
        {error && (
          <p role="alert" className="rise edge flex gap-3 rounded-[20px] bg-[#0B1B45] p-4 text-[15px] leading-snug">
            <ErrorDot />
            <span>{error}</span>
          </p>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(e) => onFiles(e.target.files)}
        />
        <PrimaryButton
          onClick={() => {
            haptic();
            openPicker();
          }}
        >
          Alege pozele de la festival
        </PrimaryButton>
        {/* px-4: „Vezi un demo” încape pe un rând și la 360 px (Android), cu 24 px pe laterale se rupea în două */}
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton className="px-4" onClick={showDemo}>
            Vezi un demo
          </SecondaryButton>
          <SecondaryButton className="px-4" onClick={lineupOnly}>
            Fără poze
          </SecondaryButton>
        </div>
        <p className="pt-1 text-[13px] leading-snug text-white/48">
          Pe iPhone, alegerea multor poze durează puțin: stai pe ecran. Sfat: în selector, Opțiuni → „Actual”, ca să
          păstrezi ora clipurilor.
        </p>
      </div>
    </Screen>
  );
}

// ── W3: browserul din aplicație (Instagram, TikTok…) ────────────────────────────────────────────────────────────

/** Aceeași adresă, deschisă în Chrome (Android). */
const chromeIntent = () =>
  `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`;

type InAppKind = "android" | "other" | null;
let inAppKind: InAppKind | undefined; // userAgent-ul nu se schimbă: îl citim o singură dată
const readInApp = (): InAppKind =>
  (inAppKind ??= inAppBlocksSharing() ? (/Android/i.test(navigator.userAgent) ? "android" : "other") : null);
const subscribeNever = () => () => {};

/**
 * Card de informare (nu eroare): acolo story-ul nu se poate salva la final. Ia locul ilustrației, ca butoanele de
 * jos, „Vezi un demo” inclusiv, să rămână pe ecran. Pe server și la hidratare e null (aceeași pagină ca în Safari).
 */
function InAppBanner({ otherwise }: { otherwise: ReactNode }) {
  const kind = useSyncExternalStore(subscribeNever, readInApp, () => null);
  if (!kind) return otherwise;
  return (
    <aside aria-label="Browserul din aplicație" className="edge space-y-3 rounded-[20px] bg-[#0B1B45] p-4">
      <div className="space-y-1">
        <p className="text-[17px] leading-snug font-semibold tracking-[-0.01em]">Ești în browserul din aplicație</p>
        <p className="text-[15px] leading-snug text-pretty text-white/65">Aici nu vei putea salva story-ul la final.</p>
      </div>
      {kind === "android" ? (
        <SecondaryButton
          type="button"
          className="h-11"
          onClick={() => {
            haptic();
            location.href = chromeIntent();
          }}
        >
          Deschide în browser
        </SecondaryButton>
      ) : (
        // iOS: nicio adresă nu scoate sigur pagina din aplicație, deci arătăm unde e meniul
        <p className="text-[15px] leading-snug text-pretty">
          Apasă{" "}
          <span className="inline-flex h-6 min-w-8 items-center justify-center rounded-md bg-white/[0.12] px-1.5 align-middle font-bold">
            ⋯
          </span>{" "}
          sus, apoi <span className="whitespace-nowrap">„Deschide în browser”.</span>
        </p>
      )}
    </aside>
  );
}
