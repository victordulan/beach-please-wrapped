"use client";

// Mosh Mode pe telefon (plan, Task 1 Step 5).
// Senzor → fereastră de 1 s → scor 0–100. Ecranul se actualizează de 10 ori/s,
// scorul pleacă spre /stage de 2 ori/s cu httpSend. Telefonul ascultă doar canalul `stage`.

import { useCallback, useEffect, useRef, useState } from "react";
import QrCode from "@/components/QrCode";
import { linearMagnitude, peakG, smooth, windowScore } from "@/lib/mosh/score";
import { saveMoshPeak } from "@/lib/mosh/sessions";
import { onNowPlaying, publishScore, realtimeMode } from "@/lib/realtime";
import type { MoshPeak, NowPlaying, Vec3 } from "@/lib/types";

type Phase = "intro" | "pit" | "denied" | "nosensor" | "done";

const WINDOW_MS = 1000;
const UI_MS = 100;
const SEND_MS = 500;
const NO_SENSOR_MS = 2000;

function getDeviceId(): string {
  try {
    let id = localStorage.getItem("bpw.deviceId");
    if (!id) {
      id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
      localStorage.setItem("bpw.deviceId", id);
    }
    return id;
  } catch {
    return Math.random().toString(36).slice(2);
  }
}

type WakeLockLike = { release: () => Promise<void> };

export default function MoshPage() {
  const [phase, setPhase] = useState<Phase>("intro");
  const [nickname, setNickname] = useState("");
  const [score, setScore] = useState(0);
  const [peak, setPeak] = useState(0);
  const [best, setBest] = useState<MoshPeak | null>(null);
  const [song, setSong] = useState<NowPlaying | null>(null);
  const [paused, setPaused] = useState(false);
  const [sendOk, setSendOk] = useState<boolean | null>(null);
  const [wakeOk, setWakeOk] = useState<boolean | null>(null);
  const [isIOS, setIsIOS] = useState(false);

  const samples = useRef<{ t: number; m: number }[]>([]);
  const gravity = useRef<Vec3>({ x: 0, y: 0, z: 0 });
  const gravityPrimed = useRef(false);
  const smoothed = useRef(0);
  const sessionPeakG = useRef(0);
  const bestRef = useRef<MoshPeak | null>(null);
  const songRef = useRef<NowPlaying | null>(null);
  const gotEvent = useRef(false);
  const wakeLock = useRef<WakeLockLike | null>(null);
  const deviceId = useRef("");
  const nickRef = useRef("");

  useEffect(() => {
    deviceId.current = getDeviceId();
    try {
      setNickname(localStorage.getItem("bpw.nickname") ?? "");
    } catch {}
    // Doar pentru textul de ajutor (Chrome 151+ are și el requestPermission, deci nu ne bazăm pe asta).
    setIsIOS(/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
  }, []);

  // Telefonul ascultă doar melodia curentă.
  useEffect(() => {
    return onNowPlaying((p) => {
      songRef.current = p;
      setSong(p);
    });
  }, []);

  const onMotion = useCallback((e: DeviceMotionEvent) => {
    const a = e.acceleration;
    const g = e.accelerationIncludingGravity;
    if (!a && !g) return;
    if (!gotEvent.current) gotEvent.current = true;
    if (!gravityPrimed.current && g) {
      gravity.current = { x: g.x ?? 0, y: g.y ?? 0, z: g.z ?? 0 };
      gravityPrimed.current = true;
    }
    const r = linearMagnitude(
      {
        acceleration: a ? { x: a.x ?? undefined, y: a.y ?? undefined, z: a.z ?? undefined } : null,
        accelerationIncludingGravity: g ? { x: g.x ?? undefined, y: g.y ?? undefined, z: g.z ?? undefined } : null,
      },
      gravity.current,
    );
    gravity.current = r.gravityEstimate;
    const now = performance.now();
    samples.current.push({ t: now, m: r.magnitude });
    const cut = now - WINDOW_MS;
    while (samples.current.length && samples.current[0].t < cut) samples.current.shift();
  }, []);

  const requestWake = useCallback(async () => {
    const wl = (navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<WakeLockLike> } }).wakeLock;
    if (!wl) {
      setWakeOk(false);
      return;
    }
    try {
      wakeLock.current = await wl.request("screen");
      setWakeOk(true);
    } catch {
      setWakeOk(false);
    }
  }, []);

  const startPit = useCallback(() => {
    samples.current = [];
    smoothed.current = 0;
    sessionPeakG.current = 0;
    bestRef.current = null;
    gotEvent.current = false;
    gravityPrimed.current = false;
    setBest(null);
    setScore(0);
    setPeak(0);
    window.addEventListener("devicemotion", onMotion);
    void requestWake();
    setPhase("pit");
  }, [onMotion, requestWake]);

  // Click: fără await înainte de requestPermission (Safari cere gestul utilizatorului).
  const enter = () => {
    const nick = nickname.trim().slice(0, 20) || "anonim";
    nickRef.current = nick;
    try {
      localStorage.setItem("bpw.nickname", nick);
    } catch {}
    const DME = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } })
      .DeviceMotionEvent;
    if (!DME) {
      setPhase("nosensor");
      return;
    }
    if (typeof DME.requestPermission === "function") {
      DME.requestPermission()
        .then((state) => (state === "granted" ? startPit() : setPhase("denied")))
        .catch(() => setPhase("denied"));
    } else {
      startPit();
    }
  };

  const stopPit = useCallback(() => {
    window.removeEventListener("devicemotion", onMotion);
    void wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
    if (bestRef.current && bestRef.current.score > 0) saveMoshPeak(bestRef.current);
    setPhase("done");
  }, [onMotion]);

  // Bucla de UI (10/s) și de trimitere (2/s).
  useEffect(() => {
    if (phase !== "pit") return;
    const startedAt = performance.now();
    const ui = setInterval(() => {
      if (!gotEvent.current) {
        if (performance.now() - startedAt > NO_SENSOR_MS) {
          window.removeEventListener("devicemotion", onMotion);
          setPhase("nosensor");
        }
        return;
      }
      const mags = samples.current.map((s) => s.m);
      const raw = windowScore(mags);
      smoothed.current = smooth(smoothed.current, raw);
      const s = Math.round(smoothed.current);
      const pg = peakG(mags);
      if (pg > sessionPeakG.current) sessionPeakG.current = pg;
      setScore(s);
      setPeak(sessionPeakG.current);
      if (!bestRef.current || s > bestRef.current.score) {
        const sp = songRef.current;
        bestRef.current = {
          score: s,
          peakG: Math.max(pg, bestRef.current?.peakG ?? 0),
          at: new Date(),
          song: sp ? { artist: sp.artist, title: sp.title, estimated: false } : null,
          source: "live",
        };
        setBest(bestRef.current);
      }
    }, UI_MS);
    const tx = setInterval(() => {
      if (!gotEvent.current || document.visibilityState !== "visible") return;
      void publishScore({
        deviceId: deviceId.current,
        nickname: nickRef.current,
        score: Math.round(smoothed.current),
        peakG: sessionPeakG.current,
        at: Date.now(),
      }).then(setSendOk);
    }, SEND_MS);
    return () => {
      clearInterval(ui);
      clearInterval(tx);
    };
  }, [phase, onMotion]);

  // Wake Lock se pierde când tabul e ascuns: îl cerem din nou. Cât e ascuns, nu trimitem zerouri.
  useEffect(() => {
    if (phase !== "pit") return;
    const h = () => {
      const visible = document.visibilityState === "visible";
      setPaused(!visible);
      if (visible) {
        samples.current = [];
        void requestWake();
      }
    };
    document.addEventListener("visibilitychange", h);
    return () => document.removeEventListener("visibilitychange", h);
  }, [phase, requestWake]);

  useEffect(() => () => window.removeEventListener("devicemotion", onMotion), [onMotion]);

  const songLine = song ? `${song.artist ? song.artist + " — " : ""}${song.title}` : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-black px-6 py-10 text-white">
      {phase === "intro" && (
        <div className="flex w-full max-w-sm flex-col items-center gap-6 text-center">
          <p className="text-sm uppercase tracking-[0.3em] text-pink-400">Mosh Mode</p>
          <h1 className="text-4xl font-black leading-tight">Sari. Dă din cap. Intră în clasament.</h1>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={20}
            placeholder="Nickname"
            autoComplete="off"
            className="w-full rounded-xl border border-white/20 bg-white/5 px-4 py-4 text-center text-xl outline-none focus:border-pink-400"
          />
          <button
            onClick={enter}
            className="w-full rounded-2xl bg-pink-500 py-6 text-2xl font-black uppercase active:scale-95"
          >
            Intru în pit
          </button>
          <p className="text-sm opacity-60">
            Ține telefonul în mână sau în buzunar, <b>cu ecranul aprins</b>. Dacă îl blochezi, scorul se oprește.
          </p>
        </div>
      )}

      {phase === "pit" && (
        <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
          <p className="text-sm uppercase tracking-[0.3em] text-pink-400">{nickRef.current} în pit</p>
          <div
            className="font-black tabular-nums leading-none transition-colors"
            style={{ fontSize: "min(55vw, 16rem)", color: score >= 90 ? "#f472b6" : "#fff" }}
          >
            {score}
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-pink-500 transition-[width] duration-100" style={{ width: `${score}%` }} />
          </div>
          <p className="text-lg">
            Vârf: <b className="tabular-nums">{peak.toFixed(1)} g</b> · Record: <b>{best?.score ?? 0}</b>
          </p>
          <p className="min-h-6 text-base opacity-80">{songLine ? `♪ ${songLine}` : " "}</p>
          {paused && <p className="text-yellow-300">Pauză: ține ecranul aprins.</p>}
          {sendOk === false && (
            <p className="text-sm text-yellow-300">Nu ajung scorurile la ecranul mare. Verifică netul.</p>
          )}
          {wakeOk === false && <p className="text-xs opacity-50">Ecranul se poate stinge: atinge-l din când în când.</p>}
          <button
            onClick={stopPit}
            className="mt-4 w-full rounded-2xl border border-white/30 py-5 text-xl font-bold active:scale-95"
          >
            Ies din pit
          </button>
          {realtimeMode === "local" && <p className="text-xs opacity-40">mod local (fără server realtime)</p>}
        </div>
      )}

      {phase === "done" && (
        <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
          <p className="text-sm uppercase tracking-[0.3em] text-pink-400">Cel mai mare mosh al tău</p>
          <div className="text-9xl font-black tabular-nums">{best?.score ?? 0}</div>
          <p className="text-lg">
            {peak.toFixed(1)} g{best?.song ? ` · la „${best.song.title}”` : ""}
          </p>
          <p className="text-sm opacity-60">Salvat pe telefon. Apare în Wrapped-ul tău.</p>
          <button
            onClick={() => setPhase("intro")}
            className="w-full rounded-2xl bg-pink-500 py-5 text-xl font-black uppercase active:scale-95"
          >
            Încă o dată
          </button>
        </div>
      )}

      {(phase === "denied" || phase === "nosensor") && (
        <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
          <h1 className="text-3xl font-black">
            {phase === "denied" ? "N-am primit acces la mișcare" : "Nu găsesc senzorul de mișcare"}
          </h1>
          {phase === "denied" && isIOS && (
            <p className="text-lg">
              Pe iPhone: <b>Setări → Apps → Safari → „Motion &amp; Orientation Access”</b> pornit. Apoi închide tabul,
              deschide din nou linkul și apasă „Permite”.
            </p>
          )}
          {phase === "denied" && !isIOS && (
            <p className="text-lg">
              În Chrome: apasă pe iconița din stânga adresei → <b>Permisiuni → Senzori de mișcare</b> → Permite. Apoi
              reîncarcă pagina.
            </p>
          )}
          {phase === "nosensor" && (
            <p className="text-lg">
              Pe laptop nu merge. <b>Deschide pe telefon</b>: scanează codul. Dacă ești deja pe telefon, deschide linkul
              în Safari sau Chrome, nu în Instagram/TikTok.
            </p>
          )}
          <QrCode path="/mosh" size={200} />
          <button
            onClick={() => (phase === "denied" ? window.location.reload() : setPhase("intro"))}
            className="w-full rounded-2xl border border-white/30 py-4 text-lg font-bold"
          >
            {phase === "denied" ? "Reîncarc pagina" : "Încerc din nou"}
          </button>
        </div>
      )}
    </main>
  );
}
