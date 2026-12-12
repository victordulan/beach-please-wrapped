"use client";

import { AbsoluteFill, interpolate, interpolateColors, random, useCurrentFrame } from "remotion";
import { moshMoreRows } from "@/lib/storyExtras";
import { BRAND as B, display, HEAT } from "@/lib/brand";
import { At, Bg, clamp, Footer, KineticNumber, PAD, Pop, Rise, useIn, useReducedMotion } from "../primitives";
import { isNum, text, type SceneProps } from "./shared";

/* 4 ─ MOSH: gauge-ul de 270° cu scala de căldură, acul trece de vârf, ecranul se zguduie. */
const CX = 100;
const CY = 100;
const R = 78;
const pt = (deg: number) => {
  const r = (deg * Math.PI) / 180;
  return [CX + R * Math.cos(r), CY + R * Math.sin(r)] as const;
};
export function MoshScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const more = moshMoreRows(slide.moshMore); // #22: doar ce s-a măsurat în Mod buzunar
  const score = isNum(slide.big) ? Number(slide.big) : null;
  const g = useIn(16, { damping: 10, mass: 1, stiffness: 60 });
  const val = score !== null ? Math.max(0, Math.min(100, score * g)) : 10 + 6 * Math.sin(frame / 8);
  const HIT = 46;
  const since = frame - HIT;
  const still = useReducedMotion();
  const shake = !still && score !== null && since >= 0 && since < 18 ? (18 - since) * 2.4 : 0;
  const sx = shake * (random(`x${frame}`) - 0.5) * 2;
  const sy = shake * (random(`y${frame}`) - 0.5) * 2;
  const flash = !still && score !== null ? interpolate(since, [0, 2, 12], [0, 0.55, 0], clamp) : 0;
  const SEG = 90;
  const stops = HEAT.map((_, k) => k / (HEAT.length - 1));
  const lit = Math.round((val / 100) * SEG);
  return (
    <Bg css={c.css}>
      <AbsoluteFill style={{ transform: `translate(${sx}px, ${sy}px)` }}>
        <At y={270} w={936}>
          <Rise>
            <p style={{ ...display(104), color: c.ink }}>CEL MAI MARE MOSH AL TĂU</p>
          </Rise>
        </At>
        {score !== null &&
          !still &&
          [0, 7, 14].map((dl) => {
            const t = interpolate(since - dl, [0, 30], [0, 1], clamp);
            return t > 0 && t < 1 ? (
              <div key={dl} style={{ position: "absolute", left: 540 - 250 - t * 500, top: 905 - 250 - t * 500, width: 500 + t * 1000, height: 500 + t * 1000, borderRadius: "50%", border: `10px solid ${B.lime}`, opacity: (1 - t) * 0.8 }} />
            ) : null;
          })}
        <At x={90} y={500}>
          <svg viewBox="0 0 200 180" width={900} height={810} aria-hidden>
            <path d={`M${pt(135).join(" ")} A${R} ${R} 0 1 1 ${pt(45).join(" ")}`} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="22" strokeLinecap="round" />
            {Array.from({ length: lit }, (_, k) => {
              const a0 = 135 + (270 * k) / SEG;
              const a1 = 135 + (270 * (k + 1.15)) / SEG;
              const col = k / SEG > 0.9 ? B.lime : interpolateColors(k / SEG / 0.9, stops, [...HEAT.slice(0, -1), B.pink]);
              return <path key={k} d={`M${pt(a0).join(" ")} A${R} ${R} 0 0 1 ${pt(a1).join(" ")}`} fill="none" stroke={col} strokeWidth="22" />;
            })}
          </svg>
        </At>
        <At x={0} y={760} w={1080}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            {score !== null ? (
              <Pop delay={HIT - 6} from={0.3}>
                <p style={{ ...display(500, 62), lineHeight: 0.8, color: B.lime, textShadow: `0 0 ${40 + flash * 120}px rgba(115,249,76,0.5)` }}>
                  <KineticNumber text={String(score)} start={HIT - 6} />
                </p>
              </Pop>
            ) : (
              <Rise delay={18}>
                <p style={{ ...display(150), color: c.ink, textAlign: "center", padding: `0 ${PAD}px` }}>{slide.big.toUpperCase()}</p>
              </Rise>
            )}
            {score !== null && (
              <Rise delay={HIT + 4} y={30}>
                <p style={{ ...text(34, 700, B.gray300) }}>din 100</p>
              </Rise>
            )}
          </div>
        </At>
        {slide.sub && (
          <At x={0} y={more.length ? 1262 : 1360} w={1080}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20, padding: `0 ${PAD}px` }}>
              {more.length > 0 && (
                <div style={{ display: "flex", gap: 72, marginBottom: 8 }}>
                  {more.map((r, k) => (
                    <Rise key={r.label} delay={HIT + 8 + k * 4} y={30}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                        <p style={{ ...display(76, 62), color: c.ink }}>{r.value}</p>
                        <p style={{ ...text(26, 700, B.gray300) }}>{r.label}</p>
                      </div>
                    </Rise>
                  ))}
                </div>
              )}
              <Pop delay={HIT + 14} from={0.6}>
                <div style={{ background: B.white, borderRadius: 999, padding: "22px 44px", maxWidth: 936 }}>
                  <p style={{ ...text(slide.sub.length > 34 ? 38 : 46, 800, B.night), textAlign: "center" }}>{slide.sub}</p>
                </div>
              </Pop>
              {x.moshMeta && (
                <Rise delay={HIT + 24} y={30}>
                  <p style={{ ...text(32, 600, B.gray300) }}>{x.moshMeta}</p>
                </Rise>
              )}
            </div>
          </At>
        )}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: B.white, opacity: flash, pointerEvents: "none" }} />
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}
