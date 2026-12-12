"use client";

// Dashboard-ul organizatorului (plan, Task 9 Step 3).
// Două lumi, separate pe ecran (#28, #30):
// - cifrele festivalului întreg sunt simulate (data/dashboard-sim.json) și poartă eticheta „Simulat”;
// - rândul live arată doar evenimente reale: n − n_demo din event_counts (lib/dashboardCounts.ts), la 5 s.
// Tasta R (sau ?since=<ts>) ține minte contoarele de acum și arată „+N” de atunci; Esc ascunde diferența.
// ?sim: rândul live e simulat (marcat), pentru repetiție fără Supabase, ca /battle?sim.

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
      className={`inline-block tabular-nums transition-all duration-300 motion-reduce:transition-none ${bump ? "text-[#73F94C] motion-safe:scale-110" : ""} ${className ?? ""}`}
    >
      {fmt(value)}
    </span>
  );
}

/** O cifră simulată pe un rând: eticheta (cu „Simulat”) și explicația în stânga, cifra în dreapta. */
function KpiLine({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 [&+&]:border-t [&+&]:border-white/[0.09] md:gap-6">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold text-white/85">
          {label}
          <SimChip />
        </p>
        {hint && <p className="text-[12px] text-white/55 md:truncate">{hint}</p>}
      </div>
      <p className="shrink-0 text-[28px] leading-none font-black tabular-nums md:text-[34px]" style={DISPLAY}>
        {children}
      </p>
    </div>
  );
}

/** O cifră reală din rândul live. `delta` = „+N” de la reperul tastei R. */
function LiveStat({
  label,
  value,
  delta,
  explain,
}: {
  label: string;
  value: ReactNode;
  delta?: number;
  explain?: string;
}) {
  return (
    <div className="min-w-0 lg:px-4 lg:first:pl-0 lg:[&+&]:border-l lg:[&+&]:border-white/[0.09]" title={explain}>
      <p className="text-[15px] leading-snug font-semibold text-white/70">{label}</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="text-[40px] leading-none font-black text-white md:text-5xl" style={DISPLAY}>
          {value}
        </span>
        {delta !== undefined && (
          <span
            className={`text-[26px] leading-none font-black tabular-nums ${delta > 0 ? "text-[#73F94C]" : "text-white/35"}`}
            style={DISPLAY}
          >
            +{fmt(delta)}
          </span>
        )}
      </p>
      {explain && <p className="mt-1 text-xs text-white/55 lg:truncate">{explain}</p>}
    </div>
  );
}

const usd = (n: number) => `${n.toFixed(2).replace(".", ",")} $`;

export default function DashboardPage() {
  const { live, mark, clear } = useLive();
  const [view, setView] = useState<"panou" | "artisti">("panou");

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
    sim.moshHeatmap.find((c) => c.stageId === stageId && c.hour === hour)
      ?.intensity ?? 0;

  /** Cifra reală: schelet până la primul răspuns, „—” dacă n-a venit niciun răspuns bun (necunoscut, nu 0). */
  const real = (n: number) =>
    !live.loaded ? (
      <span className="inline-block h-[0.8em] w-20 rounded-lg bg-white/15 align-middle motion-safe:animate-pulse" aria-label="Se încarcă" />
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
        : "Totaluri reale, fără demo-uri.";

  return (
    <main
      className="min-h-dvh px-4 py-4 text-white md:px-8"
      style={{
        background: "radial-gradient(circle at 90% 0%, rgba(238,67,223,0.35) 0%, rgba(238,67,223,0) 40%), #001030",
        fontFamily: "var(--font-text)",
      }}
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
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
              {live.sim ? "Toate cifrele de aici sunt simulate, pentru repetiție." : "Cifrele marcate „Simulat” sunt pentru demo. Rândul live e real."}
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
                className={`rounded-full px-4 py-1.5 transition ${view === v ? "bg-white text-[#001030]" : "text-white/70 hover:text-white"}`}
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
          {/* rândul live: doar evenimente reale, un singur bloc, cifrele despărțite prin linii */}
          <section className="rounded-[22px] bg-[#0B1B45] px-4 py-4 shadow-[inset_0_0_0_1px_rgb(115_249_76/.25)] md:px-5">
            <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="relative flex h-3 w-3 shrink-0">
                {live.ok && (
                  <span className="absolute inline-flex h-full w-full rounded-full bg-[#73F94C] opacity-75 motion-safe:animate-ping" />
                )}
                <span className={`relative inline-flex h-3 w-3 rounded-full ${live.ok ? "bg-[#73F94C]" : "bg-white/30"}`} />
              </span>
              <h2 className="text-[17px] font-semibold">{live.sim ? "Live, simulat pentru repetiție" : "Live, la HackStage"}</h2>
              {live.sim && <SimChip />}
              <p className="text-sm text-white/65">
                {status}
                {base && live.hasData && (
                  <span className="font-semibold" style={{ color: LIME }}>
                    {" "}
                    Cu verde: ce a venit {sinceLabel(base.at, live.at)}.
                  </span>
                )}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-5 lg:gap-x-0">
              <LiveStat
                label={live.sim ? "Wrapped-uri" : "Wrapped-uri reale"}
                value={real(counts.wrapped_generated ?? 0)}
                delta={deltaOf(d, "wrapped_generated")}
                explain="Fără cele din demo."
              />
              <LiveStat
                label="Story-uri distribuite"
                value={real(counts.story_shared ?? 0)}
                delta={deltaOf(d, "story_shared")}
              />
              <LiveStat
                label="Au intrat în pit"
                value={real(unique.mosh_join ?? 0)}
                delta={deltaOf(du, "mosh_join")}
                explain="Telefoane unice, în Mosh Mode."
              />
              <LiveStat
                label="Click-uri pe presale"
                value={real(counts.presale_click ?? 0)}
                delta={deltaOf(d, "presale_click")}
              />
              <LiveStat
                label="K-factor"
                value={!live.hasData ? real(0) : k === null ? "—" : k.toFixed(2).replace(".", ",")}
                explain="Câți prieteni aduce fiecare share."
              />
            </div>
          </section>

          {/* festivalul întreg, simulat: o cifră mare (Wrapped-uri generate), restul pe linii simple */}
          <section className="mt-4 grid grid-cols-1 gap-4 md:mt-3 md:grid-cols-[1fr_1.5fr] md:gap-8">
            <div className="flex flex-col justify-center">
              <p className="text-[15px] font-semibold text-white/70">Wrapped-uri generate</p>
              <div className="mt-1 flex flex-wrap items-start gap-x-3 gap-y-2">
                <p className="text-[72px] leading-[0.86] font-black text-[#EE43DF] tabular-nums md:text-[88px]" style={DISPLAY}>
                  {fmt(sim.wrappedGenerated)}
                </p>
                <SimChip size="lg" className="mt-1" />
              </div>
              <p className="mt-2 text-[14px] text-white/60">
                Din {fmt(sim.attendees)} de oameni în ziua de vârf, după organizatori.
              </p>
            </div>
            <div>
              <KpiLine label="Story-uri distribuite">{fmt(sim.storiesShared)}</KpiLine>
              <KpiLine label="Reach estimat" hint={`Afișări = story-uri × ${sim.avgStoryViews} vizualizări.`}>
                <span title={sim.sources.avgStoryViews}>~{compact(reach.impressions)}</span>
              </KpiLine>
              <KpiLine label="Valoare media, ca interval" hint="Calculată cu CPM-ul din România și media globală Meta.">
                <span title={`CPM: ${usd(sim.cpmUsdLow)} în România, ${usd(sim.cpmUsdHigh)} media globală Meta; ${fx}.`}>
                  ~{compact(eur(reach.usdLow))}–{compact(eur(reach.usdHigh))} €
                </span>
              </KpiLine>
              <KpiLine label={`Click-uri pe presale ${FESTIVAL_BRAND.nextEdition}`}>
                <span className="text-[#73F94C]">{fmt(sim.presaleClicks)}</span>
              </KpiLine>
            </div>
          </section>

          <section className="mt-5 grid grid-cols-1 gap-6 md:mt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] lg:gap-8">
            <div className="min-w-0">
              <h2 className="mb-1 flex items-center gap-2 text-[17px] font-semibold">
                Harta mosh-ului <SimChip />
              </h2>
              {/* pe telefon tabelul e mai lat decât ecranul: se derulează doar el, cu scenele fixe în stânga */}
              <div className="overflow-x-auto overscroll-x-contain">
                <table className="w-full min-w-[560px] border-separate border-spacing-1 text-xs lg:min-w-0">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 bg-[#001030]" />
                      {HOURS.map((h) => (
                        <th key={h} className="w-8 font-normal text-white/55">
                          {String(h).padStart(2, "0")}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {FESTIVAL.stages.map((st) => (
                      <tr key={st.id}>
                        <td className="sticky left-0 z-10 bg-[#001030] pr-3 text-sm whitespace-nowrap text-white/75">{st.name}</td>
                        {HOURS.map((h) => {
                          const v = cell(st.id, h);
                          return (
                            <td
                              key={h}
                              title={`${st.name}, ora ${String(h).padStart(2, "0")}:00, intensitate ${v}`}
                              className="h-6 rounded"
                              style={{ background: `rgba(238, 67, 223, ${0.06 + (v / 100) * 0.94})` }}
                            />
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1 text-xs text-white/55">
                Intensitatea medie pe toate cele 5 zile, din scorurile Mosh Mode. Cel mai fotografiat set a fost{" "}
                <b className="text-white">{sim.mostPhotographedSet}</b>.
              </p>
            </div>

            <div className="min-w-0">
              <h2 className="mb-1 flex items-center gap-2 text-[17px] font-semibold">
                Cele mai tari 10 moshpit-uri <SimChip />
              </h2>
              <ol className="grid grid-cols-1 md:grid-flow-col md:grid-rows-5 md:gap-x-5">
                {sim.topMoshes.map((m, i) => (
                  <li key={`${m.artist}-${m.title}`} className="flex items-baseline justify-between gap-3 border-t border-white/[0.09] py-[3px] text-sm">
                    <span className="min-w-0 truncate">
                      <span className="mr-2 inline-block w-[2ch] text-right text-white/45 tabular-nums">{i + 1}</span>
                      <b>{m.title}</b> <span className="text-white/60">de {m.artist}</span>
                    </span>
                    <span className={`font-black tabular-nums ${i === 0 ? "text-[#73F94C]" : ""}`}>{m.score}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </>
      )}
      {view === "panou" && (
        <footer className="mt-3 text-[11px] leading-snug text-white/50">
          Surse: participanții sunt de la organizatori, prin zilesinopti.ro (12.07.2026); vizualizările pe story, de la Socialinsider 2025; CPM-ul, de la
          Lebesgue 2026 pentru România și Influee 2025 pentru media globală Meta ({fx}). Reach-ul și valoarea media sunt estimări, nu cifre exacte.
        </footer>
      )}
    </main>
  );
}
