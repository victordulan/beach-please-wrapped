"use client";

import { useEffect, useRef, useState } from "react";
import Qr from "@/components/Qr";
import { displayFont, ErrorDot, Eyebrow, haptic, PrimaryButton, Screen, SecondaryButton, Title } from "@/components/wrapped/ui";
import { HEAT } from "@/lib/brand";
import { linearMagnitude, peakG, smooth, windowScore } from "@/lib/mosh/score";
import { deviceId, track } from "@/lib/events";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { type MoshBest, moshCardSlide } from "@/lib/moshCard";
import { isRealMotion } from "@/lib/mosh/motion";
import {
  endSession,
  formatElapsed,
  gapLine,
  hideSession,
  type MoshSession,
  type MoshSessionStats,
  sessionStats,
  shouldBuzz,
  startSession,
  statsLine,
  tickSession,
} from "@/lib/mosh/session";
import { bestMoshPeak, saveMoshPeak } from "@/lib/mosh/sessions";
import { SEND_MS, shouldSend } from "@/lib/mosh/throttle";
import { type LinkStatus, onNowPlaying, onRealtimeStatus, publishScore } from "@/lib/realtime";
import { buildStoryFiles, SAVE_HINT, saveToPhotos, shareFiles } from "@/lib/share";
import { myCrews } from "@/lib/crew";
import type { CrewTag, NowPlaying, Vec3 } from "@/lib/types";

type Phase = "intro" | "pit" | "done";
type ErrorKind = "denied" | "no-sensor" | null;
type Best = MoshBest; // recordul afișat sub „Cel mai mare mosh al tău” și pe cardul de share
/** Rezultatul sesiunii abia încheiate (QA: după o sesiune de 0, titlul „Cel mai mare” nu mai arată 0). */
type SessionResult = { score: number; stats: MoshSessionStats; newRecord: boolean };

const CARD_FOOTER = `Moshpit Meter · ${FESTIVAL_BRAND.name} ${FESTIVAL_BRAND.edition}`;
const NO_CARD = "N-am putut pregăti imaginea. Fă un screenshot.";

const WINDOW_MS = 1000;
const UI_MS = 100; // 10 Hz pe ecran
const POCKET_UI_MS = 1000; // în buzunar: cifra vizibilă se schimbă o dată pe secundă (scorul și trimiterea rămân la fel)
const HOLD_MS = 1000; // ieșirea din buzunar: apăsare lungă, ca atingerile din buzunar să nu iasă
const HOLD_SLOP_PX = 30; // degetul care alunecă mai mult de atât anulează apăsarea
const RING_R = 52;
const RING_C = 2 * Math.PI * RING_R;

const toVec = (a: DeviceMotionEventAcceleration | null): Vec3 | null =>
  a && a.x !== null ? { x: a.x ?? 0, y: a.y ?? 0, z: a.z ?? 0 } : null;

export default function MoshPage() {
  const [phase, setPhase] = useState<Phase>("intro");
  const [nickname, setNickname] = useState("");
  // bătălia de crew (/battle): pentru cine intră omul în pit. "" = solo
  const [crews, setCrews] = useState<CrewTag[]>([]);
  const [team, setTeam] = useState("");
  const [score, setScore] = useState(0);
  const [g, setG] = useState(0);
  const [best, setBest] = useState<Best | null>(null);
  const [result, setResult] = useState<SessionResult | null>(null);
  const [pocket, setPocket] = useState(false);
  const [elapsed, setElapsed] = useState(0); // ms în pit, afișat în buzunar (1 Hz)
  const [gapNote, setGapNote] = useState<string | null>(null); // „Ai blocat ecranul: …” după revenire
  const [awake, setAwake] = useState<boolean | null>(null); // wake lock activ? (false = ecranul se poate stinge)
  const [holding, setHolding] = useState<"sweep" | "fade" | null>(null); // apăsarea lungă (fade = reduce motion)
  const [song, setSong] = useState<NowPlaying | null>(null);
  const [error, setError] = useState<ErrorKind>(null);
  const [link, setLink] = useState<LinkStatus>("connecting"); // legătura cu ecranul mare (pastila din pit)

  const samples = useRef<{ t: number; m: number }[]>([]);
  const gravity = useRef<Vec3>({ x: 0, y: 0, z: 9.81 });
  const shown = useRef(0);
  const lastSent = useRef<number | null>(null);
  const lastSentAt = useRef(0);
  const maxSent = useRef<number | null>(null); // cel mai mare scor trimis în sesiunea asta (shouldSend)
  const songRef = useRef<NowPlaying | null>(null);
  const bestRef = useRef<{ score: number; peakG: number; at: Date; song: NowPlaying | null } | null>(null);
  const gotEvent = useRef(false);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const timers = useRef<number[]>([]);
  const noSensorTimer = useRef<number | null>(null);
  const starting = useRef(false); // review: dublu-tap pe „Intru în pit” pornea două seturi de intervale
  const session = useRef<MoshSession>(startSession(0));
  const lastSampleAt = useRef<number | null>(null); // ultimul `devicemotion` (Date.now), pentru pauze
  const pocketRef = useRef(false);
  const lastUiAt = useRef(0);
  const recordBefore = useRef(0); // recordul salvat dinainte de sesiune (vibrația din buzunar)
  const lastBuzz = useRef<{ peak: number; at: number } | null>(null);
  const holdTimer = useRef<number | null>(null);
  const holdFrom = useRef<{ id: number; x: number; y: number } | null>(null);

  // Cardul de share (PNG 1080×1920) se desenează cât timp e afișat rezultatul, ÎNAINTE de click:
  // share-ul trebuie să plece sincron din click (Safari pierde gestul după un await). Legat de `best`,
  // ca la „Încă o dată” cardul vechi să nu mai fie folosit.
  const [card, setCard] = useState<{ of: Best; files: File[] } | null>(null);
  const [shareNote, setShareNote] = useState<{ of: Best; text: string } | null>(null);
  const cardFiles = best && card?.of === best ? card.files : null; // null = încă se desenează
  useEffect(() => {
    if (phase !== "done" || !best || best.score <= 0) return;
    let alive = true;
    const slide = moshCardSlide(best, { festivalName: FESTIVAL_BRAND.name, nextEdition: FESTIVAL_BRAND.nextEdition });
    buildStoryFiles([slide], CARD_FOOTER)
      .then((files) => alive && setCard({ of: best, files }))
      .catch(() => alive && setCard({ of: best, files: [] }));
    return () => {
      alive = false;
    };
  }, [phase, best]);

  function onShareScore() {
    if (!best || !cardFiles) return;
    const of = best;
    setShareNote(null); // hint-ul de la încercarea trecută nu mai e valabil
    if (!cardFiles.length) {
      setShareNote({ of, text: NO_CARD });
      return;
    }
    // sincron din click, fără await înainte
    shareFiles(cardFiles, `Mosh-ul meu de la ${FESTIVAL_BRAND.name}: ${of.score}/100`).then((r) => {
      if (r === "shared") track("story_shared");
      if (r !== "unsupported") return;
      const save = saveToPhotos(cardFiles);
      setShareNote({ of, text: SAVE_HINT[save.via] });
      void save.then((s) => setShareNote(s === "downloaded" ? { of, text: SAVE_HINT.download } : null));
    });
  }

  useEffect(() => {
    setNickname(localStorage.getItem("bpw.nickname") ?? ""); // eslint-disable-line react-hooks/set-state-in-effect
    const mine = myCrews();
    setCrews(mine);
    const saved = localStorage.getItem("bpw.moshCrew") ?? "";
    setTeam(mine.some((c) => c.code === saved) ? saved : "");
    return onNowPlaying((p) => {
      songRef.current = p;
      setSong(p);
    });
  }, []);

  // Starea reală a legăturii (live / se conectează / offline): se reface singură după rețea, fundal, canal închis.
  useEffect(() => onRealtimeStatus(setLink), []);

  // Handler stabil (aceeași referință la add/removeEventListener); folosește doar ref-uri.
  const onMotion = useRef((e: DeviceMotionEvent) => {
    // Chrome pe desktop trimite un eveniment cu valori null: nu e senzor, deci nu oprește timer-ul „no-sensor”.
    if (!isRealMotion(e)) return;
    gotEvent.current = true;
    const r = linearMagnitude(
      { acceleration: toVec(e.acceleration), accelerationIncludingGravity: toVec(e.accelerationIncludingGravity) },
      gravity.current,
    );
    gravity.current = r.gravityEstimate;
    samples.current.push({ t: performance.now(), m: r.magnitude });
    lastSampleAt.current = Date.now();
  }).current;

  async function requestWakeLock() {
    try {
      const lock = (await navigator.wakeLock?.request("screen")) ?? null;
      wakeLock.current = lock;
      setAwake(!!lock);
      lock?.addEventListener("release", () => setAwake(false)); // sistemul îl poate lua (ecran ascuns, baterie)
    } catch {
      /* baterie slabă / mod economisire: mergem și fără */
      setAwake(false);
    }
  }

  useEffect(() => {
    const onVis = () => {
      if (phase !== "pit") return;
      if (document.visibilityState === "hidden") {
        // ecran blocat / altă aplicație: de aici nu mai măsurăm (iOS și Android opresc JS-ul și senzorul)
        session.current = hideSession(session.current, Date.now());
        holdCancel();
      } else {
        requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [phase]);

  function startLoops() {
    const id = deviceId();
    track("mosh_join", id);
    lastSent.current = null;
    maxSent.current = null;
    session.current = startSession(Date.now());
    lastSampleAt.current = null;
    lastBuzz.current = null;
    lastUiAt.current = 0;
    recordBefore.current = bestMoshPeak()?.score ?? 0;
    setGapNote(null);
    const nick = nickname.trim().slice(0, 16) || "Anonim";
    const crew = crews.find((c) => c.code === team) ?? null;
    timers.current.push(
      window.setInterval(() => {
        const now = performance.now();
        samples.current = samples.current.filter((s) => now - s.t <= WINDOW_MS);
        const mags = samples.current.map((s) => s.m);
        shown.current = smooth(shown.current, windowScore(mags));
        const s = Math.round(shown.current);
        const pg = peakG(mags);
        const at = Date.now();
        const gapsBefore = session.current.gapCount;
        session.current = tickSession(session.current, at, s, lastSampleAt.current);
        if (session.current.gapCount !== gapsBefore) setGapNote(gapLine(sessionStats(session.current)));
        // în buzunar ecranul se schimbă o dată pe secundă (mai puțină muncă), în mână la 10 Hz
        if (!pocketRef.current || at - lastUiAt.current >= POCKET_UI_MS) {
          lastUiAt.current = at;
          setScore(s);
          setG(pg);
          if (pocketRef.current) setElapsed(at - session.current.startedAt);
        }
        if (!bestRef.current || s > bestRef.current.score) {
          bestRef.current = { score: s, peakG: pg, at: new Date(), song: songRef.current };
          // record personal nou cu telefonul în buzunar: o vibrație scurtă (Android; pe iPhone nu face nimic)
          if (pocketRef.current && shouldBuzz(s, at, recordBefore.current, lastBuzz.current)) {
            lastBuzz.current = { peak: s, at };
            haptic("success");
          }
        }
      }, UI_MS),
      window.setInterval(() => {
        const sc = Math.round(shown.current);
        const now = Date.now();
        if (!shouldSend(sc, lastSent.current, now - lastSentAt.current, maxSent.current)) return;
        lastSent.current = sc;
        lastSentAt.current = now;
        maxSent.current = Math.max(maxSent.current ?? sc, sc);
        // nu aruncă niciodată; offline sau pe rețea lentă pleacă doar ultimul scor (lib/realtime.ts)
        void publishScore({
          deviceId: id,
          nickname: nick,
          crew,
          score: sc,
          peakG: peakG(samples.current.map((x) => x.m)),
          at: now,
        });
      }, SEND_MS),
    );
    noSensorTimer.current = window.setTimeout(() => {
      if (!gotEvent.current) {
        stopAll();
        setError("no-sensor");
        setPhase("intro");
      }
    }, 1500);
  }

  function enterPit() {
    // Totul pornește sincron, în handler-ul de click (Safari cere gestul).
    // requestPermission() se rezolvă asincron chiar dacă e deja „granted”: un dublu-tap rapid chema begin() de două
    // ori (intervale și trimiteri dublate). Garda se pune aici, sincron, și se scoate la ieșire sau la refuz.
    if (starting.current) return;
    starting.current = true;
    setError(null);
    localStorage.setItem("bpw.nickname", nickname.trim());
    const DME = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } })
      .DeviceMotionEvent;
    if (!DME) {
      starting.current = false;
      setError("no-sensor");
      return;
    }
    requestWakeLock();
    const begin = () => {
      haptic("success");
      window.addEventListener("devicemotion", onMotion);
      setPhase("pit");
      startLoops();
    };
    const denied = () => {
      starting.current = false;
      setError("denied");
    };
    if (typeof DME.requestPermission === "function") {
      DME.requestPermission()
        .then((r) => (r === "granted" ? begin() : denied()))
        .catch(denied);
    } else {
      begin();
    }
  }

  function stopAll() {
    window.removeEventListener("devicemotion", onMotion);
    timers.current.forEach((t) => clearInterval(t));
    timers.current = [];
    if (noSensorTimer.current !== null) window.clearTimeout(noSensorTimer.current); // review: nu rămâne agățat la ieșire
    noSensorTimer.current = null;
    wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
    holdCancel();
    pocketRef.current = false;
    setPocket(false);
    starting.current = false;
  }

  // ——— mod buzunar: ecran aproape negru, ecranul rămâne aprins (wake lock), noi măsurăm ———
  function enterPocket() {
    pocketRef.current = true;
    lastUiAt.current = Date.now();
    setElapsed(Date.now() - session.current.startedAt);
    setPocket(true);
    haptic("tap");
    if (!wakeLock.current || wakeLock.current.released) requestWakeLock(); // gest de click: îl cerem din nou dacă s-a pierdut
  }

  function exitPocket() {
    pocketRef.current = false;
    setPocket(false);
    haptic("tap");
  }

  function holdStart(id: number, x: number, y: number) {
    if (holdTimer.current !== null) return; // al doilea deget nu repornește apăsarea
    holdFrom.current = { id, x, y };
    setHolding(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "fade" : "sweep");
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      holdFrom.current = null;
      setHolding(null);
      exitPocket();
    }, HOLD_MS);
  }

  function holdCancel(id?: number) {
    if (id !== undefined && holdFrom.current && holdFrom.current.id !== id) return;
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
    holdFrom.current = null;
    setHolding(null);
  }

  function holdMove(id: number, x: number, y: number) {
    const f = holdFrom.current;
    if (f && f.id === id && Math.hypot(x - f.x, y - f.y) > HOLD_SLOP_PX) holdCancel(); // material care freacă ecranul
  }

  function leavePit() {
    stopAll();
    const b = bestRef.current;
    const stats = sessionStats(endSession(session.current, Date.now()));
    const before = bestMoshPeak();
    if (b && b.score > 0) {
      track("mosh_peak");
      saveMoshPeak({
        score: b.score,
        peakG: b.peakG,
        at: b.at,
        song: b.song ? { artist: b.song.artist, title: b.song.title, estimated: false } : null,
        source: "live",
        session: stats,
      });
    }
    // Sub „Cel mai mare mosh al tău” stă recordul (de pe telefonul ăsta), nu sesiunea: o sesiune de 0 după un 95
    // nu mai arată 0. Cardul de share folosește tot recordul.
    const mine: Best | null = b ? { score: b.score, peakG: b.peakG, song: b.song ? { artist: b.song.artist, title: b.song.title } : null } : null;
    const record: Best | null =
      before && before.score > (mine?.score ?? 0)
        ? { score: before.score, peakG: before.peakG, song: before.song ? { artist: before.song.artist, title: before.song.title } : null }
        : mine;
    setBest(record);
    setResult({ score: mine?.score ?? 0, stats, newRecord: !!mine && mine.score > 0 && mine.score > (before?.score ?? 0) });
    bestRef.current = null;
    shown.current = 0;
    samples.current = [];
    setScore(0);
    setPhase("done");
  }

  useEffect(() => () => stopAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // scala de căldură AFTR (rece → maxim), aceeași ca pe /stage și în story
  const heat = HEAT[Math.min(HEAT.length - 1, Math.floor((score / 100) * HEAT.length))];
  const displayNum = displayFont(62);
  // scorul e singurul lucru care se schimbă pe ecran: tranziție scurtă, cu easing-ul comun
  const scoreEase = "var(--dur-press) var(--ease)";

  if (phase === "pit" && pocket) {
    // OLED: negru pur = pixeli stinși. Doar o cifră mică, palidă, și timpul; restul ecranului e zona de ieșire.
    const fade = holding === "fade";
    return (
      <main
        className="fixed inset-0 flex flex-col bg-black text-white select-none"
        style={{ fontFamily: "var(--font-text), system-ui, sans-serif" }}
      >
        <div className="flex items-baseline justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] text-[15px] text-white/35 tabular-nums">
          <span>
            <span className="sr-only">Scor </span>
            {score}
          </span>
          <span>
            <span className="sr-only">Timp în pit </span>
            {formatElapsed(elapsed)}
          </span>
        </div>
        {(gapNote || awake === false) && (
          <div className="space-y-1 px-5 pt-3 text-[13px] leading-snug text-white/35">
            {gapNote && <p role="status">{gapNote}</p>}
            {awake === false && <p>Ecranul se poate stinge singur: pune Blocare automată pe Niciodată cât ești în pit.</p>}
          </div>
        )}
        <button
          type="button"
          aria-label="Ține apăsat o secundă ca să ieși din modul buzunar"
          className="flex flex-1 touch-none flex-col items-center justify-center pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none select-none focus-visible:bg-white/[0.04]"
          style={{ WebkitTouchCallout: "none", WebkitTapHighlightColor: "transparent" }}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            holdStart(e.pointerId, e.clientX, e.clientY);
            try {
              e.currentTarget.setPointerCapture(e.pointerId); // touch e capturat oricum; aici doar pentru mouse
            } catch {
              /* pointer deja inactiv: apăsarea merge și fără captură */
            }
          }}
          onPointerMove={(e) => holdMove(e.pointerId, e.clientX, e.clientY)}
          onPointerUp={(e) => holdCancel(e.pointerId)}
          onPointerCancel={(e) => holdCancel(e.pointerId)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
              e.preventDefault();
              holdStart(-1, 0, 0);
            }
          }}
          onKeyUp={() => holdCancel(-1)}
          onBlur={() => holdCancel()}
        >
          <svg aria-hidden width="128" height="128" viewBox="0 0 128 128" className="-rotate-90">
            <circle cx="64" cy="64" r={RING_R} fill="none" stroke="rgb(255 255 255 / 0.10)" strokeWidth="3" />
            <circle
              cx="64"
              cy="64"
              r={RING_R}
              fill="none"
              stroke="rgb(255 255 255 / 0.55)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING_C}
              style={
                fade
                  ? // reduce motion: inelul nu se rotește, doar se aprinde în 1 s
                    { strokeDashoffset: 0, opacity: 1, transition: `opacity ${HOLD_MS}ms linear` }
                  : {
                      strokeDashoffset: holding ? 0 : RING_C,
                      opacity: holding ? 1 : 0,
                      transition: holding
                        ? `stroke-dashoffset ${HOLD_MS}ms linear`
                        : "stroke-dashoffset 150ms ease-out, opacity 150ms ease-out",
                    }
              }
            />
          </svg>
          <span className="mt-5 text-[13px] text-white/35">{holding ? "Mai ține…" : "Ține apăsat ca să ieși"}</span>
        </button>
      </main>
    );
  }

  if (phase === "pit") {
    return (
      <Screen className="flex flex-col items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {/* lumina din margini crește cu scorul (doar opacitate/umbră, fără mișcare de fundal) */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0"
          style={{ boxShadow: `inset 0 0 ${24 + score * 2.2}px ${heat}`, transition: `box-shadow ${scoreEase}` }}
        />
        <div className="flex w-full items-center justify-between">
          <Eyebrow accent>Mosh Mode</Eyebrow>
          {link !== "offline" ? (
            <span className="edge inline-flex h-8 items-center gap-2 rounded-full bg-white/[0.08] px-3 text-[11px] font-extrabold tracking-[0.08em] text-white/80 uppercase">
              <span aria-hidden className={`h-2 w-2 rounded-full ${link === "live" ? "bg-[#73F94C]" : "bg-white/50"}`} />{" "}
              {link === "live" ? "live pe ecranul mare" : "se conectează…"}
            </span>
          ) : (
            <span className="edge inline-flex h-8 items-center gap-2 rounded-full bg-white/[0.08] px-3 text-[11px] font-extrabold tracking-[0.08em] text-white/65 uppercase">
              <span aria-hidden className="h-2 w-2 rounded-full bg-[#FD7FD2]" /> fără ecranul mare
            </span>
          )}
        </div>
        <div className="w-full text-center">
          <div
            aria-live="off"
            className="text-[44vw] leading-[0.8] font-black tracking-[-0.02em] tabular-nums"
            style={{ ...displayNum, color: heat, textShadow: score >= 85 ? `0 0 40px ${heat}` : "none", transition: `color ${scoreEase}` }}
          >
            {score}
          </div>
          <p className="mt-4 text-[17px] text-white/65 tabular-nums">vârf {g.toFixed(1).replace(".", ",")} g</p>
          {song && (
            <p className="edge mx-auto mt-8 flex max-w-full items-center gap-2 rounded-[20px] bg-white/[0.06] px-4 py-3 text-left text-[15px]">
              <span aria-hidden className="text-[#FD7FD2]">
                ♪
              </span>
              <span className="truncate font-semibold">{song.title}</span>
              <span className="truncate text-white/65">· {song.artist}</span>
            </p>
          )}
          {gapNote && (
            <p role="status" className="mx-auto mt-4 max-w-[34ch] text-[13px] leading-snug text-pretty text-white/48">
              {gapNote}
            </p>
          )}
        </div>
        <div className="w-full space-y-2">
          <button
            type="button"
            onClick={enterPocket}
            className="press h-12 w-full rounded-full text-[15px] font-bold text-white/65 underline underline-offset-4"
          >
            Pune-l în buzunar
          </button>
          <SecondaryButton onClick={leavePit} className="material h-16">
            Ies din pit
          </SecondaryButton>
        </div>
      </Screen>
    );
  }

  return (
    <Screen className="flex flex-col justify-center gap-6 px-5 py-[max(2rem,env(safe-area-inset-top))]">
      <div className="space-y-3">
        <Eyebrow accent>Moshpit Meter</Eyebrow>
        <Title>
          Mosh
          <br />
          <span className="text-[#EE43DF]">Mode</span>
        </Title>
      </div>

      {phase === "done" && result && (
        <div className="rise depth rounded-[20px] bg-[#0B1B45] p-5">
          {best && best.score > 0 ? (
            <>
              <Eyebrow>Cel mai mare mosh al tău</Eyebrow>
              <p
                className="mt-2 text-[88px] leading-[0.86] font-black tracking-[-0.02em] tabular-nums"
                style={{ ...displayNum, color: HEAT[Math.min(HEAT.length - 1, Math.floor((best.score / 100) * HEAT.length))] }}
              >
                {best.score}
              </p>
              <p className="mt-2 text-[15px] text-white/65 tabular-nums">vârf {best.peakG.toFixed(1).replace(".", ",")} g</p>
              {best.song && (
                <p className="mt-3 text-[15px] text-white/65">
                  la ♪ <b className="font-semibold text-white">{best.song.title}</b> · {best.song.artist}
                </p>
              )}
            </>
          ) : (
            <>
              <Eyebrow>Sesiunea asta</Eyebrow>
              <p
                className="mt-2 text-[88px] leading-[0.86] font-black tracking-[-0.02em] tabular-nums"
                style={{ ...displayNum, color: HEAT[0] }}
              >
                {result.score}
              </p>
            </>
          )}
          <div className="mt-4 space-y-1 border-t border-white/[0.09] pt-3 text-[13px] leading-snug text-white/65 tabular-nums">
            {best && best.score > 0 && (
              <p>
                <b className="font-semibold text-white">Sesiunea asta: {result.score}</b>
                {result.newRecord && " · record nou"}
              </p>
            )}
            <p>{statsLine(result.stats)}</p>
            {gapLine(result.stats) && <p className="text-white/48">{gapLine(result.stats)}</p>}
          </div>
          {best && best.score > 0 && <p className="mt-3 text-[13px] text-white/48">Intră automat în Wrapped-ul tău.</p>}
          {best && best.score > 0 && (
            <>
              <SecondaryButton onClick={onShareScore} disabled={!cardFiles} aria-busy={!cardFiles} className="mt-4">
                Distribuie scorul
              </SecondaryButton>
              {shareNote?.of === best && (
                <p role="status" className="mt-3 text-center text-[13px] text-white/65">
                  {shareNote.text}
                </p>
              )}
            </>
          )}
        </div>
      )}

      <div className="space-y-2">
        <p className="text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
          Ține telefonul în mână, cu ecranul aprins, și sari. Scorul tău apare live pe ecranul mare.
        </p>
        <p className="text-[15px] leading-[1.4] text-pretty text-white/48">
          Merge și cu telefonul în buzunar: ecranul rămâne aprins, noi măsurăm.
        </p>
      </div>

      <div className="space-y-3">
        <input
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="Nickname (apare pe ecranul mare)"
          aria-label="Nickname"
          maxLength={16}
          autoCorrect="off"
          enterKeyHint="go"
          className="field"
        />
        {crews.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-[15px] text-white/65">Pentru cine sari</legend>
            <div className="flex flex-wrap gap-2">
              {[{ code: "", name: "Doar pentru mine" }, ...crews].map((c) => (
                <button
                  key={c.code || "solo"}
                  type="button"
                  aria-pressed={team === c.code}
                  onClick={() => {
                    setTeam(c.code);
                    localStorage.setItem("bpw.moshCrew", c.code);
                  }}
                  className={`press min-h-11 rounded-full px-4 text-[15px] font-semibold ${
                    team === c.code ? "bg-white text-[#001030]" : "edge text-white/80"
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <PrimaryButton onClick={enterPit}>{phase === "done" ? "Încă o dată" : "Intru în pit"}</PrimaryButton>
      </div>

      {error === "denied" && (
        <div role="alert" className="rise edge rounded-[20px] bg-[#0B1B45] p-4">
          <div className="flex gap-3">
            <ErrorDot />
            <div>
              <p className="text-[17px] font-semibold tracking-[-0.01em]">N-avem acces la senzorul de mișcare.</p>
              <p className="mt-1 text-[15px] leading-snug text-white/65">
                Pe iPhone: Setări → Apps → Safari → activează „Motion &amp; Orientation Access”, apoi reîncarcă pagina și
                apasă din nou.
              </p>
              {/* Safari pe desktop ajunge tot aici (are requestPermission, dar nu are senzor) */}
              <p className="mt-3 mb-3 text-[15px] text-white/65">Sau deschide pe telefon:</p>
            </div>
          </div>
          <Qr path="/mosh" size={180} />
        </div>
      )}
      {error === "no-sensor" && (
        <div role="alert" className="rise edge rounded-[20px] bg-[#0B1B45] p-4">
          <div className="flex gap-3">
            <ErrorDot />
            <div>
              <p className="text-[17px] font-semibold tracking-[-0.01em]">Dispozitivul ăsta nu are senzor de mișcare.</p>
              <p className="mt-1 mb-3 text-[15px] text-white/65">Deschide pe telefon:</p>
            </div>
          </div>
          <Qr path="/mosh" size={180} />
        </div>
      )}
    </Screen>
  );
}
