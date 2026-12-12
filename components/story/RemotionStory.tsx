"use client";

import { Player, type PlayerRef } from "@remotion/player";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AftrLogo } from "@/components/brand/Logo";
import { FONT_TEXT } from "@/lib/brand";
import { ACT_OF, expandStory, HOLDS, QUIZ_HOLD } from "@/lib/quizFlow";
import { slideTheme } from "@/lib/slideTheme";
import type { SlideData } from "@/lib/types";
import { QUIZ_OPT, type StoryExtras } from "./remotion/scenes";
import {
  FPS,
  STORY_H,
  STORY_W,
  timeline,
  WrappedComposition,
} from "./remotion/WrappedComposition";

/** Cardul curent, pentru rândul de jos (StoryScreen alege butoanele după el). */
export type StoryCard = {
  /** poziția în povestea extinsă (barele de progres) */
  i: number;
  key: string;
  /** slide-ul L1 din spate (PNG-ul pentru Distribuie/Salvează); -1 = card nou, fără PNG */
  orig: number;
  /** câte carduri are povestea */
  count: number;
  /** cerneala chrome-ului pe cardul ăsta (night pe fundaluri deschise) */
  ink: string;
};
/** Pauză cât e deschisă foaia de share; resume() nu pornește nimic dacă povestea stă (quiz, final). */
export type StoryControls = { pause: () => void; resume: () => void };
/** Toast deasupra rândului de jos; un id nou = apare din nou (chiar cu același text). */
export type StoryNote = { id: number; text: string; ms?: number };

/** design-v2: scara = min(vw/1080, vh/1720). Pe ecrane late se taie până la 100 px de compoziție sus și jos (zona chrome-ului). */
const FIT_H = 1720;
/** Ții apăsat peste atât → pauză + chrome-ul dispare (captură curată). */
const LONG_PRESS_MS = 200;
const ROW = 52; // rândul de jos, fix
const TIP_KEY = "bpw.storyTip";
const TIP = "Atinge ca să continui · ține apăsat ca să pui pauză";
const FADE = "160ms cubic-bezier(.23,1,.32,1)";

const NIGHT = "#001030";

/** #RRGGBB + alfa → rgb(r g b / a) */
function alpha(hex: string, a: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgb(${n >> 16} ${(n >> 8) & 255} ${n & 255} / ${a})`;
}
/** Cerneală deschisă = fundal închis (acolo chrome-ul stă pe scrim). */
function lightInk(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return true;
  const n = parseInt(m[1], 16);
  return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 140;
}
/** Doar cheile proprii („constructor” nu e card). */
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
/** Ultimul card care a început până la `frame`. */
function indexAt(tl: { start: number }[], frame: number): number {
  for (let k = tl.length - 1; k > 0; k--) if (frame >= tl[k].start) return k;
  return 0;
}
/** Vibrații doar pe Android (iPhone n-are Vibration API), doar după un gest al omului, doar pentru rezultate. */
function buzz(pattern: number | number[]) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (!/Android/i.test(navigator.userAgent)) return;
  try {
    navigator.vibrate(pattern);
  } catch {}
}
const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const tipPending = () => {
  try {
    return typeof window !== "undefined" && !window.localStorage.getItem(TIP_KEY);
  } catch {
    return false;
  }
};

type Hold = { i: number; key: string; at: number };
type Press = { held: boolean; wasPlaying: boolean; t: ReturnType<typeof setTimeout> | undefined };

/**
 * Story-ul AFTR animat cu Remotion Player, full-bleed (design-v2, „chrome”).
 * - Ecranul se vopsește în culorile cardului (edgeTop sus, edgeBottom jos); chrome-ul stă PESTE canvas, nu deasupra/dedesubt.
 * - Tap dreapta 70% = înainte, stânga 30% = înapoi, tap pe o bară = salt, ții apăsat = pauză + chrome ascuns.
 * - Opriri (HOLDS): quiz-ul așteaptă tap-ul, persona așteaptă „Atinge ca să afli”, rezumatul stă pe ultimul cadru.
 * - Barele se umplu din `frameupdate`, prin ref-uri; React re-randează doar când se schimbă cardul.
 */
export default function RemotionStory({
  slides,
  extras,
  onIndexChange,
  actions,
  note,
  onClose,
}: {
  slides: SlideData[];
  extras: StoryExtras;
  onIndexChange?: (orig: number, key: string) => void;
  /** conținutul rândului de jos (52 px), după card */
  actions?: (card: StoryCard, ctl: StoryControls) => ReactNode;
  note?: StoryNote | null;
  onClose: () => void;
}) {
  const player = useRef<PlayerRef>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const chromeRef = useRef<HTMLDivElement>(null);
  const fills = useRef<(HTMLSpanElement | null)[]>([]);

  // design-v2: ORDER + porțile de date; cardurile noi (virtuale) au orig = -1
  const flow = useMemo(() => expandStory(slides, extras), [slides, extras]);
  const tl = useMemo(() => timeline(flow.slides), [flow]);
  const total = tl.length ? tl[tl.length - 1].start + tl[tl.length - 1].frames : 1;
  // actul fiecărui card (barele au gol mai mare între acte); cheile necunoscute țin de actul dinainte
  const acts = useMemo(
    () => flow.slides.reduce<number[]>((a, s, k) => [...a, own(ACT_OF, s.key) ? ACT_OF[s.key] : k ? a[k - 1] : 1], []),
    [flow],
  );
  const quizAt = own(HOLDS, "quiz") ? HOLDS.quiz.at : QUIZ_HOLD;

  const [idx, setIdx] = useState(0);
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null);
  const [hold, setHold] = useState<string | null>(null); // cheia cardului oprit: quiz / persona / summary
  const [hint, setHint] = useState(false); // „Atinge ca să continui” pe rezumat, după 3 s
  const [preReveal, setPreReveal] = useState(false); // persona înainte de dezvăluire: fără Distribuie (spoiler)
  const inputProps = useMemo(() => ({ slides: flow.slides, extras: { ...extras, quizAnswer } }), [flow, extras, quizAnswer]);

  // starea de rulare, în afara randării (listener-ul de cadre, tap-urile, timerele)
  const rt = useRef({
    idx: -1,
    hold: null as Hold | null,
    released: new Set<number>(), // opriri deja trecute în vizita curentă a cardului
    quizAnswer: null as number | null,
    autoTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    hintTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    press: null as Press | null,
    hiddenWasPlaying: false,
    busy: false, // pauză pusă de un buton de jos (foaia de share)
  });

  // ── geometria: scara = min(vw/1080, vh/1720), centrat ──
  const [vp, setVp] = useState(() =>
    typeof window === "undefined" ? { w: 390, h: 844 } : { w: window.innerWidth, h: window.innerHeight },
  );
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w && h) setVp((v) => (v.w === w && v.h === h ? v : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = Math.min(vp.w / STORY_W, vp.h / FIT_H);
  const box = { width: STORY_W * scale, height: STORY_H * scale, left: (vp.w - STORY_W * scale) / 2, top: (vp.h - STORY_H * scale) / 2 };
  // coloana vizibilă a canvas-ului: barele și butoanele se aliniază cu ea (pe laptop nu mai sunt mai late decât slide-ul)
  const col = { left: Math.max(0, box.left), width: Math.min(vp.w, box.width) };

  // Cifrele uriașe sunt în Archivo: pornim abia când fonturile sunt încărcate, altfel primul cadru „sare".
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const done = () => alive && setFontsReady(true);
    const t = setTimeout(done, 2500); // plasă de siguranță pe rețea slabă
    document.fonts?.ready.then(done, done);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, []);

  // ── barele de progres: transform scris direct pe ref-uri, fără re-randare ──
  const paint = useCallback(
    (i: number, frame: number, all: boolean) => {
      const t = tl[i];
      if (!t) return;
      const p = Math.max(0, Math.min(1, (frame - t.start) / Math.max(1, t.frames - 1)));
      const set = (k: number, v: number) => {
        const el = fills.current[k];
        if (el) el.style.transform = `scaleX(${v})`;
      };
      if (!all) return set(i, p);
      for (let k = 0; k < tl.length; k++) set(k, k < i ? 1 : k > i ? 0 : p);
    },
    [tl],
  );

  /** Reia redarea, dacă nimic nu o ține pe loc. Niciodată pe ultimul cadru: play() acolo o ia de la capăt. */
  const resume = useCallback(() => {
    const p = player.current;
    const r = rt.current;
    if (!p || r.hold || r.press?.held || r.busy) return;
    if (p.getCurrentFrame() >= total - 1) return;
    p.play();
  }, [total]);

  const endHold = useCallback(() => {
    const r = rt.current;
    clearTimeout(r.autoTimer);
    clearTimeout(r.hintTimer);
    if (r.hold) {
      r.hold = null;
      setHold(null);
    }
    setHint(false);
  }, []);

  /** Trece de oprirea curentă și redă de la cadrul ei. */
  const release = useCallback(() => {
    const p = player.current;
    const r = rt.current;
    const h = r.hold;
    if (!p || !h) return;
    endHold();
    r.released.add(h.i);
    setPreReveal(false);
    p.pause(); // pauză întâi, apoi seek (altfel Player-ul „reia după seek” și, la final, o ia de la capăt)
    p.seekTo(h.at);
    p.play();
  }, [endHold]);

  const autoQuiz = useCallback(() => {
    // 10 s fără răspuns: se dezvăluie singur (quizAnswer = -1)
    rt.current.quizAnswer = -1;
    setQuizAnswer(-1);
    release();
  }, [release]);

  /** Un cadru nou de la Player: barele, indexul (state doar la schimbare) și opririle. */
  const tick = useCallback(
    (frame: number) => {
      const r = rt.current;
      if (!tl.length) return;
      const i = indexAt(tl, frame);
      if (i !== r.idx) {
        r.idx = i;
        paint(i, frame, true);
        setIdx(i);
        setPreReveal(tl[i].key === "persona" && own(HOLDS, "persona") && !r.released.has(i));
      } else paint(i, frame, false);

      if (r.hold) return;
      const t = tl[i];
      const h = own(HOLDS, t.key) ? HOLDS[t.key] : null;
      if (!h || r.released.has(i)) return;
      if (t.key === "quiz" && (r.quizAnswer !== null || !flow.slides[i]?.quiz)) return;
      const at = t.start + (h.at < 0 ? t.frames - 1 : Math.min(h.at, t.frames - 1));
      if (frame < at) return;
      const p = player.current;
      if (!p) return;
      p.pause();
      p.seekTo(at);
      r.hold = { i, key: t.key, at };
      setHold(t.key);
      if (h.autoMs != null) r.autoTimer = setTimeout(t.key === "quiz" ? autoQuiz : release, h.autoMs);
      if (t.key === "summary") r.hintTimer = setTimeout(() => setHint(true), 3000);
    },
    [tl, flow, paint, autoQuiz, release],
  );

  useEffect(() => {
    const p = player.current;
    if (!fontsReady || !p) return;
    const onFrame = (e: { detail: { frame: number } }) => tick(e.detail.frame);
    p.addEventListener("frameupdate", onFrame);
    return () => p.removeEventListener("frameupdate", onFrame);
  }, [fontsReady, tick]);

  // timerele mor odată cu story-ul
  useEffect(() => {
    const r = rt.current;
    return () => {
      clearTimeout(r.autoTimer);
      clearTimeout(r.hintTimer);
      if (r.press) clearTimeout(r.press.t);
    };
  }, []);

  const go = useCallback(
    (n: number) => {
      const p = player.current;
      if (!p || !tl.length) return;
      const k = Math.max(0, Math.min(tl.length - 1, n));
      endHold();
      rt.current.released.delete(k); // oprirea cardului se rearmează la fiecare intrare
      setPreReveal(tl[k].key === "persona" && own(HOLDS, "persona"));
      // pauză întâi: seekTo() în timpul redării lasă în Player un „reia după seek” care, la finalul poveștii,
      // apela play() pe ultimul cadru și o lua de la capăt
      p.pause();
      p.seekTo(tl[k].start);
      p.play();
    },
    [tl, endHold],
  );

  /** Înapoi pe primul card = un „rubber band” de 16 px (fără, la reduced motion). */
  const nudge = useCallback(() => {
    if (reducedMotion()) return;
    canvasRef.current?.animate?.([{ transform: "translateX(16px)" }, { transform: "translateX(0)" }], {
      duration: 320,
      easing: "cubic-bezier(.23,1,.32,1)",
    });
  }, []);
  const next = useCallback(() => {
    const r = rt.current;
    if (r.idx < tl.length - 1) go(r.idx + 1); // pe ultimul card nu reluăm nimic
  }, [go, tl.length]);
  const back = useCallback(() => {
    const r = rt.current;
    if (r.idx > 0) return go(r.idx - 1);
    go(0);
    nudge();
  }, [go, nudge]);

  /** Persona: tap pe card → dezvăluirea (+ vibrație scurtă pe Android). */
  const reveal = useCallback(() => {
    if (rt.current.hold?.key !== "persona") return;
    buzz(18);
    release();
  }, [release]);

  /** Quiz: varianta atinsă → dezvăluirea de la QUIZ_HOLD. */
  const answerQuiz = (k: number) => {
    const r = rt.current;
    const i = r.idx;
    const t = tl[i];
    const q = flow.slides[i]?.quiz;
    if (r.quizAnswer !== null || !t || t.key !== "quiz" || !q) return;
    r.quizAnswer = k;
    setQuizAnswer(k);
    buzz(k === q.answer ? [12, 40, 18] : 8);
    endHold();
    r.released.add(i);
    const p = player.current;
    if (!p) return;
    p.pause();
    p.seekTo(t.start + quizAt);
    p.play();
  };

  // tastatura: săgețile (înainte/înapoi), Esc = închide
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") back();
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back, onClose]);

  // pauză cât pagina e ascunsă (alt tab, ecran stins); la revenire, reia doar dacă rula
  useEffect(() => {
    const onVis = () => {
      const p = player.current;
      const r = rt.current;
      if (!p) return;
      if (document.hidden) {
        r.hiddenWasPlaying = p.isPlaying();
        p.pause();
      } else if (r.hiddenWasPlaying) {
        r.hiddenWasPlaying = false;
        resume();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [resume]);

  const ctl = useMemo<StoryControls>(
    () => ({
      pause: () => {
        const p = player.current;
        if (!p?.isPlaying()) return;
        rt.current.busy = true;
        p.pause();
      },
      resume: () => {
        if (!rt.current.busy) return;
        rt.current.busy = false;
        resume();
      },
    }),
    [resume],
  );

  // ── apăsarea: tap = navigare, ținut > 200 ms = pauză + chrome ascuns (captură curată) ──
  const clean = (on: boolean) => {
    const el = chromeRef.current;
    if (el) el.style.opacity = on ? "0" : "";
  };
  const endPress = (r: (typeof rt)["current"]) => {
    const press = r.press;
    r.press = null;
    if (!press) return null;
    clearTimeout(press.t);
    if (press.held) {
      clean(false);
      if (press.wasPlaying) resume();
    }
    return press;
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const r = rt.current;
    if (r.press) clearTimeout(r.press.t);
    const press: Press = { held: false, wasPlaying: !!player.current?.isPlaying(), t: undefined };
    press.t = setTimeout(() => {
      if (rt.current.press !== press) return;
      press.held = true;
      player.current?.pause();
      clean(true);
    }, LONG_PRESS_MS);
    r.press = press;
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = rt.current;
    const press = endPress(r);
    if (!press || press.held) return;
    if (r.hold?.key === "persona") return reveal();
    if ((e.clientX - col.left) / Math.max(1, col.width) < 0.3) back();
    else next();
  };
  const onCancel = () => void endPress(rt.current);

  // ── după index (o re-randare pe card) ──
  const card = flow.slides[idx];
  const key = card?.key ?? "";
  const theme = slideTheme(key);
  const ink = theme.chromeInk;
  const dark = lightInk(ink); // cerneală albă = fundal închis → scrim
  const orig = flow.orig[idx] ?? -1;
  useEffect(() => {
    onIndexChange?.(orig, key);
  }, [orig, key, onIndexChange]);

  const quizOpen = key === "quiz" && quizAnswer === null ? (card?.quiz ?? null) : null;
  // quiz-ul care așteaptă și persona dinaintea dezvăluirii nu se distribuie (spoiler)
  const locked = !!quizOpen || hold === "persona" || (preReveal && key === "persona");

  // prima rulare: indiciul de pe primul card, 2 s, o singură dată
  const [tip, setTip] = useState(tipPending);
  useEffect(() => {
    if (!fontsReady || !tip) return;
    try {
      window.localStorage.setItem(TIP_KEY, "1");
    } catch {}
    const t = setTimeout(() => setTip(false), 2000);
    return () => clearTimeout(t);
  }, [fontsReady, tip]);

  // toast-ul (notele de la Salvează/Distribuie): 2,5 s implicit
  const [goneId, setGoneId] = useState(-1);
  useEffect(() => {
    if (!note?.text) return;
    const t = setTimeout(() => setGoneId(note.id), note.ms ?? 2500);
    return () => clearTimeout(t);
  }, [note]);
  const toast = note?.text && note.id !== goneId ? note : null;
  // o singură capsulă deasupra rândului: nota > oprirea > indiciul de prima rulare
  const slot: { k: string; text: string; live?: boolean } | null = toast
    ? { k: `n${toast.id}`, text: toast.text, live: true }
    : hold === "persona"
      ? { k: "persona", text: "Atinge ca să afli" }
      : hint && hold === "summary"
        ? { k: "summary", text: "Atinge ca să continui" }
        : tip && fontsReady && idx === 0
          ? { k: "tip", text: TIP }
          : null;

  const track = alpha(ink, 0.3);
  const quiet = dark ? alpha("#FFFFFF", 0.14) : alpha(NIGHT, 0.08);
  const info: StoryCard = { i: idx, key, orig, count: flow.slides.length, ink };
  const bottom = "max(12px, env(safe-area-inset-bottom))";

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 overflow-hidden text-white select-none [-webkit-touch-callout:none]"
      style={{ background: `linear-gradient(180deg, ${theme.edgeTop} 0 50%, ${theme.edgeBottom} 50% 100%)`, fontFamily: FONT_TEXT }}
    >
      <style>{`@keyframes aftr-chrome-in{from{opacity:0}to{opacity:1}}`}</style>
      {/* banda din spatele canvas-ului: pe ecranele late, marginile continuă exact fundalul cardului */}
      <div aria-hidden className="absolute inset-x-0" style={{ top: box.top, height: box.height, background: theme.css }} />

      {/* inset(1px): la margini fracționare, fondul night al compoziției ieșea ca o linie de 1 px (pe mist, pink) */}
      <div ref={canvasRef} data-story-canvas className="absolute" style={{ ...box, clipPath: "inset(1px)" }}>
        {fontsReady && (
          <Player
            ref={player}
            component={WrappedComposition}
            inputProps={inputProps}
            durationInFrames={total}
            compositionWidth={STORY_W}
            compositionHeight={STORY_H}
            fps={FPS}
            autoPlay
            loop={false}
            moveToBeginningWhenEnded={false}
            clickToPlay={false}
            doubleClickToFullscreen={false}
            spaceKeyToPlayOrPause={false}
            acknowledgeRemotionLicense
            style={{ width: "100%", height: "100%" }}
          />
        )}
      </div>

      {/* stratul de tap: tot ecranul (și benzile), sub chrome */}
      <div
        aria-hidden
        data-story-tap
        className="absolute inset-0 z-10 touch-none"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onPointerLeave={(e) => e.pointerType === "mouse" && onCancel()}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Quiz: butoane reale peste variante (coordonatele compoziției), doar cât se așteaptă răspunsul */}
      {quizOpen && (
        <div role="radiogroup" aria-label={card?.title} className="pointer-events-none absolute z-[15]" style={box}>
          {quizOpen.options.slice(0, 4).map((o, k) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={false}
              aria-label={`Varianta ${k + 1}: ${o}`}
              onClick={() => answerQuiz(k)}
              className="pointer-events-auto absolute rounded-full outline-none [-webkit-tap-highlight-color:transparent] focus-visible:shadow-[0_0_0_6px_#001030,0_0_0_9px_#fff] active:bg-[rgb(0_16_48/0.08)]"
              style={{
                left: `${(QUIZ_OPT.x / STORY_W) * 100}%`,
                width: `${(QUIZ_OPT.w / STORY_W) * 100}%`,
                top: `${((QUIZ_OPT.y + k * (QUIZ_OPT.h + QUIZ_OPT.gap)) / STORY_H) * 100}%`,
                height: `${(QUIZ_OPT.h / STORY_H) * 100}%`,
              }}
            />
          ))}
        </div>
      )}
      {/* Persona: tot cardul e butonul „Atinge ca să afli” (tap-ul vine prin stratul de tap; aici, tastatura) */}
      {hold === "persona" && (
        <button
          type="button"
          onClick={reveal}
          className="pointer-events-none absolute z-[15] rounded-[24px] outline-none focus-visible:shadow-[inset_0_0_0_3px_#fff]"
          style={box}
        >
          <span className="sr-only">Atinge ca să afli</span>
        </button>
      )}

      {/* ── chrome-ul: peste canvas, dispare cât ții apăsat ── */}
      <div
        ref={chromeRef}
        data-story-chrome
        className="pointer-events-none absolute inset-0 z-20"
        style={{ transition: `opacity ${FADE}`, color: ink }}
      >
        {dark && (
          <>
            <div
              aria-hidden
              className="absolute inset-x-0 top-0"
              style={{ height: "calc(96px + env(safe-area-inset-top))", background: "linear-gradient(180deg, rgb(0 8 32 / .42), rgb(0 8 32 / 0))" }}
            />
            <div
              aria-hidden
              className="absolute inset-x-0 bottom-0"
              style={{ height: "calc(160px + env(safe-area-inset-bottom))", background: "linear-gradient(0deg, rgb(0 8 32 / .5), rgb(0 8 32 / 0))" }}
            />
          </>
        )}

        {/* sus: barele (o capsulă de 3 px pe card, goluri de 4 px în act și 10 px între acte) + rândul de 44 px */}
        <div className="absolute top-0" style={{ left: col.left, width: col.width, paddingTop: "env(safe-area-inset-top)" }}>
          <div className="flex px-2 pt-2">
            {tl.map((t, k) => (
              <button
                key={`${t.key}${k}`}
                type="button"
                aria-label={`Cardul ${k + 1} din ${tl.length}`}
                aria-current={k === idx ? "step" : undefined}
                data-key={t.key}
                onClick={() => go(k)}
                className="pointer-events-auto relative h-[3px] min-w-0 flex-1 rounded-full outline-none focus-visible:shadow-[0_0_0_2px_#001030,0_0_0_4px_#73F94C]"
                style={{ marginLeft: k === 0 ? 0 : acts[k] !== acts[k - 1] ? 10 : 4 }}
              >
                {/* zona de tap: 44 px înălțime */}
                <span aria-hidden className="absolute inset-x-0 -top-[20px] -bottom-[21px]" />
                <span aria-hidden className="absolute inset-0 overflow-hidden rounded-full" style={{ background: track }}>
                  <span
                    ref={(el) => {
                      fills.current[k] = el;
                    }}
                    className="absolute inset-0 origin-left rounded-full"
                    style={{ background: ink, transform: "scaleX(0)" }}
                  />
                </span>
              </button>
            ))}
          </div>
          <div className="flex h-11 items-center gap-2 pr-1 pl-3">
            <AftrLogo height={22} mark={theme.mark} ink={ink} />
            {extras.demo && (
              <span
                className="inline-flex h-6 items-center rounded-full px-2.5 text-[12px] leading-none font-semibold whitespace-nowrap"
                style={{ boxShadow: `inset 0 0 0 1px ${alpha(ink, 0.4)}`, background: alpha(ink, 0.1) }}
              >
                Demo · date fictive
              </span>
            )}
            <span className="flex-1" />
            <button
              type="button"
              aria-label="Închide"
              onClick={onClose}
              className="press pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full"
            >
              <svg aria-hidden viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* capsula de deasupra rândului: toast / „Atinge ca să afli” / „Atinge ca să continui” / prima rulare */}
        <div
          className="absolute flex justify-center px-4"
          style={{ left: col.left, width: col.width, bottom: `calc(${bottom} + 76px)` }}
          role="status"
          aria-live="polite"
        >
          {slot && (
            <p
              key={slot.k}
              className={`material max-w-full rounded-[20px] px-4 py-2.5 text-center text-[15px] leading-snug font-semibold text-pretty text-white ${slot.live ? "pointer-events-auto select-text" : ""}`}
              style={{ animation: `aftr-chrome-in ${FADE} both`, boxShadow: "inset 0 0 0 1px rgb(255 255 255 / .14)" }}
            >
              {slot.text}
            </p>
          )}
        </div>

        {/* jos: UN rând de 52 px (+ safe area), care nu-și schimbă niciodată înălțimea */}
        <div className="absolute" style={{ left: col.left, width: col.width, bottom }}>
          <div data-story-row className="flex items-center gap-2 px-3" style={{ height: ROW, "--ink": ink, "--quiet": quiet, "--hair": alpha(ink, 0.14) } as CSSProperties}>
            {!locked && actions && <Actions render={actions} card={info} ctl={ctl} />}
          </div>
        </div>
      </div>

      {/* cititoarele de ecran: ce spune cardul */}
      <p className="sr-only" aria-live="polite">
        {card ? [card.title, card.big].filter(Boolean).join(". ") : ""}
      </p>
    </div>
  );
}

/** Rândul de jos, randat de StoryScreen (ctl se cheamă doar din click-uri, nu în timpul randării). */
function Actions({ render, card, ctl }: { render: (card: StoryCard, ctl: StoryControls) => ReactNode; card: StoryCard; ctl: StoryControls }) {
  return <>{render(card, ctl)}</>;
}
