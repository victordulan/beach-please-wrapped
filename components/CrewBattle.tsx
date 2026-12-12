"use client";

// Bătălia de crew pe ecranul mare: primele două crew-uri față în față, cu bara de energie împărțită.
// Se abonează singur la scoruri (lib/realtime), deci /stage îl montează cu o linie: <CrewBattle />.
// `simulate` = date de test clar marcate („SIMULARE”), pentru repetiție fără telefoane.
import { useEffect, useRef, useState } from "react";
import Qr from "@/components/Qr";
import { type BattleSample, type CrewStanding, crewStandings, headToHead } from "@/lib/crewBattle";
import { onScores } from "@/lib/realtime";

const DISPLAY = { fontFamily: "var(--font-display)", fontStretch: "62%", fontVariationSettings: '"wdth" 62' } as const;
const LIME = "#73F94C";
const PINK = "#EE43DF";
const TICK_MS = 250;

const SIM_CREWS = [
  { code: "SIMAAA", name: "Masa 4", n: 3, base: 62 },
  { code: "SIMBBB", name: "Juriul", n: 3, base: 55 },
  { code: "SIMCCC", name: "Gașca din spate", n: 2, base: 40 },
];

function simSamples(now: number): BattleSample[] {
  return SIM_CREWS.flatMap((c, ci) =>
    Array.from({ length: c.n }, (_, k) => ({
      deviceId: `${c.code}-${k}`,
      receivedAt: now,
      crew: { code: c.code, name: c.name },
      score: Math.max(0, Math.min(100, Math.round(c.base + 30 * Math.sin(now / (1400 + 300 * k) + ci * 2 + k)))),
    })),
  );
}

export default function CrewBattle({ simulate = false }: { simulate?: boolean }) {
  const recent = useRef(new Map<string, BattleSample>());
  const [standings, setStandings] = useState<CrewStanding[]>([]);
  const [record, setRecord] = useState<{ name: string; energy: number } | null>(null);
  const recordRef = useRef(record);

  useEffect(() => {
    const off = simulate
      ? () => {}
      : onScores((p) => {
          if (!p.crew) {
            recent.current.delete(p.deviceId); // a ieșit din crew / intră solo
            return;
          }
          recent.current.set(p.deviceId, { deviceId: p.deviceId, score: p.score, receivedAt: Date.now(), crew: p.crew });
        });
    const tick = window.setInterval(() => {
      const now = Date.now();
      for (const [id, s] of recent.current) if (now - s.receivedAt > 10_000) recent.current.delete(id);
      const st = crewStandings(simulate ? simSamples(now) : recent.current.values(), now);
      setStandings(st);
      const top = st[0];
      if (top && top.energy > (recordRef.current?.energy ?? 0)) {
        recordRef.current = { name: top.name, energy: top.energy };
        setRecord(recordRef.current);
      }
    }, TICK_MS);
    return () => {
      off();
      window.clearInterval(tick);
    };
  }, [simulate]);

  const h = headToHead(standings);
  const rest = standings.slice(2, 5);

  return (
    <div className="flex h-full w-full flex-col gap-[3vh] p-[4vh] text-white" style={{ fontFamily: "var(--font-text), system-ui, sans-serif" }}>
      <header className="flex items-baseline justify-between gap-[2vw]">
        <p className="text-[min(4vh,2.6vw)] font-extrabold tracking-[0.1em] uppercase" style={{ color: LIME }}>
          Bătălia de crew{simulate && <span className="ml-[1vw] text-white/60">· simulare</span>}
        </p>
        <p className="text-right text-[min(2.8vh,1.8vw)] text-white/65">Energia = cei mai buni 3 din crew. Aduceți-vă gașca.</p>
      </header>

      {!h ? (
        <div className="flex flex-1 items-center justify-center gap-[4vw]">
          <div className="shrink-0 rounded-[3vh] bg-white p-[2vh]">
            <Qr path="/crew" size={600} className="block h-[min(50vh,34vw)] w-[min(50vh,34vw)]" />
          </div>
          <div className="max-w-[44vw]">
            <p className="leading-[0.9] font-black uppercase" style={{ ...DISPLAY, fontSize: "min(10vh, 6.5vw)" }}>
              Niciun crew
              <br />
              <span style={{ color: LIME }}>în pit încă.</span>
            </p>
            <p className="mt-[3vh] text-[min(3.4vh,2.3vw)] leading-snug text-white/65">
              Fă-ți crew-ul, trimite link-ul gașcii, apoi intrați în Mosh pentru el.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-[3vw]">
            <Side crew={h.a} color={LIME} align="left" lead />
            <p className="font-black text-white/35 uppercase" style={{ ...DISPLAY, fontSize: "min(9vh, 6vw)" }}>
              vs
            </p>
            {h.b ? (
              <Side crew={h.b} color={PINK} align="right" />
            ) : (
              <p className="text-right text-[min(4vh,2.6vw)] font-bold text-white/48">Așteaptă un adversar…</p>
            )}
          </div>

          <div
            className="relative h-[5vh] w-full overflow-hidden rounded-full"
            style={{ background: h.b ? PINK : "rgb(255 255 255 / 0.09)" }}
            role="img"
            aria-label={`${h.a.name} ${h.a.energy}${h.b ? `, ${h.b.name} ${h.b.energy}` : ""}`}
          >
            <div className="bar-fill absolute inset-y-0 left-0" style={{ width: `${Math.round(h.shareA * 100)}%`, background: LIME }} />
          </div>

          <footer className="flex items-end justify-between gap-[3vw] text-[min(3vh,2vw)]">
            <ol className="flex gap-[3vw] text-white/65">
              {rest.map((c, i) => (
                <li key={c.code} className="tabular-nums">
                  <span className="text-white/48">{i + 3}.</span> <span className="font-bold text-white">{c.name}</span> {c.energy}
                </li>
              ))}
            </ol>
            {record && (
              <p className="shrink-0 text-white/65">
                Recordul bătăliei: <span className="font-bold text-white">{record.name}</span>{" "}
                <span className="font-black tabular-nums" style={{ color: LIME }}>
                  {record.energy}
                </span>
              </p>
            )}
          </footer>
        </>
      )}
    </div>
  );
}

function Side({ crew, color, align, lead = false }: { crew: CrewStanding; color: string; align: "left" | "right"; lead?: boolean }) {
  return (
    <div key={crew.code} className={`rise min-w-0 ${align === "right" ? "text-right" : ""}`}>
      <p className="text-[min(3vh,2vw)] font-extrabold tracking-[0.1em] text-white/48 uppercase">
        {lead ? "Conduce" : "Urmărește"}
      </p>
      <p className="truncate leading-[0.95] font-black uppercase" style={{ ...DISPLAY, fontSize: "min(9vh, 5.5vw)" }}>
        {crew.name}
      </p>
      <p className="leading-[0.85] font-black tabular-nums" style={{ ...DISPLAY, fontSize: "min(38vh, 20vw)", color }}>
        {crew.energy}
      </p>
      <p className="text-[min(3vh,2vw)] text-white/65 tabular-nums">
        {crew.live} {crew.live === 1 ? "om" : "oameni"} în pit · vârf {crew.top}
      </p>
    </div>
  );
}
