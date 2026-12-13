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
import { DEMO, DEMO_FESTIVAL_LABEL, demoSlideAI } from "@/lib/demo";
import { demoGalleryRun } from "@/lib/demoRandom";
import type { crewAfterWrapped as CrewAfterWrapped } from "@/lib/crewApi";
import type { EventType } from "@/lib/events";
import { FESTIVAL } from "@/lib/festival";
import { preloadFaceDetector } from "@/lib/media/signals";
import { bestMoshPeak, loadMoshPeaks } from "@/lib/mosh/sessions";
import { buildSlides } from "@/lib/slides";
import { expandStory, MAX_CARDS, ORDER } from "@/lib/quizFlow";
import { aiMomentsOf, buildStoryExtras, crewTopOf } from "@/lib/storyExtras";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { AftrLogo } from "@/components/brand/Logo";
import type { SlideData } from "@/lib/types";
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
  // Jury (13 dec): venit din Mosh Mode („Vezi recordul în Wrapped”) → story-ul pornește direct pe cardul mosh
  const [startKey, setStartKey] = useState<string | null>(null);
  // decizia 4 (13 dec): rularea demo curentă; răspunsul AI venit în fundal pentru o rulare veche se ignoră
  const demoRun = useRef(0);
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

  /** `fromMosh`: /wrapped?demo&from=mosh (butonul din Mosh Mode): demo-ul, cu recordul real și pornit pe cardul mosh. */
  async function showDemo(fromMosh = false) {
    try {
      await buildDemo(fromMosh === true);
    } catch {
      // ex. un vârf de mosh stricat în localStorage: înapoi la alegere, cu mesaj, nu ecran blocat
      setError("Demo-ul nu a pornit. Mai încearcă o dată.");
      setPhase("pick");
    }
  }

  async function buildDemo(fromMosh = false) {
    // Date fictive (data/demo-wrapped.json), cu minute pe set și scor de mosh aleatorii la fiecare rulare (puncte 5–6).
    // Victor, 12 dec: în demo scorul e MEREU aleatoriu (35–95), și pe un telefon care are deja un vârf din Mosh Mode;
    // altfel telefonul de repetiție arăta mereu același scor. Vârful real intră doar în Wrapped-ul din poze.
    // Victor, 13 dec: în demo TOTUL e aleatoriu la fiecare rulare (lib/demoRandom): seturi, minute, poze, badge-ul de
    // festivalier, mosh și melodia, badge-urile de noapte, brățara. Galerie fictivă prin pipeline-ul real.
    // Jury (13 dec): din Mosh Mode, recordul REAL de pe telefonul ăsta (scor, g, ora de azi, melodia, sesiunea) intră
    // ca vârf; restul rămâne demo aleatoriu, cu badge-ul de festivalier ales consecvent cu scorul real.
    // Fără record (sau scor sub 1): demo-ul obișnuit, cu mosh aleatoriu, pornit de la început.
    const real = fromMosh ? bestMoshPeak() : null;
    const peak = real && real.score >= 1 ? real : null;
    const run = demoGalleryRun(Math.random, { peak });
    const st = run.stats;
    const runId = ++demoRun.current; // un demo nou (sau închis) = răspunsul AI întârziat al celui vechi se ignoră
    const local = personaFromStats(st, NO_FACES);
    // 13 dec: crew-ul FICTIV al cardului crewtop (porecle din data/, minute aleatorii la fiecare rulare)
    const crewTop = crewTopOf(run.crewTop);
    /**
     * Pune story-ul pe ecran (late = false) sau îl actualizează cu textul AI venit în fundal (late = true, din Mosh
     * Mode). La actualizare: persona rămâne cea locală (cardurile deja văzute nu se schimbă), iar textele AI intră doar
     * pe cardurile la care omul n-a ajuns încă (`ahead`); cardul AI se inserează după cel curent, deci player-ul nu sare.
     */
    let shown: { slides: SlideData[]; extras: StoryExtras } | null = null;
    // decizia 4: din Mosh Mode lăsăm de la început un loc liber în bugetul de 14 carduri pentru cardul AI (care vine
    // în fundal): cardul opțional pe care bugetul l-ar tăia atunci (clock → ontime → firstlast → golden) iese de acum,
    // altfel tăietura ar cădea pe un card dinaintea celui curent și player-ul ar sări
    const FIELD: Record<string, keyof StoryExtras> = { clock: "clock", ontime: "ontime", firstlast: "firstLast", golden: "golden" };
    let omit: (keyof StoryExtras)[] | null = null;
    const show = (
      ai: Awaited<ReturnType<typeof fetchWrappedAI>> | null,
      late: boolean,
      ahead: (key: string) => boolean = () => true,
      keep: (next: { slides: SlideData[]; extras: StoryExtras }) => boolean = () => true,
    ) => {
      // ca în fluxul real: persona AI (primește badge-ul rulării ca sugestie), altfel cea locală. Mosh Pit Menace
      // rămâne legat de scor (≥ 85, personaFromStats): dacă AI-ul îl dă sau îl ia contrar scorului, rămâne persona
      // locală, iar replica AI (scrisă pentru celălalt badge) cade pe textul local.
      const fits = !!ai && (ai.persona === "mosh_pit_menace") === (local === "mosh_pit_menace") && (!late || ai.persona === local);
      const persona = fits && ai ? ai.persona : local;
      const slideAI = demoSlideAI(ai, false);
      // „” = replica n-a trecut verificarea faptelor pe server (/api/analyze): textul local, fără eticheta AI
      const checked = slideAI && (!fits || !slideAI.personaLine) ? { ...slideAI, personaLine: null } : slideAI;
      const aiText =
        checked && late
          ? {
              personaLine: ahead("persona") ? checked.personaLine : null,
              captions: checked.captions && (Object.fromEntries(Object.entries(checked.captions).filter(([k]) => ahead(k))) as typeof checked.captions),
            }
          : checked;
      // juriu, 13 dec: momentele concrete scrise de AI (cardul „Festivalul tău, povestit de AI”), doar dacă au venit
      const aiMoments = ahead("aimoments") ? aiMomentsOf(ai) : undefined;
      const next = {
        // eticheta în pastila fiecărui slide
        extras: { ...buildStoryExtras(st, persona, DEMO_FESTIVAL_LABEL), ...(aiMoments ? { aiMoments } : {}), ...(crewTop ? { crewTop } : {}) },
        slides: buildSlides(st, persona, aiText, {
          festivalName: DEMO.festivalName,
          nextEdition: DEMO.nextEdition,
          badges: run.badges.night,
          otherBadges: run.badges.other,
          wristband: run.wristband, // demo = un festivalier complet, cu brățara conectată (cifre aleatorii)
        }),
      };
      if (fromMosh && !omit) {
        const all = expandStory(next.slides, next.extras).slides.map((sl) => sl.key);
        const room = new Set(expandStory(next.slides, next.extras, MAX_CARDS - 1).slides.map((sl) => sl.key));
        // tot ce bugetul de 13 n-ar păstra iese (și cardurile tăiate deja: altfel ar reveni când iese altul)
        omit = all.length >= MAX_CARDS ? Object.keys(FIELD).filter((k) => !room.has(k)).map((k) => FIELD[k]) : [];
      }
      for (const f of omit ?? []) delete next.extras[f];
      if (!keep(next)) return persona;
      shown = next;
      setExtras(next.extras);
      setDemoStory(true); // …și în footer-ul PNG-urilor și în textul de share (festivalName pentru StoryScreen)
      setSlides(next.slides);
      return persona;
    };
    track("wrapped_generated", "demo");
    // Textul AI pe statisticile fictive ale rulării (anonime, doar cifre): fiecare demo are altele, deci fără cache.
    const askAI = (waitMs?: number) =>
      demoAI("bpw.demoAI.run", () => fetchWrappedAI(toAnalyzeStats(st, local, NO_FACES)), { storage: null, ...(waitMs ? { waitMs } : {}) });

    if (fromMosh) {
      // Victor, 13 dec (decizia 4): din Mosh Mode story-ul pornește IMEDIAT, cu textul local; AI-ul vine în fundal și
      // intră doar dacă omul n-a ajuns încă la cardul AI (altfel inserarea ar muta cardurile de sub el).
      const persona = show(null, false);
      setStartKey(peak ? "mosh" : null);
      crewAfterWrapped(st, persona, { demo: true }); // Crew: payload demo doar local, nu intră în crew-uri reale
      setPhase("story");
      void askAI(30_000).then((ai) => {
        if (!ai || demoRun.current !== runId) return;
        const now = document.querySelector("[data-story-root]")?.getAttribute("data-card") ?? "";
        const rank = (k: string) => (ORDER as readonly string[]).indexOf(k);
        const cur = rank(now);
        if (cur < 0 || cur >= rank("aimoments")) return; // a ajuns deja (sau nu știm unde e): rămâne textul local
        // cardurile până la cel curent (inclusiv) trebuie să rămână aceleași: bugetul de 14 ar putea tăia unul de
        // dinainte când intră cardul AI, iar atunci player-ul ar sări pe alt card → rămâne textul local
        const keys = (x: { slides: SlideData[]; extras: StoryExtras }) => expandStory(x.slides, x.extras).slides.map((sl) => sl.key);
        show(ai, true, (k) => rank(k) > cur, (next) => {
          if (!shown) return false;
          const a = keys(shown);
          const i = a.indexOf(now);
          const b = keys(next);
          return i >= 0 && a.slice(0, i + 1).join() === b.slice(0, i + 1).join();
        });
      });
      return;
    }

    setPhase("generating");
    setStatus("Îți scriem Wrapped-ul…");
    // Îl așteptăm până la 9 s (lib/demoAI.ts); fără net sau peste buget, persona locală.
    const persona = show(await askAI(), false);
    setStartKey(peak ? "mosh" : null);
    crewAfterWrapped(st, persona, { demo: true }); // Crew: payload demo doar local, nu intră în crew-uri reale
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
    // /wrapped?demo&from=mosh → demo-ul cu recordul real din Mosh Mode, pornit pe cardul mosh
    if (p.has("demo")) void showDemo(p.get("from") === "mosh");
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
    const matches = applyEdits(result.matches, new Set(d.removed), d.added, d.swaps, result.inWindowMedia);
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
      // juriu, 13 dec: + momentele AI (cardul „Festivalul tău, povestit de AI”), doar când AI-ul le-a scris
      // 13 dec: fără ping-uri de locație (loadCrewPings, încă fără backend GPS), cardul crew-ului e invitația spre /crew;
      // venit dintr-un crew (crewBack), fără invitație: omul are deja crew
      setExtras({
        ...buildStoryExtras(out.stats, out.persona, META.festivalName),
        ...(out.aiMoments ? { aiMoments: out.aiMoments } : {}),
        ...(crewBack ? {} : { crewInvite: true }),
      });
      setDemoStory(false); // c1: poze sau „Fără poze” (ambele trec pe aici) → numele simplu, ca înainte
      setStartKey(null); // Wrapped-ul real pornește mereu de la primul card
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
        startKey={startKey}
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
        media={result.inWindowMedia}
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
      <WentryBackdrop />
      <header className="wentry-in relative flex items-center justify-between gap-4" style={{ animationDelay: "0.05s" }}>
        <Link href="/" aria-label="Înapoi la început" className="press -m-2 rounded-xl p-2">
          <AftrLogo height={30} />
        </Link>
        <p className="text-[13px] font-semibold text-white/48">{META.festivalName}</p>
      </header>

      <div className="relative space-y-6">
        <Title poster>
          <span className="wentry-word" style={{ animationDelay: "0.12s" }}>Vara</span>{" "}
          <span className="wentry-word" style={{ animationDelay: "0.22s" }}>ta,</span>{" "}
          <span className="wentry-word" style={{ animationDelay: "0.34s" }}>în</span>{" "}
          <span className="wentry-word wentry-word-hot" style={{ animationDelay: "0.44s" }}>cifre</span>
        </Title>
        <div className="wentry-in" style={{ animationDelay: "0.5s" }}>
          <InAppBanner otherwise={<TimeMatch />} />
        </div>
        <p className="wentry-in max-w-[36ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65" style={{ animationDelay: "0.7s" }}>
          Alege pozele și clipurile de la festival. Punem ora fiecărei poze lângă programul scenelor și aflăm la ce
          concerte ai fost. <b className="font-semibold text-white">Pozele rămân pe telefon.</b>
        </p>
      </div>

      <div className="wentry-in relative space-y-3" style={{ animationDelay: "0.85s" }}>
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
        <div className="wentry-cta-wrap relative isolate">
          <PrimaryButton
            className="wentry-cta relative overflow-hidden"
            onClick={() => {
              haptic();
              openPicker();
            }}
          >
            Alege pozele de la festival
          </PrimaryButton>
        </div>
        {/* px-4: „Vezi un demo” încape pe un rând și la 360 px (Android), cu 24 px pe laterale se rupea în două */}
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton className="px-4" onClick={() => void showDemo()}>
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

// ── Ecranul de start: fundal animat + intrări (doar vizual; transform/opacity, prefers-reduced-motion → static) ──

const WENTRY_CSS = `
.wentry-bg{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0}
.wentry-blob{position:absolute;border-radius:50%;will-change:transform}
.wentry-b1{width:120vw;height:120vw;max-width:620px;max-height:620px;left:-45%;top:-18%;background:radial-gradient(closest-side,rgb(238 67 223 / .5),rgb(58 18 96 / .3) 55%,transparent);animation:wentry-drift1 18s ease-in-out infinite alternate}
.wentry-b2{width:110vw;height:110vw;max-width:560px;max-height:560px;right:-50%;top:18%;background:radial-gradient(closest-side,rgb(209 38 150 / .42),rgb(58 18 96 / .25) 60%,transparent);animation:wentry-drift2 22s ease-in-out infinite alternate}
.wentry-b3{width:140vw;height:90vw;max-width:700px;max-height:460px;left:-20%;bottom:-22%;background:radial-gradient(closest-side,rgb(253 127 210 / .30),rgb(238 67 223 / .12) 55%,transparent);animation:wentry-drift3 16s ease-in-out infinite alternate}
.wentry-b4{width:60vw;height:60vw;max-width:300px;max-height:300px;right:-12%;top:-10%;background:radial-gradient(closest-side,rgb(115 249 76 / .14),transparent);animation:wentry-drift2 26s ease-in-out infinite alternate-reverse}
.wentry-grain{position:absolute;inset:0;opacity:.5;background:radial-gradient(120% 80% at 50% 0%,transparent 40%,rgb(0 16 48 / .55)),linear-gradient(180deg,rgb(0 16 48 / .0),rgb(0 16 48 / .35) 45%,rgb(0 16 48 / .0) 70%)}
.wentry-star{position:absolute;width:2px;height:2px;border-radius:50%;background:#fff;box-shadow:0 0 6px #fff;opacity:.15;animation:wentry-twinkle 3.6s ease-in-out infinite}
@keyframes wentry-drift1{0%{transform:translate3d(0,0,0) scale(1)}100%{transform:translate3d(22vw,10vh,0) scale(1.18)}}
@keyframes wentry-drift2{0%{transform:translate3d(0,0,0) scale(1.05)}100%{transform:translate3d(-24vw,-8vh,0) scale(.9)}}
@keyframes wentry-drift3{0%{transform:translate3d(0,0,0) scale(1) rotate(0deg)}100%{transform:translate3d(10vw,-6vh,0) scale(1.15) rotate(8deg)}}
@keyframes wentry-twinkle{0%,100%{opacity:.12;transform:scale(.8)}50%{opacity:.9;transform:scale(1.25)}}
.wentry-in{animation:wentry-rise .8s var(--ease) both}
@keyframes wentry-rise{from{opacity:0;transform:translateY(18px)}}
.wentry-word{display:inline-block;animation:wentry-word .9s cubic-bezier(.2,1.2,.35,1) both}
@keyframes wentry-word{0%{opacity:0;transform:translateY(.45em) rotate(4deg) scale(.92);filter:blur(8px)}60%{filter:blur(0)}100%{opacity:1;transform:none;filter:blur(0)}}
.wentry-word-hot{color:#FD7FD2}
.wentry-cta-wrap::before{content:"";position:absolute;inset:6px 10%;border-radius:999px;background:#73F94C;filter:blur(18px);opacity:.35;z-index:-1;animation:wentry-glow 2.8s ease-in-out 1.6s infinite}
.wentry-cta::after{content:"";position:absolute;top:0;bottom:0;left:0;width:45%;background:linear-gradient(100deg,transparent,rgb(255 255 255 / .75),transparent);transform:translateX(-120%) skewX(-18deg);animation:wentry-shine 3.4s var(--ease) 1.4s infinite;pointer-events:none}
@keyframes wentry-glow{0%,100%{opacity:.25;transform:scale(.94)}50%{opacity:.55;transform:scale(1.04)}}
@keyframes wentry-shine{0%{transform:translateX(-120%) skewX(-18deg)}45%,100%{transform:translateX(330%) skewX(-18deg)}}
@media (prefers-reduced-motion: reduce){
  .wentry-blob,.wentry-star,.wentry-in,.wentry-word,.wentry-cta-wrap::before{animation:none}
  .wentry-cta::after{animation:none;opacity:0}
}
`;

const WENTRY_STARS: [number, number, number][] = [
  [12, 9, 0], [78, 6, 1.1], [64, 15, 2.2], [30, 22, 0.6], [90, 28, 1.8], [8, 40, 2.6], [52, 4, 0.3], [84, 47, 1.4],
];

function WentryBackdrop() {
  return (
    <div aria-hidden className="wentry-bg">
      <style>{WENTRY_CSS}</style>
      <span className="wentry-blob wentry-b1" />
      <span className="wentry-blob wentry-b2" />
      <span className="wentry-blob wentry-b3" />
      <span className="wentry-blob wentry-b4" />
      <span className="wentry-grain" />
      {WENTRY_STARS.map(([x, y, dl]) => (
        <span key={`${x}-${y}`} className="wentry-star" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${dl}s` }} />
      ))}
    </div>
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
