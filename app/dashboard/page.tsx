"use client";

// Dashboard-ul organizatorului (plan, Task 9 Step 3).
// Agregatele sunt simulate (data/dashboard-sim.json). Contoarele = simulat + numărul real din event_counts,
// reîmprospătat la 5 s, cu o mică animație când cresc.

import { useEffect, useRef, useState, type ReactNode } from "react";
import sim from "@/data/dashboard-sim.json";
import { FESTIVAL } from "@/lib/festival";
import { AftrLogo } from "@/components/brand/Logo";
import { compact, kFactor, reachValue } from "@/lib/dashboard";
import { eventCounts, type EventType } from "@/lib/events";
import { supabase } from "@/lib/supabase";
import ArtistsPanel from "@/components/dashboard/ArtistsPanel";

const REFRESH_MS = 5000;
const HOURS = [
  12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7,
];

const fmt = (n: number) => Math.round(n).toLocaleString("ro-RO");

type Live = Partial<Record<EventType, number>>;

function useLiveCounts(): {
  live: Live;
  unique: Live;
  ok: boolean;
  loaded: boolean;
} {
  const [live, setLive] = useState<Live>({});
  const [unique, setUnique] = useState<Live>({});
  const [ok, setOk] = useState(false);
  const [loaded, setLoaded] = useState(false); // până la primul răspuns: „Se încarcă…”, nu „fără conexiune” + zerouri
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const c = await eventCounts();
      if (stop) return;
      const next: Live = {};
      const uniq: Live = {};
      for (const [k, v] of Object.entries(c)) {
        if (!v) continue;
        next[k as EventType] = v.n;
        uniq[k as EventType] = v.unique_refs;
      }
      // #23: un tabel gol (după reset, înainte de demo) nu e „fără conexiune”. Până dă L1 `{ ok }` din eventCounts(),
      // „fără conexiune” = lipsesc cheile Supabase.
      setOk(supabase !== null);
      setLive(next);
      setUnique(uniq);
      setLoaded(true);
    };
    void tick();
    const id = setInterval(tick, REFRESH_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);
  return { live, unique, ok, loaded };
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
      className={`inline-block tabular-nums transition-all duration-300 ${bump ? "scale-110 text-[#73F94C]" : ""} ${className ?? ""}`}
    >
      {fmt(value)}
    </span>
  );
}

const DISPLAY = {
  fontFamily: "var(--font-display)",
  fontStretch: "62%",
} as const;

function Kpi({
  label,
  children,
  hint,
  live,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  live?: number;
}) {
  return (
    <div className="rounded-2xl bg-[#0B1B45] px-4 py-3" title={hint}>
      <p className="truncate text-xs font-bold tracking-widest text-[#A9A6C0] uppercase">
        {label}
      </p>
      <p className="mt-1 text-4xl font-black" style={DISPLAY}>
        {children}
      </p>
      {live !== undefined && (
        <p className="mt-1 text-xs text-[#FD7FD2]">
          +{fmt(live)} live din sală
        </p>
      )}
      {hint && <p className="mt-1 truncate text-xs text-white/45">{hint}</p>}
    </div>
  );
}

/** Cifrele live din sală: mari, lizibile de la 5 metri. */
function LiveStat({
  label,
  value,
  explain,
}: {
  label: string;
  value: ReactNode;
  explain?: string;
}) {
  return (
    <div
      className="rounded-2xl border-2 border-[#73F94C]/40 bg-[#001030]/60 px-4 py-3"
      title={explain}
    >
      <p className="text-base font-bold tracking-widest text-[#A9A6C0] uppercase">
        {label}
      </p>
      <p
        className="mt-1 text-5xl leading-none font-black text-white"
        style={DISPLAY}
      >
        {value}
      </p>
      {explain && (
        <p className="mt-1 truncate text-xs text-white/55">{explain}</p>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { live, unique, ok, loaded } = useLiveCounts();
  const [view, setView] = useState<"panou" | "artisti">("panou");
  const skel = (
    <span
      className="inline-block h-[0.8em] w-24 animate-pulse rounded-lg bg-white/15 align-middle"
      aria-label="Se încarcă"
    />
  );
  const wrapped = sim.wrappedGenerated + (live.wrapped_generated ?? 0);
  const shared = sim.storiesShared + (live.story_shared ?? 0);
  const presale = sim.presaleClicks + (live.presale_click ?? 0);
  // oameni, nu evenimente: telefoane unice care au intrat în pit
  const pitPeople = unique.mosh_join ?? 0;
  const k = kFactor(live.invite_click ?? 0, live.story_shared ?? 0);
  const reach = reachValue(
    shared,
    sim.avgStoryViews,
    sim.cpmUsdLow,
    sim.cpmUsdHigh,
  );
  const eur = (usd: number) => usd * sim.usdToEur;

  const cell = (stageId: string, hour: number) =>
    sim.moshHeatmap.find((c) => c.stageId === stageId && c.hour === hour)
      ?.intensity ?? 0;

  return (
    <main
      className="min-h-dvh px-6 py-4 text-white md:px-8"
      style={{
        background:
          "radial-gradient(circle at 90% 0%, rgba(238,67,223,0.35) 0%, rgba(238,67,223,0) 40%), #001030",
        fontFamily: "var(--font-text)",
      }}
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <AftrLogo height={36} />
          <div>
            <p className="text-sm font-bold tracking-[0.3em] text-[#FD7FD2] uppercase">
              Panou organizator
            </p>
            <h1 className="text-3xl font-black uppercase" style={DISPLAY}>
              {FESTIVAL.name}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <nav className="flex rounded-full bg-white/[0.06] p-1 text-sm font-bold">
            {(
              [
                ["panou", "Panou"],
                ["artisti", "Pentru artiști"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded-full px-4 py-1.5 transition ${view === v ? "bg-[#EE43DF] text-white" : "text-white/70 hover:text-white"}`}
              >
                {label}
              </button>
            ))}
          </nav>
          {view === "panou" && (
            <p className="rounded-full border border-white/20 px-4 py-2 text-sm text-white/70">
              Agregate simulate pentru demo · rândul LIVE e real
            </p>
          )}
        </div>
      </header>

      {view === "artisti" ? (
        <ArtistsPanel />
      ) : (
        <>
          <section className="rounded-3xl bg-white/[0.04] p-3">
            <p className="mb-2 flex items-center gap-3 text-lg font-black tracking-widest uppercase">
              <span className="relative flex h-4 w-4">
                {ok && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#73F94C] opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-4 w-4 rounded-full ${ok ? "bg-[#73F94C]" : "bg-white/30"}`}
                />
              </span>
              Live · HackStage
              {!loaded ? (
                <span className="text-sm font-normal tracking-normal text-white/50 normal-case">
                  Se încarcă…
                </span>
              ) : (
                !ok && (
                  <span className="text-sm font-normal tracking-normal text-white/50 normal-case">
                    (fără conexiune la baza de date)
                  </span>
                )
              )}
            </p>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <LiveStat
                label="Wrapped-uri"
                value={
                  loaded ? (
                    <Counter value={live.wrapped_generated ?? 0} />
                  ) : (
                    skel
                  )
                }
              />
              <LiveStat
                label="Story-uri distribuite"
                value={
                  loaded ? <Counter value={live.story_shared ?? 0} /> : skel
                }
              />
              <LiveStat
                label="Oameni în pit"
                value={loaded ? <Counter value={pitPeople} /> : skel}
                explain="telefoane unice care au intrat în Mosh Mode"
              />
              <LiveStat
                label="K-factor"
                value={
                  !loaded
                    ? skel
                    : k === null
                      ? "—"
                      : k.toFixed(2).replace(".", ",")
                }
                explain="câți prieteni aduce fiecare share (click-uri pe invitații / story-uri)"
              />
            </div>
          </section>

          <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi
              label="Wrapped-uri generate"
              live={live.wrapped_generated}
              hint={`din ${fmt(sim.attendees)} de oameni în ziua de vârf (org.)`}
            >
              <Counter value={wrapped} />
            </Kpi>
            <Kpi label="Story-uri distribuite" live={live.story_shared}>
              <Counter value={shared} />
            </Kpi>
            <Kpi
              label="Reach estimat"
              hint={`afișări = story-uri × ${sim.avgStoryViews} vizualizări (proxy)`}
            >
              <span title={sim.sources.avgStoryViews}>
                ~{compact(reach.impressions)}
              </span>
            </Kpi>
            <Kpi
              label="Valoare media (interval)"
              hint={`CPM ${String(sim.cpmUsdLow).replace(".", ",")}–${String(sim.cpmUsdHigh).replace(".", ",")} $ · sursa: pitch-cifre §6`}
            >
              <span title={sim.sources.cpmRange}>
                ~{compact(eur(reach.usdLow))}–{compact(eur(reach.usdHigh))} €
              </span>
            </Kpi>
            <Kpi label="Click-uri presale 2027" live={live.presale_click}>
              <Counter value={presale} />
            </Kpi>
          </section>

          <section className="mt-3 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.15fr]">
            <div>
              <h2 className="mb-1 text-xl font-black uppercase">
                Harta mosh-ului
              </h2>
              <div className="overflow-x-auto">
                <table className="border-separate border-spacing-1 text-xs">
                  <thead>
                    <tr>
                      <th />
                      {HOURS.map((h) => (
                        <th key={h} className="w-8 font-normal text-white/50">
                          {String(h).padStart(2, "0")}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {FESTIVAL.stages.map((st) => (
                      <tr key={st.id}>
                        <td className="whitespace-nowrap pr-3 text-sm text-white/70">
                          {st.name}
                        </td>
                        {HOURS.map((h) => {
                          const v = cell(st.id, h);
                          return (
                            <td
                              key={h}
                              title={`${st.name}, ${String(h).padStart(2, "0")}:00 · intensitate ${v}`}
                              className="h-7 w-8 rounded"
                              style={{
                                background: `rgba(238, 67, 223, ${0.06 + (v / 100) * 0.94})`,
                              }}
                            />
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1 text-xs text-white/40">
                Intensitate medie pe toate cele 5 zile, din scorurile Mosh Mode
                (simulat).
              </p>
              <div className="mt-3 flex items-baseline gap-4 rounded-2xl bg-[#0B1B45] px-4 py-3">
                <p className="text-sm uppercase tracking-widest text-white/50">
                  Cel mai fotografiat set
                </p>
                <p className="text-2xl font-black">{sim.mostPhotographedSet}</p>
              </div>
            </div>

            <div>
              <h2 className="mb-1 text-xl font-black uppercase">
                Top 10 moshpit-uri
              </h2>
              <ol className="grid grid-flow-col grid-rows-5 gap-1">
                {sim.topMoshes.map((m, i) => (
                  <li
                    key={`${m.artist}-${m.title}`}
                    className="flex items-baseline justify-between gap-3 rounded-lg bg-[#0B1B45] px-3 py-[3px] text-sm"
                  >
                    <span className="truncate">
                      <span className="mr-2 text-white/40">{i + 1}</span>
                      <b>{m.title}</b>{" "}
                      <span className="text-white/60">· {m.artist}</span>
                    </span>
                    <span className="font-black text-[#73F94C] tabular-nums">
                      {m.score}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </>
      )}
      {view === "panou" && (
        <footer className="mt-3 text-[11px] text-white/40">
          Surse: {sim.sources.attendees} · {sim.sources.avgStoryViews} ·{" "}
          {sim.sources.cpmRange}. Reach și valoarea media sunt estimări
          (interval), nu cifre exacte.
        </footer>
      )}
    </main>
  );
}
