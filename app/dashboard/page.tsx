"use client";

// Dashboard-ul organizatorului (plan, Task 9 Step 3).
// Agregatele sunt simulate (data/dashboard-sim.json). Contoarele = simulat + numărul real din event_counts,
// reîmprospătat la 5 s, cu o mică animație când cresc.

import { useEffect, useRef, useState, type ReactNode } from "react";
import sim from "@/data/dashboard-sim.json";
import { FESTIVAL } from "@/lib/festival";
import { eventCounts, type EventType } from "@/lib/events";

const REFRESH_MS = 5000;
const HOURS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7];

const fmt = (n: number) => Math.round(n).toLocaleString("ro-RO");
const fmtEur = (n: number) => `${Math.round(n).toLocaleString("ro-RO")} €`;

type Live = Partial<Record<EventType, number>>;

function useLiveCounts(): { live: Live; ok: boolean } {
  const [live, setLive] = useState<Live>({});
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const c = await eventCounts();
      if (stop) return;
      const next: Live = {};
      for (const [k, v] of Object.entries(c)) if (v) next[k as EventType] = v.n;
      setOk(Object.keys(c).length > 0);
      setLive(next);
    };
    void tick();
    const id = setInterval(tick, REFRESH_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);
  return { live, ok };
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
      className={`inline-block tabular-nums transition-all duration-300 ${bump ? "scale-110 text-pink-300" : ""} ${className ?? ""}`}
    >
      {fmt(value)}
    </span>
  );
}

function Kpi({ label, children, hint, live }: { label: string; children: ReactNode; hint?: string; live?: number }) {
  return (
    <div className="rounded-2xl bg-white/5 p-5" title={hint}>
      <p className="text-sm uppercase tracking-widest text-white/50">{label}</p>
      <p className="mt-2 text-4xl font-black">{children}</p>
      {live !== undefined && <p className="mt-1 text-xs text-pink-300">+{fmt(live)} live din sală</p>}
      {hint && <p className="mt-2 text-xs text-white/40">{hint}</p>}
    </div>
  );
}

export default function DashboardPage() {
  const { live, ok } = useLiveCounts();
  const wrapped = sim.wrappedGenerated + (live.wrapped_generated ?? 0);
  const shared = sim.storiesShared + (live.story_shared ?? 0);
  const presale = sim.presaleClicks + (live.presale_click ?? 0);
  const moshLive = (live.mosh_peak ?? 0) + (live.mosh_join ?? 0);
  const reach = shared * sim.avgStoryViews;
  const media = (reach / 1000) * sim.cpmEur;

  const cell = (stageId: string, hour: number) => sim.moshHeatmap.find((c) => c.stageId === stageId && c.hour === hour)?.intensity ?? 0;

  return (
    <main className="min-h-dvh bg-black px-6 py-8 text-white md:px-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-pink-400">Panou organizator</p>
          <h1 className="text-4xl font-black">{FESTIVAL.name} · Wrapped</h1>
        </div>
        <p className="rounded-full border border-white/20 px-4 py-2 text-sm text-white/70">
          Date simulate pentru demo · contoarele live sunt reale
          <span className={`ml-2 inline-block h-2 w-2 rounded-full ${ok ? "bg-green-400" : "bg-white/30"}`} />
        </p>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Wrapped-uri generate" live={live.wrapped_generated} hint={`din ${fmt(sim.attendees)} de oameni în ziua de vârf (org.)`}>
          <Counter value={wrapped} />
        </Kpi>
        <Kpi label="Story-uri distribuite" live={live.story_shared}>
          <Counter value={shared} />
        </Kpi>
        <Kpi label="Reach estimat" hint={`story-uri × ${sim.avgStoryViews} vizualizări (estimat). ${sim.sources.avgStoryViews}`}>
          <Counter value={reach} />
        </Kpi>
        <Kpi label="Valoare media (estimat)" hint={`reach / 1000 × ${sim.cpmEur} € CPM. ${sim.sources.cpmEur}`}>
          {fmtEur(media)}
        </Kpi>
      </section>

      <section className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Kpi label="Click-uri presale 2027" live={live.presale_click}>
          <Counter value={presale} />
        </Kpi>
        <Kpi label="Mosh Mode: intrări și vârfuri" hint="live, din telefoanele din sală">
          <Counter value={moshLive} />
        </Kpi>
      </section>

      <section className="mt-10 grid grid-cols-1 gap-8 xl:grid-cols-[2fr_1fr]">
        <div>
          <h2 className="mb-3 text-2xl font-black uppercase">Harta mosh-ului</h2>
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th />
                  {HOURS.map((h) => (
                    <th key={h} className="w-9 font-normal text-white/50">
                      {String(h).padStart(2, "0")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FESTIVAL.stages.map((st) => (
                  <tr key={st.id}>
                    <td className="whitespace-nowrap pr-3 text-sm text-white/70">{st.name}</td>
                    {HOURS.map((h) => {
                      const v = cell(st.id, h);
                      return (
                        <td
                          key={h}
                          title={`${st.name}, ${String(h).padStart(2, "0")}:00 · intensitate ${v}`}
                          className="h-9 w-9 rounded"
                          style={{ background: `rgba(236, 72, 153, ${0.06 + (v / 100) * 0.94})` }}
                        />
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-white/40">Intensitate medie pe toate cele 5 zile, din scorurile Mosh Mode (simulat).</p>
          <div className="mt-6 rounded-2xl bg-white/5 p-5">
            <p className="text-sm uppercase tracking-widest text-white/50">Cel mai fotografiat set</p>
            <p className="mt-2 text-3xl font-black">{sim.mostPhotographedSet}</p>
          </div>
        </div>

        <div>
          <h2 className="mb-3 text-2xl font-black uppercase">Top 10 moshpit-uri</h2>
          <ol className="flex flex-col gap-2">
            {sim.topMoshes.map((m, i) => (
              <li key={`${m.artist}-${m.title}`} className="flex items-baseline justify-between gap-3 rounded-xl bg-white/5 px-4 py-2">
                <span className="truncate">
                  <span className="mr-2 text-white/40">{i + 1}</span>
                  <b>{m.title}</b> <span className="text-white/60">· {m.artist}</span>
                </span>
                <span className="font-black tabular-nums text-pink-400">{m.score}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer className="mt-10 text-xs text-white/40">
        Surse: {sim.sources.attendees} · {sim.sources.avgStoryViews} · {sim.sources.cpmEur}. Reach și valoare media sunt estimate.
      </footer>
    </main>
  );
}
