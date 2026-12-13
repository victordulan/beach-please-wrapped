"use client";

// QA pentru kit-ul poveștii v2 (components/story/remotion/kit.tsx): fiecare primitivă pe o mini-scenă, la mai multe cadre.
//   /qa/kit                         toate demo-urile, pe rânduri, la cadrele implicite
//   /qa/kit?frames=0,20,40,140      alte cadre
//   /qa/kit?demo=intro&frame=60     un singur cadru, pe tot ecranul (9:16)
// Reduced motion: emulează prefers-reduced-motion (DevTools sau Playwright) și reîncarcă.
// Fără nume de artiști sau de festival scrise aici: vin din data/ (FESTIVAL_BRAND, SLOTS).
import { Thumbnail } from "@remotion/player";
import { useEffect, useState } from "react";
import { AbsoluteFill } from "remotion";
import { At } from "@/components/story/remotion/primitives";
import { ESTIMATE_NOTE } from "@/components/story/remotion/scenes/shared";
import { AiLabel, Bars, Beat, Capsule, Count, Exit, Eyebrow, Field, Flood, Handoff, Hero, Line, Odometer, Spot, Statement, SunDisc, Tag } from "@/components/story/remotion/kit";
import { alpha, BRAND as B, dName, MIX, TYPE } from "@/lib/brand";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { capRo, durLong, unitRo, weekdayRo } from "@/lib/ro";
import { SLOTS } from "@/lib/timetable";

const FPS = 30;
const W = 1080;
const H = 1920;
const FRAMES = 180;
const DEFAULT_FRAMES = [0, 12, 24, 36, 48, 60, 84, 110, 140];

const SUNSET = `linear-gradient(180deg, ${B.night} 0%, ${MIX.np} 25%, ${B.plum} 55%, ${MIX.pd} 80%, ${B.deep} 100%)`;
const SUNRISE = `linear-gradient(180deg, ${B.night} 0%, ${MIX.np} 30%, ${B.plum} 55%, ${MIX.pd} 75%, ${B.deep} 88%, ${B.pink} 100%)`;
const brand = `${FESTIVAL_BRAND.name} ${FESTIVAL_BRAND.edition}`;
// Cel mai lung și cel mai scurt nume din program (din data/), ca să vedem micșorarea D-NAME.
const NAMES = [...new Set(SLOTS.map((s) => s.artist))].sort((a, b) => b.length - a.length);
const LONGEST = NAMES[0] ?? "Nume foarte lung de artist";
const SHORTEST = NAMES[NAMES.length - 1] ?? "Nume";
const DAYS = [40, 92, 216, 178, 166]; // minute pe seri (exemplu, ca în demo)

function Intro() {
  return (
    <AbsoluteFill>
      <Field css={SUNSET} />
      <SunDisc direction="sink" at={30} duration={80} />
      <Statement at={0} handoff={22} size={44} weight={700} color={B.white} eyebrowColor={alpha(B.white, 0.72)} dotColor={B.lime} y={440}>
        {brand}
      </Statement>
      <At y={500}>
        <Exit at={24}>
          <Line at={3} pad="name" style={{ ...dName(150), width: 936 }}>
            {"Wrapped-ul tău."}
          </Line>
        </Exit>
      </At>
      <At x={56} y={330}>
        <Hero text="287" at={36}>
          <Count to={287} at={36} duration={28} />
        </Hero>
      </At>
      <At y={840}>
        <Line at={66} style={{ ...TYPE.lead, color: B.white }}>
          {`${unitRo(287, "poză", "poze")} și clipuri.`}
        </Line>
      </At>
      <At y={920} w={936}>
        <Line at={78} style={{ ...TYPE.body, color: alpha(B.white, 0.8) }}>
          178 dintre ele, la concerte.
        </Line>
      </At>
    </AbsoluteFill>
  );
}

function Concerte() {
  const ink = B.night;
  return (
    <AbsoluteFill>
      <Field css={B.magenta} />
      <Spot color={B.pink} opacity={0.45} x={300} y={560} r={600} at={30} />
      <Statement at={2} handoff={20} color={ink} eyebrowColor={alpha(ink, 0.85)} dotColor={ink}>
        Ai stat cu ochii pe scenă
      </Statement>
      <At x={56} y={330}>
        <Hero text="692" size={560} at={30} color={ink}>
          <Count to={692} at={30} duration={30} />
        </Hero>
      </At>
      <At y={800}>
        <Line at={62} style={{ ...TYPE.lead, color: ink }}>
          {`${unitRo(692, "minut", "minute")} la concerte.`}
        </Line>
      </At>
      <At y={880} w={936}>
        <Line at={72} style={{ ...TYPE.body, color: alpha(ink, 0.85) }}>
          {`Adică ${durLong(692)}.`}
        </Line>
      </At>
      <Bars values={DAYS} at={78} y={1350} color={alpha(ink, 0.22)} peak={2} peakColor={B.white} peakAt={108} />
      <At y={1368} w={936}>
        <Beat at={78}>
          <div style={{ display: "flex", gap: 49, ...TYPE.floor, color: alpha(ink, 0.85) }}>
            {["Mi", "Jo", "Vi", "Sâ", "Du"].map((d) => (
              <span key={d} style={{ width: 148 }}>{d}</span>
            ))}
          </div>
        </Beat>
      </At>
      <At y={1450} w={936}>
        <Line at={116} style={{ ...TYPE.body, color: ink }}>
          {`${capRo(weekdayRo(3))} a fost seara ta: 4 seturi.`}
        </Line>
      </At>
      <At y={1540}>
        <Beat at={122}>
          <Tag kind="estimat" color={ink}>{ESTIMATE_NOTE}</Tag>
        </Beat>
      </At>
    </AbsoluteFill>
  );
}

function Top5() {
  const rows = [
    ["2", "1h 02m"],
    ["3", "58 min"],
    ["4", "57 min"],
    ["5", "55 min"],
  ];
  return (
    <AbsoluteFill>
      <Field css={B.plum} />
      <Eyebrow at={0} color={alpha(B.white, 0.72)} dotColor={B.pink}>
        Seturile tale de top
      </Eyebrow>
      {rows.map(([rank, label], k) => (
        <At key={rank} y={860 + k * 140} w={936}>
          <Beat at={42 - k * 8} y={0}>
            <Exit at={70}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 32, color: B.white }}>
                <span style={{ ...dName(96), fontStretch: "62%", fontVariationSettings: '"wdth" 62', color: alpha(B.white, 0.64), width: 96 }}>{rank}</span>
                <span style={{ ...dName(72), flex: 1 }}>{NAMES[k + 10] ?? "Nume"}</span>
                <span style={{ ...TYPE.meta, fontWeight: 700, fontSize: 44, color: alpha(B.white, 0.8) }}>{label}</span>
              </div>
            </Exit>
          </Beat>
        </At>
      ))}
      <Flood x={540} y={520} color={B.magenta} at={70} />
      <At y={330} w={936}>
        <div style={{ display: "flex", gap: 32, alignItems: "flex-start" }}>
          <Hero text="1" size={220} at={84} color={B.night} />
          <div style={{ flex: 1, paddingTop: 6 }}>
            <Hero text={SHORTEST} size={140} at={86} color={B.night} maxWidth={680} spring="smooth" />
            <Beat at={96} style={{ marginTop: 24 }}>
              <span style={{ ...TYPE.lead, fontWeight: 700, color: B.night }}>1h 10m</span>
            </Beat>
            <Beat at={106} style={{ marginTop: 24 }}>
              <Capsule h={72} bg={B.night} color={B.white} size={40} pad={28}>
                Ai ghicit la quiz.
              </Capsule>
            </Beat>
          </div>
        </div>
      </At>
      <At y={1520}>
        <Beat at={126}>
          <Tag kind="estimat" color={B.night}>{ESTIMATE_NOTE}</Tag>
        </Beat>
      </At>
    </AbsoluteFill>
  );
}

function Outro() {
  return (
    <AbsoluteFill>
      <Field css={SUNRISE} />
      <SunDisc direction="rise" at={30} duration={80} />
      <At y={760} w={936}>
        <Exit at={28}>
          <Line at={0} style={{ ...TYPE.statement, color: B.white }}>
            S-a făcut dimineață.
          </Line>
        </Exit>
      </At>
      <At x={72} y={420}>
        <Hero text={FESTIVAL_BRAND.edition} size={400} at={36}>
          <Odometer from={FESTIVAL_BRAND.edition} to={FESTIVAL_BRAND.nextEdition} at={66} />
        </Hero>
      </At>
      <At y={800} w={936}>
        <Line at={96} style={{ ...TYPE.lead, color: B.white }}>
          {`Ne vedem la ${FESTIVAL_BRAND.name}`}
        </Line>
      </At>
      <At y={884} w={936}>
        <Line at={108} style={{ ...TYPE.body, fontSize: 48, color: alpha(B.white, 0.8) }}>
          Fii primul la presale.
        </Line>
      </At>
    </AbsoluteFill>
  );
}

function Labels() {
  const ink = B.night;
  return (
    <AbsoluteFill>
      <Field css={B.mist} />
      <Eyebrow at={0} color={alpha(ink, 0.64)} dotColor={B.plum}>
        Între 20:00 și 21:15
      </Eyebrow>
      <At x={56} y={330}>
        <Hero text="7" at={6} color={ink} />
      </At>
      <At y={960}>
        <Line at={40} style={{ ...TYPE.lead, color: ink }}>
          {`${unitRo(7, "poză", "poze")} la ora de aur.`}
        </Line>
      </At>
      <At y={1080} w={936}>
        <Beat at={56}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
            <Tag kind="estimat" color={ink} />
            <Tag kind="simulat" color={ink} />
            <Tag kind="demo" color={ink} />
          </div>
        </Beat>
      </At>
      <At y={1200} w={936}>
        <Beat at={64}>
          <p style={{ ...TYPE.body, fontSize: 48, color: alpha(ink, 0.8) }}>Un text scris de AI despre seara ta, pe două rânduri, ca să vedem eticheta sub el.</p>
          <div style={{ marginTop: 16 }}>
            <AiLabel color={ink} />
          </div>
        </Beat>
      </At>
      <At y={1460}>
        <Beat at={72}>
          <Capsule bg={B.plum} color={B.white}>
            Ultima, la 04:12
          </Capsule>
        </Beat>
      </At>
    </AbsoluteFill>
  );
}

function Names() {
  return (
    <AbsoluteFill>
      <Field css={B.night} />
      <Spot color={B.pink} opacity={0.22} x={420} y={640} r={560} />
      <Eyebrow at={0} color={alpha(B.white, 0.72)} dotColor={B.lime}>
        {`${capRo(weekdayRo(3))} noaptea, 01:22`}
      </Eyebrow>
      <At y={330} w={936}>
        <Hero text={LONGEST} at={6} />
      </At>
      <At y={720} w={936}>
        <Hero text="Încă și ăsta țâșnește" size={150} at={14} spring="smooth" />
      </At>
      <At x={56} y={1060}>
        <div style={{ display: "flex", gap: 48, alignItems: "flex-end" }}>
          <Hero text="11,5" at={24} spring="smooth">
            <Count to={11.5} decimals={1} at={24} duration={30} />
          </Hero>
          <Line at={40} style={{ ...TYPE.lead, color: alpha(B.white, 0.8), paddingBottom: 8 }}>
            {"ore\nîn picioare."}
          </Line>
        </div>
      </At>
      <At x={56} y={1440}>
        <Hero text="23:00" size={280} at={30} spring="smooth" />
      </At>
    </AbsoluteFill>
  );
}

function Moves() {
  return (
    <AbsoluteFill>
      <Field css={B.night} />
      <Eyebrow at={44} color={alpha(B.white, 0.72)} dotColor={B.lime}>
        {`${capRo(weekdayRo(3))} noaptea, 01:22`}
      </Eyebrow>
      <At y={400} w={936}>
        <Exit at={40}>
          <Line at={0} style={{ ...TYPE.statement, fontSize: 60, color: alpha(B.white, 0.8) }}>
            Cel mai tare ai sărit la
          </Line>
        </Exit>
      </At>
      <Handoff at={40} from={{ x: 72, y: 480 }} to={{ x: 72, y: 340 }} scale={0.5}>
        <div style={{ width: 936 }}>
          <Hero text="„Piesa de pe ecran”" size={160} at={8} />
        </div>
      </Handoff>
      <At y={1600} w={936}>
        <Beat at={60}>
          <Tag kind="simulat" />
        </Beat>
      </At>
    </AbsoluteFill>
  );
}

const DEMOS = { intro: Intro, concerte: Concerte, top5: Top5, outro: Outro, labels: Labels, names: Names, moves: Moves } as const;
type DemoKey = keyof typeof DEMOS;

function KitStage({ demo }: { demo: DemoKey }) {
  const C = DEMOS[demo] ?? Intro;
  return (
    <AbsoluteFill style={{ background: B.night, overflow: "hidden" }}>
      <C />
    </AbsoluteFill>
  );
}

function Still({ demo, frame, width }: { demo: DemoKey; frame: number; width: number }) {
  return (
    <Thumbnail
      component={KitStage}
      inputProps={{ demo }}
      compositionWidth={W}
      compositionHeight={H}
      durationInFrames={FRAMES}
      fps={FPS}
      frameToDisplay={Math.max(0, Math.min(frame, FRAMES - 1))}
      style={{ width, height: (width * H) / W, display: "block" }}
    />
  );
}

export default function QaKit() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => {
    setQ(new URLSearchParams(window.location.search)); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);
  if (!q) return null;

  const one = q.get("demo") as DemoKey | null;
  if (one && q.has("frame")) {
    if (!(one in DEMOS)) return <p className="p-6 text-white">Nu există demo-ul „{one}”. Chei: {Object.keys(DEMOS).join(", ")}</p>;
    const width = Math.min(window.innerWidth, (window.innerHeight * W) / H);
    return (
      <main className="flex min-h-dvh items-center justify-center bg-black">
        <Still demo={one} frame={Number(q.get("frame"))} width={width} />
      </main>
    );
  }

  const frames = (q.get("frames") ?? DEFAULT_FRAMES.join(",")).split(",").map(Number).filter((n) => Number.isFinite(n));
  const keys = one && one in DEMOS ? [one] : (Object.keys(DEMOS) as DemoKey[]);
  const cell = Number(q.get("cell") ?? 150);
  return (
    <main className="min-h-dvh bg-[#111] p-4 text-white" style={{ fontFamily: "var(--font-text)" }}>
      {keys.map((k) => (
        <section key={k} className="mb-6">
          <p className="mb-2 text-sm text-white/60">{k}</p>
          <div className="flex flex-wrap gap-3">
            {frames.map((f) => (
              <figure key={f} className="m-0">
                <Still demo={k} frame={f} width={cell} />
                <figcaption className="mt-1 text-xs text-white/60">cadrul {f}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
