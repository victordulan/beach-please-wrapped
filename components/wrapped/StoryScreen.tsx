"use client";

// Story-ul final: player + Distribuie / Salvează / Presale / Trimite-l gașcii (Task 4 + Task 8).
import { useEffect, useMemo, useState } from "react";
import SlideView from "@/components/story/SlideView";
import StoryPlayer from "@/components/story/StoryPlayer";
import { deviceId, track } from "@/lib/events";
import { buildStoryFiles, canShareFiles, saveToPhotos, shareFiles, shareInvite } from "@/lib/share";
import type { SlideData } from "@/lib/types";

const IN_APP = /Instagram|FBAN|FBAV|TikTok|musical_ly|Snapchat/i;
const SAVED = "Salvat. Deschide Instagram → Story → alege din galerie.";

export default function StoryScreen({
  slideData,
  festivalName,
  nextEdition,
  presaleUrl,
  onClose,
}: {
  slideData: SlideData[];
  festivalName: string;
  nextEdition: string;
  presaleUrl: string;
  onClose: () => void;
}) {
  const slides = useMemo(() => slideData.map((s) => ({ key: s.key, node: <SlideView slide={s} /> })), [slideData]);

  // PNG-urile se pregătesc înainte să apară butonul (share-ul trebuie să plece sincron din click).
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [canShare, setCanShare] = useState(true);
  useEffect(() => {
    let alive = true;
    buildStoryFiles(slideData, `Wrapped · ${festivalName}`).then((f) => {
      if (!alive) return;
      setFiles(f);
      // bannerul apare doar în browserele din aplicații (Instagram, TikTok, Facebook), unde share-ul nu merge
      setCanShare(canShareFiles(f.slice(0, 1)) || !IN_APP.test(navigator.userAgent));
    });
    return () => {
      alive = false;
    };
  }, [slideData, festivalName]);

  function onShare(i: number) {
    const f = files[i] ? [files[i]] : [];
    shareFiles(f, `Wrapped-ul meu de la ${festivalName}`).then((r) => {
      if (r === "shared") track("story_shared");
      if (r === "unsupported") {
        saveToPhotos(f);
        setNote(SAVED);
      }
    });
  }
  function onShareAll() {
    shareFiles(files, `Wrapped-ul meu de la ${festivalName}`).then((r) => {
      if (r === "shared") track("story_shared");
      if (r === "unsupported") {
        saveToPhotos(files);
        setNote(SAVED);
      }
    });
  }
  function onSave(i: number) {
    if (!files[i]) return;
    saveToPhotos([files[i]]);
    setNote(SAVED);
  }
  function onInvite() {
    shareInvite(deviceId(), `Uite-mi Wrapped-ul de la ${festivalName}. Fă-l și pe-al tău:`).then((r) => {
      if (r === "copied") setNote("Link copiat. Trimite-l pe grup.");
    });
  }

  const ready = files.length === slides.length;
  return (
    <StoryPlayer
      slides={slides}
      onIndexChange={() => setNote("")}
      footer={(i) => {
        const last = i === slides.length - 1;
        return (
          <div className="space-y-2">
            {!canShare && (
              <p className="rounded-xl bg-yellow-400 p-3 text-sm font-semibold text-black">
                Pentru share direct, deschide în Safari/Chrome (⋯ → Open in browser).
              </p>
            )}
            {note && <p className="text-center text-sm text-white/90">{note}</p>}
            {last && (
              <a
                href={presaleUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => track("presale_click")}
                className="block rounded-2xl bg-white p-4 text-center text-lg font-black text-black"
              >
                Presale {nextEdition}
              </a>
            )}
            {last && (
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
                onClick={() => (last ? onShareAll() : onShare(i))}
                className="flex-1 rounded-2xl bg-white/90 p-4 text-lg font-black text-black disabled:opacity-40"
              >
                {!ready ? "Pregătesc…" : last ? "Distribuie tot" : "Distribuie"}
              </button>
              <button
                disabled={!ready}
                onClick={() => onSave(i)}
                className="rounded-2xl bg-white/15 p-4 font-bold disabled:opacity-40"
              >
                Salvează
              </button>
              <button onClick={onClose} aria-label="Închide" className="rounded-2xl bg-white/15 p-4 font-bold">
                ✕
              </button>
            </div>
          </div>
        );
      }}
    />
  );
}
