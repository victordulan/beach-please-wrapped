"use client";

// Wrapped din bilet (F3): cartonaș (QR → /t/{token} → aici, sau cod scris de mână) → „Brățara știe deja” → story.
// Date SIMULATE (data/tickets-demo.json), fără poze și fără niciun apel AI: textele sunt pre-generate și marcate.
// Refolosește story-ul din /wrapped (StoryScreen, încărcat la cerere) fără să atingă fluxul de acolo.
//
// B (noaptea de 13 dec): aceeași pagină primește și sesiunea AFTR exportată de aplicația iOS („Importă sesiunea
// AFTR”, fișier JSON local) sau exemplul local „Simulare GPS”. Fișierul se citește în browser și nu pleacă nicăieri
// (nici în URL, nici la server). Biletul, GPS-ul și simularea sunt surse alternative: nu se adună.
// B3: `?sesiune=<ref>` (venit din „Vezi scorul în Wrapped” de pe /mosh) leagă scorul sesiunii tocmai încheiate;
// fără referință, recordul de pe telefon se recitește la „Vezi Wrapped-ul”.
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import StagePreview from "@/components/ticket/StagePreview";
import TicketCodeForm from "@/components/ticket/TicketCodeForm";
import TicketIntro from "@/components/ticket/TicketIntro";
import ProcessingScreen from "@/components/wrapped/ProcessingScreen";
import simulation from "@/data/aftr-simulare-gps.json";
import { type AftrSession, parseAftrSession } from "@/lib/aftrSession";
import type { EventType } from "@/lib/events";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { buildIntervalStory, buildTicketIntervalStory } from "@/lib/gpsStory";
import { SIMULATED_REF } from "@/lib/simulated";
import { loadMoshPeaks } from "@/lib/mosh/sessions";
import { pickWrappedPeak, type WrappedPeak } from "@/lib/moshRef";
import { type StageTimeSummary, stageTimeOfSession, stageTimeOfTicket } from "@/lib/stageTime";
import { stageView } from "@/lib/stageView";
import { firstOpenOfTicket, ticketHref } from "@/lib/ticketSession";
import { buildTicketStory, type TicketStory } from "@/lib/ticketStory";
import { ticketErrorText } from "@/lib/ticketWrapped";
import type { SlideData } from "@/lib/types";
import type { StoryExtras } from "@/components/story/remotion/scenes";

const loadStoryScreen = () =>
  import("@/components/wrapped/StoryScreen").catch(() => import("@/components/wrapped/StoryScreen"));
const StoryScreen = dynamic(loadStoryScreen, {
  loading: () => <ProcessingScreen progress={{ phase: "done", done: 1, total: 1 }} label="Îți scriem Wrapped-ul…" />,
});
// lib/events trage supabase-js: la cerere. track() nu numără nimic în modul QA (?qa).
const track = (type: EventType, ref?: string) =>
  void import("@/lib/events").then((e) => e.track(type, ref), () => undefined);

type Phase = "loading" | "enter" | "intro" | "story" | "stage";
type Imported = { session: AftrSession; summary: StageTimeSummary; example: boolean };
type Built = { slides: SlideData[]; extras: StoryExtras; festivalLabel: string };

function store(kind: "local" | "session"): Storage | null {
  try {
    return kind === "local" ? localStorage : sessionStorage;
  } catch {
    return null;
  }
}

/** Scorul Mosh pentru Wrapped, recitit acum: sesiunea din referință, altfel recordul, altfel nimic. */
function currentPeak(ref: string | null): WrappedPeak {
  try {
    return pickWrappedPeak(ref, loadMoshPeaks(), store("local"));
  } catch {
    return { kind: null, peak: null };
  }
}

/** Povestea biletului în B: cardul „Scena ta” din scanări, fără ghicitoarea „ultima poză”, scorul ales acum. */
// Minutele pe seturi = suprapunerea calculată (stageTime), aceleași pe toate cardurile și în nota „Scena ta”.
function ticketStory(code: string, ref: string | null): (TicketStory & Built) | null {
  const pick = currentPeak(ref);
  const t = buildTicketStory(code, pick.peak);
  if (!t) return null;
  const st = stageTimeOfTicket(t.ticket);
  const b = buildTicketIntervalStory(t.ticket, st.omit ? null : st, pick);
  return { ...t, stats: b.stats, slides: b.slides, extras: b.extras, festivalLabel: b.festivalLabel };
}

export default function TicketPage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [story, setStory] = useState<TicketStory | null>(null);
  const [built, setBuilt] = useState<Built | null>(null);
  const [imported, setImported] = useState<Imported | null>(null);
  const [error, setError] = useState("");
  const [importError, setImportError] = useState("");
  const [ref, setRef] = useState<string | null>(null);

  function open(code: string) {
    let t: TicketStory | null = null;
    try {
      t = ticketStory(code, ref);
    } catch {
      t = null;
    }
    if (!t) {
      setError(ticketErrorText("unknown") ?? "");
      setPhase("enter");
      return;
    }
    setStory(t);
    setImported(null);
    setError("");
    setImportError("");
    setPhase("intro");
    try {
      history.replaceState(null, "", ticketHref(location.href, t.ticket.code));
    } catch {}
    if (firstOpenOfTicket(t.ticket.code, store("session"))) track("wrapped_generated", SIMULATED_REF); // biletele sunt simulate: /dashboard le scade (n_demo)
  }

  function startTicket() {
    if (!story) return;
    // recitim scorul acum: Mosh se poate fi jucat între timp în alt tab
    const t = ticketStory(story.ticket.code, ref) ?? story;
    setBuilt({ slides: t.slides, extras: t.extras, festivalLabel: t.festivalLabel });
    setPhase("story");
  }

  function importText(text: string, example = false) {
    const r = parseAftrSession(text);
    if (!r.ok) {
      setImportError(r.error);
      setError("");
      setPhase("enter");
      return;
    }
    const st = stageTimeOfSession(r.session);
    if (st.omit) {
      setImportError("Sesiunea nu are nicio vizită validă în fereastra festivalului, așa că nu avem ce arăta.");
      setError("");
      setPhase("enter");
      return;
    }
    setImported({ session: r.session, summary: st, example });
    setStory(null);
    setError("");
    setImportError("");
    setPhase("stage");
  }

  function startImported() {
    if (!imported || imported.session.festivalId !== "bp2026") return;
    const s = imported.summary;
    const g = buildIntervalStory(s, { source: imported.session.source, pick: currentPeak(ref) });
    setBuilt({ slides: g.slides, extras: g.extras, festivalLabel: g.festivalLabel });
    setPhase("story");
  }

  function removeImported() {
    setImported(null);
    setBuilt(null);
    setError("");
    setPhase("enter");
  }

  function boot() {
    const p = new URLSearchParams(location.search);
    const r = p.get("sesiune");
    const okRef = r && /^[a-z0-9]{8}$/.test(r) ? r : null;
    setRef(okRef);
    const code = p.get("cod");
    if (!code) {
      setError(ticketErrorText(p.get("eroare")) ?? "");
      setPhase("enter");
      return;
    }
    let t: TicketStory | null = null;
    try {
      t = ticketStory(code, okRef);
    } catch {
      t = null;
    }
    if (!t) {
      setError(ticketErrorText("unknown") ?? "");
      setPhase("enter");
      return;
    }
    setStory(t);
    setPhase("intro");
    try {
      history.replaceState(null, "", ticketHref(location.href, t.ticket.code));
    } catch {}
    if (firstOpenOfTicket(t.ticket.code, store("session"))) track("wrapped_generated", SIMULATED_REF); // biletele sunt simulate: /dashboard le scade (n_demo)
  }

  useEffect(() => {
    boot(); // eslint-disable-line react-hooks/set-state-in-effect -- o singură dată, la deschidere (URL-ul e doar în browser)
  }, []); // o singură dată, la deschidere

  // ecran nou = de sus: butonul de import e jos în formular, iar previzualizarea s-ar deschide derulată
  useEffect(() => {
    if (phase === "stage" || phase === "intro" || phase === "enter") window.scrollTo(0, 0);
  }, [phase]);

  // story-ul (Remotion, ~160 KB gz) se încarcă cât timp omul citește „Brățara știe deja” / „Timp pe scene”
  useEffect(() => {
    if (phase === "intro" || phase === "stage") loadStoryScreen().catch(() => undefined);
  }, [phase]);

  if (phase === "story" && built) {
    return (
      <StoryScreen
        slideData={built.slides}
        festivalName={built.festivalLabel}
        nextEdition={FESTIVAL_BRAND.nextEdition}
        presaleUrl={FESTIVAL_BRAND.presaleUrl}
        extras={built.extras}
        onClose={() => setPhase(imported ? "stage" : "intro")}
      />
    );
  }
  if (phase === "stage" && imported) {
    const isTest = imported.session.festivalId === "test";
    return (
      <StagePreview
        view={stageView(imported.summary, { example: imported.example })}
        festivalName={isTest ? "Zonă de test" : FESTIVAL_BRAND.name}
        onStart={isTest ? undefined : startImported}
        onRemove={removeImported}
      />
    );
  }
  if (phase === "intro" && story) {
    const st = stageTimeOfTicket(story.ticket);
    return (
      <TicketIntro
        ticket={story.ticket}
        festivalName={FESTIVAL_BRAND.name}
        stage={st.omit ? undefined : stageView(st, { privacy: "" })}
        onStart={startTicket}
      />
    );
  }
  if (phase === "enter")
    return (
      <TicketCodeForm
        festivalName={FESTIVAL_BRAND.name}
        error={error}
        importError={importError}
        onSubmit={open}
        onImport={(text, size) => {
          if (size > 1024 * 1024 || !text) {
            setImportError(size > 1024 * 1024 ? "Fișierul e prea mare pentru o sesiune AFTR." : "Fișierul nu s-a putut citi.");
            setError("");
            return;
          }
          importText(text);
        }}
        onSimulation={() => importText(JSON.stringify(simulation), true)}
        fromPit={!!ref}
      />
    );
  return <ProcessingScreen progress={{ phase: "done", done: 1, total: 1 }} label="Citim brățara…" />;
}
