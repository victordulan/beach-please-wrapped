"use client";

import { Player, type PlayerRef } from "@remotion/player";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AftrMark } from "@/components/brand/Logo";
import { alpha, BRAND as B, FONT_TEXT } from "@/lib/brand";
import { loadNickname } from "@/lib/crewApi";
import { barGaps, cardAria, EMPHASIS, expandStory, fitStory, hasNightGuess, holdOf, shouldArmHold } from "@/lib/quizFlow";
import { chromeOf, deckTheme, type Edge, lookIndexAt } from "@/lib/slideTheme";
import type { SlideData } from "@/lib/types";
import { GUESS_OPT, QUIZ_OPT, type StoryExtras } from "./remotion/scenes";
import { FPS, isRealMoshOnDemo, STORY_H, STORY_W, timeline, WrappedComposition } from "./remotion/WrappedComposition";

/** Cardul curent, pentru rândul de jos (StoryScreen alege butoanele după el). */
export type StoryCard = {
  /** poziția în povestea extinsă (barele de progres) */
  i: number;
  key: string;
  /** slide-ul L1 din spate (PNG-ul pentru Distribuie/Salvează); -1 = card nou, fără PNG de la L1 */
  orig: number;
  /** câte carduri are povestea */
  count: number;
  /** cerneala rândului de jos la intrarea pe card (night pe fundaluri deschise) */
  ink: string;
};
/** Pauză cât e deschisă foaia de share; resume() nu pornește nimic dacă povestea stă (quiz, final). */
export type StoryControls = { pause: () => void; resume: () => void };
/** Toast deasupra rândului de jos; un id nou = apare din nou (chiar cu același text). */
export type StoryNote = { id: number; text: string; ms?: number };

/** Ții apăsat peste atât → pauză + chrome-ul dispare (captură curată). */
const LONG_PRESS_MS = 200;
/** Tragi în jos peste atât → închide (cutia urmează degetul la 0,5×). */
const SWIPE_CLOSE = 120;
const SWIPE_SLOP = 12;
const ROW = 52; // rândul de jos, fix: nu-și schimbă niciodată înălțimea
const TIP_KEY = "bpw.storyHint";
const TIP = "Atinge ca să continui · ține apăsat ca să pui pauză";
/** Linia de brand din compoziție (WrappedComposition): y 1770, Inter 600 36 (≈ 44 px cu interlinia). */
const BRAND_Y = 1770;
const BRAND_H = 44;
const TIP_MS = 2400;
const SUMMARY_HINT_MS = 3000;
const NIGHT_REVEAL_AT = 116; // spec §6.10: playhead-ul se așază → vibrația (doar după un tap)
/** Marginile ecranului pornesc spre cardul următor cu 6 cadre (200 ms) înainte de tăietură, odată cu cue-ul de soare. */
const BAND_LEAD = 6;
/** Pana (CSS px) cu care canvas-ul se topește în marginile ecranului: fără linii unde scena nu e plată la margine. */
const FEATHER = 28;
const OUT = "cubic-bezier(.23,1,.32,1)";
// Arcurile Apple ca linear() (spec §3), cu rezervă cubic-bezier unde linear() lipsește.
const SNAPPY_LINEAR =
  "linear(0, 0.072, 0.223, 0.393, 0.55, 0.681, 0.784, 0.859, 0.913, 0.949, 0.972, 0.987, 0.995, 1, 1.002, 1.003, 1.003, 1.003, 1)";
const SMOOTH_LINEAR = "linear(0, 0.099, 0.285, 0.47, 0.624, 0.741, 0.825, 0.884, 0.924, 0.951, 0.968, 0.98, 0.987, 0.992, 0.995, 0.997, 1)";

/** Stilul chrome-ului (scoped pe [data-story-root]): apăsare .97 în 100 ms, revenire pe arcul snappy; focus doar de la tastatură. */
export const STORY_CSS = `
[data-story-root]{--sx-snappy:${OUT};--sx-smooth:${OUT}}
@supports (transition-timing-function: linear(0, 1)){[data-story-root]{--sx-snappy:${SNAPPY_LINEAR};--sx-smooth:${SMOOTH_LINEAR}}}
.sx-press{-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:transform 430ms var(--sx-snappy,${OUT}),opacity 160ms ease,background-color 200ms ease,color 200ms ease}
.sx-press:active{transform:scale(.97);transition:transform 100ms ${OUT},opacity 100ms ease,background-color 200ms ease,color 200ms ease}
.sx-press:disabled{opacity:.45}
.sx-focus{outline:none}
.sx-focus:focus-visible{box-shadow:0 0 0 3px var(--sx-gap,#001030),0 0 0 6px #fff}
.sx-ink{transition:color 200ms ease,background-color 200ms ease,opacity 200ms ease}
.sx-choice{-webkit-tap-highlight-color:transparent;outline:none;transition:background-color 100ms ease}
.sx-choice:active{background-color:rgb(0 16 48 / .08)}
.sx-choice:focus-visible{box-shadow:0 0 0 6px #001030,0 0 0 9px #fff}
@keyframes sx-in{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion: reduce){.sx-press,.sx-press:active{transition:opacity 100ms ease}.sx-press:active{transform:none;opacity:.7}}
`;

/** Ultimul card care a început până la `frame`. */
function indexAt(tl: { start: number }[], frame: number): number {
  for (let k = tl.length - 1; k > 0; k--) if (frame >= tl[k].start) return k;
  return 0;
}
const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Vibrații doar pe Android (iPhone n-are Vibration API), doar după un gest al omului, niciodată cu reduced motion. */
function buzz(pattern: number | number[]) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (!/Android/i.test(navigator.userAgent) || reducedMotion()) return;
  try {
    navigator.vibrate(pattern);
  } catch {}
}
const tipPending = () => {
  try {
    return typeof window !== "undefined" && !window.localStorage.getItem(TIP_KEY);
  } catch {
    return false;
  }
};
/** Porecla din Mosh Mode; „” și „Anonim” = fără poreclă. */
function nicknameOf(): string {
  try {
    const n = loadNickname().trim();
    return n && n.toLocaleLowerCase("ro-RO") !== "anonim" ? n : "";
  } catch {
    return "";
  }
}
/** Viewport-ul vizibil (spec §7: visualViewport pe iOS, unde barele Safari mănâncă din înălțime). */
function viewport(): { w: number; h: number } {
  if (typeof window === "undefined") return { w: 390, h: 844 };
  const v = window.visualViewport;
  const w = Math.round(v?.width ?? window.innerWidth);
  const h = Math.round(Math.min(window.innerHeight, v?.height ?? window.innerHeight));
  return { w: w || 390, h: h || 844 };
}
const isChoice = (k: string | null): k is "quiz" | "night" => k === "quiz" || k === "night";

type Hold = { i: number; key: string; at: number; autoMs: number | null };
type Press = { id: number; x: number; y: number; held: boolean; moved: boolean; swipe: boolean; dy: number; wasPlaying: boolean; t: ReturnType<typeof setTimeout> | undefined };

/**
 * Story-ul AFTR animat cu Remotion Player, full-bleed (design-v2 §7, „Chrome”).
 * - Ecranul se vopsește în culorile cardului (edgeTop sus, edgeBottom jos), cu crossfade de 200 ms la schimbarea
 *   cardului și în mijlocul lui (top5 la f82, noaptea spre zori, persona la dezvăluire); chrome-ul stă PESTE canvas.
 * - Tap dreapta 70% = înainte, stânga 30% = înapoi (tăieturi), tap pe o bară = salt, ții apăsat = pauză + chrome ascuns,
 *   tragi în jos = închide. Tastele ←/→, Space, Esc, 1–3.
 * - Opriri (HOLDS): quiz-ul și ghicitoarea nopții (butoane reale), persona („Atinge ca să afli”), rezumatul (până la tap).
 * - Barele și culorile se scriu din `frameupdate`, prin ref-uri; React re-randează doar când se schimbă cardul.
 */
export default function RemotionStory({
  slides,
  extras,
  onIndexChange,
  actions,
  note,
  onClose,
  startKey,
}: {
  slides: SlideData[];
  extras: StoryExtras;
  onIndexChange?: (orig: number, key: string) => void;
  /** conținutul rândului de jos (52 px), după card */
  actions?: (card: StoryCard, ctl: StoryControls) => ReactNode;
  note?: StoryNote | null;
  onClose: () => void;
  /** Jury (13 dec): cardul de pe care pornește povestea (ex. "mosh", din Mosh Mode); fără / necunoscut = primul card */
  startKey?: string | null;
}) {
  const player = useRef<PlayerRef>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const chromeRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const edgeA = useRef<HTMLDivElement>(null);
  const edgeB = useRef<HTMLDivElement>(null);
  const bandA = useRef<HTMLDivElement>(null);
  const bandB = useRef<HTMLDivElement>(null);
  const scrimTop = useRef<HTMLDivElement>(null);
  const scrimBottom = useRef<HTMLDivElement>(null);
  const fills = useRef<(HTMLSpanElement | null)[]>([]);

  // porecla (Mosh Mode) intră în extras aici; o poreclă deja pusă (ex. /qa) rămâne
  const [nick] = useState(nicknameOf);
  const base = useMemo<StoryExtras>(() => (nick && !extras.nickname ? { ...extras, nickname: nick } : extras), [extras, nick]);

  // design-v2: ORDER + porțile de date + bugetul de 14 carduri; cardurile noi (virtuale) au orig = -1
  const flow = useMemo(() => expandStory(slides, base), [slides, base]);
  const tl = useMemo(() => timeline(flow.slides), [flow]);
  const cards = useMemo(() => deckTheme(flow.slides.map((s) => s.key), base), [flow, base]);
  const gaps = useMemo(() => barGaps(flow.slides), [flow]);
  const total = tl.length ? tl[tl.length - 1].start + tl[tl.length - 1].frames : 1;
  const guess = hasNightGuess(base);
  // Cardul de start, fixat la montare (Player-ul citește initialFrame o singură dată). Cardurile de dinainte rămân
  // în poveste (barele lor pline; înapoi le redă, cu opririle rearmate de go()).
  const [startIdx] = useState(() => (startKey ? Math.max(0, tl.findIndex((t) => t.key === startKey)) : 0));
  const startFrame = tl[startIdx]?.start ?? 0;

  const [idx, setIdx] = useState(startIdx);
  const [answers, setAnswers] = useState<{ quiz: number | null; night: number | null }>({ quiz: null, night: null });
  const [hold, setHold] = useState<string | null>(null); // cheia cardului oprit: quiz / night / persona / summary
  const [revealed, setRevealed] = useState(false); // persona: după tap (sau după 4 s)
  const [hint, setHint] = useState(false); // „Atinge ca să continui” pe rezumat, după 3 s
  // Linia de brand (y 1770) nu se desenează unde ar intra sub rândul de jos (telefoanele scurte, Safari cu bare, laptop):
  // acolo s-ar suprapune cu butoanele și cu textul lor. Cât ții apăsat (chrome-ul ascuns, captură curată) revine.
  const [brandFits, setBrandFits] = useState(true);
  const [bare, setBare] = useState(false);
  const brand = brandFits || bare;
  const inputProps = useMemo(
    // personaHold: cât persona n-a fost dezvăluită, scena nu trece de cadrul opririi (Persona.tsx), oricâte cadre sare
    // player-ul pe un telefon lent: insigna nu apare niciodată înainte de tap (sau de auto-continuare)
    // nightHold: la fel pentru ghicitoarea nopții, cât n-a venit răspunsul (Night.tsx, <Freeze> la oprire)
    () => ({ slides: flow.slides, extras: { ...base, quizAnswer: answers.quiz, nightAnswer: answers.night, nightHold: guess && answers.night === null, personaHold: !revealed }, brand }),
    [flow, base, answers, revealed, brand, guess],
  );

  // starea de rulare, în afara randării (listener-ul de cadre, tap-urile, timerele)
  const rt = useRef({
    idx: -1,
    look: -1,
    layer: 0,
    edge: "", // ultimele margini aplicate (sus|jos|bandă): aceleași culori nu mai pornesc un crossfade
    hold: null as Hold | null,
    released: new Set<number>(), // opriri deja trecute în vizita curentă a cardului
    quiz: null as number | null,
    night: null as number | null,
    nightPick: null as null | { correct: boolean; buzzed: boolean },
    prev: null as number | null, // cadrul de la frameupdate-ul anterior: pasul de redare (opririle se armează înainte)
    emphasized: false,
    autoTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    hintTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    press: null as Press | null,
    hiddenWasPlaying: false,
    busy: false, // pauză pusă de un buton de jos (foaia de share)
    paused: false, // pauză pusă de om (Space)
  });

  // ── geometria: s = min(vw/1080, vh/1720), centrat (fitStory); înălțimea = viewport-ul vizibil ──
  const [vp, setVp] = useState(viewport);
  useEffect(() => {
    const on = () => setVp((v) => {
      const n = viewport();
      return v.w === n.w && v.h === n.h ? v : n;
    });
    on();
    window.addEventListener("resize", on);
    window.visualViewport?.addEventListener("resize", on);
    return () => {
      window.removeEventListener("resize", on);
      window.visualViewport?.removeEventListener("resize", on);
    };
  }, []);
  const fit = fitStory(vp.w, vp.h);
  // unde rămân benzi lângă canvas (telefoane înalte: sus/jos; laptop: stânga/dreapta), marginea canvas-ului se topește în
  // ele pe 28 px: scenele au lumini care ating marginea, iar benzile sunt plate. Restul (canvas tăiat de ecran): fără mască.
  const fy = fit.top > 0.5 ? Math.min(FEATHER, Math.round(fit.h * 0.04)) : 0;
  const fx = fit.left > 0.5 ? FEATHER : 0;
  const masks = [
    fy ? `linear-gradient(180deg, transparent, #000 ${fy}px, #000 calc(100% - ${fy}px), transparent)` : "",
    fx ? `linear-gradient(90deg, transparent, #000 ${fx}px, #000 calc(100% - ${fx}px), transparent)` : "",
  ].filter(Boolean);
  const feather: CSSProperties = masks.length
    ? { maskImage: masks.join(", "), WebkitMaskImage: masks.join(", "), maskComposite: "intersect", WebkitMaskComposite: "source-in" }
    : {};
  const box = { width: fit.w, height: fit.h, left: fit.left, top: fit.top };
  // coloana vizibilă a canvas-ului: barele și butoanele se aliniază cu ea (pe laptop nu sunt mai late decât cardul)
  const col = { left: Math.max(0, fit.left), width: Math.min(vp.w, fit.w) };

  // Capsula de deasupra rândului (toast, indicii): 16 px peste rând; dacă ar intra peste linia de brand (vizibilă pe
  // telefoanele înalte, între cardul canvas și rând), urcă deasupra ei, cu 12 px aer. Scris direct, fără re-randare.
  // Înălțimea reală a capsulei (indiciul de prima rulare are 2 rânduri): ResizeObserver, ca un toast mai înalt să urce și el.
  useLayoutEffect(() => {
    const row = rowRef.current;
    const slot = slotRef.current;
    if (!row || !slot) return;
    const place = () => {
      const rowTop = row.getBoundingClientRect().top - (stageRef.current?.getBoundingClientRect().top ?? 0);
      const brandTop = fit.top + BRAND_Y * fit.s;
      const brandBottom = fit.top + (BRAND_Y + BRAND_H) * fit.s;
      const rowBottom = rowTop + row.getBoundingClientRect().height;
      // linia atinge rândul (cu 8 px aer deasupra lui) → n-o desenăm cât se vede chrome-ul
      const fits = !(brandTop < rowBottom && brandBottom > rowTop - 8);
      const capH = Math.max(40, slot.getBoundingClientRect().height);
      let edge = rowTop - 16; // marginea de jos a capsulei (px de sus)
      if (fits && brandTop < rowTop && brandBottom > edge - capH) edge = Math.min(edge, brandTop - 12);
      slot.style.bottom = `${Math.max(0, vp.h - edge).toFixed(1)}px`;
      setBrandFits(fits);
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(place);
    ro.observe(slot);
    return () => ro.disconnect();
  }, [vp.h, fit.top, fit.s]);

  // Cifrele uriașe sunt în Archivo: pornim abia când fonturile sunt încărcate, altfel primul cadru „sare”.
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

  // ── culorile: marginile ecranului (două straturi, crossfade 200 ms) + cernelurile chrome-ului (variabile CSS) ──
  const applyEdge = useCallback((edge: Edge, instant: boolean) => {
    const r = rt.current;
    const root = rootRef.current;
    const sig = `${edge.top}|${edge.bottom}|${edge.css}`;
    if (!instant && sig === r.edge) return;
    r.edge = sig;
    const next = instant ? r.layer : 1 - r.layer;
    const layers = [edgeA.current, edgeB.current];
    const top = layers[next];
    const below = layers[1 - next];
    const band = [bandA.current, bandB.current][next];
    if (top && band) {
      // stratul de dedesubt rămâne plin (și când tap-urile vin mai repede de 200 ms): fondul night nu se vede printre ele
      if (!instant && below) {
        below.style.transition = "none";
        below.style.opacity = "1";
        below.style.zIndex = "0";
      }
      top.style.transition = "none";
      top.style.opacity = instant ? "1" : "0";
      top.style.zIndex = "1";
      top.style.background = `linear-gradient(180deg, ${edge.top} 0 50%, ${edge.bottom} 50% 100%)`;
      band.style.background = edge.css;
      if (!instant) {
        void top.offsetWidth; // opacitatea 0 se aplică înainte de tranziție
        top.style.transition = `opacity 200ms ${OUT}`;
        top.style.opacity = "1";
      } else if (below) below.style.opacity = "0";
      r.layer = next;
    }
    if (!root) return;
    const c = chromeOf(edge);
    const set = (k: string, v: string) => root.style.setProperty(k, v);
    set("--sx-ink", c.ink);
    set("--sx-track", alpha(c.ink, 0.3));
    set("--sx-cap-bg", alpha(c.ink, 0.1));
    set("--sx-cap-fg", alpha(c.ink, 0.72));
    set("--sx-gap", c.darkTop ? B.night : B.mist);
    set("--sx-ink-b", c.inkBottom);
    set("--sx-ink2-b", alpha(c.inkBottom, 0.72));
    set("--sx-quiet", c.darkBottom ? alpha(B.white, 0.12) : alpha(B.night, 0.08));
    set("--sx-hair", c.darkBottom ? alpha(B.white, 0.14) : alpha(B.night, 0.14));
    set("--sx-pri-bg", c.darkBottom ? B.lime : B.night);
    set("--sx-pri-fg", c.darkBottom ? B.night : B.white);
    if (scrimTop.current) scrimTop.current.style.opacity = c.darkTop ? "1" : "0";
    if (scrimBottom.current) scrimBottom.current.style.opacity = c.darkBottom ? "1" : "0";
  }, []);

  // primul card, înainte de primul cadru (și înainte de fonturi): fără ecran gol, fără benzi de altă culoare
  useLayoutEffect(() => {
    if (rt.current.idx >= 0 || !cards.length) return;
    applyEdge((cards[startIdx] ?? cards[0]).looks[0].edge, true);
  }, [cards, applyEdge, startIdx]);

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
  // pornit de pe alt card (startKey): barele cardurilor sărite sunt pline din primul paint, nu abia la primul cadru
  useLayoutEffect(() => {
    if (startIdx > 0 && rt.current.idx < 0) paint(startIdx, startFrame, true);
  }, [startIdx, startFrame, paint]);

  const canPlay = useCallback(() => {
    const r = rt.current;
    return !r.hold && !r.press?.held && !r.busy && !r.paused && !(typeof document !== "undefined" && document.hidden);
  }, []);
  /** Reia redarea, dacă nimic nu o ține pe loc. Niciodată pe ultimul cadru: play() acolo o ia de la capăt. */
  const resume = useCallback(() => {
    const p = player.current;
    if (!p || !canPlay()) return;
    if (p.getCurrentFrame() >= total - 1) return;
    p.play();
  }, [total, canPlay]);
  /** Pauză întâi, apoi seek (altfel Player-ul „reia după seek” și, la final, o ia de la capăt), apoi redă dacă se poate. */
  const seekPlay = useCallback(
    (frame: number) => {
      const p = player.current;
      if (!p) return;
      p.pause();
      p.seekTo(frame);
      if (canPlay() && frame < total - 1) p.play();
    },
    [total, canPlay],
  );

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
    const r = rt.current;
    const h = r.hold;
    if (!h) return;
    endHold();
    r.released.add(h.i);
    if (h.key === "persona") setRevealed(true);
    seekPlay(h.at);
  }, [endHold, seekPlay]);

  /** Răspunsul la quiz sau la ghicitoarea nopții: index, sau -1 când a trecut singur (8 s). */
  const answer = useCallback(
    (key: "quiz" | "night", k: number, byUser: boolean) => {
      const r = rt.current;
      const i = r.idx;
      const t = tl[i];
      if (!t || t.key !== key || r[key] !== null) return;
      r[key] = k;
      setAnswers((a) => ({ ...a, [key]: k }));
      if (key === "quiz") {
        const q = flow.slides[i]?.quiz;
        if (byUser && q) buzz(k === q.answer ? [12, 40, 18] : 8);
      } else {
        r.nightPick = byUser ? { correct: k === base.night?.guess?.answer, buzzed: false } : null;
      }
      const at = t.start + (holdOf(key, base)?.at ?? 40);
      if (r.hold) release();
      else {
        // ales înainte de oprire (variantele erau deja pe ecran): sare direct la dezvăluire
        r.released.add(i);
        seekPlay(at);
      }
    },
    [tl, flow, base, release, seekPlay],
  );

  const autoContinue = useCallback(() => {
    const h = rt.current.hold;
    if (!h) return;
    if (isChoice(h.key)) answer(h.key, -1, false);
    else release();
  }, [answer, release]);

  const openHold = useCallback(
    (h: Hold) => {
      const r = rt.current;
      const p = player.current;
      if (!p) return;
      p.pause();
      p.seekTo(h.at);
      r.hold = h;
      setHold(h.key);
      if (h.autoMs != null) r.autoTimer = setTimeout(autoContinue, h.autoMs);
      // rezumatul: după 3 s, „Atinge ca să continui”, ca toast (2,5 s), ca să nu stea peste eticheta de jos a cardului
      if (h.key === "summary")
        r.hintTimer = setTimeout(() => {
          setHint(true);
          r.hintTimer = setTimeout(() => setHint(false), 2500);
        }, SUMMARY_HINT_MS);
    },
    [autoContinue],
  );

  /** Accentul (spec §7): scale 1 → 1.04 → 1 în 320 ms pe butonul principal, o dată pe vizită. Fără, la reduced motion. */
  const emphasize = useCallback(() => {
    if (reducedMotion()) return;
    const el = rowRef.current?.querySelector<HTMLElement>("[data-primary]");
    el?.animate?.([{ scale: "1" }, { scale: "1.04", offset: 0.4 }, { scale: "1" }], { duration: 320, easing: "cubic-bezier(.3,0,.2,1)" });
  }, []);

  /** Un cadru nou de la Player: barele, indexul (state doar la schimbare), culorile, accentul și opririle. */
  const tick = useCallback(
    (frame: number) => {
      const r = rt.current;
      if (!tl.length) return;
      const prev = r.prev;
      r.prev = frame;
      const i = indexAt(tl, frame);
      const t = tl[i];
      const local = frame - t.start;
      if (i !== r.idx) {
        const first = r.idx < 0;
        r.idx = i;
        r.look = -1;
        r.emphasized = false;
        r.nightPick = null;
        paint(i, frame, true);
        setIdx(i);
        r.released.delete(i); // o intrare nouă pe card = o vizită nouă: oprirea lui se rearmează (ca la go())
        setRevealed(false);
        if (first) r.look = lookIndexAt(cards[i], local); // primul card are deja culorile (useLayoutEffect)
      } else paint(i, frame, false);

      // marginile: „look”-ul cardului (top5 la f82, noaptea după scrub, persona la dezvăluire); în ultimele 6 cadre ale
      // unui card cu cue de soare, deja cele ale cardului următor (ecranul se umple odată cu discul)
      const c = cards[i];
      const lead = !!c?.sunCue && !!cards[i + 1] && local >= t.frames - BAND_LEAD;
      const li = lead ? c.looks.length : lookIndexAt(c, local);
      if (li !== r.look) {
        r.look = li;
        applyEdge(lead ? cards[i + 1].looks[0].edge : c.looks[li].edge, false);
      }

      const em = Object.prototype.hasOwnProperty.call(EMPHASIS, t.key) ? EMPHASIS[t.key] : null;
      if (em !== null && !r.emphasized && local >= em && local < em + 15) {
        r.emphasized = true;
        emphasize();
      }
      const np = r.nightPick;
      if (t.key === "night" && np && !np.buzzed && local >= NIGHT_REVEAL_AT) {
        np.buzzed = true;
        buzz(np.correct ? [12, 40, 18] : 8);
      }

      if (r.hold) return;
      const h = holdOf(t.key, base);
      if (!h || r.released.has(i)) return;
      if (t.key === "quiz" && (r.quiz !== null || !flow.slides[i]?.quiz)) return;
      if (t.key === "night" && r.night !== null) return;
      const at = t.start + (h.at < 0 ? t.frames - 1 : Math.min(h.at, t.frames - 1));
      // pe telefoanele lente Player-ul sare cadre: ne oprim deja când următorul cadru ar trece de oprire
      if (!shouldArmHold(frame, at, prev)) return;
      openHold({ i, key: t.key, at, autoMs: h.autoMs });
    },
    [tl, cards, flow, base, paint, applyEdge, emphasize, openHold],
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
      const r = rt.current;
      if (!tl.length) return;
      const k = Math.max(0, Math.min(tl.length - 1, n));
      endHold();
      r.paused = false;
      r.released.delete(k); // oprirea cardului se rearmează la fiecare intrare
      if (k === r.idx) setRevealed(false);
      seekPlay(tl[k].start);
    },
    [tl, endHold, seekPlay],
  );

  /** Înapoi pe primul card = un „rubber band” de 16 px pe arcul snappy (fără, la reduced motion). */
  const nudge = useCallback(() => {
    if (reducedMotion()) return;
    stageRef.current?.animate?.(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(16px)", offset: 0.25, easing: OUT },
        { transform: "translateX(0)" },
      ],
      { duration: 520, easing: "cubic-bezier(.2,.9,.25,1)" },
    );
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

  /** Persona: tap → dezvăluirea (+ 18 ms pe Android). Înainte de oprire (f84) sare direct la ea. */
  const reveal = useCallback(() => {
    const r = rt.current;
    const t = tl[r.idx];
    if (!t || t.key !== "persona" || r.released.has(r.idx)) return;
    buzz(18);
    if (r.hold?.key === "persona") return release();
    const h = holdOf("persona");
    r.released.add(r.idx);
    setRevealed(true);
    seekPlay(t.start + (h?.at ?? 84));
  }, [tl, release, seekPlay]);

  /** Ce face un tap pe zona dreaptă, după card: înainte, dezvăluire (persona) sau nimic (o întrebare deschisă). */
  const forward = useCallback(() => {
    const r = rt.current;
    const t = tl[r.idx];
    if (!t) return;
    if (t.key === "quiz" && r.quiz === null && flow.slides[r.idx]?.quiz) return;
    if (t.key === "night" && guess && r.night === null) return;
    if (t.key === "persona" && !r.released.has(r.idx)) return reveal();
    next();
  }, [tl, flow, guess, reveal, next]);

  // tastatura: ←/→, Space = pauză, Esc = închide, 1–3 = varianta (quiz, ghicitoarea nopții)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const r = rt.current;
      const tag = (e.target as HTMLElement | null)?.closest?.("button, a, input, textarea, select");
      if (e.key === "ArrowRight") forward();
      else if (e.key === "ArrowLeft") back();
      else if (e.key === "Escape") onClose();
      else if (e.key === " " && !tag) {
        e.preventDefault();
        const p = player.current;
        if (!p) return;
        if (p.isPlaying()) {
          r.paused = true;
          p.pause();
        } else {
          r.paused = false;
          resume();
        }
      } else if (/^[1-4]$/.test(e.key)) {
        const t = tl[r.idx];
        const k = Number(e.key) - 1;
        if (t?.key === "quiz" && r.quiz === null) {
          const n = flow.slides[r.idx]?.quiz?.options.length ?? 0;
          if (k < Math.min(n, 4)) answer("quiz", k, true);
        } else if (t?.key === "night" && guess && r.night === null) {
          if (k < (base.night?.guess?.options.length ?? 0)) answer("night", k, true);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [forward, back, onClose, resume, answer, tl, flow, guess, base]);

  // pauză cât pagina e ascunsă (alt tab, ecran stins); la revenire, reia doar dacă rula. Oprirea își reia numărătoarea.
  useEffect(() => {
    const onVis = () => {
      const p = player.current;
      const r = rt.current;
      if (!p) return;
      if (document.hidden) {
        r.hiddenWasPlaying = p.isPlaying();
        p.pause();
        clearTimeout(r.autoTimer);
      } else {
        if (r.hold?.autoMs != null) r.autoTimer = setTimeout(autoContinue, r.hold.autoMs);
        if (r.hiddenWasPlaying) {
          r.hiddenWasPlaying = false;
          resume();
        }
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [resume, autoContinue]);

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

  // ── apăsarea: tap = navigare, ținut > 200 ms = pauză + chrome ascuns, tras în jos > 120 px = închide ──
  const clean = (on: boolean) => {
    setBare(on); // linia de brand ascunsă sub rând revine în captura curată (fără re-randare când încape oricum)
    const el = chromeRef.current;
    if (!el) return;
    el.style.transition = `opacity ${on ? 160 : 200}ms ${OUT}`;
    el.style.opacity = on ? "0" : "1";
  };
  const follow = (dy: number) => {
    const el = stageRef.current;
    if (el && !reducedMotion()) el.style.transform = dy > 0 ? `translateY(${(dy * 0.5).toFixed(1)}px)` : "";
  };
  const springBack = (dy: number) => {
    const el = stageRef.current;
    if (!el) return;
    el.style.transform = "";
    if (reducedMotion() || dy <= 0) return;
    el.animate?.([{ transform: `translateY(${(dy * 0.5).toFixed(1)}px)` }, { transform: "translateY(0)" }], {
      duration: 430,
      easing: CSS.supports?.("transition-timing-function", "linear(0, 1)") ? SNAPPY_LINEAR : OUT,
    });
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const r = rt.current;
    if (r.press) clearTimeout(r.press.t);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const press: Press = { id: e.pointerId, x: e.clientX, y: e.clientY, held: false, moved: false, swipe: false, dy: 0, wasPlaying: !!player.current?.isPlaying(), t: undefined };
    press.t = setTimeout(() => {
      if (rt.current.press !== press || press.swipe || press.moved) return;
      press.held = true;
      player.current?.pause();
      clean(true);
    }, LONG_PRESS_MS);
    r.press = press;
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const press = rt.current.press;
    if (!press || press.id !== e.pointerId || press.held) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (!press.moved && Math.hypot(dx, dy) > SWIPE_SLOP) {
      press.moved = true;
      press.swipe = dy > Math.abs(dx);
      clearTimeout(press.t);
    }
    if (press.swipe) {
      press.dy = Math.max(0, dy);
      follow(press.dy);
    }
  };
  const endPress = () => {
    const r = rt.current;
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
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const press = endPress();
    if (!press || press.held) return;
    if (press.swipe) {
      if (press.dy > SWIPE_CLOSE) return onClose();
      return springBack(press.dy);
    }
    if (press.moved) return;
    if ((e.clientX - col.left) / Math.max(1, col.width) < 0.3) back();
    else forward();
  };
  const onCancel = () => {
    const press = endPress();
    if (press?.swipe) springBack(press.dy);
  };

  // ── după index (o re-randare pe card) ──
  const card = flow.slides[idx];
  const key = card?.key ?? "";
  const orig = flow.orig[idx] ?? -1;
  useEffect(() => {
    onIndexChange?.(orig, key);
  }, [orig, key, onIndexChange]);

  const quizOpen = key === "quiz" && answers.quiz === null ? (card?.quiz ?? null) : null;
  const guessOpen = key === "night" && guess && answers.night === null ? (base.night?.guess ?? null) : null;
  // quiz-ul fără răspuns, ghicitoarea și persona dinaintea dezvăluirii nu se distribuie (spoiler): rândul de jos dispare
  const locked = !!quizOpen || !!guessOpen || (key === "persona" && !revealed);

  // prima rulare: indiciul de pe primul card, 2,4 s, o singură dată pe telefon
  const [tip, setTip] = useState(tipPending);
  useEffect(() => {
    if (!fontsReady || !tip) return;
    try {
      window.localStorage.setItem(TIP_KEY, "1");
    } catch {}
    const t = setTimeout(() => setTip(false), TIP_MS);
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
  // o singură capsulă deasupra rândului: nota > „Atinge ca să continui” (rezumat) > indiciul de prima rulare
  const slot: { k: string; text: string; live?: boolean } | null = toast
    ? { k: `n${toast.id}`, text: toast.text, live: true }
    : hint && hold === "summary"
      ? { k: "summary", text: "Atinge ca să continui" }
      : tip && fontsReady && idx === startIdx
        ? { k: "tip", text: TIP }
        : null;

  const first = cards[idx]?.looks[0]?.edge;
  const info: StoryCard = { i: idx, key, orig, count: flow.slides.length, ink: first ? chromeOf(first).inkBottom : B.white };
  const ariaText = card ? cardAria(card, base, idx, flow.slides.length, { quiz: answers.quiz, night: answers.night, revealed }) : "";
  const bottom = "max(12px, env(safe-area-inset-bottom))";
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div
      ref={rootRef}
      data-story-root
      data-card={key}
      data-hold={hold ?? ""}
      className="fixed inset-0 overflow-hidden select-none [-webkit-touch-callout:none]"
      style={{ fontFamily: FONT_TEXT, background: B.night }}
    >
      <style>{STORY_CSS}</style>
      {/* marginile ecranului: două straturi (crossfade), fiecare cu sus/jos și banda din spatele canvas-ului (ecrane late) */}
      {[0, 1].map((k) => (
        <div key={k} ref={k ? edgeB : edgeA} aria-hidden className="absolute inset-0" style={{ opacity: 0 }}>
          <div ref={k ? bandB : bandA} className="absolute inset-x-0" style={{ top: box.top, height: box.height }} />
        </div>
      ))}

      <div ref={stageRef} className="absolute inset-x-0 top-0 z-[2]" style={{ height: vp.h }}>
        {/* pana de pe margini acoperă și liniile de 1 px de la marginile fracționare (fondul night al compoziției) */}
        <div ref={canvasRef} data-story-canvas className="absolute" style={{ ...box, ...feather }}>
          {fontsReady ? (
            <Player
              ref={player}
              component={WrappedComposition}
              inputProps={inputProps}
              durationInFrames={total}
              initialFrame={startFrame}
              compositionWidth={STORY_W}
              compositionHeight={STORY_H}
              fps={FPS}
              autoPlay
              // D1 (03:30): fără gest pe pagină (QR, reîncărcare) AudioContext-ul Remotion rămâne suspendat și autoPlay
              // stătea pe cadrul 0. Povestea n-are media Remotion (muzica e StoryMusic, Web Audio), deci pornim mut.
              initiallyMuted
              loop={false}
              moveToBeginningWhenEnded={false}
              clickToPlay={false}
              doubleClickToFullscreen={false}
              spaceKeyToPlayOrPause={false}
              acknowledgeRemotionLicense
              // perf: povestea n-are <Audio> Remotion (muzica e Web Audio, StoryMusic): fără cele 5 <audio> partajate
              numberOfSharedAudioTags={0}
              style={{ width: "100%", height: "100%" }}
            />
          ) : (
            // până vin fonturile: culoarea primului cadru și semnul AFTR la 50% (niciodată ecran gol)
            <div className="grid h-full w-full place-items-center" style={{ background: cards[startIdx]?.cue ?? B.night }}>
              <span style={{ opacity: 0.5, color: cards[startIdx] ? chromeOf(cards[startIdx].looks[0].edge).ink : B.white }}>
                <AftrMark size={56} mark="currentColor" sun="currentColor" />
              </span>
            </div>
          )}
        </div>

        {/* stratul de tap: tot ecranul (și benzile), sub chrome */}
        <div
          aria-hidden
          data-story-tap
          className="absolute inset-0 z-10 touch-none"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onCancel}
          onContextMenu={(e) => e.preventDefault()}
        />

        {/* Quiz și ghicitoarea nopții: butoane reale peste variante (coordonatele compoziției), până la răspuns */}
        {(quizOpen || guessOpen) && (
          <div
            role="radiogroup"
            aria-label={quizOpen ? quizOpen.question : "La ce oră ai făcut ultima poză în ziua asta?"}
            className="pointer-events-none absolute z-[15]"
            style={box}
          >
            {(quizOpen ? quizOpen.options.slice(0, 4) : (guessOpen?.options ?? []).slice(0, 3)).map((o, k) => {
              const g = quizOpen ? QUIZ_OPT : GUESS_OPT;
              return (
                <button
                  key={`${o}-${k}`}
                  type="button"
                  role="radio"
                  aria-checked={false}
                  aria-label={o}
                  aria-keyshortcuts={String(k + 1)}
                  onClick={() => answer(quizOpen ? "quiz" : "night", k, true)}
                  className="sx-choice pointer-events-auto absolute rounded-full"
                  style={{
                    left: pct(g.x, STORY_W),
                    width: pct(g.w, STORY_W),
                    top: pct(g.y + k * (g.h + g.gap), STORY_H),
                    height: pct(g.h, STORY_H),
                  }}
                />
              );
            })}
          </div>
        )}
        {/* Persona: tot cardul e butonul „Atinge ca să afli” (tap-ul vine prin stratul de tap; aici, tastatura și cititoarele) */}
        {key === "persona" && !revealed && (
          <button
            type="button"
            aria-label="Atinge ca să afli"
            onClick={reveal}
            className="sx-focus pointer-events-none absolute z-[15] rounded-[20px]"
            style={box}
          />
        )}

        {/* ── chrome-ul: peste canvas, dispare cât ții apăsat ── */}
        <div ref={chromeRef} data-story-chrome className="pointer-events-none absolute inset-0 z-20">
          <div
            ref={scrimTop}
            aria-hidden
            className="absolute inset-x-0 top-0"
            style={{ height: "calc(96px + env(safe-area-inset-top))", background: "linear-gradient(180deg, rgb(0 8 32 / .32), rgb(0 8 32 / 0))", transition: `opacity 200ms ${OUT}` }}
          />
          <div
            ref={scrimBottom}
            aria-hidden
            className="absolute inset-x-0 bottom-0"
            style={{ height: "calc(112px + env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgb(0 8 32 / 0), rgb(0 8 32 / .40))", transition: `opacity 200ms ${OUT}` }}
          />

          {/* sus: barele (3 px, goluri de 4 px în act și 10 px între acte) + rândul de 44 px */}
          <div className="absolute top-0" style={{ left: col.left, width: col.width, paddingTop: "env(safe-area-inset-top)" }}>
            <div data-story-bars className="flex px-3 pt-2">
              {tl.map((t, k) => (
                <button
                  key={`${t.key}${k}`}
                  type="button"
                  aria-label={`Cardul ${k + 1} din ${tl.length}`}
                  aria-current={k === idx ? "step" : undefined}
                  data-key={t.key}
                  onClick={() => go(k)}
                  className="sx-focus pointer-events-auto relative h-[3px] min-w-0 flex-1 rounded-full"
                  style={{ marginLeft: gaps[k] ?? 0 }}
                >
                  {/* zona de tap: 44 px înălțime */}
                  <span aria-hidden className="absolute inset-x-0 -top-[20px] -bottom-[21px]" />
                  <span aria-hidden className="sx-ink absolute inset-0 overflow-hidden rounded-full" style={{ background: "var(--sx-track)" }}>
                    <span
                      ref={(el) => {
                        fills.current[k] = el;
                      }}
                      className="sx-ink absolute inset-0 origin-left rounded-full"
                      style={{ background: "var(--sx-ink)", transform: "scaleX(0)" }}
                    />
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-[5px] flex h-11 items-center gap-2 pl-3">
              {/* -3 px: muntele din AftrMark începe la 14% din cutie; marginea lui vizibilă cade pe capătul primei bare */}
              <span className="sx-ink -ml-[3px]" style={{ color: "var(--sx-ink)" }}>
                <AftrMark size={22} mark="currentColor" sun="currentColor" />
              </span>
              {base.demo && (
                <span
                  className="sx-ink inline-flex h-6 items-center rounded-full px-2.5 text-[12px] leading-none font-semibold tracking-[-0.005em] whitespace-nowrap"
                  style={{ background: "var(--sx-cap-bg)", color: "var(--sx-cap-fg)" }}
                >
                  {/* Mosh → Wrapped: pe cardul mosh e recordul real de pe telefon, restul story-ului e demo */}
                  {key === "mosh" && isRealMoshOnDemo(base) ? "Record real · restul demo" : "Demo · date fictive"}
                </span>
              )}
              <span className="flex-1" />
              <button
                type="button"
                aria-label="Închide"
                onClick={onClose}
                className="sx-press sx-focus sx-ink pointer-events-auto -mr-1 grid size-11 shrink-0 place-items-center rounded-full"
                style={{ color: "var(--sx-ink)" }}
              >
                <svg aria-hidden viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          </div>

          {/* capsula de deasupra rândului: toast / „Atinge ca să continui” / prima rulare, la 16 px peste rând */}
          <div
            ref={slotRef}
            className="absolute flex justify-center px-4"
            style={{ left: col.left, width: col.width, bottom: `calc(${bottom} + ${ROW + 16}px)` }}
            role="status"
            aria-live="polite"
          >
            {slot && (
              <p
                key={slot.k}
                className={`w-max max-w-[min(100%,340px)] rounded-[20px] px-4 py-[10px] text-center text-[15px] leading-5 font-semibold tracking-[-0.01em] text-balance text-white ${slot.live ? "pointer-events-auto select-text" : ""}`}
                style={{ minHeight: 40, background: "rgb(0 8 32 / .92)", boxShadow: "inset 0 0 0 1px rgb(255 255 255 / .09)", animation: `sx-in 160ms ${OUT} both` }}
              >
                {slot.k === "tip"
                  ? TIP.split(" · ").map((part, k, all) => (
                      <span key={k} className="block">
                        {k < all.length - 1 ? `${part} ·` : part}
                      </span>
                    ))
                  : slot.text}
              </p>
            )}
          </div>

          {/* jos: UN rând de 52 px (+ safe area), care nu-și schimbă niciodată înălțimea; dispare cât stă o întrebare deschisă */}
          <div
            className="absolute"
            style={{ left: col.left, width: col.width, bottom, opacity: locked ? 0 : 1, transition: `opacity 200ms ${OUT}`, pointerEvents: "none" }}
            aria-hidden={locked || undefined}
          >
            <div
              ref={rowRef}
              data-story-row
              className="mx-auto flex max-w-[480px] items-center gap-2 px-3"
              style={{ height: ROW, color: "var(--sx-ink-b)" } as CSSProperties}
            >
              {!locked && actions && <Actions render={actions} card={info} ctl={ctl} />}
            </div>
          </div>
        </div>
      </div>

      {/* cititoarele de ecran: ce spune cardul (spec §7) */}
      <p className="sr-only" aria-live="polite">
        {ariaText}
      </p>
    </div>
  );
}

/** Rândul de jos, randat de StoryScreen (ctl se cheamă doar din click-uri, nu în timpul randării). */
function Actions({ render, card, ctl }: { render: (card: StoryCard, ctl: StoryControls) => ReactNode; card: StoryCard; ctl: StoryControls }) {
  return <>{render(card, ctl)}</>;
}
