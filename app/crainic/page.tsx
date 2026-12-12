"use client";

// F12: crainicul AI pe o sală simulată (date clar marcate), ca să-l vedem pe proiector fără telefoane.
// /crainic = scena (un lider), /crainic?battle = două crew-uri. ?mc=off|auto|regie ca pe /stage.
// Pe /stage și /battle îl montează L2 (cereri în CLAUDE.md); aici e doar repetiția.
import { useEffect, useRef, useState } from "react";
import StageMC, { type StageMCProps } from "@/components/StageMC";

const SIM_NAMES = ["Masa 4", "Juriul", "Gașca din spate"]; // fictive, ca în simularea din CrewBattle
const SIM_SONGS = ["Piesa de test", "Refren de probă", "Remix demo"];
const TICK_MS = 500;
const HYPE_AVG = 80;
const HYPE_EVERY_MS = 20_000;

function simulate(now: number, venue: "stage" | "battle", prev: { record: number; hypeAt: number; hot: boolean }) {
  const t = now / 1000;
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const online = Math.max(0, Math.round(13 + 12 * Math.sin(t / 23))); // coboară uneori sub 4: invitațiile
  const avg = clamp(56 + 30 * Math.sin(t / 9) + 6 * Math.sin(t / 2.3));
  const people = SIM_NAMES.map((name, k) => ({ id: `sim-${k}`, name, score: clamp(60 + 28 * Math.sin(t / (7 + 2 * k) + k * 2)) })).sort(
    (a, b) => b.score - a.score,
  );
  const hot = avg >= HYPE_AVG;
  const hypeAt = hot && !prev.hot && now - prev.hypeAt >= HYPE_EVERY_MS ? now : prev.hypeAt;
  const songIdx = Math.floor(t / 60) % SIM_SONGS.length;
  const props: StageMCProps = {
    venue,
    online,
    avg,
    max: clamp(avg + 14),
    record: Math.max(prev.record, avg),
    hypeAt,
    leader: people[0],
    runnerUp: venue === "battle" ? people[1] : null,
    song: venue === "stage" ? { key: Math.floor(t / 60), title: SIM_SONGS[songIdx] } : null,
    crews: venue === "battle" ? people.length : 0,
  };
  return { props, next: { record: props.record, hypeAt, hot } };
}

export default function CrainicPage() {
  const [room, setRoom] = useState<StageMCProps | null>(null);
  const state = useRef({ record: 0, hypeAt: 0, hot: false });

  useEffect(() => {
    const venue = new URLSearchParams(window.location.search).has("battle") ? "battle" : "stage";
    const step = () => {
      const r = simulate(Date.now(), venue, state.current);
      state.current = r.next;
      setRoom(r.props);
    };
    step();
    const id = window.setInterval(step, TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <main
      className="flex h-dvh w-full flex-col overflow-hidden px-[5vw] pt-[5vh] pb-[6vh] text-white"
      style={{ background: "#000a26", fontFamily: "var(--font-text), system-ui, sans-serif" }}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-[2vh_3vw] text-[min(3.6vh,4.5vw)] leading-tight">
        <h1 className="font-bold">
          Crainicul AI
          <span className="ml-[1.2vw] rounded-full px-[0.9vw] py-[0.3vh] align-middle text-[0.7em] font-semibold whitespace-nowrap text-[#FD7FD2] shadow-[inset_0_0_0_2px_#FD7FD2]">
            exemplu · date simulate
          </span>
        </h1>
        <p className="text-white/65">M: panoul crainicului. Esc: ascunde replica.</p>
      </header>

      {room && (
        <>
          <dl className="grid flex-1 grid-cols-2 content-center gap-[4vh_4vw] sm:grid-cols-4">
            <Stat label="Telefoane în pit" value={room.online} />
            <Stat label="Energia sălii" value={room.avg} />
            <Stat label="Recordul serii" value={room.record} />
            <Stat label={room.venue === "battle" ? "Crew în frunte" : "Lider"} value={room.leader ? `${room.leader.name}, ${room.leader.score}` : "—"} small />
          </dl>
          <StageMC {...room} className="mt-[2vh]" />
        </>
      )}
    </main>
  );
}

function Stat({ label, value, small = false }: { label: string; value: string | number; small?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[min(3vh,4vw)] text-white/65">{label}</dt>
      <dd className={`truncate font-black tabular-nums ${small ? "text-[min(5vh,6vw)]" : "text-[min(12vh,12vw)] leading-none text-[#73F94C]"}`}>{value}</dd>
    </div>
  );
}
