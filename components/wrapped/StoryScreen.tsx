"use client";

// Story-ul final: player + Distribuie / Salvează / Presale / Trimite-l gașcii (Task 4 + Task 8).
import { useEffect, useMemo, useState } from "react";
import RemotionStory from "@/components/story/RemotionStory";
import type { StoryExtras } from "@/components/story/remotion/scenes";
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
  extras,
  onClose,
}: {
  slideData: SlideData[];
  festivalName: string;
  nextEdition: string;
  presaleUrl: string;
  /** cu extras → story-ul animat AFTR (Remotion); fără → player-ul simplu */
  extras?: StoryExtras | null;
  onClose: () => void;
}) {
  const slides = useMemo(() => slideData.map((s) => ({ key: s.key, node: <SlideView slide={s} /> })), [slideData]);

  // PNG-urile se pregătesc înainte să apară butonul (share-ul trebuie să plece sincron din click).
  const [files, setFiles] = useState<File[]>([]);
  // „gata" = build-ul s-a terminat (chiar și cu eșec), nu „avem câte un PNG pentru fiecare slide":
  // share.ts sare peste un slide dacă toBlob dă null, iar un singur eșec nu trebuie să blocheze butoanele.
  const [built, setBuilt] = useState(false);
  const [note, setNote] = useState("");
  const [canShare, setCanShare] = useState(true);
  useEffect(() => {
    let alive = true;
    setBuilt(false); // eslint-disable-line react-hooks/set-state-in-effect
    buildStoryFiles(slideData, `Wrapped · ${festivalName}`)
      .then((f) => {
        if (!alive) return;
        setFiles(f);
        // bannerul apare doar în browserele din aplicații (Instagram, TikTok, Facebook), unde share-ul nu merge
        setCanShare(canShareFiles(f.slice(0, 1)) || !IN_APP.test(navigator.userAgent));
      })
      .catch(() => {
        if (alive) setFiles([]);
      })
      .finally(() => {
        if (alive) setBuilt(true);
      });
    return () => {
      alive = false;
    };
  }, [slideData, festivalName]);

  // PNG-ul unui slide, după cheie (dacă un slide a fost sărit, indicii nu mai corespund)
  const fileAt = (i: number) => files.find((f) => f.name === `wrapped-${slideData[i]?.key}.png`);
  const NO_FILE = "N-am putut pregăti imaginea pentru slide-ul ăsta. Fă un screenshot.";

  function onShare(i: number) {
    const one = fileAt(i);
    if (!one) {
      setNote(NO_FILE);
      return;
    }
    const f = [one];
    shareFiles(f, `Wrapped-ul meu de la ${festivalName}`).then((r) => {
      if (r === "shared") track("story_shared");
      if (r === "unsupported") {
        saveToPhotos(f);
        setNote(SAVED);
      }
    });
  }
  function onShareAll() {
    if (!files.length) {
      setNote(NO_FILE);
      return;
    }
    shareFiles(files, `Wrapped-ul meu de la ${festivalName}`).then((r) => {
      if (r === "shared") track("story_shared");
      if (r === "unsupported") {
        saveToPhotos(files);
        setNote(SAVED);
      }
    });
  }
  function onSave(i: number) {
    const one = fileAt(i);
    if (!one) {
      setNote(NO_FILE);
      return;
    }
    saveToPhotos([one]);
    setNote(SAVED);
  }
  function onInvite() {
    shareInvite(deviceId(), `Uite-mi Wrapped-ul de la ${festivalName}. Fă-l și pe-al tău:`).then((r) => {
      if (r === "copied") setNote("Link copiat. Trimite-l pe grup.");
    });
  }

  const ready = built;
  const footer = (i: number) => {
        const last = i === slides.length - 1;
        return (
          <div className="space-y-2">
            {!canShare && (
              <p className="rounded-xl bg-yellow-400 p-3 text-sm font-semibold text-black">
                Pentru share direct, deschide în Safari/Chrome (⋯ → Open in browser).
              </p>
            )}
            {note && <p className="text-center text-sm text-white/90">{note}</p>}
            {/* #21: un singur buton primar (lime) pe ecran; restul quiet, ca în docs/design-direction.md */}
            <div className="flex gap-2">
              <button
                disabled={!ready}
                onClick={() => (last ? onShareAll() : onShare(i))}
                className="press h-[52px] min-w-0 flex-1 rounded-full bg-[#73F94C] px-4 text-[14px] whitespace-nowrap font-extrabold tracking-[0.05em] text-[#001030] uppercase shadow-[inset_0_1px_rgb(255_255_255/.5),inset_0_-1px_rgb(0_0_0/.18),0_10px_24px_-12px_rgb(115_249_76/.55)] disabled:bg-white/15 disabled:text-white/45 disabled:shadow-none"
              >
                {!ready ? "Pregătesc…" : last ? "Distribuie tot" : "Distribuie"}
              </button>
              <button
                disabled={!ready}
                onClick={() => onSave(i)}
                className="press h-[52px] shrink-0 rounded-full bg-gradient-to-b from-white/10 to-white/[0.03] px-4 text-[14px] font-extrabold tracking-[0.05em] uppercase shadow-[inset_0_0_0_1px_rgb(255_255_255/.14)] disabled:opacity-40"
              >
                Salvează
              </button>
              <button
                onClick={onClose}
                aria-label="Închide"
                className="press h-[52px] w-[52px] shrink-0 rounded-full bg-gradient-to-b from-white/10 to-white/[0.03] font-bold shadow-[inset_0_0_0_1px_rgb(255_255_255/.14)]"
              >
                ✕
              </button>
            </div>
            {last && (
              <div className="flex gap-2">
                <a
                  href={presaleUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => track("presale_click")}
                  className="press flex h-11 flex-1 items-center justify-center rounded-full bg-gradient-to-b from-white/10 to-white/[0.03] text-[13px] font-extrabold tracking-[0.05em] uppercase shadow-[inset_0_0_0_1px_rgb(255_255_255/.14)]"
                >
                  Presale {nextEdition}
                </a>
                <button
                  onClick={onInvite}
                  className="press flex h-11 flex-1 items-center justify-center rounded-full bg-gradient-to-b from-white/10 to-white/[0.03] text-[13px] font-extrabold tracking-[0.05em] uppercase shadow-[inset_0_0_0_1px_rgb(255_255_255/.14)]"
                >
                  Trimite-l gașcii
                </button>
              </div>
            )}
          </div>
        );
  };
  if (extras) return <RemotionStory slides={slideData} extras={extras} onIndexChange={() => setNote("")} footer={footer} />;
  return <StoryPlayer slides={slides} onIndexChange={() => setNote("")} footer={footer} />;
}
