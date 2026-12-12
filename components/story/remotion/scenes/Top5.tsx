"use client";

// design-v2 §6.5 „Seturile tale de top” (top5, PEAK 1). Plum: locurile #5 → #2 intră pe rând, cu bare și minute;
// respirație; FLOOD-ul magenta (singurul din poveste); apoi #1 mare, în night, iar #2–#5 revin în night/80.
// Numele vin din x.top5 (data/), niciodată din componentă.
import type { CSSProperties } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dName, dNum, TYPE } from "@/lib/brand";
import { countAt, EASE, springAt } from "@/lib/motion";
import { durShort } from "@/lib/ro";
import { Beat, Eyebrow, Field, fitName, Flood, Line, Spot, Tag } from "../kit";
import { clamp, Footer, PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

type Row = { name: string; minutes: number; label: string };

const RIGHT = 1008;
const ROW_X = 200;
const ROW_Y = [860, 1000, 1140, 1280];
const ROW_H = 120;
const ROW_IN = [42, 34, 26, 18]; // #2 … #5: #5 intră primul (f18), #2 ultimul (f42)
const DIM = [56, 70];
const FLOOD_AT = 70;
const FLIP = 82; // cerneala trece pe night
const HERO_AT = 84;
const ROWS_BACK = 112;
const TAG_AT = 120;

const HERO_X = 290;
const HERO_W = RIGHT - HERO_X;

const minutesStyle = (size: number, color: string): CSSProperties => ({
  fontFamily: TYPE.eyebrow.fontFamily,
  fontWeight: 700,
  fontSize: size,
  lineHeight: 1,
  color,
  fontVariantNumeric: "tabular-nums lining-nums",
  whiteSpace: "nowrap",
  margin: 0,
});

/** Minutele care numără (durShort), cu eticheta finală exactă la capăt. */
function Minutes({ row, at, duration, still }: { row: Row; at: number; duration: number; still: boolean }) {
  const frame = useCurrentFrame();
  if (still || frame >= at + duration) return <>{row.label}</>;
  return <>{durShort(countAt(frame, 0, row.minutes, at, duration))}</>;
}

/** Un rând #2–#5: rang, nume (un rând, se micșorează până la 64), minute la dreapta, bara proporțională dedesubt. */
function RankRow({ row, rank, y, ink, rankInk, minInk, barInk, ratio, at, still, barAt }: {
  row: Row;
  rank: number;
  y: number;
  ink: string;
  rankInk: string;
  minInk: string;
  barInk: string;
  ratio: number;
  at?: number;
  barAt?: number;
  still: boolean;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fit = fitName(row.name, { maxWidth: 600, size: 80, minSize: 64, lines: 1 });
  const p = at === undefined || still ? 1 : springAt(frame, fps, "smooth", at);
  const bar = barAt === undefined || still ? 1 : springAt(frame, fps, "smooth", barAt, true);
  return (
    <div style={{ position: "absolute", left: PAD, top: y, width: RIGHT - PAD, height: ROW_H, translate: `${((1 - p) * 120).toFixed(2)}px 0`, opacity: Math.min(1, Math.max(0, p)) }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 96, display: "flex", alignItems: "baseline" }}>
        <span style={{ ...dNum(96), color: rankInk, width: ROW_X - PAD, flexShrink: 0 }}>{rank}</span>
        <span style={{ ...dName(fit.size), textWrap: "nowrap", color: ink, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: 24 }}>{row.name}</span>
        <span style={minutesStyle(44, minInk)}>
          {barAt === undefined ? row.label : <Minutes row={row} at={barAt} duration={20} still={still} />}
        </span>
      </div>
      <div style={{ position: "absolute", left: ROW_X - PAD, right: 0, top: 108, height: 6, borderRadius: 3, background: alpha(barInk, 0.14) }}>
        <div style={{ width: "100%", height: "100%", borderRadius: 3, background: barInk, transformOrigin: "0 50%", scale: `${(Math.max(0.04, ratio) * bar).toFixed(4)} 1` }} />
      </div>
    </div>
  );
}

export function Top5Scene({ c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();
  const top = (x.top5 ?? []).filter((r) => r && r.name);
  const [first, ...rest] = top;
  const rows = rest.slice(0, 4);
  const max = Math.max(1, ...top.map((r) => r.minutes || 0));

  // Înainte de flood: rândurile se sting la .4 (respirația), apoi dispar înainte să le acopere discul.
  const dim = still ? 1 : interpolate(frame, DIM, [1, 0.4], { ...clamp, easing: EASE.time });
  const gone = still ? 1 : interpolate(frame, [FLOOD_AT, FLOOD_AT + 6], [1, 0], clamp);
  const flipped = frame >= FLIP;

  // #1: rangul vine de la 1.25 pe arcul hero; bara se desenează lent; minutele numără până la f110.
  const rankP = still ? 1 : springAt(frame, fps, "hero", HERO_AT);
  const rankScale = 1.25 - 0.25 * rankP;
  const heroBar = still ? 1 : springAt(frame, fps, "slow", HERO_AT + 8, true);
  const nameFit = first ? fitName(first.name, { maxWidth: HERO_W, size: 170, minSize: 88, lines: 2 }) : { size: 140 };

  const NIGHT85 = alpha(B.night, 0.85);
  const NIGHT80 = alpha(B.night, 0.8);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />

      {/* ── Înainte de flood (plum, cerneală albă) ── */}
      {!flipped && (
        <>
          <Spot color={B.pink} opacity={0.18} x={540} y={1080} r={720} />
          <Eyebrow at={0} dotColor={B.pink}>Seturile tale de top</Eyebrow>
          <div style={{ opacity: dim * gone }}>
            {rows.map((r, k) => (
              <RankRow
                key={`a${k}`}
                row={r}
                rank={k + 2}
                y={ROW_Y[k]}
                ink={B.white}
                rankInk={alpha(B.white, 0.64)}
                minInk={alpha(B.white, 0.8)}
                barInk={B.white}
                ratio={r.minutes / max}
                at={ROW_IN[k]}
                barAt={ROW_IN[k] + 4}
                still={still}
              />
            ))}
          </div>
          {first && (
            <div style={{ position: "absolute", left: PAD, top: 420, opacity: (still ? 1 : interpolate(frame, [44, 56], [0, 1], clamp)) * gone }}>
              <Beat at={44}>
                <p style={{ ...TYPE.lead, color: alpha(B.white, 0.75) }}>Și pe primul loc…</p>
              </Beat>
            </div>
          )}
          <div style={{ opacity: gone }}>
            <Footer ink={B.white} mark={c.mark} festival={x.festival} />
          </div>
        </>
      )}

      {/* ── FLOOD ── */}
      {first && <Flood x={540} y={520} color={B.magenta} at={FLOOD_AT} />}

      {/* ── După flood (magenta, cerneală night) ── */}
      {flipped && (
        <>
          <Spot color={B.pink} opacity={0.45} x={560} y={520} r={640} at={HERO_AT} />
          <Eyebrow color={NIGHT80} dotColor={B.night}>Seturile tale de top</Eyebrow>

          {first && (
            <>
              <div style={{ position: "absolute", left: PAD, top: 330, transformOrigin: "0 0", scale: rankScale.toFixed(4) }}>
                <p style={{ ...dNum(300), color: B.night }}>1</p>
              </div>
              <div style={{ position: "absolute", left: HERO_X, top: 344, width: HERO_W, display: "flex", flexDirection: "column" }}>
                <Line at={HERO_AT + 4} pad="name">
                  <p style={{ ...dName(nameFit.size), color: B.night, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{first.name}</p>
                </Line>
                <Beat at={HERO_AT + 6} style={{ marginTop: 36 }}>
                  <p style={minutesStyle(64, B.night)}>
                    <Minutes row={first} at={HERO_AT + 6} duration={110 - HERO_AT - 6} still={still} />
                  </p>
                </Beat>
                <div style={{ marginTop: 32, height: 12, borderRadius: 6, background: alpha(B.night, 0.14) }}>
                  <div style={{ height: "100%", borderRadius: 6, background: B.night, transformOrigin: "0 50%", scale: `${heroBar.toFixed(4)} 1` }} />
                </div>
                <Beat at={106} style={{ marginTop: 32 }}>
                  <p style={{ ...TYPE.meta, color: NIGHT85 }}>
                    {rows.length > 0 && first.minutes > 0 && rows[0].minutes > 0 && first.minutes > rows[0].minutes
                      ? `Cu ${durShort(first.minutes - rows[0].minutes)} peste locul 2.`
                      : "Setul la care ai stat cel mai mult."}
                  </p>
                </Beat>
              </div>
            </>
          )}

          {rows.map((r, k) => (
            <Beat key={`b${k}`} at={ROWS_BACK + k * 2}>
              <RankRow
                row={r}
                rank={k + 2}
                y={ROW_Y[k]}
                ink={NIGHT80}
                rankInk={alpha(B.night, 0.55)}
                minInk={NIGHT80}
                barInk={alpha(B.night, 0.55)}
                ratio={r.minutes / max}
                still
              />
            </Beat>
          ))}

          <div style={{ position: "absolute", left: PAD, top: rows.length >= 4 ? 1520 : ROW_Y[rows.length] ?? 1520 }}>
            <Beat at={TAG_AT}>
              <Tag kind="estimat" color={B.night}>Minute estimate din orele pozelor</Tag>
            </Beat>
          </div>

          <Footer ink={B.night} mark={B.white} festival={x.festival} />
        </>
      )}
    </AbsoluteFill>
  );
}
