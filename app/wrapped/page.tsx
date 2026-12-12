"use client";

import { useMemo, useState } from "react";
import SlideView from "@/components/story/SlideView";
import StoryPlayer from "@/components/story/StoryPlayer";
import { personaFromStats } from "@/lib/ai/personas";
import { DEMO } from "@/lib/demo";
import { loadMoshPeaks } from "@/lib/mosh/sessions";
import { buildSlides } from "@/lib/slides";
import type { WrappedStats } from "@/lib/types";

type Phase = "pick" | "story";

export default function WrappedPage() {
  const [phase, setPhase] = useState<Phase>("pick");
  const [stats, setStats] = useState<WrappedStats | null>(null);

  function showDemo() {
    // Dacă telefonul are un vârf real din Mosh Mode, îl punem în demo.
    const live = loadMoshPeaks().sort((a, b) => b.score - a.score)[0];
    setStats({ ...DEMO.stats, topMosh: live ?? DEMO.stats.topMosh });
    setPhase("story");
  }

  const slides = useMemo(() => {
    if (!stats) return [];
    const persona = personaFromStats(stats, { selfieShare: 0, groupShare: 0, facesAvailable: false });
    return buildSlides(stats, persona, null, {
      festivalName: DEMO.festivalName,
      nextEdition: DEMO.nextEdition,
      badges: DEMO.badges,
    }).map((s) => ({ key: s.key, node: <SlideView slide={s} /> }));
  }, [stats]);

  if (phase === "story" && slides.length) {
    return (
      <StoryPlayer
        slides={slides}
        footer={(i) =>
          i === slides.length - 1 ? (
            <div className="flex gap-2">
              <a
                href={DEMO.presaleUrl}
                target="_blank"
                rel="noreferrer"
                className="flex-1 rounded-2xl bg-white p-4 text-center text-lg font-black text-black"
              >
                Presale {DEMO.nextEdition}
              </a>
              <button onClick={() => setPhase("pick")} className="rounded-2xl bg-white/15 p-4 font-bold">
                Înapoi
              </button>
            </div>
          ) : null
        }
      />
    );
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-5 bg-black p-6 text-white">
      <h1 className="text-5xl font-black leading-none">
        Wrapped-ul
        <br />
        tău
      </h1>
      <p className="text-lg text-zinc-300">
        Alege pozele și clipurile de la festival. Le citim doar ora, pe telefonul tău. Nicio poză nu pleacă de aici.
      </p>
      <button disabled className="rounded-2xl bg-zinc-800 p-6 text-2xl font-black text-zinc-500">
        Alege pozele (în curând)
      </button>
      <button
        onClick={showDemo}
        className="rounded-2xl bg-gradient-to-r from-fuchsia-600 to-orange-500 p-6 text-2xl font-black"
      >
        Vezi un Wrapped demo
      </button>
    </main>
  );
}
