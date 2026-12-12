"use client";

// Story-ul final: player + Distribuie / Salvează / Presale / Trimite-l gașcii (Task 4 + Task 8).
import { useEffect, useMemo, useState } from "react";
import RemotionStory from "@/components/story/RemotionStory";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import SlideView from "@/components/story/SlideView";
import StoryPlayer from "@/components/story/StoryPlayer";
import { deviceId, track } from "@/lib/events";
import { isLastStoryIndex, storyFileName } from "@/lib/quizFlow";
import { buildStoryFiles, canShareFiles, isInAppBrowser, SAVE_HINT, type SaveResult, saveToPhotos, shareFiles, shareInvite } from "@/lib/share";
import type { SlideData } from "@/lib/types";

const SAVED = "Salvat. Deschide Instagram → Story → alege din galerie.";
// W2/W7: nota după rezultatul real, nu „Salvat.” orbește (foaie închisă = nimic; browser din aplicație = deschide în Safari/Chrome)
const SAVE_DONE: Record<SaveResult, string> = {
  sheet: SAVED,
  downloaded: SAVE_HINT.download,
  cancelled: "",
  unsupported: SAVE_HINT.inapp,
};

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
    // #24: PNG-urile (canvas) se desenează după ce intră primul slide, nu peste animația lui:
    // pe un Android mediu, desenul ținea firul principal ocupat 150–300 ms exact la intro.
    const idle = (cb: () => void) => {
      if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(cb, { timeout: 2500 });
      else setTimeout(cb, 300); // Safari: fără requestIdleCallback
    };
    new Promise<void>((r) => window.setTimeout(() => idle(() => r()), 1200))
      .then(() => (alive ? buildStoryFiles(slideData, `Wrapped · ${festivalName}`) : []))
      .then((f) => {
        if (!alive) return;
        setFiles(f);
        // bannerul apare doar în browserele din aplicații (Instagram, TikTok, Facebook), unde share-ul nu merge
        setCanShare(canShareFiles(f.slice(0, 1)) || !isInAppBrowser());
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
  // indexul slides.length = rezumatul (wrapped-rezumat.png, ultimul fișier), vezi lib/quizFlow
  const fileAt = (i: number) => files.find((f) => f.name === storyFileName(slideData, i));
  const NO_FILE = "N-am putut pregăti imaginea pentru slide-ul ăsta. Fă un screenshot.";

  // sincron din click (sau din fallback-ul share-ului): hint-ul imediat, apoi nota după rezultatul real
  function save(f: File[]) {
    const p = saveToPhotos(f);
    setNote(SAVE_HINT[p.via]);
    void p.then((r) => setNote(SAVE_DONE[r]));
  }

  function onShare(i: number) {
    const one = fileAt(i);
    if (!one) {
      setNote(NO_FILE);
      return;
    }
    const f = [one];
    shareFiles(f, `Wrapped-ul meu de la ${festivalName}`).then((r) => {
      if (r === "shared") track("story_shared");
      if (r === "unsupported") save(f);
    });
  }
  function onShareAll() {
    if (!files.length) {
      setNote(NO_FILE);
      return;
    }
    shareFiles(files, `Wrapped-ul meu de la ${festivalName}`).then((r) => {
      if (r === "shared") track("story_shared");
      if (r === "unsupported") save(files);
    });
  }
  function onSave(i: number) {
    const one = fileAt(i);
    if (!one) {
      setNote(NO_FILE);
      return;
    }
    save([one]);
  }
  function onInvite() {
    const p = shareInvite(deviceId(), `Uite-mi Wrapped-ul de la ${festivalName}. Fă-l și pe-al tău:`);
    void p.then((r) => {
      if (r === "copied") setNote("Link copiat. Trimite-l pe grup.");
      // S2: WebView fără share și fără clipboard → linkul pe ecran, să-l copieze de mână
      if (r === "failed") setNote(`Copiază linkul și trimite-l pe grup: ${p.url}`);
    });
  }

  const ready = built;
  const footer = (i: number) => {
        const last = isLastStoryIndex(i, slides.length);
        // W1: pe „Rezumatul tău” (i = slides.length) se distribuie doar cardul-rezumat, nu tot story-ul
        const all = last && i < slides.length;
        return (
          <div className="space-y-2">
            {!canShare && (
              <p className="rounded-[20px] bg-white/[0.06] p-3 text-[14px] leading-snug text-white/80 shadow-[inset_0_0_0_1px_rgb(255_255_255/.09)]">
                Ca să trimiți direct pozele, deschide pagina în Safari sau Chrome, din meniul ⋯ al aplicației.
              </p>
            )}
            {note && <p className="text-center text-sm text-white/90">{note}</p>}
            {/* #21/#26: un singur buton primar (.btn-primary, lime); restul .btn-quiet, ca pe hub */}
            <div className="flex gap-2">
              <button
                disabled={!ready}
                onClick={() => (all ? onShareAll() : onShare(i))}
                className="press btn btn-primary min-w-0 flex-1 px-4 whitespace-nowrap"
              >
                {!ready ? "Pregătesc…" : all ? "Distribuie tot" : "Distribuie"}
              </button>
              <button disabled={!ready} onClick={() => onSave(i)} className="press btn btn-quiet w-auto shrink-0 px-4">
                Salvează
              </button>
              <button onClick={onClose} aria-label="Închide" className="press btn btn-quiet w-[52px] shrink-0 px-0 text-[18px]">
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
                  className="press btn btn-quiet h-11 flex-1 px-3 text-[13px]"
                >
                  Presale {nextEdition}
                </a>
                <button onClick={onInvite} className="press btn btn-quiet h-11 flex-1 px-3 text-[13px]">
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
