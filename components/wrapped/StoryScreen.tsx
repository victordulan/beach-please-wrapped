"use client";

// Story-ul final: player + Distribuie / Salvează / Presale / Trimite-l gașcii (Task 4 + Task 8), chrome-ul design-v2 (§7).
import Link from "next/link";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import RemotionStory, { STORY_CSS, type StoryCard, type StoryControls, type StoryNote } from "@/components/story/RemotionStory";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import SlideView from "@/components/story/SlideView";
import StoryMusic, { musicBusy, musicCard } from "@/components/story/StoryMusic";
import StoryPlayer from "@/components/story/StoryPlayer";
import { deviceId, track } from "@/lib/events";
import { isInAppBrowser } from "@/lib/inApp";
import { storyTrackRef } from "@/lib/simulated";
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
/** „Salvează tot” nu ia colajul cu poze (spec §6.15: Art. 10.2). */
const NOT_IN_SAVE_ALL = new Set(["wrapped-moments.png"]);

// Rândul de jos (spec §7): un singur buton principal (capsulă, Inter 600 17) + cercuri de 52 px doar cu iconiță.
// Culorile vin din chrome (variabilele --sx-*, după marginea de jos a cardului): pe închis principalul e lime cu text
// night, pe deschis night cu text alb; secundarele white/12 + hairline white/14, respectiv night/8 + night/14.
const PRIMARY =
  "sx-press sx-focus pointer-events-auto inline-flex h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[var(--sx-pri-bg)] px-5 text-[17px] leading-none font-semibold tracking-[-0.015em] whitespace-nowrap text-[var(--sx-pri-fg)]";
const ICON =
  "sx-press sx-focus pointer-events-auto grid size-[52px] shrink-0 place-items-center rounded-full bg-[var(--sx-quiet)] text-[var(--sx-ink-b)] shadow-[inset_0_0_0_1px_var(--sx-hair)]";

/** Cardul curent → muzica (imperativ: fără state, deci fără re-randări ale poveștii). */
const onCard = (_orig: number, key: string) => musicCard(key);
/** Foaia de share / salvarea: povestea și muzica stau cât e deschisă. */
const withMusic =
  (render: (c: StoryCard, ctl: StoryControls) => ReactNode) =>
  (c: StoryCard, ctl: StoryControls): ReactNode =>
    render(c, {
      pause: () => {
        musicBusy(true);
        ctl.pause();
      },
      resume: () => {
        musicBusy(false);
        ctl.resume();
      },
    });

/** Eticheta butonului principal: un rând, se taie cu „…” dacă nu încape (rândul nu-și schimbă niciodată înălțimea). */
const Label = ({ children }: { children: ReactNode }) => <span className="min-w-0 truncate">{children}</span>;

function Icon({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
// Iconițe SVG (fără glife): salvează (săgeată în tavă), salvează tot (două tăvi), avion de hârtie, bilet, săgeată în afară.
const SAVE = "M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M5 19.5h14";
const SAVE_ALL = "M12 2.5v9.5M8 8l4 4 4-4M5 15.5h14M7 20h10";
const PLANE = "M20.5 3.5 10.6 13.4M20.5 3.5l-6.3 17-3.6-7.1-7.1-3.6z";
const TICKET = "M3.5 8V6.5h17V8a2 2 0 0 0 0 4 2 2 0 0 0 0 4v1.5h-17V16a2 2 0 0 0 0-4 2 2 0 0 0 0-4zM14.5 7v1.5M14.5 11.25v1.5M14.5 15.5V17";
const OUT = "M7 17 17 7M8.5 7H17v8.5";

export default function StoryScreen({
  slideData,
  festivalName,
  nextEdition,
  presaleUrl,
  extras,
  onClose,
  crewCode,
  demo,
  trackRef: trackRefProp,
  startKey,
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
  /** Wrapped-ul demo (date fictive): capsula „Demo · date fictive” în chrome (intră în extras.demo); pe cardul mosh cu
   *  recordul real (from=mosh), capsula devine „Record real · restul demo” (isRealMoshOnDemo) */
  demo?: boolean;
  /** Ref-ul pentru track() (ex. SIMULATED_REF pe biletele simulate); lipsă = după extras (demo / sursă) sau dispozitivul. */
  trackRef?: string;
  /** Jury (13 dec): cheia cardului de pe care pornește story-ul animat (ex. "mosh", venit din Mosh Mode); înapoi merge */
  startKey?: string | null;
}) {
  const slides = useMemo(() => slideData.map((s) => ({ key: s.key, node: <SlideView slide={s} /> })), [slideData]);
  const ex = useMemo(() => (extras ? { ...extras, demo: !!(demo || extras.demo) } : null), [extras, demo]);
  // #33: în demo și în fluxurile simulate, distribuirile și presale-ul pleacă cu ref-ul „demo”, pe care /dashboard îl scade
  const trackRef = trackRefProp ?? storyTrackRef(ex);
  // M1: nota de pe PNG după sursa poveștii (bilet / GPS / simulare GPS), ca pe ecran
  const noteSource = ex?.source;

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
      .then(() => (alive ? buildStoryFiles(slideData, `Wrapped · ${festivalName}`, { source: noteSource }) : []))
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
  }, [slideData, festivalName, say, noteSource]);

  // PNG-ul unui card, după nume (dacă un slide a fost sărit, indicii nu mai corespund): slide-urile L1 după indexul
  // original (rezumatul = slides.length, vezi lib/quizFlow), cardurile noi după cheie (wrapped-{key}.png, când există)
  const nameOf = (c: Pick<StoryCard, "orig" | "key">) => (c.orig >= 0 ? storyFileName(slideData, c.orig) : `wrapped-${c.key}.png`);
  const fileOf = (c: Pick<StoryCard, "orig" | "key">) => {
    const n = nameOf(c);
    return n ? files.find((f) => f.name === n) : undefined;
  };

  // sincron din click (sau din fallback-ul share-ului): hint-ul imediat, apoi nota după rezultatul real
  function save(f: File[]) {
    const p = saveToPhotos(f);
    say(SAVE_HINT[p.via]);
    return p.then((r) => say(SAVE_DONE[r]));
  }

  function onShare(c: StoryCard, ctl: StoryControls) {
    const one = fileOf(c);
    if (!one) {
      say(NO_FILE);
      return;
    }
    const f = [one];
    ctl.pause(); // povestea stă cât e deschisă foaia de share
    shareFiles(f, `Wrapped-ul meu de la ${festivalName}`)
      .then((r) => {
        if (r === "shared") track("story_shared", trackRef);
        if (r === "unsupported") return save(f);
      })
      .finally(ctl.resume);
  }
  function onSave(c: StoryCard, ctl: StoryControls) {
    const one = fileOf(c);
    if (!one) {
      say(NO_FILE);
      return;
    }
    ctl.pause();
    void save([one]).finally(ctl.resume);
  }
  function onSaveAll(ctl: StoryControls) {
    const all = files.filter((f) => !NOT_IN_SAVE_ALL.has(f.name));
    if (!all.length) {
      say(NO_FILE);
      return;
    }
    ctl.pause();
    void save(all).finally(ctl.resume);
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

  /** Rândul de jos, după card (spec §7): un singur buton principal + secundarele (iconițe). */
  const actions = (c: StoryCard, ctl: StoryControls): ReactNode => {
    const saveBtn = (
      <button type="button" aria-label="Salvează" disabled={!built} onClick={() => onSave(c, ctl)} className={ICON}>
        <Icon d={SAVE} />
      </button>
    );
    const invite = (
      <button type="button" aria-label="Trimite-l gașcii" onClick={() => onInvite(ctl)} className={ICON}>
        <Icon d={PLANE} />
      </button>
    );
    // cardul crew fără crew / fără ping-uri = invitația: principalul duce la /crew
    if (c.key === "crewtop" && !ex?.crewTop?.length)
      return (
        <>
          <Link href="/crew" data-primary className={PRIMARY}>
            <Label>Fă-ți crew-ul</Label>
          </Link>
          {saveBtn}
        </>
      );
    if (c.key === "outro") {
      // #31 §4: din crew → înapoi la crew e principalul; presale-ul rămâne, ca iconiță
      if (crewCode)
        return (
          <>
            <Link href={`/crew/${encodeURIComponent(crewCode)}`} data-primary className={PRIMARY}>
              <Label>Vezi cu cine ai stat cel mai mult</Label>
            </Link>
            <a href={presaleUrl} target="_blank" rel="noreferrer" aria-label={`Presale ${nextEdition}`} onClick={() => track("presale_click", trackRef)} className={ICON}>
              <Icon d={TICKET} />
            </a>
          </>
        );
      return (
        <>
          <a href={presaleUrl} target="_blank" rel="noreferrer" data-primary onClick={() => track("presale_click", trackRef)} className={PRIMARY}>
            <Label>Presale {nextEdition}</Label>
            <Icon d={OUT} size={18} />
          </a>
          <button type="button" aria-label="Salvează tot" disabled={!built} onClick={() => onSaveAll(ctl)} className={ICON}>
            <Icon d={SAVE_ALL} />
          </button>
          {invite}
        </>
      );
    }
    if (c.key === "summary")
      // W1: pe rezumat se distribuie doar cardul-rezumat (wrapped-rezumat.png)
      return (
        <>
          <button type="button" data-primary disabled={!built} onClick={() => onShare(c, ctl)} className={PRIMARY}>
            <Label>{built ? "Distribuie cardul" : "Pregătesc…"}</Label>
          </button>
          {saveBtn}
          {invite}
        </>
      );
    // cardurile fără PNG (cele noi și quiz-ul, care ar strica răspunsul): doar captura curată (ții apăsat = chrome-ul dispare)
    if (c.key === "quiz" || !nameOf(c) || (built && !fileOf(c)) || (!built && c.orig < 0))
      return (
        <p className="sx-ink min-w-0 flex-1 text-center text-[13px] leading-[18px] font-semibold tracking-[-0.005em] text-pretty" style={{ color: "var(--sx-ink2-b)" }}>
          Ține apăsat pentru o captură curată
        </p>
      );
    return (
      <>
        <button type="button" data-primary disabled={!built} onClick={() => onShare(c, ctl)} className={PRIMARY}>
          <Label>{built ? "Distribuie" : "Pregătesc…"}</Label>
        </button>
        {saveBtn}
      </>
    );
  };

  // muzica de fundal (punctul 4, originală, procedurală): cardul vine din onIndexChange, foaia de share din ctl
  if (ex)
    return (
      <>
        <StoryMusic />
        <RemotionStory slides={slideData} extras={ex} actions={withMusic(actions)} note={note} onClose={onClose} onIndexChange={onCard} startKey={startKey} />
      </>
    );

  // fără extras: player-ul simplu, cu același rând de jos (pe fundal de noapte)
  const footer = (i: number) => (
    <div
      data-story-root
      className="space-y-2"
      style={
        {
          "--sx-ink-b": "#FFFFFF",
          "--sx-ink2-b": "rgb(255 255 255 / .72)",
          "--sx-quiet": "rgb(255 255 255 / .12)",
          "--sx-hair": "rgb(255 255 255 / .14)",
          "--sx-pri-bg": "#73F94C",
          "--sx-pri-fg": "#001030",
        } as CSSProperties
      }
    >
      <style>{STORY_CSS}</style>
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
