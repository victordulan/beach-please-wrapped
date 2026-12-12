"use client";

// Ecranul mare (plan, Task 1 Step 6): gauge cu maximul din ultimele 2 s, top 5, melodia curentă, QR.
// Tasta O deschide panoul operatorului (alegi melodia → publishNowPlaying).

import { useEffect, useRef, useState, type FormEvent } from "react";
import QrCode from "@/components/QrCode";
import { onScores, publishNowPlaying, realtimeMode } from "@/lib/realtime";
import type { MoshBroadcast, NowPlaying } from "@/lib/types";

const LIVE_MS = 2000;
const MIN_GAP_MS = 200; // ignorăm telefoanele care trimit prea des
const MOSH_AT = 90;
const RESEND_MS = 5000; // telefoanele care intră târziu primesc și ele melodia

type Player = { deviceId: string; nickname: string; best: number; bestG: number; last: number; lastAt: number; recvAt: number };

function Gauge({ value }: { value: number }) {
  const r = 160;
  const len = Math.PI * r;
  const hot = value >= MOSH_AT;
  return (
    <svg viewBox="0 0 400 230" className="w-full max-w-[52rem]">
      <path d={`M 40 200 A ${r} ${r} 0 0 1 360 200`} fill="none" stroke="#ffffff1a" strokeWidth="34" strokeLinecap="round" />
      <path
        d={`M 40 200 A ${r} ${r} 0 0 1 360 200`}
        fill="none"
        stroke={hot ? "#f472b6" : "#ec4899"}
        strokeWidth="34"
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - value / 100)}
        style={{ transition: "stroke-dashoffset 120ms linear" }}
      />
      <text x="200" y="195" textAnchor="middle" fill="#fff" fontSize="110" fontWeight="900" style={{ fontVariantNumeric: "tabular-nums" }}>
        {value}
      </text>
    </svg>
  );
}

export default function StagePage() {
  const players = useRef(new Map<string, Player>());
  const [gauge, setGauge] = useState(0);
  const [top, setTop] = useState<Player[]>([]);
  const [live, setLive] = useState(0);
  const [now, setNow] = useState<NowPlaying | null>(null);
  const nowRef = useRef<NowPlaying | null>(null);
  const [moshSong, setMoshSong] = useState<NowPlaying | null>(null);
  const moshUntil = useRef(0);
  const [showMosh, setShowMosh] = useState(false);
  const [clock, setClock] = useState(0);
  const [operator, setOperator] = useState(false);
  const [artist, setArtist] = useState("");
  const [title, setTitle] = useState("");
  const [history, setHistory] = useState<NowPlaying[]>([]);
  const [lastMsgAt, setLastMsgAt] = useState(0);

  useEffect(() => {
    return onScores((p: MoshBroadcast) => {
      const t = Date.now();
      const cur = players.current.get(p.deviceId);
      if (cur && t - cur.recvAt < MIN_GAP_MS) return;
      players.current.set(p.deviceId, {
        deviceId: p.deviceId,
        nickname: p.nickname,
        best: Math.max(cur?.best ?? 0, p.score),
        bestG: Math.max(cur?.bestG ?? 0, p.peakG),
        last: p.score,
        lastAt: t,
        recvAt: t,
      });
      setLastMsgAt(t);
    });
  }, []);

  // Gauge = maximul din ultimele 2 s dintre toate telefoanele.
  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      const all = [...players.current.values()];
      const recent = all.filter((p) => t - p.lastAt <= LIVE_MS);
      const g = recent.reduce((m, p) => Math.max(m, p.last), 0);
      setGauge(g);
      setLive(recent.length);
      setTop([...all].sort((a, b) => b.best - a.best || b.bestG - a.bestG).slice(0, 5));
      if (g >= MOSH_AT) {
        moshUntil.current = t + 2500;
        setMoshSong(nowRef.current);
      }
      setShowMosh(moshUntil.current > t);
      setClock(t);
    }, 100);
    return () => clearInterval(id);
  }, []);

  // Retrimitem melodia la 5 s pentru telefoanele care intră târziu.
  useEffect(() => {
    if (!now) return;
    const id = setInterval(() => void publishNowPlaying(now), RESEND_MS);
    return () => clearInterval(id);
  }, [now]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "o" || e.key === "O") {
        e.preventDefault(); // altfel „o” ajunge în câmpul cu autoFocus
        setOperator((v) => !v);
      }
      if (e.key === "r" || e.key === "R") {
        players.current.clear();
        setTop([]);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const play = (p: NowPlaying) => {
    nowRef.current = p;
    setNow(p);
    void publishNowPlaying(p);
    setHistory((h) => [p, ...h.filter((x) => !(x.title === p.title && x.artist === p.artist))].slice(0, 12));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    play({ artist: artist.trim(), title: title.trim(), startedAt: Date.now() });
    setTitle("");
  };

  const songLine = (s: NowPlaying | null) => (s ? `${s.artist ? s.artist + " — " : ""}${s.title}` : "");

  return (
    <main className="relative flex min-h-dvh flex-col bg-black p-8 text-white">
      <div className="grid flex-1 grid-cols-[1fr_minmax(16rem,22rem)] gap-10">
        <section className="flex flex-col items-center justify-center">
          <p className="text-xl uppercase tracking-[0.4em] text-pink-400">Moshpit Meter</p>
          <Gauge value={gauge} />
          <p className="mt-2 min-h-10 text-3xl font-bold">{now ? `♪ ${songLine(now)}` : " "}</p>
          <p className="mt-1 text-lg opacity-50">{live} {live === 1 ? "telefon" : "telefoane"} în pit acum</p>
        </section>

        <aside className="flex flex-col gap-8">
          <div>
            <h2 className="mb-3 text-2xl font-black uppercase">Top 5</h2>
            <ol className="flex flex-col gap-2">
              {top.length === 0 && <li className="text-lg opacity-50">Încă nimeni. Fii primul.</li>}
              {top.map((p, i) => (
                <li key={p.deviceId} className="flex items-baseline justify-between rounded-xl bg-white/5 px-4 py-3 text-2xl">
                  <span className="truncate">
                    <span className="mr-3 opacity-50">{i + 1}</span>
                    {p.nickname}
                  </span>
                  <span className="ml-3 font-black tabular-nums text-pink-400">{p.best}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="mt-auto flex flex-col items-center">
            <QrCode path="/mosh" size={220} />
            <p className="mt-2 text-2xl font-bold">Scanează și intră în pit</p>
          </div>
        </aside>
      </div>

      {showMosh && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-pink-600/85">
          <p className="animate-bounce text-[22vw] font-black leading-none">MOSH!</p>
          {moshSong && <p className="mt-4 text-5xl font-bold">la „{moshSong.title}”</p>}
        </div>
      )}

      {operator && (
        <div className="absolute bottom-6 left-6 w-[28rem] rounded-2xl border border-white/20 bg-zinc-900/95 p-5 text-base">
          <p className="mb-3 font-bold">Operator · O închide · R golește clasamentul</p>
          <form onSubmit={submit} className="flex flex-col gap-2">
            <input value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Artist" className="rounded bg-black/60 px-3 py-2" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Melodie" className="rounded bg-black/60 px-3 py-2" autoFocus />
            <button className="rounded bg-pink-500 py-2 font-bold">Pune melodia pe scenă</button>
          </form>
          {history.length > 0 && (
            <ul className="mt-3 flex max-h-40 flex-col gap-1 overflow-auto">
              {history.map((h) => (
                <li key={`${h.artist}|${h.title}`}>
                  <button className="w-full rounded px-2 py-1 text-left hover:bg-white/10" onClick={() => play({ ...h, startedAt: Date.now() })}>
                    {songLine(h)}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs opacity-50">
            realtime: {realtimeMode} · ultimul scor: {lastMsgAt ? `${Math.max(0, Math.round((clock - lastMsgAt) / 1000))}s în urmă` : "—"}
          </p>
        </div>
      )}
    </main>
  );
}
