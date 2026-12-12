"use client";

// Story-ul final: player + Distribuie / Salvează / Presale / Trimite-l gașcii (Task 4 + Task 8), chrome-ul design-v2.
import Link from "next/link";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import RemotionStory, { type StoryCard, type StoryControls, type StoryNote } from "@/components/story/RemotionStory";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import SlideView from "@/components/story/SlideView";
import StoryPlayer from "@/components/story/StoryPlayer";
import { deviceId, track } from "@/lib/events";
import { isInAppBrowser } from "@/lib/inApp";
import { storyFileName } from "@/lib/quizFlow";
import { buildStoryFiles, canShareFiles, SAVE_HINT, type SaveResult, saveToPhotos, shareFiles, shareInvite } from "@/lib/share";
import type { SlideData } from "@/lib/types";

const SAVED = "Salvat. Deschide Instagram → Story → alege din galerie.";
// W2/W7: nota după rezultatul real, nu „Salvat.” orbește (foaie închisă = nimic; browser din aplicație = deschide în Safari/Chrome)
const SAVE_DONE: Record<SaveResult, string> = {
  sheet: SAVED,
  downloaded: SAVE_HINT.download,
  cancelled: "",
  unsupported: SAVE_HINT.inapp,
};
const NO_FILE = "N-am putut pregăti imaginea pentru cardul ăsta. Fă un screenshot.";
const IN_APP = "Ca să trimiți direct pozele, deschide pagina în Safari sau Chrome, din meniul ⋯ al aplicației.";
const NO_CTL: StoryControls = { pause: () => {}, resume: () => {} };

// Rândul de jos: un singur buton principal (lime, Inter 600 17 px) + cercuri de 52 px doar cu iconiță.
// Culorile vin din chrome (variabilele --ink / --quiet / --hair, după fundalul cardului).
const PRIMARY =
  "press pointer-events-auto inline-flex h-[52px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#73F94C] px-4 text-[17px] leading-none font-semibold tracking-[-0.01em] whitespace-nowrap text-[#001030] disabled:opacity-55";
const ICON =
  "press pointer-events-auto grid size-[52px] shrink-0 place-items-center rounded-full bg-[var(--quiet)] text-[var(--ink)] shadow-[inset_0_0_0_1px_var(--hair)] disabled:opacity-40";

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
const DOWNLOAD = "M12 4v11M7 10.5l5 5 5-5M5 20h14";
const PLANE = "M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5z";
const PEOPLE = "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.6a3.2 3.2 0 0 1 0 6.3M18.5 14.9c1.6.7 2.7 2.4 3 4.6";
const TICKET = "M3 8V6.5h18V8a2 2 0 0 0 0 4v0a2 2 0 0 0 0 4v1.5H3V16a2 2 0 0 0 0-4 2 2 0 0 0 0-4zM14 7v2M14 11v2M14 15v2";
const OUT = "M7 17 17 7M9 7h8v8";

export default function StoryScreen({
  slideData,
  festivalName,
  nextEdition,
  presaleUrl,
  extras,
  onClose,
  crewCode,
  demo,
}: {
  slideData: SlideData[];
  festivalName: string;
  nextEdition: string;
  presaleUrl: string;
  /** cu extras → story-ul animat AFTR (Remotion); fără → player-ul simplu */
  extras?: StoryExtras | null;
  onClose: () => void;
  /** #31 §4 (C1): venit din /crew/COD → pe ultimul card, „Vezi cu cine ai stat cel mai mult” */
  crewCode?: string | null;
  /** Wrapped-ul demo (date fictive): capsula „Demo · date fictive” în chrome (intră în extras.demo) */
  demo?: boolean;
}) {
  const slides = useMemo(() => slideData.map((s) => ({ key: s.key, node: <SlideView slide={s} /> })), [slideData]);
  const ex = useMemo(() => (extras ? { ...extras, demo: !!(demo || extras.demo) } : null), [extras, demo]);

  // PNG-urile se pregătesc înainte să apară butonul (share-ul trebuie să plece sincron din click).
  const [files, setFiles] = useState<File[]>([]);
  // „gata" = build-ul s-a terminat (chiar și cu eșec), nu „avem câte un PNG pentru fiecare slide":
  // share.ts sare peste un slide dacă toBlob dă null, iar un singur eșec nu trebuie să blocheze butoanele.
  const [built, setBuilt] = useState(false);
  // notele devin toast deasupra rândului de jos (2,5 s); un id nou = apare din nou
  const [note, setNote] = useState<StoryNote | null>(null);
  const seq = useRef(0);
  const say = useCallback((text: string, ms?: number) => {
    seq.current += 1;
    setNote(text ? { id: seq.current, text, ms } : null);
  }, []);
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
        // doar în browserele din aplicații (Instagram, TikTok, Facebook…), unde share-ul de fișiere nu merge (lib/inApp)
        if (!canShareFiles(f.slice(0, 1)) && isInAppBrowser(navigator.userAgent)) say(IN_APP, 6000);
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
  }, [slideData, festivalName, say]);

  // PNG-ul unui slide, după cheie (dacă un slide a fost sărit, indicii nu mai corespund)
  // indexul slides.length = rezumatul (wrapped-rezumat.png, ultimul fișier), vezi lib/quizFlow
  const fileAt = (i: number) => (i < 0 ? undefined : files.find((f) => f.name === storyFileName(slideData, i)));

  // sincron din click (sau din fallback-ul share-ului): hint-ul imediat, apoi nota după rezultatul real
  function save(f: File[]) {
    const p = saveToPhotos(f);
    say(SAVE_HINT[p.via]);
    return p.then((r) => say(SAVE_DONE[r]));
  }

  function onShare(i: number, ctl: StoryControls) {
    const one = fileAt(i);
    if (!one) {
      say(NO_FILE);
      return;
    }
    const f = [one];
    ctl.pause(); // povestea stă cât e deschisă foaia de share
    shareFiles(f, `Wrapped-ul meu de la ${festivalName}`)
      .then((r) => {
        if (r === "shared") track("story_shared");
        if (r === "unsupported") return save(f);
      })
      .finally(ctl.resume);
  }
  function onSave(i: number, ctl: StoryControls) {
    const one = fileAt(i);
    if (!one) {
      say(NO_FILE);
      return;
    }
    ctl.pause();
    void save([one]).finally(ctl.resume);
  }
  function onInvite(ctl: StoryControls) {
    ctl.pause();
    const p = shareInvite(deviceId(), `Uite-mi Wrapped-ul de la ${festivalName}. Fă-l și pe-al tău:`);
    void p
      .then((r) => {
        if (r === "copied") say("Link copiat. Trimite-l pe grup.");
        // S2: WebView fără share și fără clipboard → linkul pe ecran, să-l copieze de mână
        if (r === "failed") say(`Copiază linkul și trimite-l pe grup: ${p.url}`, 12000);
      })
      .finally(ctl.resume);
  }

  const presale = (
    <a href={presaleUrl} target="_blank" rel="noreferrer" onClick={() => track("presale_click")} className={PRIMARY}>
      Presale {nextEdition}
      <svg aria-hidden viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <path d={OUT} />
      </svg>
    </a>
  );

  /** Rândul de jos, după card: un singur buton principal + secundarele (icon). */
  const actions = (c: StoryCard, ctl: StoryControls): ReactNode => {
    const saveBtn = (
      <button type="button" aria-label="Salvează" disabled={!built} onClick={() => onSave(c.orig, ctl)} className={ICON}>
        <Icon d={DOWNLOAD} />
      </button>
    );
    const invite = (
      <button type="button" aria-label="Trimite-l gașcii" onClick={() => onInvite(ctl)} className={ICON}>
        <Icon d={PLANE} />
      </button>
    );
    if (c.key === "outro") {
      // #31 §4: din crew → înapoi la crew e principalul; presale-ul rămâne, ca iconiță
      if (crewCode)
        return (
          <>
            <Link href={`/crew/${encodeURIComponent(crewCode)}`} className={PRIMARY}>
              Vezi cu cine ai stat cel mai mult
            </Link>
            <a href={presaleUrl} target="_blank" rel="noreferrer" aria-label={`Presale ${nextEdition}`} onClick={() => track("presale_click")} className={ICON}>
              <Icon d={TICKET} />
            </a>
          </>
        );
      return (
        <>
          {presale}
          {saveBtn}
          {invite}
          <Link href="/crew" aria-label="Compară cu prietenii" className={ICON}>
            <Icon d={PEOPLE} />
          </Link>
        </>
      );
    }
    if (c.key === "summary")
      // W1: pe rezumat se distribuie doar cardul-rezumat (wrapped-rezumat.png)
      return (
        <>
          <button type="button" disabled={!built} onClick={() => onShare(c.orig, ctl)} className={PRIMARY}>
            {built ? "Distribuie cardul" : "Pregătesc…"}
          </button>
          {saveBtn}
          {invite}
        </>
      );
    // cardurile noi (fără PNG) și quiz-ul: fără Distribuie, doar captura curată (ții apăsat = chrome-ul dispare)
    if (c.key === "quiz" || !storyFileName(slideData, c.orig) || (built && !fileAt(c.orig)))
      return (
        <p className="min-w-0 flex-1 text-center text-[15px] leading-snug font-semibold text-pretty opacity-80">
          Ține apăsat pentru o captură curată
        </p>
      );
    return (
      <>
        <button type="button" disabled={!built} onClick={() => onShare(c.orig, ctl)} className={PRIMARY}>
          {built ? "Distribuie" : "Pregătesc…"}
        </button>
        {saveBtn}
      </>
    );
  };

  if (ex) return <RemotionStory slides={slideData} extras={ex} actions={actions} note={note} onClose={onClose} />;

  // fără extras: player-ul simplu, cu același rând de jos (pe fundal de noapte)
  const footer = (i: number) => (
    <div className="space-y-2" style={{ "--ink": "#FFFFFF", "--quiet": "rgb(255 255 255 / .14)", "--hair": "rgb(255 255 255 / .14)" } as CSSProperties}>
      {note?.text && <p className="text-center text-sm text-white/90">{note.text}</p>}
      <div className="flex h-[52px] items-center gap-2">
        {actions({ i, key: slideData[i]?.key ?? "", orig: i, count: slideData.length, ink: "#FFFFFF" }, NO_CTL)}
        <button type="button" onClick={onClose} aria-label="Închide" className={ICON}>
          <Icon d="M6 6l12 12M18 6 6 18" />
        </button>
      </div>
    </div>
  );
  return <StoryPlayer slides={slides} onIndexChange={() => setNote(null)} footer={footer} />;
}
