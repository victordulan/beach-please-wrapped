"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AftrLogo } from "@/components/brand/Logo";
import { CrewPicker } from "@/components/mosh/CrewPicker";
import { HeatGauge, heatStep, scoreInk } from "@/components/mosh/HeatGauge";
import { InAppNote } from "@/components/mosh/InAppNote";
import { SensorError, type SensorErrorKind } from "@/components/mosh/SensorError";
import { BottomBar, displayFont, haptic, PrimaryButton, Screen, SecondaryButton, Title } from "@/components/wrapped/ui";
import { linearMagnitude, peakG, smooth, windowScore } from "@/lib/mosh/score";
import { deviceId, track } from "@/lib/events";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { type MoshBest, moshCardSlide } from "@/lib/moshCard";
import { isRealMotion } from "@/lib/mosh/motion";
import { mayBroadcast, motionSample, PIT_CLOSED, type PitGate, pitGate } from "@/lib/mosh/joinGate";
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
  tickSession,
} from "@/lib/mosh/session";
import { lateSong, leaveOutcome, withEndSong } from "@/lib/mosh/leave";
import { attachMoshSong, bestMoshPeak, saveMoshPeak } from "@/lib/mosh/sessions";
import { makeMoshRef } from "@/lib/moshRef";
import { scoreToSend, SEND_MS, shouldSend } from "@/lib/mosh/throttle";
import { type LinkStatus, onNowPlaying, onRealtimeStatus, publishScore } from "@/lib/realtime";
import { buildStoryFiles, SAVE_HINT, saveToPhotos, shareFiles, warmShareAssets } from "@/lib/share";
import { myCrews } from "@/lib/crew";
import { pruneCrews } from "@/lib/crewApi";
import type { CrewTag, NowPlaying, Vec3 } from "@/lib/types";

type Phase = "intro" | "pit" | "done";
type ErrorKind = SensorErrorKind | null;
type Best = MoshBest; // recordul afișat sub „Cel mai mare mosh al tău” și pe cardul de share
/** Rezultatul sesiunii abia încheiate (QA: după o sesiune de 0, titlul „Cel mai mare” nu mai arată 0). */
type SessionResult = { score: number; stats: MoshSessionStats; newRecord: boolean };

const CARD_FOOTER = `Moshpit Meter · ${FESTIVAL_BRAND.name} ${FESTIVAL_BRAND.edition}`;
const NO_CARD = "N-am putut pregăti imaginea. Fă un screenshot.";
/** Jury (13 dec): Wrapped-ul demo cu recordul real de pe telefon, pornit pe cardul mosh (app/wrapped/page.tsx). */
const WRAPPED_FROM_MOSH = "/wrapped?demo&from=mosh";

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
  const [saved, setSaved] = useState(0); // recordul de pe telefonul ăsta, marcat pe scală înainte de pit
  const [result, setResult] = useState<SessionResult | null>(null);
  // B3: referința locală a vârfului din sesiunea asta, pentru „Vezi scorul în Wrapped” (fără scor în URL)
  const [wrappedRef, setWrappedRef] = useState<string | null>(null);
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
  const peakSinceSend = useRef<number | null>(null); // vârful de la ultima trimitere (e2e M2: tick-ul de 1 Hz îl rata)
  const pubCtx = useRef<{ deviceId: string; nickname: string; crew: CrewTag | null } | null>(null);
  const lastMotionT = useRef<number | null>(null); // performance.now() al ultimului eșantion (dt pentru gravitație)
  const songRef = useRef<NowPlaying | null>(null);
  // D4: vârful salvat fără melodie așteaptă primul now_playing de după ieșire (SONG_GRACE_MS), fără să blocheze nimic
  const pendingSong = useRef<{ at: Date; leftAt: number; card: Best | null } | null>(null);
  const bestRef = useRef<{ score: number; peakG: number; at: Date; song: NowPlaying | null } | null>(null);
  // primul eșantion valid al sesiunii: abia atunci mosh_join și scoruri spre /stage (lib/mosh/joinGate.ts)
  const gate = useRef<PitGate>(PIT_CLOSED);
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

  // „Vezi recordul în Wrapped”: cât omul se uită la scor, aducem în fundal story-ul (Remotion, același chunk ca în
  // /wrapped), ca demo-ul să pornească repede. O singură dată; fără Economizor de date.
  const storyWarm = useRef(false);
  useEffect(() => {
    if (phase !== "done" || !best || best.score <= 0 || storyWarm.current) return;
    const save = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (save) return;
    const t = window.setTimeout(() => {
      storyWarm.current = true;
      import("@/components/wrapped/StoryScreen").catch(() => undefined);
    }, 1500);
    return () => window.clearTimeout(t);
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
      void save.then((s) =>
        setShareNote(s === "downloaded" ? { of, text: SAVE_HINT.download } : s === "unsupported" ? { of, text: SAVE_HINT.inapp } : null),
      );
    });
  }

  useEffect(() => {
    setNickname(localStorage.getItem("bpw.nickname") ?? ""); // eslint-disable-line react-hooks/set-state-in-effect
    const mine = myCrews();
    setCrews(mine);
    const savedCrew = localStorage.getItem("bpw.moshCrew") ?? "";
    setTeam(mine.some((c) => c.code === savedCrew) ? savedCrew : "");
    // #31 §6: crew-urile șterse pe server dispar din picker și fără o vizită pe /crew (eroare de rețea = nu uită nimic)
    void pruneCrews().then((changed) => {
      if (!changed) return;
      const left = myCrews();
      setCrews(left);
      setTeam((t) => (left.some((c) => c.code === t) ? t : ""));
    });
    setSaved(bestMoshPeak()?.score ?? 0);
    return onNowPlaying((p) => {
      songRef.current = p;
      setSong(p);
      const pend = pendingSong.current;
      if (!pend) return;
      pendingSong.current = null; // primul now_playing decide („Oprește” = null anulează)
      const late = lateSong(p, pend.leftAt, Date.now());
      if (!late) return;
      attachMoshSong(pend.at, late);
      // cardul se redesenează doar dacă arată vârful sesiunii (nu un record mai vechi)
      setBest((cur) => (cur && cur === pend.card ? withEndSong(cur, late) : cur));
    });
  }, []);

  // Starea reală a legăturii (live / se conectează / offline): se reface singură după rețea, fundal, canal închis.
  useEffect(() => onRealtimeStatus(setLink), []);

  // Eroarea de senzor stă în pagină, chiar deasupra barei cu butonul (în bară ar acoperi jumătate de iPhone SE):
  // când apare (refuz pe iPhone, laptop fără senzor), o aducem în ecran. scroll-margin-ul ține cont de bară.
  const errBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!error) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    errBox.current?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [error]);

  // Handler stabil (aceeași referință la add/removeEventListener); folosește doar ref-uri.
  const onMotion = useRef((e: DeviceMotionEvent) => {
    // Chrome pe desktop trimite un eveniment cu valori null: nu e senzor, deci nu oprește timer-ul „no-sensor”.
    if (!isRealMotion(e)) return;
    const g = motionSample(gate.current, e);
    gate.current = g.gate;
    // mosh_join abia acum: fără senzor, cu refuz sau cu date nule nu apare nimeni pe /stage
    if (g.join && pubCtx.current) track("mosh_join", pubCtx.current.deviceId);
    const t = performance.now();
    const prevT = lastMotionT.current;
    lastMotionT.current = t;
    const r = linearMagnitude(
      { acceleration: toVec(e.acceleration), accelerationIncludingGravity: toVec(e.accelerationIncludingGravity) },
      gravity.current,
      prevT === null ? undefined : (t - prevT) / 1000,
      prevT === null, // primul eșantion din sesiune: gravitația pornește din el
    );
    gravity.current = r.gravityEstimate;
    samples.current.push({ t, m: r.magnitude });
    lastSampleAt.current = Date.now();
  }).current;

  async function requestWakeLock() {
    try {
      const lock = (await navigator.wakeLock?.request("screen")) ?? null;
      if (!starting.current) {
        // review-mosh M5: am ieșit din pit (sau s-a refuzat senzorul) cât așteptam: nu-l lăsăm agățat
        lock?.release().catch(() => {});
        return;
      }
      if (wakeLock.current && wakeLock.current !== lock) wakeLock.current.release().catch(() => {}); // fără două
      wakeLock.current = lock;
      setAwake(!!lock);
      // sistemul îl poate lua (ecran ascuns, baterie); unul înlocuit de noi nu mai schimbă starea
      lock?.addEventListener("release", () => {
        if (wakeLock.current === lock || wakeLock.current === null) setAwake(false);
      });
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
    lastSent.current = null;
    maxSent.current = null;
    peakSinceSend.current = null;
    gate.current = pitGate(); // review-phones M6 / e2e M8: verificarea „no-sensor” la fiecare intrare în pit
    lastMotionT.current = null;
    session.current = startSession(Date.now());
    lastSampleAt.current = null;
    lastBuzz.current = null;
    pendingSong.current = null;
    lastUiAt.current = 0;
    recordBefore.current = bestMoshPeak()?.score ?? 0;
    setGapNote(null);
    const nick = nickname.trim().slice(0, 16) || "Anonim";
    const crew = crews.find((c) => c.code === team) ?? null;
    pubCtx.current = { deviceId: id, nickname: nick, crew };
    timers.current.push(
      window.setInterval(() => {
        const now = performance.now();
        samples.current = samples.current.filter((s) => now - s.t <= WINDOW_MS);
        const mags = samples.current.map((s) => s.m);
        shown.current = smooth(shown.current, windowScore(mags));
        const s = Math.round(shown.current);
        peakSinceSend.current = Math.max(peakSinceSend.current ?? s, s);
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
        // review-phones M5: pagina ascunsă (Android ține timer-ele) nu mai trimite scoruri și semne de viață
        if (document.visibilityState === "hidden") return;
        if (!mayBroadcast(gate.current)) return; // încă niciun eșantion valid: nu apărem pe /stage cu 0
        const sc = scoreToSend(Math.round(shown.current), peakSinceSend.current, maxSent.current);
        const now = Date.now();
        if (!shouldSend(sc, lastSent.current, now - lastSentAt.current, maxSent.current)) return;
        peakSinceSend.current = null;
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
      if (!gate.current.sampled) {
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
    try {
      localStorage.setItem("bpw.nickname", nickname.trim());
    } catch {
      /* Safari privat / stocare plină: intrăm în pit și fără să ținem minte numele */
    }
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
      void warmShareAssets(); // fz1: chunk-ul qrcode al cardului de share, adus cât omul e în pit
    };
    const denied = () => {
      starting.current = false;
      // review-mosh M5: fără senzor nu ținem ecranul aprins pe intro
      wakeLock.current?.release().catch(() => {});
      wakeLock.current = null;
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
    gate.current = PIT_CLOSED; // eșantioanele întârziate de după ieșire nu mai fac join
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
    const b = bestRef.current;
    // e2e M2: vârful sesiunii pleacă o dată pe /stage dacă ieșim înainte de tick-ul următor
    const ctx = pubCtx.current;
    if (b && ctx && mayBroadcast(gate.current) && b.score > (maxSent.current ?? 0) && document.visibilityState !== "hidden") {
      maxSent.current = b.score;
      void publishScore({ ...ctx, score: b.score, peakG: b.peakG, at: Date.now() });
    }
    stopAll();
    const stats = sessionStats(endSession(session.current, Date.now()));
    // vârful, recordul și ce se salvează: lib/mosh/leave.ts (testat în tests/mosh-leave.test.ts)
    // D4: fără melodie la vârf, dar știută acum (jurat intrat târziu) → melodia de final, marcată ca atare
    const out = leaveOutcome(b, stats, bestMoshPeak(), songRef.current);
    if (out.peak) {
      track("mosh_peak");
      saveMoshPeak(out.peak);
    }
    let ref: string | null = null;
    if (out.peak && out.peak.score >= 1) {
      try {
        ref = makeMoshRef(out.peak.at, localStorage);
      } catch {
        ref = null;
      }
    }
    setWrappedRef(ref);
    pendingSong.current = out.awaitSong && out.peak ? { at: out.peak.at, leftAt: Date.now(), card: out.mine } : null;
    setBest(out.record);
    setResult({ score: out.score, stats, newRecord: out.newRecord });
    bestRef.current = null;
    shown.current = 0;
    samples.current = [];
    setScore(0);
    setPhase("done");
  }

  useEffect(() => () => stopAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // scala de căldură AFTR (rece → maxim), aceeași ca pe /stage și în story: lumina din margini și LED-urile
  const heat = heatStep(score);
  const displayNum = displayFont(62);
  // scorul e singurul lucru care se schimbă pe ecran: tranziție scurtă, cu easing-ul comun
  const scoreEase = "var(--dur-press) var(--ease)";
  const crewName = crews.find((c) => c.code === team)?.name ?? null;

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
    // Ecranul se potrivește în înălțimea telefonului (h-dvh): instrumentul se micșorează când apar melodia și notele,
    // ca butoanele să rămână pe ecran și pe un iPhone SE. Cutia instrumentului e container de mărime: lățimea lui =
    // min(toată lățimea + 1,5rem, 4/3 din înălțimea cutiei), viewBox-ul HeatGauge fiind 4:3.
    // Telefonul culcat (#31 M3, ecran scund): două coloane, instrumentul în stânga, restul în dreapta. Doar CSS, deci
    // nimic nu se demontează la rotire: măsurarea și trimiterea scorului merg mai departe.
    const notes = gapNote || awake === false;
    return (
      <Screen className="flex h-dvh flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] [@media(orientation:landscape)_and_(max-height:500px)]:grid [@media(orientation:landscape)_and_(max-height:500px)]:max-w-[56rem] [@media(orientation:landscape)_and_(max-height:500px)]:grid-cols-2 [@media(orientation:landscape)_and_(max-height:500px)]:grid-rows-[auto_1fr_auto] [@media(orientation:landscape)_and_(max-height:500px)]:gap-x-8 [@media(orientation:landscape)_and_(max-height:500px)]:pr-[max(1.25rem,env(safe-area-inset-right))] [@media(orientation:landscape)_and_(max-height:500px)]:pl-[max(1.25rem,env(safe-area-inset-left))]">
        {/* lumina din margini crește cu scorul (doar umbră, fără mișcare de fundal) */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0"
          style={{ boxShadow: `inset 0 0 ${20 + score * 1.6}px ${heat}`, transition: `box-shadow ${scoreEase}` }}
        />
        <div className="flex min-h-11 shrink-0 items-center justify-between gap-4 text-[15px] font-semibold [@media(orientation:landscape)_and_(max-height:500px)]:col-start-2 [@media(orientation:landscape)_and_(max-height:500px)]:row-start-1">
          <p className="flex items-center gap-2 text-white/65">
            <span
              aria-hidden
              className={`h-2.5 w-2.5 rounded-full ${link === "live" ? "bg-[#73F94C]" : link === "offline" ? "bg-[#FD7FD2]" : "bg-white/50"}`}
            />
            {link === "live" ? "Live pe ecranul mare" : link === "offline" ? "Fără ecranul mare" : "Se conectează…"}
          </p>
          {crewName && <p className="min-w-0 truncate text-white/48">Pentru {crewName}</p>}
        </div>

        <div className="@container flex min-h-0 flex-1 flex-col justify-center py-4 [@media(orientation:landscape)_and_(max-height:500px)]:contents">
          <div className="flex min-h-36 shrink basis-[calc(75cqw+1.125rem)] items-center justify-center [container-type:size] [@media(orientation:landscape)_and_(max-height:500px)]:col-start-1 [@media(orientation:landscape)_and_(max-height:500px)]:row-[1/4] [@media(orientation:landscape)_and_(max-height:500px)]:min-h-0">
            <HeatGauge value={score} className="w-[min(100cqw+1.5rem,133.33cqh)] shrink-0">
              <span
                aria-live="off"
                className="block leading-[0.8] font-black tracking-[-0.02em] tabular-nums"
                style={{
                  ...displayNum,
                  fontSize: "46cqw",
                  color: scoreInk(score),
                  textShadow: score >= 85 ? `0 0 40px ${heat}` : "none",
                  transition: `color ${scoreEase}`,
                }}
              >
                {score}
              </span>
              <span className="mt-[6cqw] text-[17px] font-semibold text-white/65 tabular-nums">
                vârf {g.toFixed(1).replace(".", ",")} g
              </span>
            </HeatGauge>
          </div>
          {(song || notes) && (
            <div className="mt-5 shrink-0 space-y-3 text-center [@media(orientation:landscape)_and_(max-height:500px)]:col-start-2 [@media(orientation:landscape)_and_(max-height:500px)]:row-start-2 [@media(orientation:landscape)_and_(max-height:500px)]:mt-0 [@media(orientation:landscape)_and_(max-height:500px)]:self-center">
              {song && (
                <p>
                  <span className="block truncate text-[20px] font-semibold tracking-[-0.01em]">
                    <span aria-hidden className="mr-2 text-[#FD7FD2]">
                      ♪
                    </span>
                    {song.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[15px] text-white/65">{song.artist}</span>
                </p>
              )}
              {notes && (
                <div className="mx-auto max-w-[34ch] space-y-2 text-[13px] leading-snug text-pretty text-white/48">
                  {gapNote && <p role="status">{gapNote}</p>}
                  {/* #31 M4: și în mână, nu doar în buzunar; `awake` e false doar pentru lock-ul curent (refuz sau eliberat) */}
                  {awake === false && (
                    <p>Ecranul se poate stinge singur: atinge-l din când în când sau pune Blocare automată pe Niciodată.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 space-y-1 [@media(orientation:landscape)_and_(max-height:500px)]:col-start-2 [@media(orientation:landscape)_and_(max-height:500px)]:row-start-3">
          <button
            type="button"
            onClick={enterPocket}
            className="press h-12 w-full rounded-full text-[15px] font-bold text-white/65 underline decoration-white/30 underline-offset-4"
          >
            Pune-l în buzunar
          </button>
          {/* fără lime aici: lime e capătul scalei HEAT, iar ochiul trebuie să rămână pe scor */}
          <SecondaryButton onClick={leavePit} className="material h-16">
            Ies din pit
          </SecondaryButton>
        </div>
      </Screen>
    );
  }

  const header = (
    <header className="flex items-center justify-between gap-4">
      <Link href="/" aria-label="Înapoi la început" className="press -m-2 rounded-xl p-2">
        <AftrLogo height={30} />
      </Link>
      <p className="text-[13px] font-semibold text-white/48">
        {FESTIVAL_BRAND.name} {FESTIVAL_BRAND.edition}
      </p>
    </header>
  );
  // în pagină, nu în bară; scroll-mb = bara de jos + aer, ca scrollIntoView s-o lase deasupra barei
  const sensorError = (barMargin: string) =>
    error && (
      <div ref={errBox} className={barMargin}>
        <SensorError kind={error} />
      </div>
    );

  if (phase === "done" && result) {
    const hasRecord = !!best && best.score > 0;
    const big = hasRecord && best ? best.score : result.score;
    const st = result.stats;
    const min = Math.round(st.measuredMs / 60_000);
    const longest = Math.round(st.longestMoshMs / 1000);
    const gaps = gapLine(st);
    const rows: [string, string][] = [
      ["Scor", String(result.score)],
      ["Timp măsurat", min < 1 ? "sub 1 min" : `${min} min`],
      ...(longest > 0 ? [["Cel mai lung mosh", `${longest} s`] as [string, string]] : []),
      ["Valuri", String(st.waves)],
    ];
    const note = hasRecord && shareNote?.of === best ? shareNote.text : null;
    // #28: „Distribuie scorul” și „Încă o dată” stau în bara de jos, vizibile fără scroll (la 390×664 erau la 683 px).
    // Jury (13 dec): cu record, și „Vezi recordul în Wrapped” (demo-ul, cu recordul real, pornit pe cardul mosh).
    // Padding-ul de jos = înălțimea barei (3 butoane cu record, plus nota de share când apare) + aer.
    const pad = !hasRecord
      ? "pb-[calc(7rem+env(safe-area-inset-bottom))]"
      : note
        ? "pb-[calc(18.5rem+env(safe-area-inset-bottom))]"
        : "pb-[calc(14.5rem+env(safe-area-inset-bottom))]";
    return (
      <Screen className={`flex flex-col gap-6 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] ${pad}`}>
        {header}
        <Title className="rise">
          {result.newRecord ? "Record nou" : hasRecord ? "Recordul tău" : "N-am prins mișcare"}
        </Title>

        {/* 60svh: pe telefonul culcat cifra rămâne deasupra barei; în portret nu schimbă nimic (≥ 600 px înălțime) */}
        <HeatGauge value={big} className="rise w-[min(100%+0.5rem,60svh)] self-center" label={`${big} din 100`}>
          <span
            className="block leading-[0.8] font-black tracking-[-0.02em] tabular-nums"
            style={{ ...displayNum, fontSize: "40cqw", color: scoreInk(big) }}
          >
            {big}
          </span>
          {hasRecord && best ? (
            <span className="mt-[5cqw] max-w-[70cqw] text-[15px] leading-snug text-white/65 tabular-nums">
              vârf {best.peakG.toFixed(1).replace(".", ",")} g
              {best.song && (
                <span className="block truncate">
                  {best.song.atEnd ? "pe final cânta " : "la "}
                  <b className="font-semibold text-white">{best.song.title}</b>, {best.song.artist}
                </span>
              )}
            </span>
          ) : (
            <span className="mt-[5cqw] max-w-[60cqw] text-[15px] leading-snug text-pretty text-white/65">
              Ține telefonul în mână și sari.
            </span>
          )}
        </HeatGauge>

        <section className="edge rounded-[20px] bg-white/[0.03] px-4">
          <h2 className="label pt-4 pb-1">Sesiunea asta</h2>
          <dl>
            {rows.map(([k, v]) => (
              <div key={k} className="flex min-h-12 items-center justify-between gap-4 [&+&]:border-t [&+&]:border-white/[0.09]">
                <dt className="text-[15px] text-white/65">{k}</dt>
                <dd className="text-[17px] font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {gaps && <p className="border-t border-white/[0.09] py-3 text-[13px] leading-snug text-white/48">{gaps}</p>}
        </section>

        {sensorError(
          hasRecord
            ? "scroll-mb-[calc(14.5rem+env(safe-area-inset-bottom))]"
            : "scroll-mb-[calc(7rem+env(safe-area-inset-bottom))]",
        )}
        <div className="-mt-2 space-y-1">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setPhase("intro");
            }}
            className="press flex min-h-11 w-full items-center justify-center text-[15px] font-semibold text-white/65 underline decoration-white/30 underline-offset-4"
          >
            {crews.length ? "Schimbă numele sau crew-ul" : "Schimbă numele"}
          </button>
          {hasRecord && !wrappedRef && <p className="text-center text-[13px] text-white/48">Recordul intră automat în Wrapped-ul tău.</p>}
        </div>

        <BottomBar>
          {/* telefonul culcat: cele două butoane unul lângă altul, ca bara să ia un singur rând */}
          <div className={`space-y-3 [@media(orientation:landscape)_and_(max-height:500px)]:grid ${hasRecord ? "[@media(orientation:landscape)_and_(max-height:500px)]:grid-cols-3" : "[@media(orientation:landscape)_and_(max-height:500px)]:grid-cols-2"} [@media(orientation:landscape)_and_(max-height:500px)]:gap-3 [@media(orientation:landscape)_and_(max-height:500px)]:space-y-0`}>
            {hasRecord ? (
              <>
                <PrimaryButton
                  onClick={onShareScore}
                  disabled={!cardFiles}
                  aria-busy={!cardFiles}
                  className="whitespace-nowrap [@media(orientation:landscape)_and_(max-height:500px)]:px-3"
                >
                  Distribuie scorul
                </PrimaryButton>
                {note && (
                  <p
                    role="status"
                    className="text-center text-[13px] leading-snug text-pretty text-white/65 [@media(orientation:landscape)_and_(max-height:500px)]:order-last [@media(orientation:landscape)_and_(max-height:500px)]:col-span-3"
                  >
                    {note}
                  </p>
                )}
                {/* Jury (13 dec): Wrapped-ul cu scorul de pe telefon. B3 (noaptea de 13 dec): după o sesiune cu scor, scorul
                    SESIUNII ajunge în /bilet printr-o referință locală (fără scor în URL), unde intră cu GPS-ul, simularea
                    GPS sau biletul; fără sesiune nouă, demo-ul cu recordul real, pornit pe cardul mosh. Un singur buton. */}
                <Link
                  href={wrappedRef ? `/bilet?sesiune=${wrappedRef}` : WRAPPED_FROM_MOSH}
                  onClick={() => haptic()}
                  className="press btn btn-quiet whitespace-nowrap [@media(orientation:landscape)_and_(max-height:500px)]:px-3"
                >
                  {wrappedRef ? "Vezi scorul în Wrapped" : "Vezi recordul în Wrapped"}
                </Link>
                <SecondaryButton
                  onClick={enterPit}
                  className="whitespace-nowrap [@media(orientation:landscape)_and_(max-height:500px)]:px-3"
                >
                  Încă o dată
                </SecondaryButton>
              </>
            ) : (
              <PrimaryButton onClick={enterPit} className="[@media(orientation:landscape)_and_(max-height:500px)]:col-span-2">
                Încă o dată
              </PrimaryButton>
            )}
          </div>
        </BottomBar>
      </Screen>
    );
  }

  // Înainte de pit: instrumentul e eroul. Scala întreagă, de la rece la maxim, cu recordul tău marcat pe ea.
  // #28/#31 M1: „Intru în pit” stă în bara de jos, deci e pe ecran din prima (jurații vin din QR pe iPhone cu barele
  // Safari vizibile: 390×664, SE 375×548). Instrumentul are cel mult 37% din înălțime (svh: nu sare când se strâng
  // barele), ca la 390×664 și 360×672 să se vadă întreg și câmpul de nume; nota cu buzunarul stă după formular.
  // Padding-ul de jos = bara + aer, ca numele și crew-ul să nu rămână sub ea.
  const record = best?.score ?? saved;
  return (
    <Screen className="flex flex-col gap-6 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(7rem+env(safe-area-inset-bottom))] [@media(max-height:700px)]:gap-4">
      {header}
      <Title>Cât de tare sari?</Title>
      <InAppNote />

      <HeatGauge
        value={null}
        marker={record || null}
        ticks
        intro
        className="w-[min(100%+0.5rem,37svh)] self-center [@media(orientation:landscape)_and_(max-height:500px)]:w-60"
        label={record ? `Scala de la 0 la 100. Recordul tău: ${record}.` : "Scala de la 0 la 100."}
      >
        {record ? (
          <>
            <span
              className="block leading-[0.8] font-black tracking-[-0.02em] tabular-nums"
              style={{ ...displayNum, fontSize: "26cqw", color: scoreInk(record) }}
            >
              {record}
            </span>
            <span className="mt-[3cqw] text-[15px] font-semibold text-white/65">recordul tău</span>
          </>
        ) : (
          <span className="max-w-[44cqw] text-[15px] leading-snug font-semibold text-pretty text-white/65">
            Scorul tău apare aici, live
          </span>
        )}
      </HeatGauge>

      <p className="text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
        Ține telefonul în mână, cu ecranul aprins, și sari. Peste 50 e mosh, peste 70 e un val. Scorul tău apare live pe
        ecranul mare.
      </p>

      <div className="space-y-4">
        <label className="block">
          <span className="label mb-2 block">Numele tău pe ecranul mare</span>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Anonim"
            maxLength={16}
            autoCorrect="off"
            enterKeyHint="go"
            className="field"
          />
        </label>
        {crews.length > 0 && (
          <CrewPicker
            crews={crews}
            value={team}
            onChange={(code) => {
              setTeam(code);
              try {
                localStorage.setItem("bpw.moshCrew", code);
              } catch {
                /* Safari privat / stocare plină: alegerea ține cât e deschisă pagina */
              }
            }}
          />
        )}
      </div>
      <p className="text-[15px] leading-[1.4] text-pretty text-white/48">
        Merge și cu telefonul în buzunar: ecranul rămâne aprins, noi măsurăm.
      </p>
      {sensorError("scroll-mb-[calc(7rem+env(safe-area-inset-bottom))]")}

      <BottomBar>
        <PrimaryButton onClick={enterPit}>Intru în pit</PrimaryButton>
      </BottomBar>
    </Screen>
  );
}
