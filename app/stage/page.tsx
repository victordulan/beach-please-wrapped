"use client";

import { useEffect, useRef, useState } from "react";
import { AftrLogo } from "@/components/brand/Logo";
import CrewBattle from "@/components/CrewBattle";
import Qr from "@/components/Qr";
import { CROWD_LIVE_MS, CROWD_ONLINE_MS, crowdStats, hypeStep, INITIAL_HYPE, INITIAL_SHOWCASE, nextRecord, showcaseOn, showcaseStep, toggleShowcase, type HypeState, type ShowcaseState } from "@/lib/crowd";
import { eventCounts } from "@/lib/events";
import { SETLISTS, slotById } from "@/lib/timetable";
import { onScores, publishNowPlaying, realtimeAvailable } from "@/lib/realtime";
import { browserStorage, loadBoard, nightKey, saveBoard, type StageLeader, topLeaders } from "@/lib/stageBoard";
import type { MoshBroadcast, NowPlaying } from "@/lib/types";

// Seturile cu setlist cunoscut (din data/), pentru operator: alege setul, apoi apasă melodia.
const SETLIST_SLOTS = Object.keys(SETLISTS)
  .map((id) => slotById(id))
  .filter((x): x is NonNullable<typeof x> => !!x)
  .sort((a, b) => a.start.localeCompare(b.start));
const hhmm = (iso: string) => iso.slice(11, 16);

const LIVE_MS = CROWD_LIVE_MS; // gauge = maximul din ultimele 3,5 s (heartbeat ~2 s + jitter, #16)
const ONLINE_MS = CROWD_ONLINE_MS; // „în pit acum” + sala (#23): telefoanele nemișcate trimit un semn de viață la 5 s
// #30: un jurat intrat târziu află melodia (sau că s-a oprit) în cel mult 5 s. Fiecare retrimitere ajunge la fiecare
// telefon abonat și se numără la limita Supabase Free: la 30 de telefoane ~6 mesaje/s, din 100/s.
const REBROADCAST_MS = 5000;
const SAVE_MS = 1000; // #29: topul se scrie în localStorage cel mult o dată pe secundă (și imediat la „ascunde” / „Reset top”)

type Leader = StageLeader;

/** #29: topul, recordul și ascunșii nopții, în localStorage-ul laptopului. Nu aruncă. Întoarce momentul scrierii. */
function persist(board: Map<string, Leader>, hidden: Set<string>, record: number): number {
  const now = Date.now();
  saveBoard(browserStorage(), { leaders: [...board.values()], record, hidden: [...hidden] }, now);
  return now;
}

const DISPLAY = { fontFamily: "var(--font-display)", fontStretch: "62%" } as const;

function Gauge({ value, className = "max-w-[56vw]" }: { value: number; className?: string }) {
  // semicerc: 0 → stânga, 100 → dreapta; scala de căldură AFTR (bleumarin → magenta → lime)
  const r = 180;
  const len = Math.PI * r;
  return (
    <svg viewBox="0 0 400 220" className={`w-full ${className}`}>
      <defs>
        <linearGradient id="heat" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#26357F" />
          <stop offset="0.45" stopColor="#D12696" />
          <stop offset="0.75" stopColor="#EE43DF" />
          <stop offset="0.9" stopColor="#FD7FD2" />
          <stop offset="1" stopColor="#73F94C" />
        </linearGradient>
      </defs>
      <path d="M 20 200 A 180 180 0 0 1 380 200" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="28" strokeLinecap="round" />
      <path
        d="M 20 200 A 180 180 0 0 1 380 200"
        fill="none"
        stroke="url(#heat)"
        strokeWidth="28"
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - value / 100)}
        style={{ transition: "stroke-dashoffset 120ms linear" }}
      />
      <text x="200" y="195" textAnchor="middle" fill={value >= 90 ? "#73F94C" : "white"} fontSize="130" fontWeight="900" style={DISPLAY}>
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
  // issue #7: Q = QR pe tot ecranul, S = modul „Sala" (energia întregii săli)
  const [qrFull, setQrFull] = useState(false);
  // issue #20: vitrina = QR mare + topul, când nu e niciun telefon de 20 s (V = manual)
  const [vitrina, setVitrina] = useState(false);
  // #22: B = bătălia de crew pe tot ecranul (CrewBattle se abonează singur la scoruri)
  const [battle, setBattle] = useState(false);
  const showcase = useRef<ShowcaseState>(INITIAL_SHOWCASE);
  const [sala, setSala] = useState(false);
  const [crowd, setCrowd] = useState({ live: 0, avg: 0, max: 0 });
  const [record, setRecord] = useState(0);
  const [hypeAt, setHypeAt] = useState(0); // momentul ultimului „SALA FACE MOSH!" (cheie pentru animație)
  const recordRef = useRef(0);
  const hype = useRef<HypeState>(INITIAL_HYPE);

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
  const hidden = useRef<Set<string>>(new Set()); // ascunși de operator: nu mai apar toată noaptea, nici după reload
  const songRef = useRef<NowPlaying | null>(null);
  // #29: noaptea tablei de acum; dirty = s-a schimbat ceva de la ultima scriere în localStorage
  const night = useRef("");
  const dirty = useRef(false);
  const savedAt = useRef(0);

  useEffect(() => {
    // #29: reload-ul nu mai golește topul. Întâi tabla salvată a nopții, apoi scorurile noi peste ea.
    const saved = loadBoard(browserStorage(), Date.now());
    night.current = nightKey(Date.now());
    board.current = new Map(saved.leaders.map((l) => [l.deviceId, { ...l }]));
    hidden.current = new Set(saved.hidden);
    recordRef.current = saved.record;
    const saveNow = () => {
      dirty.current = false;
      savedAt.current = persist(board.current, hidden.current, recordRef.current);
    };
    const off = onScores((p) => {
      if (hidden.current.has(p.deviceId)) return;
      recent.current.set(p.deviceId, { ...p, receivedAt: Date.now() });
      const prev = board.current.get(p.deviceId);
      if (!prev || p.score > prev.best) {
        board.current.set(p.deviceId, { deviceId: p.deviceId, nickname: p.nickname, best: p.score, song: songRef.current });
        dirty.current = true;
      } else if (prev.nickname !== p.nickname) {
        prev.nickname = p.nickname;
        dirty.current = true;
      }
    });
    const tick = window.setInterval(() => {
      const now = Date.now();
      const nk = nightKey(now);
      if (nk !== night.current) {
        // 08:00: începe noaptea următoare, cu tabla goală (ca după un reload a doua zi)
        night.current = nk;
        board.current.clear();
        hidden.current.clear();
        recordRef.current = 0;
        hype.current = INITIAL_HYPE;
        dirty.current = true;
      }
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
      showcase.current = showcaseStep(showcase.current, n, now);
      setVitrina(showcaseOn(showcase.current));
      const c = crowdStats(recent.current.values(), now, ONLINE_MS); // aceeași fereastră ca header-ul (#23)
      setCrowd(c);
      if (c.avg > recordRef.current && c.live > 0) {
        recordRef.current = nextRecord(recordRef.current, c.avg);
        dirty.current = true;
      }
      setRecord(recordRef.current); // și recordul încărcat din localStorage (același număr = fără re-randare)
      const h = hypeStep(hype.current, c.avg, now);
      hype.current = h.state;
      if (h.fire) setHypeAt(now);
      setLeaders(topLeaders(board.current.values()));
      if (dirty.current && now - savedAt.current >= SAVE_MS) saveNow();
    }, 150);
    // null = oprit (#29, #31 §1): un telefon care a pierdut „Oprește” golește melodia la următoarea retrimitere
    const rebroadcast = window.setInterval(() => {
      publishNowPlaying(songRef.current);
    }, REBROADCAST_MS);
    const onHide = () => {
      if (dirty.current) saveNow();
    };
    window.addEventListener("pagehide", onHide);
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "o" || k === "q" || k === "s" || k === "v" || k === "b") e.preventDefault(); // altfel litera ajunge în câmpul care primește focus
      if (k === "o") setOperator((v) => !v);
      if (k === "q") setQrFull((v) => !v);
      if (k === "s") setSala((v) => !v);
      if (k === "b") setBattle((v) => !v);
      if (k === "v") {
        showcase.current = toggleShowcase(showcase.current, Date.now());
        setVitrina(showcaseOn(showcase.current));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      off();
      clearInterval(tick);
      clearInterval(rebroadcast);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pagehide", onHide);
      onHide();
    };
  }, []);

  function setNowPlaying(p: NowPlaying | null) {
    songRef.current = p;
    setSong(p);
    publishNowPlaying(p); // null = „Oprește”: pleacă și oprirea, nu doar melodia (#29, #31 §1)
  }

  // operatorul: scrierea în localStorage e imediată, nu așteaptă tick-ul
  function saveBoardNow() {
    dirty.current = false;
    savedAt.current = persist(board.current, hidden.current, recordRef.current);
  }

  function hideLeader(id: string) {
    hidden.current.add(id);
    board.current.delete(id);
    recent.current.delete(id);
    setLeaders(topLeaders(board.current.values()));
    saveBoardNow();
  }

  function resetTop() {
    board.current.clear();
    recent.current.clear();
    setLeaders([]);
    recordRef.current = 0;
    hype.current = INITIAL_HYPE;
    setRecord(0);
    // ca resetBoard() din lib/stageBoard: topul și recordul se golesc și în localStorage (#29), ascunșii rămân ascunși
    saveBoardNow();
  }

  const mosh = gauge >= 90;

  // #28: rândurile au leading-none: cu line-height 1,5 topul plin (5 lideri) împingea QR-ul sub 720 px.
  // Poreclele rămân la leading-tight, altfel truncate taie codițele (g, j, y); înălțimea rândului o dă cifra.
  const topList = (heading: string) => (
    <div>
      <h2 className="mb-2 text-[clamp(1rem,1.7vw,1.35rem)] font-semibold text-white/65">{heading}</h2>
      <ol>
        {leaders.length === 0 && <li className="text-[clamp(1rem,1.9vw,1.5rem)] text-white/45">Încă nimeni în pit.</li>}
        {leaders.map((l, i) =>
          i === 0 ? (
            <li
              key={l.deviceId}
              className="mb-1 flex items-baseline justify-between gap-3 rounded-[22px] bg-[#0B1B45] px-[clamp(0.9rem,1.8vw,1.5rem)] py-[clamp(0.5rem,1.1vw,0.9rem)] leading-none shadow-[inset_0_0_0_1px_rgb(255_255_255/.09)]"
            >
              <span className="min-w-0 truncate text-[clamp(1.3rem,2.8vw,2.25rem)] leading-tight font-bold">{l.nickname}</span>
              <span className="shrink-0 text-[clamp(2.25rem,5vw,4rem)] leading-none font-black text-[#73F94C] tabular-nums" style={DISPLAY}>
                {l.best}
              </span>
            </li>
          ) : (
            <li
              key={l.deviceId}
              className="flex items-baseline justify-between gap-3 border-t border-white/[0.09] px-[clamp(0.9rem,1.8vw,1.5rem)] py-[clamp(0.3rem,0.7vw,0.55rem)] leading-none"
            >
              <span className="min-w-0 truncate text-[clamp(1rem,2vw,1.6rem)] leading-tight font-semibold text-white/85">
                <span className="mr-2 text-white/45 tabular-nums">{i + 1}</span>
                {l.nickname}
              </span>
              <span className="shrink-0 text-[clamp(1.5rem,3vw,2.4rem)] font-black tabular-nums" style={DISPLAY}>
                {l.best}
              </span>
            </li>
          ),
        )}
      </ol>
    </div>
  );

  return (
    <main
      // #28: h-dvh, nu min-h-dvh: proiectorul (1280×720, 800×450) nu are voie să facă scroll, nici cu topul plin
      className="relative flex h-dvh flex-col overflow-hidden p-[clamp(1rem,2.5vw,2rem)] text-white"
      style={{
        background:
          "radial-gradient(circle at 85% 8%, rgba(238,67,223,0.55) 0%, rgba(238,67,223,0) 45%), radial-gradient(circle at 10% 95%, rgba(115,249,76,0.22) 0%, rgba(115,249,76,0) 40%), #001030",
        fontFamily: "var(--font-text)",
      }}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 items-center gap-[clamp(0.75rem,1.6vw,1.25rem)]">
          <AftrLogo height={44} />
          <h1 className="text-[clamp(1.9rem,4vw,3rem)] leading-none font-black tracking-wide whitespace-nowrap uppercase" style={DISPLAY}>
            {sala ? "Toată sala în pit" : "Moshpit Meter"}
          </h1>
        </div>
        <p className="text-[clamp(1rem,1.9vw,1.5rem)] text-[#A9A6C0]">
          <span className="font-bold text-white">{online}</span> în pit acum
          {totalPit !== null && totalPit > 0 && (
            <>
              , <span className="font-bold text-white">{totalPit}</span> au intrat de la început
            </>
          )}
        </p>
      </header>

      {/* rândul are exact înălțimea rămasă: pe un ecran mai mic se micșorează gauge-ul și se taie topul, QR-ul rămâne întreg */}
      <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(0,1fr)] items-center gap-[clamp(1rem,3vw,2.5rem)]">
        {sala ? (
          <div className="flex flex-col items-center gap-[1vh] text-center">
            <p className="leading-[0.85] font-black text-[#73F94C] tabular-nums" style={{ ...DISPLAY, fontSize: "min(26vh, 18vw)" }}>
              {crowd.live}
            </p>
            <p className="font-black uppercase" style={{ ...DISPLAY, fontSize: "6vh" }}>
              {crowd.live === 1 ? "telefon în pit acum" : "telefoane în pit acum"}
            </p>
            <div className="mt-[2vh] flex w-full items-center justify-center gap-[3vw]">
              <div className="w-[30vw]">
                <p className="text-[3vh] font-semibold text-white/65">Energia sălii</p>
                <Gauge value={crowd.avg} className="max-w-[30vw]" />
              </div>
              <div className="text-left">
                <p className="text-[3vh] font-semibold text-white/65">Recordul sălii</p>
                <p className="leading-none font-black text-[#73F94C]" style={{ ...DISPLAY, fontSize: "18vh" }}>
                  {record}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-col items-center justify-center self-stretch">
            <Gauge value={gauge} className="min-h-0 max-w-[56vw]" />
            <div className={`mt-4 h-[clamp(3.5rem,7vw,6rem)] shrink-0 text-center transition-all ${mosh ? "scale-110 opacity-100" : "opacity-0"}`}>
              <p className="animate-pulse text-[clamp(3.5rem,7vw,6rem)] font-black text-[#73F94C] uppercase" style={DISPLAY}>
                Mosh!
              </p>
            </div>
            {/* un singur rând: un titlu lung pe două rânduri împingea pagina peste 720 px */}
            <p className="mt-2 max-w-full shrink-0 truncate text-center text-[clamp(1.25rem,2.8vw,2.25rem)]">
              {song ? (
                <>
                  ♪ {song.title} <span className="text-[#A9A6C0]">· {song.artist}</span>
                </>
              ) : (
                <span className="text-[#3B3F5C]">—</span>
              )}
            </p>
          </div>
        )}

        <aside className="flex max-h-full min-h-0 w-[min(30rem,36vw)] min-w-0 flex-col gap-[clamp(1rem,2.5vw,2rem)]">
          <div className="min-h-0 overflow-hidden">{topList("Top mosh")}</div>
          <div className="flex shrink-0 items-center gap-4">
            <Qr path="/mosh" size={180} className="h-auto w-[clamp(96px,14vw,180px)] shrink-0" />
            <p className="text-[clamp(1.1rem,2.3vw,1.875rem)] leading-tight font-bold">
              Scanează și
              <br />
              intră în pit
            </p>
          </div>
        </aside>
      </div>

      {/* „SALA FACE MOSH!": flash pe tot ecranul, CSS pur (nu blochează randarea), repornit la fiecare trecere peste 70 */}
      {hypeAt > 0 && (
        <div key={hypeAt} className="stage-hype pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
          <p className="text-center leading-none font-black text-[#001030] uppercase" style={{ ...DISPLAY, fontSize: "16vw" }}>
            Sala face mosh!
          </p>
        </div>
      )}
      <style>{`
        .stage-hype { animation: stageHype 1.8s ease-out forwards; background: #73F94C; }
        @keyframes stageHype { 0% { opacity: 0; } 8% { opacity: 1; } 55% { opacity: 1; } 100% { opacity: 0; } }
        .stage-hype p { animation: stageHypeText 1.8s cubic-bezier(.2,.8,.2,1) forwards; }
        .stage-qr-pulse { animation: stageQrPulse 2.4s ease-in-out infinite; }
        @keyframes stageQrPulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(115,249,76,0.55); } 50% { box-shadow: 0 0 0 2.2vh rgba(115,249,76,0); } }
        @media (prefers-reduced-motion: reduce) { .stage-qr-pulse { animation: none; } }
        @keyframes stageHypeText { 0% { transform: scale(1.6); } 30% { transform: scale(1); } 100% { transform: scale(1.04); } }
      `}</style>

      {/* overlay-urile sunt fixed: acoperă exact ecranul, oricât ar crește pagina de dedesubt (#28) */}
      {battle && (
        <div
          className="fixed inset-0 z-[38]"
          style={{ background: "radial-gradient(circle at 85% 8%, rgba(238,67,223,0.28) 0%, rgba(238,67,223,0) 45%), #001030" }}
        >
          <CrewBattle />
        </div>
      )}

      {/* V / 20 s fără telefoane: vitrina, magnet pentru cine trece pe lângă masă (issue #20) */}
      {vitrina && !qrFull && !battle && (
        <div className="fixed inset-0 z-[35] flex items-center justify-center gap-[4vw] bg-[#001030] p-[3vh]" style={{ background: "radial-gradient(circle at 85% 8%, rgba(238,67,223,0.45) 0%, rgba(238,67,223,0) 45%), #001030" }}>
          <div className="stage-qr-pulse shrink-0 rounded-[3vh] bg-white p-[2vh]">
            <Qr path="/mosh" size={1000} className="block h-[min(66vh,46vw)] w-[min(66vh,46vw)] rounded-none" />
          </div>
          <div className="flex min-w-0 max-w-[40vw] flex-col gap-[2.5vh]">
            <p className="leading-[0.9] font-black uppercase" style={{ ...DISPLAY, fontSize: "min(9vh, 6vw)" }}>
              Scanează, sari și intră în clasament.
            </p>
            {totalPit !== null && totalPit > 0 && (
              <p className="text-[min(3.4vh,2.4vw)] font-bold text-[#A9A6C0]">
                <span className="text-white">{totalPit}</span> {totalPit === 1 ? "telefon a intrat" : totalPit % 100 > 0 && totalPit % 100 < 20 ? "telefoane au intrat" : "de telefoane au intrat"} în pit până acum
              </p>
            )}
            {topList("Topul zilei")}
          </div>
        </div>
      )}

      {/* Q: QR pe tot ecranul, scanabil din spatele sălii (≥ 60% din înălțime) */}
      {qrFull && (
        <div className="fixed inset-0 z-40 flex items-center justify-center gap-[4vw] bg-[#001030] p-[3vh]">
          <div className="rounded-[3vh] bg-white p-[2vh]">
            <Qr path="/mosh" size={1000} className="block h-[72vh] w-[72vh] rounded-none" />
          </div>
          <div className="flex max-w-[34vw] flex-col gap-[3vh]">
            <p className="leading-[0.9] font-black uppercase" style={{ ...DISPLAY, fontSize: "9vh" }}>
              Scanează, sari și intră în clasament.
            </p>
            <p className="text-[3.2vh] font-bold text-[#A9A6C0]">{online} în pit acum</p>
            <div className="origin-top-left scale-90">{topList("Top mosh")}</div>
          </div>
        </div>
      )}

      {!realtimeAvailable() && (
        <p className="absolute bottom-3 left-8 text-sm text-yellow-400">Lipsesc cheile Supabase: ecranul nu primește scoruri.</p>
      )}

      {/* z-50: panoul operatorului stă peste bătălie (B), vitrină și QR-ul mare (#28); pe ecran mic face scroll în el */}
      {operator && (
        <div className="fixed right-6 bottom-6 z-50 max-h-[calc(100dvh-3rem)] w-96 space-y-2 overflow-y-auto rounded-2xl bg-zinc-900 p-4 text-sm shadow-2xl">
          <p className="font-bold">Operator (O). Tastele: Q pentru QR mare, S pentru sală, V pentru vitrină, B pentru bătălia de crew.</p>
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
            <button onClick={resetTop} className="rounded bg-zinc-700 p-2">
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
