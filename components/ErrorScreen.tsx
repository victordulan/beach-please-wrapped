"use client";

// Ecranul comun pentru error boundaries (app/*/error.tsx, app/global-error.tsx): mesaj prietenos, „Reîncearcă”
// și o ieșire sigură spre Wrapped-ul demo. Nu afișează niciodată mesajul erorii (în producție e oricum generic).
import { useEffect } from "react";
import { Eyebrow, PrimaryButton, Screen, Title } from "@/components/wrapped/ui";

export const DEMO_HREF = "/wrapped?demo";

export default function ErrorScreen({
  error,
  retry,
  title = "S-a blocat ceva",
  line = "Nu e vina ta. Mai încearcă o dată sau uită-te la Wrapped-ul demo.",
}: {
  error: unknown;
  retry: () => void;
  title?: string;
  line?: string;
}) {
  useEffect(() => {
    // doar în consola telefonului, pentru depanare; digest-ul leagă eroarea de logul de pe server
    console.error(error);
  }, [error]);

  return (
    <Screen className="flex flex-col justify-center gap-6 px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="rise space-y-3">
        <Eyebrow>Hopa</Eyebrow>
        <Title>{title}</Title>
      </div>
      <p className="text-[17px] leading-relaxed text-white/75">{line}</p>
      <PrimaryButton onClick={() => retry()}>Reîncearcă</PrimaryButton>
      {/* <a>, nu <Link>: reîncărcare completă, ca să nu rămână nimic din starea care a crăpat */}
      <a
        href={DEMO_HREF}
        className="press block w-full rounded-full px-6 py-4 text-center text-lg font-semibold text-white/80 ring-1 ring-white/20 ring-inset"
      >
        Vezi Wrapped-ul demo
      </a>
    </Screen>
  );
}
