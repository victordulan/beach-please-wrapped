"use client";

// Dashboard-ul organizatorului (plan, Task 9 Step 3).
// Agregatele sunt simulate (data/dashboard-sim.json). Contoarele = simulat + numărul real din event_counts,
// reîmprospătat la 5 s, cu o mică animație când cresc.

import { useEffect, useRef, useState, type ReactNode } from "react";
import sim from "@/data/dashboard-sim.json";
import { FESTIVAL } from "@/lib/festival";
import { AftrLogo } from "@/components/brand/Logo";
import { compact, kFactor, reachValue } from "@/lib/dashboard";
import { eventCountsStatus, type EventType } from "@/lib/events";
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
      const { ok: connected, counts: c } = await eventCountsStatus();
      if (stop) return;
      if (!connected) {
        // #22 review: un query picat (Wi-Fi-ul din sală) nu aduce contoarele la 0; păstrăm ultima valoare live
        setOk(false);
        setLoaded(true);
        return;
      }
      const next: Live = {};
      const uniq: Live = {};
      for (const [k, v] of Object.entries(c)) {
        if (!v) continue;
        next[k as EventType] = v.n;
        uniq[k as EventType] = v.unique_refs;
      }
      // #23: „fără conexiune” doar la eroarea query-ului sau fără Supabase; un tabel gol (după reset) e conectat
      setOk(connected);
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

/** O cifră pe un rând: eticheta și explicația în stânga, cifra în dreapta. Rândurile se despart prin hairline (#26). */
function KpiLine({ label, children, hint, live }: { label: string; children: ReactNode; hint?: string; live?: number }) {
  return (
    <div className="flex items-center justify-between gap-6 py-2 [&+&]:border-t [&+&]:border-white/[0.09]" title={hint}>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-white/80">{label}</p>
        {(hint || live) && (
          <p className="truncate text-[12px] text-white/45">
            {live ? <span className="text-[#FD7FD2]">{fmt(live)} din sală acum. </span> : null}
            {hint}
          </p>
        )}
      </div>
      <p className="shrink-0 text-[34px] leading-none font-black tabular-nums" style={DISPLAY}>
        {children}
      </p>
    </div>
  );
}

/** O cifră live din sală, într-un singur bloc cu celelalte (despărțite prin linie, nu carduri separate). */
function LiveStat({ label, value, explain }: { label: string; value: ReactNode; explain?: string }) {
  return (
    <div className="min-w-0 px-4 first:pl-0 [&+&]:border-l [&+&]:border-white/[0.09]" title={explain}>
      <p className="text-[15px] font-semibold text-white/65">{label}</p>
      <p className="mt-1 text-5xl leading-none font-black text-white" style={DISPLAY}>
        {value}
      </p>
      {explain && <p className="mt-1 truncate text-xs text-white/45">{explain}</p>}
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
        background: "radial-gradient(circle at 90% 0%, rgba(238,67,223,0.35) 0%, rgba(238,67,223,0) 40%), #001030",
        fontFamily: "var(--font-text)",
      }}
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <AftrLogo height={36} />
          <div>
            <p className="text-[15px] font-semibold text-white/65">Panoul organizatorului</p>
            <h1 className="text-3xl leading-none font-black uppercase" style={{ ...DISPLAY, textShadow: "3px 3px 0 #EE43DF" }}>
              {FESTIVAL.name}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {view === "panou" && <p className="text-[14px] text-white/55">Cifrele sunt simulate pentru demo, în afară de rândul live.</p>}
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
          {/* rândul live: un singur bloc, cifrele despărțite prin linii */}
          <section className="rounded-[22px] bg-[#0B1B45] px-5 py-4 shadow-[inset_0_0_0_1px_rgb(115_249_76/.25)]">
            <p className="mb-3 flex items-center gap-3 text-[17px] font-semibold">
              <span className="relative flex h-3 w-3">
                {ok && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#73F94C] opacity-75" />}
                <span className={`relative inline-flex h-3 w-3 rounded-full ${ok ? "bg-[#73F94C]" : "bg-white/30"}`} />
              </span>
              Live din sală
              {!loaded ? (
                <span className="text-sm font-normal text-white/50">Se încarcă…</span>
              ) : (
                !ok && <span className="text-sm font-normal text-white/50">Fără conexiune la baza de date.</span>
              )}
            </p>
            <div className="grid grid-cols-4">
              <LiveStat label="Wrapped-uri" value={loaded ? <Counter value={live.wrapped_generated ?? 0} /> : skel} />
              <LiveStat label="Story-uri distribuite" value={loaded ? <Counter value={live.story_shared ?? 0} /> : skel} />
              <LiveStat label="Oameni în pit" value={loaded ? <Counter value={pitPeople} /> : skel} explain="Telefoane unice care au intrat în Mosh Mode." />
              <LiveStat
                label="K-factor"
                value={!loaded ? skel : k === null ? "—" : k.toFixed(2).replace(".", ",")}
                explain="Câți prieteni aduce fiecare share."
              />
            </div>
          </section>

          {/* ierarhie: o cifră mare (Wrapped-uri generate), restul pe linii simple */}
          <section className="mt-3 grid grid-cols-[1fr_1.5fr] gap-8">
            <div className="flex flex-col justify-center">
              <p className="text-[15px] font-semibold text-white/65">Wrapped-uri generate</p>
              <p className="mt-1 text-[88px] leading-[0.86] font-black text-[#EE43DF] tabular-nums" style={DISPLAY}>
                <Counter value={wrapped} />
              </p>
              <p className="mt-2 text-[14px] text-white/55">
                Din {fmt(sim.attendees)} de oameni în ziua de vârf, după organizatori.
                {live.wrapped_generated ? <span className="text-[#FD7FD2]"> {fmt(live.wrapped_generated)} sunt din sală, acum.</span> : null}
              </p>
            </div>
            <div>
              <KpiLine label="Story-uri distribuite" live={live.story_shared}>
                <Counter value={shared} />
              </KpiLine>
              <KpiLine label="Reach estimat" hint={`Afișări = story-uri × ${sim.avgStoryViews} vizualizări.`}>
                <span title={sim.sources.avgStoryViews}>~{compact(reach.impressions)}</span>
              </KpiLine>
              <KpiLine label="Valoare media, ca interval" hint="Calculată cu CPM-ul din România și media globală Meta.">
                <span title={sim.sources.cpmRange}>
                  ~{compact(eur(reach.usdLow))}–{compact(eur(reach.usdHigh))} €
                </span>
              </KpiLine>
              <KpiLine label="Click-uri pe presale 2027" live={live.presale_click}>
                <span className="text-[#73F94C]">
                  <Counter value={presale} />
                </span>
              </KpiLine>
            </div>
          </section>

          <section className="mt-3 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.15fr]">
            <div>
              <h2 className="mb-1 text-[17px] font-semibold">Harta mosh-ului</h2>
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
                      <td className="pr-3 text-sm whitespace-nowrap text-white/70">{st.name}</td>
                      {HOURS.map((h) => {
                        const v = cell(st.id, h);
                        return (
                          <td
                            key={h}
                            title={`${st.name}, ora ${String(h).padStart(2, "0")}:00, intensitate ${v}`}
                            className="h-6 w-8 rounded"
                            style={{ background: `rgba(238, 67, 223, ${0.06 + (v / 100) * 0.94})` }}
                          />
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-xs text-white/45">
                Intensitatea medie pe toate cele 5 zile, din scorurile Mosh Mode (simulat). Cel mai fotografiat set a fost{" "}
                <b className="text-white">{sim.mostPhotographedSet}</b>.
              </p>
            </div>

            <div>
              <h2 className="mb-1 text-[17px] font-semibold">Cele mai tari 10 moshpit-uri</h2>
              <ol className="grid grid-flow-col grid-rows-5 gap-x-6">
                {sim.topMoshes.map((m, i) => (
                  <li key={`${m.artist}-${m.title}`} className="flex items-baseline justify-between gap-3 border-t border-white/[0.09] py-[3px] text-sm">
                    <span className="truncate">
                      <span className="mr-2 text-white/40 tabular-nums">{i + 1}</span>
                      <b>{m.title}</b> <span className="text-white/55">de {m.artist}</span>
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
        <footer className="mt-3 text-[11px] leading-snug text-white/40">
          Surse: participanții sunt de la organizatori, prin zilesinopti.ro (12.07.2026); vizualizările pe story, de la Socialinsider 2025; CPM-ul, de la
          Lebesgue 2026 pentru România și Influee 2025 pentru media globală Meta (1 $ ≈ 0,86 €). Reach-ul și valoarea media sunt estimări, nu cifre exacte.
        </footer>
      )}
    </main>
  );
}
