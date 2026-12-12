"use client";

// Bătălia de crew pe ecranul mare: primele două crew-uri față în față, cu bara de energie împărțită.
// Se abonează singur la scoruri (lib/realtime), deci /stage îl poate monta cu o linie: <CrewBattle />.
// `simulate` = date de test clar marcate („Simulare”), pentru repetiție fără telefoane.
//
// Proiector, citit din fundul sălii: două cifre uriașe și bara dintre ele. Fiecare crew își păstrează partea
// și culoarea cât rămâne în primii doi (altfel, la fiecare depășire, numele ar sări dintr-o parte în alta).
// Pe ecran apare doar numele crew-ului, niciodată codul (codul e cheia de citire a datelor crew-ului).
import { useEffect, useRef, useState } from "react";
import Qr from "@/components/Qr";
import { displayFont } from "@/components/wrapped/ui";
import { type BattleSample, type CrewStanding, crewStandings, headToHead } from "@/lib/crewBattle";
import { onScores } from "@/lib/realtime";

const DISPLAY = displayFont(62);
const LIME = "#73F94C";
const MAGENTA = "#EE43DF";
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

type Board = { standings: CrewStanding[]; left: CrewStanding | null; right: CrewStanding | null };

/** Primii doi, așezați stabil: cine era în stânga rămâne în stânga, cine era în dreapta rămâne în dreapta. */
function place(st: CrewStanding[], prev: { left: string | null; right: string | null }): Board {
  const h = headToHead(st);
  if (!h) return { standings: st, left: null, right: null };
  if (!h.b) return { standings: st, left: h.a, right: null };
  const swap = h.b.code === prev.left || h.a.code === prev.right;
  return { standings: st, left: swap ? h.b : h.a, right: swap ? h.a : h.b };
}

export default function CrewBattle({ simulate = false }: { simulate?: boolean }) {
  const recent = useRef(new Map<string, BattleSample>());
  const [board, setBoard] = useState<Board>({ standings: [], left: null, right: null });
  const sides = useRef<{ left: string | null; right: string | null }>({ left: null, right: null });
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
      const b = place(st, sides.current);
      sides.current = { left: b.left?.code ?? null, right: b.right?.code ?? null };
      setBoard(b);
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

  const { left, right, standings } = board;
  const rest = standings.slice(2, 5);
  const total = (left?.energy ?? 0) + (right?.energy ?? 0);
  const shareLeft = !right ? 1 : total ? (left?.energy ?? 0) / total : 0.5;

  return (
    <div
      className="flex h-full w-full flex-col px-[5vw] pt-[5vh] pb-[6vh] text-white"
      style={{ fontFamily: "var(--font-text), system-ui, sans-serif" }}
    >
      <header className="flex items-baseline justify-between gap-[3vw] text-[min(3.6vh,2.2vw)] leading-tight">
        <h1 className="font-bold">
          Bătălia de crew
          {simulate && (
            <span className="ml-[1.2vw] rounded-full px-[0.9vw] py-[0.3vh] align-middle text-[0.8em] font-semibold text-[#FD7FD2] shadow-[inset_0_0_0_2px_#FD7FD2]">
              Simulare
            </span>
          )}
        </h1>
        <p className="text-right text-white/65">Energia: media celor mai buni 3 din crew. Aduceți-vă gașca.</p>
      </header>

      {!left ? (
        <div className="flex flex-1 items-center justify-center gap-[5vw]">
          <div className="shrink-0 rounded-[3vh] bg-white p-[2vh]">
            <Qr path="/crew" size={600} className="block h-[min(52vh,34vw)] w-[min(52vh,34vw)]" />
          </div>
          <div className="max-w-[44vw]">
            <p className="leading-[0.9] font-black text-balance uppercase" style={{ ...DISPLAY, fontSize: "min(12vh, 7.5vw)" }}>
              Niciun crew în pit încă
            </p>
            <p className="mt-[3vh] text-[min(3.8vh,2.4vw)] leading-snug text-pretty text-white/65">
              Scanează, fă-ți crew-ul și trimite link-ul gașcii. Apoi intrați în Mosh Mode pentru el.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="grid flex-1 grid-cols-2 items-end gap-[6vw] pb-[4vh]">
            <Side crew={left} color={LIME} align="left" />
            {right ? (
              <Side crew={right} color={MAGENTA} align="right" />
            ) : (
              <p className="self-center text-right text-[min(5vh,3vw)] leading-tight font-semibold text-white/65">
                Așteaptă un adversar. Încă un crew în pit și începe bătălia.
              </p>
            )}
          </div>

          {/* bara: cât din energia totală ține fiecare crew; linia închisă e mijlocul */}
          <div
            className="relative h-[9vh] w-full overflow-hidden rounded-[2vh]"
            style={{ background: right ? MAGENTA : "rgb(255 255 255 / 0.09)" }}
            role="img"
            aria-label={`${left.name} ${left.energy}${right ? `, ${right.name} ${right.energy}` : ""}`}
          >
            <div className="bar-fill absolute inset-y-0 left-0" style={{ width: `${Math.round(shareLeft * 100)}%`, background: LIME }} />
            <div aria-hidden className="absolute inset-y-[-1vh] left-1/2 w-[0.4vw] -translate-x-1/2 bg-[#000a26]" />
          </div>

          <footer className="mt-[4vh] flex items-baseline justify-between gap-[3vw] text-[min(3.6vh,2.2vw)] leading-tight">
            <ol className="flex min-w-0 gap-[3vw] text-white/65">
              {rest.map((c, i) => (
                <li key={c.code} className="min-w-0 truncate tabular-nums">
                  {i + 3}. <span className="font-semibold text-white">{c.name}</span> {c.energy}
                </li>
              ))}
            </ol>
            {record && (
              <p className="shrink-0 text-white/65">
                Recordul serii: <span className="font-semibold text-white">{record.name}</span>,{" "}
                <span className="font-bold text-white tabular-nums">{record.energy}</span>
              </p>
            )}
          </footer>
        </>
      )}
    </div>
  );
}

function Side({ crew, color, align }: { crew: CrewStanding; color: string; align: "left" | "right" }) {
  return (
    <div className={`min-w-0 ${align === "right" ? "text-right" : ""}`}>
      <p className="truncate leading-[0.95] font-black uppercase" style={{ ...DISPLAY, fontSize: "min(10vh, 6vw)" }}>
        {crew.name}
      </p>
      <p className="-mb-[1vh] leading-[0.82] font-black tabular-nums" style={{ ...DISPLAY, fontSize: "min(50vh, 28vw)", color }}>
        {crew.energy}
      </p>
      <p className="mt-[2vh] text-[min(3.6vh,2.2vw)] text-white/65 tabular-nums">
        {crew.live} {crew.live === 1 ? "om" : "oameni"} în pit, vârf {crew.top}
      </p>
    </div>
  );
}
