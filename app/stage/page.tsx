"use client";

import { useEffect, useRef, useState } from "react";
import Qr from "@/components/Qr";
import { eventCounts } from "@/lib/events";
import { SETLISTS, slotById } from "@/lib/timetable";
import { onScores, publishNowPlaying, realtimeAvailable } from "@/lib/realtime";
import type { MoshBroadcast, NowPlaying } from "@/lib/types";

// Seturile cu setlist cunoscut (din data/), pentru operator: alege setul, apoi apasă melodia.
const SETLIST_SLOTS = Object.keys(SETLISTS)
  .map((id) => slotById(id))
  .filter((x): x is NonNullable<typeof x> => !!x)
  .sort((a, b) => a.start.localeCompare(b.start));
const hhmm = (iso: string) => iso.slice(11, 16);

const LIVE_MS = 2500; // gauge = maximul din ultimele 2,5 s (telefoanele trimit la 1 Hz)
const ONLINE_MS = 7000; // „în pit acum”: telefoanele nemișcate trimit un semn de viață la 5 s
const REBROADCAST_MS = 5000; // telefoanele care intră târziu află melodia

type Leader = { deviceId: string; nickname: string; best: number; song: NowPlaying | null };

function Gauge({ value }: { value: number }) {
  // semicerc: 0 → stânga, 100 → dreapta
  const r = 180;
  const len = Math.PI * r;
  const hue = 280 - value * 2.8;
  return (
    <svg viewBox="0 0 400 220" className="w-full max-w-[56vw]">
      <path d="M 20 200 A 180 180 0 0 1 380 200" fill="none" stroke="#27272a" strokeWidth="28" strokeLinecap="round" />
      <path
        d="M 20 200 A 180 180 0 0 1 380 200"
        fill="none"
        stroke={`hsl(${hue} 100% 58%)`}
        strokeWidth="28"
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - value / 100)}
        style={{ transition: "stroke-dashoffset 120ms linear, stroke 120ms linear" }}
      />
      <text x="200" y="190" textAnchor="middle" fill="white" fontSize="110" fontWeight="900">
        {value}
      </text>
    </svg>
  );
}

export default function StagePage() {
  const [gauge, setGauge] = useState(0);
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [online, setOnline] = useState(0);
  const [song, setSong] = useState<NowPlaying | null>(null);
  const [operator, setOperator] = useState(false);
  const [artist, setArtist] = useState("");
  const [title, setTitle] = useState("");
  const [setId, setSetId] = useState("");

  const [totalPit, setTotalPit] = useState<number | null>(null);
  useEffect(() => {
    // câte telefoane diferite au intrat în pit, total (din tabelul events)
    const load = () => eventCounts().then((c) => setTotalPit(c.mosh_join?.unique_refs ?? null));
    load();
    const t = window.setInterval(load, 10000);
    return () => window.clearInterval(t);
  }, []);

  // receivedAt = ceasul laptopului; ceasul telefonului (p.at) poate fi decalat
  const recent = useRef<Map<string, MoshBroadcast & { receivedAt: number }>>(new Map());
  const board = useRef<Map<string, Leader>>(new Map());
  const hidden = useRef<Set<string>>(new Set()); // ascunși de operator: nu mai apar până la reîncărcare
  const songRef = useRef<NowPlaying | null>(null);

  useEffect(() => {
    const off = onScores((p) => {
      if (hidden.current.has(p.deviceId)) return;
      recent.current.set(p.deviceId, { ...p, receivedAt: Date.now() });
      const prev = board.current.get(p.deviceId);
      if (!prev || p.score > prev.best) {
        board.current.set(p.deviceId, { deviceId: p.deviceId, nickname: p.nickname, best: p.score, song: songRef.current });
      } else if (prev.nickname !== p.nickname) {
        prev.nickname = p.nickname;
      }
    });
    const tick = window.setInterval(() => {
      const now = Date.now();
      let max = 0;
      let n = 0;
      for (const [id, p] of recent.current) {
        const age = now - p.receivedAt;
        if (age > ONLINE_MS) {
          recent.current.delete(id);
          continue;
        }
        n++;
        if (age <= LIVE_MS) max = Math.max(max, p.score);
      }
      setGauge(max);
      setOnline(n);
      setLeaders([...board.current.values()].sort((a, b) => b.best - a.best).slice(0, 5));
    }, 150);
    const rebroadcast = window.setInterval(() => {
      if (songRef.current) publishNowPlaying(songRef.current);
    }, REBROADCAST_MS);
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "o" || e.key === "O") {
        e.preventDefault(); // altfel „o” ajunge în câmpul care primește focus
        setOperator((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      off();
      clearInterval(tick);
      clearInterval(rebroadcast);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  function setNowPlaying(p: NowPlaying | null) {
    songRef.current = p;
    setSong(p);
    if (p) publishNowPlaying(p);
  }

  function hideLeader(id: string) {
    hidden.current.add(id);
    board.current.delete(id);
    recent.current.delete(id);
    setLeaders([...board.current.values()].sort((a, b) => b.best - a.best).slice(0, 5));
  }

  function resetBoard() {
    board.current.clear();
    recent.current.clear();
    setLeaders([]);
  }

  const mosh = gauge >= 90;

  return (
    <main className="relative flex min-h-dvh flex-col bg-black p-8 text-white">
      <header className="flex items-baseline justify-between">
        <h1 className="text-4xl font-black uppercase tracking-widest">Moshpit Meter</h1>
        <p className="text-zinc-400">
          {online} în pit acum
          {totalPit !== null && totalPit > 0 && <> · <span className="font-bold text-white">{totalPit}</span> au intrat în total</>}
        </p>
      </header>

      <div className="grid flex-1 grid-cols-[1fr_auto] items-center gap-10">
        <div className="flex flex-col items-center">
          <Gauge value={gauge} />
          <div className={`mt-4 h-24 text-center transition-all ${mosh ? "scale-110 opacity-100" : "opacity-0"}`}>
            <p className="animate-pulse text-7xl font-black text-orange-400">MOSH!</p>
          </div>
          <p className="mt-2 text-3xl">
            {song ? (
              <>
                ♪ {song.title} <span className="text-zinc-400">· {song.artist}</span>
              </>
            ) : (
              <span className="text-zinc-600">—</span>
            )}
          </p>
        </div>

        <aside className="flex w-[26rem] flex-col gap-8">
          <div>
            <h2 className="mb-3 text-xl uppercase tracking-widest text-zinc-400">Top mosh</h2>
            <ol className="space-y-2">
              {leaders.length === 0 && <li className="text-zinc-600">Încă nimeni în pit.</li>}
              {leaders.map((l, i) => (
                <li key={l.deviceId} className="flex items-baseline justify-between rounded-xl bg-zinc-900 px-4 py-3">
                  <span className="text-2xl font-bold">
                    {i + 1}. {l.nickname}
                  </span>
                  <span className="text-3xl font-black tabular-nums">{l.best}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex items-center gap-4">
            <Qr path="/mosh" size={160} />
            <p className="text-2xl font-bold leading-tight">
              Scanează și
              <br />
              intră în pit
            </p>
          </div>
        </aside>
      </div>

      {!realtimeAvailable() && (
        <p className="absolute bottom-3 left-8 text-sm text-yellow-400">Lipsesc cheile Supabase: ecranul nu primește scoruri.</p>
      )}

      {operator && (
        <div className="absolute bottom-6 right-6 w-96 space-y-2 rounded-2xl bg-zinc-900 p-4 text-sm shadow-2xl">
          <p className="font-bold">Operator (tasta O)</p>
          <select
            value={setId}
            onChange={(e) => setSetId(e.target.value)}
            className="w-full rounded bg-zinc-800 p-2"
          >
            <option value="">Alege setul (setlist)…</option>
            {SETLIST_SLOTS.map((sl) => (
              <option key={sl.id} value={sl.id}>
                Ziua {sl.day} · {hhmm(sl.start)} · {sl.artist}
              </option>
            ))}
          </select>
          {setId && (
            <div className="flex max-h-40 flex-wrap gap-1 overflow-y-auto">
              {(SETLISTS[setId] ?? []).map((t, k) => (
                <button
                  key={`${t}-${k}`}
                  onClick={() => {
                    const a = slotById(setId)?.artist ?? "";
                    setArtist(a);
                    setTitle(t);
                    setNowPlaying({ artist: a, title: t, startedAt: Date.now() });
                  }}
                  className={`rounded px-2 py-1 ${song?.title === t ? "bg-fuchsia-600" : "bg-zinc-800"}`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Melodia"
            className="w-full rounded bg-zinc-800 p-2"
          />
          <input
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            placeholder="Artistul"
            className="w-full rounded bg-zinc-800 p-2"
          />
          <div className="flex gap-2">
            <button
              onClick={() => setNowPlaying({ artist: artist.trim(), title: title.trim(), startedAt: Date.now() })}
              className="flex-1 rounded bg-fuchsia-600 p-2 font-bold"
            >
              Acum cântă
            </button>
            <button onClick={() => setNowPlaying(null)} className="rounded bg-zinc-700 p-2">
              Oprește
            </button>
            <button onClick={resetBoard} className="rounded bg-zinc-700 p-2">
              Reset top
            </button>
          </div>
          {leaders.length > 0 && (
            <div className="space-y-1 border-t border-zinc-700 pt-2">
              <p className="text-zinc-400">Scoate din top (nume nepotrivit):</p>
              {leaders.map((l) => (
                <div key={l.deviceId} className="flex items-center justify-between">
                  <span className="truncate">{l.nickname}</span>
                  <button onClick={() => hideLeader(l.deviceId)} className="rounded bg-red-700 px-2 py-1 font-bold">
                    ascunde
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
