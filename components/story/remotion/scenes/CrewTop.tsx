"use client";

// 13 dec: „Crew: cu cine ai stat cel mai mult” (crewtop). Mist, cerneală night, accent plum.
// Lista: #5 → #2 intră pe rând (bula cu inițiala, numele, minutele, bara față de #1), apoi #1 aterizează sus: bula mare
// sare, „Cel mai mult cu”, numele pe arcul hero, minutele numără. Sub 5 oameni, eyebrow-ul spune câți sunt.
// Fără crew (x.crewInvite): invitația „Fă-ți crew-ul și află cu cine ai stat cel mai mult” (Crew e în pagina principală).
// Numele sunt porecle din crew (în demo, fictive din data/demo-crew-names.json); minutele vin din lib/crewTime.
import { memo, type CSSProperties } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dName, dNum, TYPE } from "@/lib/brand";
import { plural } from "@/lib/crew";
import { countAt, fadeAt, springAt } from "@/lib/motion";
import { durShort } from "@/lib/ro";
import { Beat, Eyebrow, Field, fitName, Hero, Line, Spot, Tag } from "../kit";
import { PAD, useReducedMotion } from "../primitives";
import type { SceneProps, StoryExtras } from "./shared";

const W = 1080;
const RIGHT = W - PAD;
const CONTENT_W = W - 2 * PAD;
const INK = B.night;
const INK2 = alpha(B.night, 0.72);

const AT = {
  eyebrow: 0,
  rows: [30, 24, 18, 12], // #2 … #5 (#5 primul)
  fill: 5,
  hero: 45, // bula lui #1
  lead: 48,
  name: 52,
  minutes: 60, // numără 24 de cadre
  together: 66,
  tag: 96,
} as const;

// ── Geometrie ──
const BUBBLE = 220;
const HERO_Y = 340;
const NAME_X = PAD + BUBBLE + 40; // 332
const NAME_W = RIGHT - NAME_X; // 676
const MIN_Y = HERO_Y + BUBBLE + 48; // 608
const MIN_SIZE = 200;
const ROWS_Y = 930;
const ROW_PITCH = 150;
const ROW_BUBBLE = 96;
const ROW_NAME_X = PAD + 72 + ROW_BUBBLE + 28; // 268
const ROW_BAR_W = RIGHT - ROW_NAME_X;

/** Culorile bulelor, în ordinea rangului (pe mist: plin, cu inițiala lizibilă). */
const BUBBLES: { bg: string; ink: string }[] = [
  { bg: B.plum, ink: B.white },
  { bg: B.magenta, ink: B.night },
  { bg: B.deep, ink: B.white },
  { bg: B.night, ink: B.white },
  { bg: B.pink, ink: B.night },
];

const initialOf = (name: string) => ([...name.trim()][0] ?? "?").toLocaleUpperCase("ro");

const Bubble = memo(function Bubble({ name, size, k, dashed }: { name: string; size: number; k: number; dashed?: boolean }) {
  const col = BUBBLES[k % BUBBLES.length];
  const style: CSSProperties = dashed
    ? { background: alpha(B.white, 0.5), boxShadow: `inset 0 0 0 4px ${alpha(B.night, 0.3)}`, color: alpha(B.night, 0.45) }
    : { background: col.bg, color: col.ink };
  return (
    <div aria-hidden style={{ width: size, height: size, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", ...style }}>
      <span style={{ ...dName(Math.round(size * (name.length > 1 ? 0.42 : 0.56))), lineHeight: 1, translate: `0 ${Math.round(size * 0.03)}px` }}>{name}</span>
    </div>
  );
});

type Row = NonNullable<StoryExtras["crewTop"]>[number];

function CrewList({ c, x, rows }: SceneProps & { rows: Row[] }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();
  const first = rows[0];
  const rest = rows.slice(1, 5);
  const max = Math.max(1, first.minutes);
  const n = rows.length;
  const nameSize = fitName(first.name, { maxWidth: NAME_W, size: 150, minSize: 96, lines: 1 }).size;
  const heroP = still ? 1 : springAt(frame, fps, "hero", AT.hero);
  const heroOn = still ? fadeAt(frame, fps, AT.hero) : Math.min(1, heroP * 1.6);
  const heroMin = still ? first.minutes : countAt(frame, 0, first.minutes, AT.minutes, 24);
  // spațiul dintre ore și minute: spațiu subțire, altfel D-NUM (tracking −0.04) lipește „9h40m”
  const wide = (t: string) => t.replace(" ", "\u2009");
  const minText = wide(durShort(Math.max(0, Math.min(first.minutes, Math.round(heroMin)))));
  const finalMin = wide(durShort(first.minutes));
  const tagY = ROWS_Y + Math.max(0, rest.length) * ROW_PITCH + 40;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <Spot color={B.pink} opacity={0.35} x={PAD + BUBBLE / 2} y={HERO_Y + BUBBLE / 2} r={520} at={AT.hero} />

      <Eyebrow at={AT.eyebrow} color={INK2} dotColor={c.accent}>{n >= 5 ? "Top 5 din crew-ul tău" : `${plural(n, "om", "oameni")} din crew-ul tău`}</Eyebrow>

      {/* #1: bula mare sare, apoi numele și minutele */}
      <div style={{ position: "absolute", left: PAD, top: HERO_Y, scale: heroP >= 1 ? undefined : (0.4 + 0.6 * heroP).toFixed(4), opacity: heroOn }}>
        <Bubble name={initialOf(first.name)} size={BUBBLE} k={0} />
      </div>
      <div style={{ position: "absolute", left: NAME_X, top: HERO_Y + 14, width: NAME_W }}>
        <Line at={AT.lead} style={{ ...TYPE.lead, color: INK2 }}>Cel mai mult cu</Line>
      </div>
      <div style={{ position: "absolute", left: NAME_X, top: HERO_Y + 96, width: NAME_W }}>
        <Hero text={first.name} kind="name" at={AT.name} size={nameSize} minSize={96} lines={1} color={INK} maxWidth={NAME_W} />
      </div>
      <div style={{ position: "absolute", left: PAD - 6, top: MIN_Y }}>
        <Beat at={AT.minutes} y={20}>
          <p role="img" aria-label={finalMin} style={{ ...dNum(MIN_SIZE), color: B.plum, whiteSpace: "nowrap" }}>
            <span style={{ position: "relative", display: "inline-block" }}>
              <span style={{ visibility: "hidden" }}>{finalMin}</span>
              <span style={{ position: "absolute", left: 0, top: 0 }}>{minText}</span>
            </span>
          </p>
        </Beat>
      </div>
      <div style={{ position: "absolute", left: PAD, top: MIN_Y + Math.round(MIN_SIZE * 0.8) + 18, width: CONTENT_W }}>
        <Line at={AT.together} style={{ ...TYPE.lead, color: INK }}>împreună la festival.</Line>
      </div>

      {/* #2–#5: intră de la dreapta, #5 primul; bara = minutele față de #1 */}
      {rest.map((r, k) => {
        const at = AT.rows[k];
        const p = still ? 1 : springAt(frame, fps, "smooth", at);
        const o = still ? fadeAt(frame, fps, at) : Math.min(1, Math.max(0, p));
        const fill = still ? 1 : springAt(frame, fps, "smooth", at + AT.fill, true);
        const v = still ? r.minutes : countAt(frame, 0, r.minutes, at + AT.fill, 18);
        const y = ROWS_Y + k * ROW_PITCH;
        if (o <= 0) return null;
        return (
          <div key={k} style={{ position: "absolute", left: PAD, top: y, width: CONTENT_W, height: 120, opacity: o, translate: still || p >= 1 ? undefined : `${((1 - p) * 120).toFixed(2)}px 0` }}>
            <span style={{ ...dNum(72), position: "absolute", left: 0, top: 14, color: alpha(B.night, 0.5) }}>{k + 2}</span>
            <div style={{ position: "absolute", left: 72, top: 0 }}>
              <Bubble name={initialOf(r.name)} size={ROW_BUBBLE} k={k + 1} />
            </div>
            <div style={{ position: "absolute", left: ROW_NAME_X - PAD, top: 14, right: 0, display: "flex", alignItems: "baseline", gap: 24 }}>
              <span style={{ ...TYPE.body, fontWeight: 700, color: INK, flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</span>
              <span style={{ ...TYPE.meta, fontWeight: 700, color: INK2, whiteSpace: "nowrap" }}>{durShort(Math.max(0, Math.min(r.minutes, Math.round(v))))}</span>
            </div>
            <div style={{ position: "absolute", left: ROW_NAME_X - PAD, top: 92, width: Math.max(8, Math.round((r.minutes / max) * ROW_BAR_W)), height: 8, borderRadius: 4, background: alpha(B.plum, 0.55), transformOrigin: "0 50%", scale: fill >= 1 ? undefined : `${fill.toFixed(4)} 1` }} />
          </div>
        );
      })}

      <div style={{ position: "absolute", left: PAD, top: Math.min(tagY, 1580) }}>
        <Beat at={AT.tag} y={12}>
          {x.demo ? <Tag kind="demo" color={B.night} /> : <Tag kind="estimat" color={B.night}>Estimat din locația crew-ului</Tag>}
        </Beat>
      </div>
    </AbsoluteFill>
  );
}

/** Invitația: bula ta în mijloc, locurile goale ale gașcii în jur, apoi îndemnul. */
const SEATS = [
  { x: 540, y: 560, s: 240, me: true },
  { x: 250, y: 470, s: 150 },
  { x: 830, y: 470, s: 150 },
  { x: 170, y: 720, s: 120 },
  { x: 910, y: 720, s: 120 },
] as const;

function CrewInvite({ c }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <Spot color={B.pink} opacity={0.4} x={540} y={600} r={560} at={0} />
      <Eyebrow at={AT.eyebrow} color={INK2} dotColor={c.accent}>Crew-ul tău</Eyebrow>
      {SEATS.map((s, k) => {
        const at = 8 + k * 4;
        const p = still ? 1 : springAt(frame, fps, "snappy", at, true);
        const o = still ? fadeAt(frame, fps, at) : Math.min(1, p * 1.5);
        return (
          <div key={k} style={{ position: "absolute", left: s.x - s.s / 2, top: s.y - s.s / 2, scale: p >= 1 ? undefined : p.toFixed(4), opacity: o }}>
            <Bubble name={"me" in s ? "Tu" : "?"} size={s.s} k={0} dashed={!("me" in s)} />
          </div>
        );
      })}
      <div style={{ position: "absolute", left: PAD, top: 900, width: CONTENT_W }}>
        <Hero text="Cine e gașca ta?" kind="name" at={36} size={150} minSize={112} color={INK} />
      </div>
      <div style={{ position: "absolute", left: PAD, top: 1240, width: CONTENT_W }}>
        <Line at={50} style={{ ...TYPE.statement, color: INK }}>{"Fă-ți crew-ul și află\ncu cine ai stat cel mai mult."}</Line>
      </div>
      <div style={{ position: "absolute", left: PAD, top: 1440, width: CONTENT_W }}>
        <Line at={60} style={{ ...TYPE.meta, color: INK2 }}>{"Crew e pe pagina principală: un cod,\ntrimis gașcii."}</Line>
      </div>
    </AbsoluteFill>
  );
}

export function CrewTopScene(p: SceneProps) {
  const rows = (p.x.crewTop ?? []).filter((r) => r && r.name && r.minutes > 0);
  return rows.length ? <CrewList {...p} rows={rows} /> : <CrewInvite {...p} />;
}
