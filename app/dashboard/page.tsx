"use client";

// Dashboard-ul organizatorului (plan, Task 9 Step 3).
// Două lumi, separate pe ecran (#28, #30), cu ierarhie clară (juriu: „64.700 simulat domina rezultatele reale”):
// - sus și mare, cu verde: doar evenimente reale din sală: n − n_demo din event_counts (lib/dashboardCounts.ts)
//   și clasamentul pe piese din Song Heat (song_heat_agg, ca /label), la 5 s;
// - jos, mic și neutru: „Proiecție la scara festivalului”, simulată (data/dashboard-sim.json), cu eticheta „Simulat”.
//   Verdele e rezervat cifrelor reale; nicio cifră simulată nu e verde sau roz.
// Tasta R (sau ?since=<ts>) ține minte contoarele de acum și arată „+N” de atunci; Esc ascunde diferența.
// ?sim: rândul live e simulat (marcat), pentru repetiție fără Supabase, ca /battle?sim.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import sim from "@/data/dashboard-sim.json";
import { FESTIVAL, FESTIVAL_BRAND } from "@/lib/festival";
import { AftrLogo } from "@/components/brand/Logo";
import { compact, kFactor, reachValue } from "@/lib/dashboard";
import { eventCountsStatus } from "@/lib/events";
import {
  deltaSince,
  fxLabel,
  parseSince,
  readSnapshot,
  realTotals,
  simRows,
  sinceLabel,
  type Counts,
  type Snapshot,
} from "@/lib/dashboardCounts";
import { AGG_COLUMNS, type AggQuery, createPoller, loadSongHeat, type OrderedSong, playOrder, rankSongs } from "@/lib/labelBrief";
import { supabase } from "@/lib/supabase";
import ArtistsPanel from "@/components/dashboard/ArtistsPanel";
import { DISPLAY, fmt, SimChip } from "@/components/dashboard/ui";

const REFRESH_MS = 5000;
/** Reperul tastei R, ca ?since=<ts> să-l regăsească după reîncărcare (doar pe laptopul ăsta). */
const SINCE_KEY = "bpw.dash.since";
const HOURS = [
  12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7,
];
const LIME = "#73F94C";

type Live = {
  counts: Counts; // reale: n − n_demo
  unique: Counts; // telefoane unice reale
  ok: boolean; // ultimul query a mers (chiar și cu tabelul gol)
  loaded: boolean; // a venit primul răspuns, bun sau nu
  hasData: boolean; // măcar un răspuns bun; până atunci cifrele sunt necunoscute („—”), nu 0
  at: number; // ultimul răspuns
  dataAt: number; // ultimul răspuns bun
  sim: boolean; // ?sim
  base: Snapshot | null; // reperul tastei R / ?since
};

const START: Live = {
  counts: {},
  unique: {},
  ok: false,
  loaded: false,
  hasData: false,
  at: 0,
  dataAt: 0,
  sim: false,
  base: null,
};

/** ?since=<ts> în URL, fără să schimbe ruta. null = scoate parametrul. */
function writeSinceUrl(at: number | null) {
  try {
    const u = new URL(window.location.href);
    if (at === null) u.searchParams.delete("since");
    else u.searchParams.set("since", String(at));
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
  } catch {
    // URL-ul e doar o comoditate
  }
}

function keepBase(base: Snapshot | null, simMode: boolean) {
  writeSinceUrl(base ? base.at : null);
  if (simMode) return; // simularea pornește de la zero la fiecare încărcare: n-are ce regăsi
  try {
    if (base) localStorage.setItem(SINCE_KEY, JSON.stringify(base));
    else localStorage.removeItem(SINCE_KEY);
  } catch {
    // localStorage blocat: reperul rămâne doar în pagină
  }
}

function useLive() {
  const [live, setLive] = useState<Live>(START);
  const latest = useRef<Live>(START);
  const commit = useCallback((next: Live) => {
    latest.current = next;
    setLive(next);
  }, []);

  useEffect(() => {
    const search = window.location.search;
    const simMode = new URLSearchParams(search).has("sim");
    const since = parseSince(search);
    let restore: Snapshot | null = null;
    if (since?.at && !simMode) {
      try {
        restore = readSnapshot(localStorage.getItem(SINCE_KEY), since.at);
      } catch {
        restore = null;
      }
    }
    // ?since fără un reper ținut minte aici: reperul devine primul răspuns bun
    let freshBase = since !== null && !restore;
    let first = true;
    let stop = false;
    const t0 = Date.now();

    const tick = async () => {
      const res = simMode ? { ok: true, counts: simRows(Date.now() - t0) } : await eventCountsStatus();
      if (stop) return;
      const prev = latest.current;
      const at = Date.now();
      let next: Live = { ...prev, loaded: true, at, sim: simMode, ok: res.ok };
      if (first) {
        first = false;
        if (restore) next.base = restore;
      }
      if (res.ok) {
        // #23: un tabel gol (după golire) e conectat, cu zero; #22: un query picat păstrează ultimele cifre
        const { counts, unique } = realTotals(res.counts);
        next = { ...next, counts, unique, hasData: true, dataAt: at };
        if (freshBase) {
          freshBase = false;
          next.base = { at, counts, unique };
          keepBase(next.base, simMode);
        }
      }
      commit(next);
    };

    void tick();
    const id = setInterval(tick, REFRESH_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [commit]);

  /** R: contoarele de acum devin reperul („+N” de aici încolo). */
  const mark = useCallback(() => {
    const cur = latest.current;
    if (!cur.hasData) return;
    const base: Snapshot = { at: cur.dataAt, counts: cur.counts, unique: cur.unique };
    commit({ ...cur, base });
    keepBase(base, cur.sim);
  }, [commit]);

  /** Esc: fără diferențe pe ecran. */
  const clear = useCallback(() => {
    const cur = latest.current;
    if (!cur.base) return;
    commit({ ...cur, base: null });
    keepBase(null, cur.sim);
  }, [commit]);

  return { live, mark, clear };
}

/**
 * Song Heat real (F4, același view ca /label): piesele din pit, la 5 s, doar cât tab-ul e vizibil.
 * Fără rândurile din modul test. SQL-ul nerulat → „not_ready” și nu mai întreabă.
 */
type Heat = { status: "loading" | "live" | "error" | "not_ready"; songs: OrderedSong[] };

const heatQuery: AggQuery | null = supabase
  ? (view) => supabase!.from(view).select(AGG_COLUMNS).order("last_at", { ascending: false }).limit(200)
  : null;

function useSongHeat(enabled: boolean): Heat {
  const [heat, setHeat] = useState<Heat>({ status: "loading", songs: [] });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const p = createPoller({
      everyMs: REFRESH_MS,
      visible: () => document.visibilityState === "visible",
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (h) => window.clearTimeout(h as number),
      run: async () => {
        const r = await loadSongHeat(heatQuery, false);
        if (!alive) return false;
        if (r.status === "ok") {
          setHeat({ status: "live", songs: rankSongs(playOrder(r.songs)) });
          return;
        }
        if (r.status === "not_ready") {
          setHeat({ status: "not_ready", songs: [] });
          return false;
        }
        setHeat((h) => ({ ...h, status: h.songs.length ? h.status : "error" })); // trecător: rămân ultimele piese
      },
    });
    p.start();
    const onVis = () => {
      if (document.visibilityState === "visible") p.kick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      p.stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled]);
  return heat;
}

function Counter({ value, className }: { value: number; className?: string }) {
  const prev = useRef(value);
  const [bump, setBump] = useState(false);
  useEffect(() => {
    if (value > prev.current) {
      setBump(true);
      const t = setTimeout(() => setBump(false), 700);
      prev.current = value;
      return () => clearTimeout(t);
    }
    prev.current = value;
  }, [value]);
  return (
    <span
      className={`inline-block origin-left tabular-nums transition-transform duration-300 motion-reduce:transition-none ${bump ? "motion-safe:scale-110" : ""} ${className ?? ""}`}
    >
      {fmt(value)}
    </span>
  );
}

/** „+N” de la reperul tastei R: verde când a crescut. */
function Delta({ n, className = "" }: { n?: number; className?: string }) {
  if (n === undefined) return null;
  return (
    <span className={`leading-none font-black tabular-nums ${n > 0 ? "text-[#73F94C]" : "text-white/35"} ${className}`} style={DISPLAY}>
      +{fmt(n)}
    </span>
  );
}

/** Cifrele reale de lângă erou: eticheta stânga, cifra dreapta, linii subțiri între ele. */
function LiveLine({ label, value, delta, hint }: { label: string; value: ReactNode; delta?: number; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-[clamp(8px,1.4vh,16px)] [&+&]:border-t [&+&]:border-white/[0.1]">
      <div className="min-w-0">
        <p className="text-[clamp(16px,2.1vh,22px)] leading-tight font-semibold text-white/85">{label}</p>
        {hint && <p className="mt-0.5 text-[clamp(12px,1.5vh,15px)] text-white/55">{hint}</p>}
      </div>
      <p className="flex shrink-0 items-baseline gap-2">
        <Delta n={delta} className="text-[clamp(22px,3vh,34px)]" />
        <span className="text-[clamp(40px,8vh,96px)] leading-none font-black text-white" style={DISPLAY}>
          {value}
        </span>
      </p>
    </div>
  );
}

/** O piesă din clasamentul pit-ului: real (cu câte telefoane) sau, la ?sim, din data/dashboard-sim.json. */
function HeatRow({ rank, title, sub, score }: { rank: number; title: string; sub: string; score: string }) {
  return (
    <li className="grid grid-cols-[1.6ch_1fr_auto] items-center gap-3 py-[clamp(6px,1.1vh,12px)] [&+&]:border-t [&+&]:border-white/[0.1]">
      <span className="text-[clamp(20px,2.8vh,30px)] leading-none font-black text-white/40 tabular-nums" style={DISPLAY}>
        {rank}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[clamp(16px,2.1vh,22px)] leading-tight font-bold">{title}</p>
        <p className="truncate text-[clamp(12px,1.5vh,15px)] text-white/55">{sub}</p>
      </div>
      <span className="text-[clamp(32px,5.5vh,64px)] leading-none font-black text-[#73F94C] tabular-nums" style={DISPLAY}>
        {score}
      </span>
    </li>
  );
}

const dec = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
const phones = (n: number) => (n === 1 ? "1 telefon" : `${n} ${n >= 20 && (n % 100 === 0 || n % 100 >= 20) ? "de " : ""}telefoane`);
const usd = (n: number) => `${n.toFixed(2).replace(".", ",")} $`;
/** „12 mii”, „31 mii” → „12–31 mii”; unități diferite rămân întregi. */
const range = (a: string, b: string) => {
  const unit = / (mii|mil\.)$/.exec(a)?.[0];
  return unit && b.endsWith(unit) ? `${a.slice(0, -unit.length)}–${b}` : `${a}–${b}`;
};

/** Eroul încape în coloana lui și la 4–5 cifre („1.234”): cu cât mai multe cifre, cu atât mai mic. */
const heroSize = (n: number) => {
  const len = fmt(n).length;
  const f = len <= 2 ? 1 : len === 3 ? 0.8 : len <= 5 ? 0.62 : 0.5;
  return `calc(clamp(110px, 30vh, 340px) * ${f})`;
};

/** Proiecția simulată: cifră mică, neutră (fără verde, fără roz), cu eticheta sub ea. */
function SimStat({ value, label, title }: { value: ReactNode; label: string; title?: string }) {
  return (
    <div className="min-w-0" title={title}>
      <p className="text-[clamp(26px,4vh,44px)] leading-none font-black text-white/80 tabular-nums" style={DISPLAY}>
        {value}
      </p>
      <p className="mt-1 text-[clamp(12px,1.6vh,16px)] leading-snug text-white/55">{label}</p>
    </div>
  );
}

export default function DashboardPage() {
  const { live, mark, clear } = useLive();
  const [view, setView] = useState<"panou" | "artisti">("panou");
  const [simMode, setSimMode] = useState<boolean | null>(null);
  useEffect(() => setSimMode(new URLSearchParams(window.location.search).has("sim")), []); // eslint-disable-line react-hooks/set-state-in-effect
  // Victor, 13 dec: „Top 10 moshpit-uri” (simulat) doar la /dashboard?top10, ca să-l vadă înainte să decidă; implicit ascuns
  const [top10, setTop10] = useState(false);
  useEffect(() => setTop10(new URLSearchParams(window.location.search).has("top10")), []); // eslint-disable-line react-hooks/set-state-in-effect
  const heat = useSongHeat(simMode === false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // Cmd/Ctrl+R rămâne reîncărcarea paginii
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName))) return;
      if (e.key === "r" || e.key === "R") mark();
      else if (e.key === "Escape") clear();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mark, clear]);

  const { counts, unique, base } = live;
  const d = base ? deltaSince(counts, base.counts) : null;
  const du = base ? deltaSince(unique, base.unique) : null;
  const k = kFactor(counts.invite_click ?? 0, counts.story_shared ?? 0);

  // Festivalul întreg: doar simulare, fără să adunăm cifrele reale (altfel „Simulat” ar minți).
  const reach = reachValue(sim.storiesShared, sim.avgStoryViews, sim.cpmUsdLow, sim.cpmUsdHigh);
  const eur = (n: number) => n * sim.usdToEur;
  const fx = fxLabel(sim.usdToEur);

  const cell = (stageId: string, hour: number) =>
    sim.moshHeatmap.find((c) => c.stageId === stageId && c.hour === hour)?.intensity ?? 0;

  /** Cifra reală: schelet până la primul răspuns, „—” dacă n-a venit niciun răspuns bun (necunoscut, nu 0). */
  const real = (n: number) =>
    !live.loaded ? (
      <span className="inline-block h-[0.8em] w-[1.6em] rounded-lg bg-white/15 align-middle motion-safe:animate-pulse" aria-label="Se încarcă" />
    ) : !live.hasData ? (
      <span className="text-white/30">—</span>
    ) : (
      <Counter value={n} />
    );
  const deltaOf = (x: Counts | null, key: keyof Counts) => (x && live.hasData ? (x[key] ?? 0) : undefined);

  const status = !live.loaded
    ? "Se încarcă…"
    : !live.ok
      ? live.hasData
        ? "Conexiunea a căzut: arăt ultimele cifre primite. Reîncerc la 5 s."
        : "Fără conexiune la baza de date. Reîncerc la 5 s."
      : live.sim
        ? "Cifre simulate, pentru repetiție fără baza de date."
        : "Totaluri reale, fără demo-uri. Se actualizează la 5 s.";

  const kLine = live.hasData && k !== null ? `Fiecare share aduce ${dec(k)} prieteni (K-factor).` : "Câți prieteni aduce fiecare share: K-factor.";

  // clasamentul pit-ului: real din Song Heat; la ?sim, primele 3 din simulare, marcate
  const heatRows =
    simMode === true
      ? sim.topMoshes.slice(0, 3).map((m) => ({ key: `${m.artist}-${m.title}`, title: m.title, sub: `${m.artist} · simulat`, score: String(m.score) }))
      : heat.songs.slice(0, 3).map((s) => ({
          key: s.key,
          title: s.title,
          sub: `${s.artist || "Artist necunoscut"} · ${phones(s.phones)} · vârf ${s.peak}`,
          score: dec(s.avg),
        }));
  const heatEmpty =
    simMode === null || heat.status === "loading"
      ? null
      : heat.status === "not_ready"
        ? "Clasamentul pe piese nu e pornit pe baza de date încă."
        : heat.status === "error"
          ? "Nu ajung la clasamentul pe piese. Reîncerc la 5 s."
          : "Nicio piesă încă. Scanează QR-ul de pe ecranul scenei și intră în pit: piesa care cântă apare aici.";

  return (
    <main
      className="flex min-h-dvh flex-col px-4 py-4 text-white md:px-8 lg:px-[clamp(32px,3vw,64px)] lg:py-[clamp(16px,2.6vh,36px)]"
      style={{
        background: "radial-gradient(circle at 90% 0%, rgba(238,67,223,0.28) 0%, rgba(238,67,223,0) 40%), #001030",
        fontFamily: "var(--font-text)",
      }}
    >
      <header className="mb-[clamp(12px,2vh,24px)] flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-4">
          <AftrLogo height={36} />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-white/65">Panoul organizatorului</p>
            <h1 className="text-3xl leading-none font-black uppercase" style={{ ...DISPLAY, textShadow: "3px 3px 0 #EE43DF" }}>
              {FESTIVAL.name}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {view === "panou" && (
            <p className="text-[15px] text-white/75">
              {live.sim ? "Toate cifrele de aici sunt simulate, pentru repetiție." : "Sus, cifre reale din sală. Jos, proiecție simulată."}
            </p>
          )}
          <nav className="flex rounded-full bg-white/[0.06] p-1 text-sm font-bold shadow-[inset_0_0_0_1px_rgb(255_255_255/.09)]">
            {(
              [
                ["panou", "Panou"],
                ["artisti", "Pentru artiști"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => setView(v)}
                aria-pressed={view === v}
                className={`rounded-full px-4 py-1.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${view === v ? "bg-white text-[#001030]" : "text-white/70 hover:text-white"}`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {view === "artisti" ? (
        <ArtistsPanel />
      ) : (
        <>
          {/* 1. Din sală: doar evenimente reale (sau, la ?sim, simulate și marcate). Domină ecranul. */}
          <section
            aria-label="Live din sală"
            className="flex flex-col rounded-[26px] bg-[#0B1B45] px-5 py-4 shadow-[inset_0_0_0_2px_rgb(115_249_76/.35)] md:px-7 md:py-5 lg:flex-1"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="relative flex h-3.5 w-3.5 shrink-0">
                {live.ok && <span className="absolute inline-flex h-full w-full rounded-full bg-[#73F94C] opacity-75 motion-safe:animate-ping" />}
                <span className={`relative inline-flex h-3.5 w-3.5 rounded-full ${live.ok ? "bg-[#73F94C]" : "bg-white/30"}`} />
              </span>
              <h2 className="text-[clamp(18px,2.5vh,26px)] font-bold">{live.sim ? "Live, simulat pentru repetiție" : "Live din sală, la HackStage"}</h2>
              {live.sim && <SimChip size="md" />}
              <p className="text-[clamp(13px,1.6vh,16px)] text-white/65">
                {status}
                {base && live.hasData && (
                  <span className="font-semibold" style={{ color: LIME }}>
                    {" "}
                    Cu verde: ce a venit {sinceLabel(base.at, live.at)}.
                  </span>
                )}
              </p>
            </div>

            <div className="mt-3 grid flex-1 grid-cols-1 items-center gap-x-[clamp(24px,3vw,56px)] gap-y-5 lg:grid-cols-[1fr_1fr_1.15fr]">
              {/* erou: Wrapped-urile reale */}
              <div className="min-w-0">
                <p className="text-[clamp(17px,2.4vh,26px)] font-semibold text-white/80">{live.sim ? "Wrapped-uri" : "Wrapped-uri făcute în sală"}</p>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
                  <span className="leading-[0.8] font-black text-[#73F94C]" style={{ ...DISPLAY, fontSize: heroSize(counts.wrapped_generated ?? 0) }}>
                    {real(counts.wrapped_generated ?? 0)}
                  </span>
                  <Delta n={deltaOf(d, "wrapped_generated")} className="text-[clamp(32px,5vh,56px)]" />
                </p>
                <p className="mt-2 text-[clamp(13px,1.6vh,16px)] text-white/55">
                  {live.sim ? "Simulat, pentru repetiție." : "Telefoane reale din seara asta, fără demo-uri."}
                </p>
              </div>

              <div className="min-w-0">
                <LiveLine label="Story-uri distribuite" value={real(counts.story_shared ?? 0)} delta={deltaOf(d, "story_shared")} hint={kLine} />
                <LiveLine
                  label="Au intrat în pit"
                  value={real(unique.mosh_join ?? 0)}
                  delta={deltaOf(du, "mosh_join")}
                  hint="Telefoane unice, cu Mosh Mode pornit."
                />
                <LiveLine
                  label={`Click-uri pe presale ${FESTIVAL_BRAND.nextEdition}`}
                  value={real(counts.presale_click ?? 0)}
                  delta={deltaOf(d, "presale_click")}
                />
              </div>

              <div className="min-w-0 self-stretch lg:flex lg:flex-col lg:justify-center lg:border-l lg:border-white/[0.1] lg:pl-[clamp(24px,3vw,56px)]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-[clamp(16px,2.1vh,22px)] font-semibold text-white/85">Cele mai tari piese din pit</p>
                  {simMode && <SimChip />}
                </div>
                <p className="text-[clamp(12px,1.5vh,15px)] text-white/55">Scorul mediu al mosh-ului pe piesă, 0–100.</p>
                {heatRows.length ? (
                  <ol className="mt-1">
                    {heatRows.map((r, i) => (
                      <HeatRow key={r.key} rank={i + 1} title={r.title} sub={r.sub} score={r.score} />
                    ))}
                  </ol>
                ) : heatEmpty ? (
                  <p className="mt-3 max-w-[38ch] text-[clamp(14px,1.9vh,19px)] leading-snug text-white/70">{heatEmpty}</p>
                ) : (
                  <div className="mt-3 h-24 rounded-xl bg-white/[0.06] motion-safe:animate-pulse" aria-label="Se încarcă" />
                )}
                <Link
                  href="/label"
                  className="mt-2 self-start rounded-full bg-[#73F94C]/15 px-3 py-1 text-[13px] font-semibold text-[#73F94C] hover:bg-[#73F94C]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#73F94C]"
                >
                  Toate piesele, pentru artiști →
                </Link>
              </div>
            </div>
          </section>

          {/* 2. Proiecția la scara festivalului: simulată, mai mică, neutră, sub linie. */}
          <section aria-label="Proiecție la scara festivalului, simulată" className="mt-[clamp(14px,2.4vh,32px)]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="text-[clamp(16px,2.1vh,22px)] font-semibold text-white/80">Proiecție la scara festivalului</h2>
              <SimChip size="md" />
              <p className="text-[clamp(12px,1.5vh,15px)] text-white/50">
                Exemplu · date simulate, pe {fmt(sim.attendees)} de oameni în ziua de vârf. Nu se adună cu cifrele de sus.
              </p>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-x-[clamp(24px,3vw,56px)] gap-y-5 lg:grid-cols-[1.1fr_1fr]">
              <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                <SimStat value={fmt(sim.wrappedGenerated)} label="Wrapped-uri generate" />
                <SimStat
                  value={`~${compact(reach.impressions)}`}
                  label={`Afișări: ${compact(sim.storiesShared)} story-uri × ${sim.avgStoryViews}`}
                  title={sim.sources.avgStoryViews}
                />
                <SimStat
                  value={`~${range(compact(eur(reach.usdLow)), compact(eur(reach.usdHigh)))} €`}
                  label="Valoare media, ca interval"
                  title={`CPM: ${usd(sim.cpmUsdLow)} în România, ${usd(sim.cpmUsdHigh)} media globală Meta; ${fx}.`}
                />
                <SimStat value={fmt(sim.presaleClicks)} label={`Click-uri pe presale ${FESTIVAL_BRAND.nextEdition}`} />
              </div>

              <div className="min-w-0">
                {/* pe telefon tabelul e mai lat decât ecranul: se derulează doar el, cu scenele fixe în stânga */}
                <div className="overflow-x-auto overscroll-x-contain">
                  <table className="w-full min-w-[520px] border-separate border-spacing-[3px] text-[11px] lg:min-w-0" aria-label="Harta mosh-ului, simulată">
                    <thead>
                      <tr>
                        <th className="sticky left-0 z-10 w-px bg-[#001030] pr-3 text-left font-normal whitespace-nowrap text-white/55">Harta mosh-ului</th>
                        {HOURS.map((h) => (
                          <th key={h} className="font-normal text-white/45 tabular-nums">
                            {String(h).padStart(2, "0")}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {FESTIVAL.stages.map((st) => (
                        <tr key={st.id}>
                          <td className="sticky left-0 z-10 bg-[#001030] pr-3 text-[13px] whitespace-nowrap text-white/65">{st.name}</td>
                          {HOURS.map((h) => {
                            const v = cell(st.id, h);
                            return (
                              <td
                                key={h}
                                title={`${st.name}, ora ${String(h).padStart(2, "0")}:00, intensitate ${v} (simulat)`}
                                className="h-[clamp(14px,2.2vh,24px)] rounded-[4px]"
                                style={{ background: `rgba(238, 67, 223, ${0.05 + (v / 100) * 0.6})` }}
                              />
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1 text-[clamp(11px,1.4vh,14px)] text-white/50">
                  Intensitatea medie pe cele 5 zile. Cel mai fotografiat set: <b className="font-semibold text-white/75">{sim.mostPhotographedSet}</b>.
                </p>
              </div>
            </div>

            {/* ?top10: clasamentul simulat al pit-urilor, mic, sub proiecție (data/dashboard-sim.json) */}
            {top10 && (
              <div className="mt-4 min-w-0" aria-label="Top 10 moshpit-uri, simulat">
                <h3 className="flex items-center gap-2 text-[clamp(13px,1.6vh,16px)] font-semibold text-white/75">
                  Top 10 moshpit-uri <SimChip />
                </h3>
                <ol className="mt-1 grid grid-cols-1 gap-x-5 sm:grid-cols-2 lg:grid-cols-5">
                  {sim.topMoshes.slice(0, 10).map((m, i) => (
                    <li
                      key={`${m.artist}-${m.title}`}
                      className="flex min-w-0 items-baseline justify-between gap-2 border-t border-white/[0.09] py-[3px] text-[clamp(11px,1.4vh,14px)] text-white/70"
                    >
                      <span className="min-w-0 truncate" title={`${m.title} de ${m.artist} (simulat)`}>
                        <span className="mr-1.5 inline-block w-[2ch] text-right text-white/45 tabular-nums">{i + 1}</span>
                        <b className="font-semibold text-white/85">{m.title}</b> <span className="text-white/50">· {m.artist}</span>
                      </span>
                      <span className="font-black text-white/80 tabular-nums">{m.score}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        </>
      )}
      {view === "panou" && (
        <footer className="mt-[clamp(10px,1.6vh,20px)] text-[11px] leading-snug text-white/45">
          Surse pentru proiecție: participanții sunt de la organizatori, prin zilesinopti.ro (12.07.2026); vizualizările pe story, de la Socialinsider
          2025; CPM-ul, de la Lebesgue 2026 pentru România și Influee 2025 pentru media globală Meta ({fx}). Reach-ul și valoarea media sunt estimări, nu
          cifre exacte.
        </footer>
      )}
    </main>
  );
}
