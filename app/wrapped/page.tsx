"use client";

import { useEffect, useMemo, useState } from "react";
import SlideView from "@/components/story/SlideView";
import StoryPlayer from "@/components/story/StoryPlayer";
import { personaFromStats } from "@/lib/ai/personas";
import { DEMO } from "@/lib/demo";
import { loadMoshPeaks } from "@/lib/mosh/sessions";
import { buildStoryFiles, canShareFiles, saveToPhotos, shareFiles } from "@/lib/share";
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

  const slideData = useMemo(() => {
    if (!stats) return [];
    const persona = personaFromStats(stats, { selfieShare: 0, groupShare: 0, facesAvailable: false });
    return buildSlides(stats, persona, null, {
      festivalName: DEMO.festivalName,
      nextEdition: DEMO.nextEdition,
      badges: DEMO.badges,
    });
  }, [stats]);
  const slides = useMemo(() => slideData.map((s) => ({ key: s.key, node: <SlideView slide={s} /> })), [slideData]);

  // PNG-urile se pregătesc înainte să apară butonul (share-ul trebuie să plece sincron din click).
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [canShare, setCanShare] = useState(true);
  useEffect(() => {
    if (!slideData.length) return;
    let alive = true;
    buildStoryFiles(slideData, `Wrapped · ${DEMO.festivalName}`).then((f) => {
      if (!alive) return;
      setFiles(f);
      setCanShare(canShareFiles(f.slice(0, 1)));
    });
    return () => {
      alive = false;
    };
  }, [slideData]);

  function onShare(i: number) {
    const f = files[i] ? [files[i]] : [];
    shareFiles(f, `Wrapped-ul meu de la ${DEMO.festivalName}`).then((r) => {
      if (r === "unsupported") {
        saveToPhotos(f);
        setNote("Salvat. Deschide Instagram → Story → alege din galerie.");
      }
    });
  }
  function onSave(i: number) {
    if (!files[i]) return;
    saveToPhotos([files[i]]);
    setNote("Salvat. Deschide Instagram → Story → alege din galerie.");
  }

  if (phase === "story" && slides.length) {
    const ready = files.length === slides.length;
    return (
      <StoryPlayer
        slides={slides}
        onIndexChange={() => setNote("")}
        footer={(i) => (
          <div className="space-y-2">
            {!canShare && (
              <p className="rounded-xl bg-yellow-400 p-3 text-sm font-semibold text-black">
                Pentru share direct, deschide în Safari/Chrome (⋯ → Open in browser).
              </p>
            )}
            {note && <p className="text-center text-sm text-white/90">{note}</p>}
            {i === slides.length - 1 && (
              <a
                href={DEMO.presaleUrl}
                target="_blank"
                rel="noreferrer"
                className="block rounded-2xl bg-white p-4 text-center text-lg font-black text-black"
              >
                Presale {DEMO.nextEdition}
              </a>
            )}
            <div className="flex gap-2">
              <button
                disabled={!ready}
                onClick={() => onShare(i)}
                className="flex-1 rounded-2xl bg-white/90 p-4 text-lg font-black text-black disabled:opacity-40"
              >
                {ready ? "Distribuie" : "Pregătesc…"}
              </button>
              <button
                disabled={!ready}
                onClick={() => onSave(i)}
                className="rounded-2xl bg-white/15 p-4 font-bold disabled:opacity-40"
              >
                Salvează
              </button>
              <button onClick={() => setPhase("pick")} className="rounded-2xl bg-white/15 p-4 font-bold">
                ✕
              </button>
            </div>
          </div>
        )}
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
