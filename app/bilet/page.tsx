"use client";

// Wrapped din bilet (F3): cartonaș (QR → /t/{token} → aici, sau cod scris de mână) → „Brățara știe deja” → story.
// Date SIMULATE (data/tickets-demo.json), fără poze și fără niciun apel AI: textele sunt pre-generate și marcate.
// Refolosește story-ul din /wrapped (StoryScreen, încărcat la cerere) fără să atingă fluxul de acolo.
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import TicketCodeForm from "@/components/ticket/TicketCodeForm";
import TicketIntro from "@/components/ticket/TicketIntro";
import ProcessingScreen from "@/components/wrapped/ProcessingScreen";
import type { EventType } from "@/lib/events";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { SIMULATED_REF } from "@/lib/simulated";
import { loadMoshPeaks } from "@/lib/mosh/sessions";
import { firstOpenOfTicket, ticketHref } from "@/lib/ticketSession";
import { buildTicketStory, type TicketStory } from "@/lib/ticketStory";
import { ticketErrorText } from "@/lib/ticketWrapped";
import type { MoshPeak } from "@/lib/types";

const loadStoryScreen = () =>
  import("@/components/wrapped/StoryScreen").catch(() => import("@/components/wrapped/StoryScreen"));
const StoryScreen = dynamic(loadStoryScreen, {
  loading: () => <ProcessingScreen progress={{ phase: "done", done: 1, total: 1 }} label="Îți scriem Wrapped-ul…" />,
});
// lib/events trage supabase-js: la cerere. track() nu numără nimic în modul QA (?qa).
const track = (type: EventType, ref?: string) =>
  void import("@/lib/events").then((e) => e.track(type, ref), () => undefined);

type Phase = "loading" | "enter" | "intro" | "story";

/** Vârful real din Mosh Mode de pe telefonul ăsta, dacă există (apare pe slide-ul mosh). */
function livePeak(): MoshPeak | null {
  try {
    return loadMoshPeaks().sort((a, b) => b.score - a.score)[0] ?? null;
  } catch {
    return null;
  }
}

function session(): Storage | null {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
}

export default function TicketPage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [story, setStory] = useState<TicketStory | null>(null);
  const [error, setError] = useState("");

  function open(code: string) {
    let t: TicketStory | null = null;
    try {
      t = buildTicketStory(code, livePeak());
    } catch {
      t = null;
    }
    if (!t) {
      setError(ticketErrorText("unknown") ?? "");
      setPhase("enter");
      return;
    }
    setStory(t);
    setError("");
    setPhase("intro");
    try {
      history.replaceState(null, "", ticketHref(location.href, t.ticket.code));
    } catch {}
    if (firstOpenOfTicket(t.ticket.code, session())) track("wrapped_generated", SIMULATED_REF); // biletele sunt simulate: /dashboard le scade (n_demo)
  }

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const code = p.get("cod");
    if (code) {
      open(code); // eslint-disable-line react-hooks/set-state-in-effect -- o singură dată, la deschidere
      return;
    }
    setError(ticketErrorText(p.get("eroare")) ?? "");
    setPhase("enter");
  }, []); // o singură dată, la deschidere

  // story-ul (Remotion, ~160 KB gz) se încarcă cât timp omul citește „Brățara știe deja”
  useEffect(() => {
    if (phase === "intro") loadStoryScreen().catch(() => undefined);
  }, [phase]);

  if (phase === "story" && story) {
    return (
      <StoryScreen
        slideData={story.slides}
        festivalName={story.festivalLabel}
        nextEdition={FESTIVAL_BRAND.nextEdition}
        presaleUrl={FESTIVAL_BRAND.presaleUrl}
        extras={story.extras}
        trackRef={SIMULATED_REF}
        onClose={() => setPhase("intro")}
      />
    );
  }
  if (phase === "intro" && story) {
    return <TicketIntro ticket={story.ticket} festivalName={FESTIVAL_BRAND.name} onStart={() => setPhase("story")} />;
  }
  if (phase === "enter") return <TicketCodeForm festivalName={FESTIVAL_BRAND.name} error={error} onSubmit={open} />;
  return <ProcessingScreen progress={{ phase: "done", done: 1, total: 1 }} label="Citim brățara…" />;
}
