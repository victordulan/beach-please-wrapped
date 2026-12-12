"use client";

import { useEffect, useRef, useState } from "react";
import Qr from "@/components/Qr";
import { linearMagnitude, peakG, smooth, windowScore } from "@/lib/mosh/score";
import { deviceId, track } from "@/lib/events";
import { saveMoshPeak } from "@/lib/mosh/sessions";
import { SEND_MS, shouldSend } from "@/lib/mosh/throttle";
import { onNowPlaying, publishScore, realtimeAvailable } from "@/lib/realtime";
import type { NowPlaying, Vec3 } from "@/lib/types";

type Phase = "intro" | "pit" | "done";
type ErrorKind = "denied" | "no-sensor" | null;

const WINDOW_MS = 1000;
const UI_MS = 100; // 10 Hz pe ecran


const toVec = (a: DeviceMotionEventAcceleration | null): Vec3 | null =>
  a && a.x !== null ? { x: a.x ?? 0, y: a.y ?? 0, z: a.z ?? 0 } : null;

export default function MoshPage() {
  const [phase, setPhase] = useState<Phase>("intro");
  const [nickname, setNickname] = useState("");
  const [score, setScore] = useState(0);
  const [g, setG] = useState(0);
  const [best, setBest] = useState<{ score: number; peakG: number; song: NowPlaying | null } | null>(null);
  const [song, setSong] = useState<NowPlaying | null>(null);
  const [error, setError] = useState<ErrorKind>(null);

  const samples = useRef<{ t: number; m: number }[]>([]);
  const gravity = useRef<Vec3>({ x: 0, y: 0, z: 9.81 });
  const shown = useRef(0);
  const lastSent = useRef<number | null>(null);
  const lastSentAt = useRef(0);
  const songRef = useRef<NowPlaying | null>(null);
  const bestRef = useRef<{ score: number; peakG: number; at: Date; song: NowPlaying | null } | null>(null);
  const gotEvent = useRef(false);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    setNickname(localStorage.getItem("bpw.nickname") ?? ""); // eslint-disable-line react-hooks/set-state-in-effect
    return onNowPlaying((p) => {
      songRef.current = p;
      setSong(p);
    });
  }, []);

  // Handler stabil (aceeași referință la add/removeEventListener); folosește doar ref-uri.
  const onMotion = useRef((e: DeviceMotionEvent) => {
    gotEvent.current = true;
    const r = linearMagnitude(
      { acceleration: toVec(e.acceleration), accelerationIncludingGravity: toVec(e.accelerationIncludingGravity) },
      gravity.current,
    );
    gravity.current = r.gravityEstimate;
    samples.current.push({ t: performance.now(), m: r.magnitude });
  }).current;

  async function requestWakeLock() {
    try {
      wakeLock.current = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {
      /* baterie slabă / mod economisire: mergem și fără */
    }
  }

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && phase === "pit") requestWakeLock();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [phase]);

  function startLoops() {
    const id = deviceId();
    track("mosh_join", id);
    lastSent.current = null;
    const nick = nickname.trim().slice(0, 16) || "Anonim";
    timers.current.push(
      window.setInterval(() => {
        const now = performance.now();
        samples.current = samples.current.filter((s) => now - s.t <= WINDOW_MS);
        const mags = samples.current.map((s) => s.m);
        shown.current = smooth(shown.current, windowScore(mags));
        const s = Math.round(shown.current);
        const pg = peakG(mags);
        setScore(s);
        setG(pg);
        if (!bestRef.current || s > bestRef.current.score) {
          bestRef.current = { score: s, peakG: pg, at: new Date(), song: songRef.current };
        }
      }, UI_MS),
      window.setInterval(() => {
        const sc = Math.round(shown.current);
        const now = Date.now();
        if (!shouldSend(sc, lastSent.current, now - lastSentAt.current)) return;
        lastSent.current = sc;
        lastSentAt.current = now;
        publishScore({
          deviceId: id,
          nickname: nick,
          score: sc,
          peakG: peakG(samples.current.map((x) => x.m)),
          at: now,
        });
      }, SEND_MS),
    );
    window.setTimeout(() => {
      if (!gotEvent.current) {
        stopAll();
        setError("no-sensor");
        setPhase("intro");
      }
    }, 1500);
  }

  function enterPit() {
    // Totul pornește sincron, în handler-ul de click (Safari cere gestul).
    setError(null);
    localStorage.setItem("bpw.nickname", nickname.trim());
    const DME = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } })
      .DeviceMotionEvent;
    if (!DME) {
      setError("no-sensor");
      return;
    }
    requestWakeLock();
    const begin = () => {
      window.addEventListener("devicemotion", onMotion);
      setPhase("pit");
      startLoops();
    };
    if (typeof DME.requestPermission === "function") {
      DME.requestPermission()
        .then((r) => (r === "granted" ? begin() : setError("denied")))
        .catch(() => setError("denied"));
    } else {
      begin();
    }
  }

  function stopAll() {
    window.removeEventListener("devicemotion", onMotion);
    timers.current.forEach((t) => clearInterval(t));
    timers.current = [];
    wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
  }

  function leavePit() {
    stopAll();
    const b = bestRef.current;
    if (b && b.score > 0) {
      track("mosh_peak");
      saveMoshPeak({
        score: b.score,
        peakG: b.peakG,
        at: b.at,
        song: b.song ? { artist: b.song.artist, title: b.song.title, estimated: false } : null,
        source: "live",
      });
    }
    setBest(b ? { score: b.score, peakG: b.peakG, song: b.song } : null);
    bestRef.current = null;
    shown.current = 0;
    samples.current = [];
    setScore(0);
    setPhase("done");
  }

  useEffect(() => () => stopAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const hue = 280 - score * 2.8; // mov → roșu

  if (phase === "pit") {
    return (
      <main
        className="flex min-h-dvh flex-col items-center justify-between bg-black p-6 text-white"
        style={{ boxShadow: `inset 0 0 ${score * 2}px hsl(${hue} 100% 55%)` }}
      >
        <p className="text-sm uppercase tracking-[0.3em] text-zinc-400">Mosh Mode</p>
        <div className="text-center">
          <div className="text-[38vw] font-black leading-none tabular-nums" style={{ color: `hsl(${hue} 100% 60%)` }}>
            {score}
          </div>
          <p className="mt-2 text-xl text-zinc-300">vârf {g.toFixed(1)} g</p>
          {song && (
            <p className="mt-6 text-lg">
              ♪ {song.title} <span className="text-zinc-400">· {song.artist}</span>
            </p>
          )}
          {!realtimeAvailable() && <p className="mt-4 text-xs text-yellow-400">Fără conexiune la ecranul mare.</p>}
        </div>
        <button onClick={leavePit} className="w-full rounded-2xl bg-zinc-800 p-5 text-xl font-bold">
          Ies din pit
        </button>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-6 bg-black p-6 text-white">
      <h1 className="text-5xl font-black leading-tight">
        Mosh
        <br />
        Mode
      </h1>

      {phase === "done" && best && (
        <div className="rounded-2xl bg-zinc-900 p-5">
          <p className="text-zinc-400">Cel mai mare mosh al tău</p>
          <p className="text-6xl font-black">{best.score}</p>
          <p className="text-zinc-300">vârf {best.peakG.toFixed(1)} g</p>
          {best.song && (
            <p className="mt-2">
              la ♪ {best.song.title} · {best.song.artist}
            </p>
          )}
        </div>
      )}

      <p className="text-lg text-zinc-300">Ține telefonul în mână, cu ecranul aprins, și sari. Scorul tău apare live pe ecranul mare.</p>

      <input
        value={nickname}
        onChange={(e) => setNickname(e.target.value)}
        placeholder="Nickname"
        maxLength={16}
        className="rounded-2xl bg-zinc-900 p-5 text-xl outline-none"
      />
      <button
        onClick={enterPit}
        className="rounded-2xl bg-gradient-to-r from-fuchsia-600 to-orange-500 p-6 text-2xl font-black"
      >
        {phase === "done" ? "Încă o dată" : "Intru în pit"}
      </button>

      {error === "denied" && (
        <div className="rounded-2xl bg-red-950 p-4 text-red-100">
          <p className="font-bold">N-avem acces la senzorul de mișcare.</p>
          <p className="mt-1 text-sm">
            Pe iPhone: Setări → Apps → Safari → activează „Motion &amp; Orientation Access”, apoi reîncarcă pagina și apasă
            din nou.
          </p>
        </div>
      )}
      {error === "no-sensor" && (
        <div className="rounded-2xl bg-zinc-900 p-4">
          <p className="font-bold">Dispozitivul ăsta nu are senzor de mișcare.</p>
          <p className="mb-3 text-sm text-zinc-400">Deschide pe telefon:</p>
          <Qr path="/mosh" size={180} />
        </div>
      )}
    </main>
  );
}
