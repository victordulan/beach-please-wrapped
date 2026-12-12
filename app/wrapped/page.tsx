"use client";

import { useEffect, useMemo, useState } from "react";
import SlideView from "@/components/story/SlideView";
import StoryPlayer from "@/components/story/StoryPlayer";
import { fetchWrappedAI, toAnalyzeStats } from "@/lib/ai/client";
import { personaFromStats } from "@/lib/ai/personas";
import type { WrappedAI } from "@/lib/ai/schema";
import { DEMO } from "@/lib/demo";
import { deviceId, track } from "@/lib/events";
import { loadMoshPeaks } from "@/lib/mosh/sessions";
import { buildStoryFiles, canShareFiles, saveToPhotos, shareFiles, shareInvite } from "@/lib/share";
import { buildSlides } from "@/lib/slides";
import type { WrappedStats } from "@/lib/types";

type Phase = "pick" | "loading" | "story";
const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };
const AI_WAIT_MS = 9000; // după atât pornim story-ul cu textele locale

export default function WrappedPage() {
  const [phase, setPhase] = useState<Phase>("pick");
  const [stats, setStats] = useState<WrappedStats | null>(null);
  const [ai, setAi] = useState<WrappedAI | null>(null);

  async function showDemo() {
    // Dacă telefonul are un vârf real din Mosh Mode, îl punem în demo.
    const live = loadMoshPeaks().sort((a, b) => b.score - a.score)[0];
    const st = { ...DEMO.stats, topMosh: live ?? DEMO.stats.topMosh };
    setPhase("loading");
    track("wrapped_generated");
    // La AI pleacă doar statistici anonime. Dacă nu răspunde la timp, mergem cu textele locale.
    const req = toAnalyzeStats(st, personaFromStats(st, NO_FACES), NO_FACES);
    const res = await Promise.race([
      fetchWrappedAI(req),
      new Promise<null>((r) => setTimeout(() => r(null), AI_WAIT_MS)),
    ]);
    setAi(res);
    setStats(st);
    setPhase("story");
  }

  const slideData = useMemo(() => {
    if (!stats) return [];
    const persona = ai?.persona ?? personaFromStats(stats, NO_FACES);
    const text = ai ? { personaLine: ai.personaLine, captions: ai.captions } : null;
    return buildSlides(stats, persona, text, {
      festivalName: DEMO.festivalName,
      nextEdition: DEMO.nextEdition,
      badges: DEMO.badges,
    });
  }, [stats, ai]);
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
      // bannerul apare doar în browserele din aplicații (Instagram, TikTok, Facebook), unde share-ul nu merge
      setCanShare(canShareFiles(f.slice(0, 1)) || !/Instagram|FBAN|FBAV|TikTok|musical_ly|Snapchat/i.test(navigator.userAgent));
    });
    return () => {
      alive = false;
    };
  }, [slideData]);

  function onShare(i: number) {
    const f = files[i] ? [files[i]] : [];
    shareFiles(f, `Wrapped-ul meu de la ${DEMO.festivalName}`).then((r) => {
      if (r === "shared") track("story_shared");
      if (r === "unsupported") {
        saveToPhotos(f);
        setNote("Salvat. Deschide Instagram → Story → alege din galerie.");
      }
    });
  }
  // Cine vine dintr-o invitație: numărăm click-ul o singură dată per sesiune (K-factor pentru dashboard).
  useEffect(() => {
    const ref = new URLSearchParams(location.search).get("ref");
    if (ref && ref !== deviceId() && !sessionStorage.getItem("bpw.invited")) {
      sessionStorage.setItem("bpw.invited", "1");
      track("invite_click", ref);
    }
  }, []);

  function onInvite() {
    shareInvite(deviceId(), `Uite-mi Wrapped-ul de la ${DEMO.festivalName}. Fă-l și pe-al tău:`).then((r) => {
      if (r === "copied") setNote("Link copiat. Trimite-l pe grup.");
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
                onClick={() => track("presale_click")}
                className="block rounded-2xl bg-white p-4 text-center text-lg font-black text-black"
              >
                Presale {DEMO.nextEdition}
              </a>
            )}
            {i === slides.length - 1 && (
              <button
                onClick={onInvite}
                className="block w-full rounded-2xl border-2 border-white p-4 text-center text-lg font-black"
              >
                Trimite-l gașcii
              </button>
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

  if (phase === "loading") {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-black p-6 text-center text-white">
        <div className="h-14 w-14 animate-spin rounded-full border-4 border-white/20 border-t-fuchsia-500" />
        <p className="text-2xl font-black">Îți scriem Wrapped-ul…</p>
        <p className="text-sm text-zinc-400">Textele sunt generate cu AI, doar din statistici. Fără poze.</p>
      </main>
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
