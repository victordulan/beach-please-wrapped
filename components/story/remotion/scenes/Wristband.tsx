"use client";

import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BRAND as B, display } from "@/lib/brand";
import { At, Bg, clamp, Footer, KineticNumber, Pop, Rise } from "../primitives";
import { nums, text, type SceneProps } from "./shared";

/* 5 ─ BRĂȚARA: banda intră din stânga, cele două cifre. */
export function WristbandScene({ slide, c, x }: SceneProps) {
  const [entries] = nums(slide.big);
  const [topUps] = nums(slide.sub ?? "");
  // „Cel mai mult ai dat pe mâncare." vine din slide.sub, după numărul de reîncărcări
  const topSpend = (slide.sub ?? "").match(/Cel mai mult[^.]*\.?/)?.[0];
  const items = [
    topUps ? { n: topUps, label: topUps === "1" ? "REÎNCĂRCARE" : "REÎNCĂRCĂRI" } : null,
    entries ? { n: entries, label: slide.big.replace(/^\S+\s*/, "").toUpperCase() } : null,
  ].filter(Boolean) as { n: string; label: string }[];
  return (
    <Bg css={c.css}>
      <At y={270}>
        <Rise>
          <p style={{ ...display(140), color: c.ink }}>BRĂȚARA TA</p>
        </Rise>
      </At>
      <Band />
      <At y={900} w={936}>
        <div style={{ display: "flex", justifyContent: items.length > 1 ? "space-between" : "flex-start" }}>
          {items.map((it, k) => (
            <div key={k} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <Pop delay={28 + k * 12} origin="30% 70%">
                <p style={{ ...display(560, 62), lineHeight: 0.8, color: c.ink }}>
                  <KineticNumber text={it.n} start={28 + k * 12} />
                </p>
              </Pop>
              <Rise delay={40 + k * 12} y={40}>
                <p style={{ ...display(68), color: c.ink }}>{it.label}</p>
              </Rise>
            </div>
          ))}
        </div>
      </At>
      {topSpend && (
        <At y={1446} w={936}>
          <Pop delay={60} from={0.6}>
            <div style={{ display: "inline-block", background: B.white, borderRadius: 999, padding: "14px 34px" }}>
              <p style={{ ...text(38, 800, B.night) }}>{topSpend}</p>
            </div>
          </Pop>
        </At>
      )}
      <At y={topSpend ? 1556 : 1480}>
        <Rise delay={70} y={30}>
          <p style={{ ...text(topSpend ? 28 : 34, 700, B.night) }}>Date de la brățara cashless · simulate în demo</p>
        </Rise>
      </At>
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}
function Band() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        position: "absolute",
        left: -120,
        top: 520,
        width: 1320,
        height: 230,
        background: B.night,
        borderRadius: 115,
        translate: interpolate(frame, [4, 4 + 0.9 * fps], ["-1500px 0px", "0px 0px"], { ...clamp, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }),
        rotate: "-8deg",
        display: "flex",
        alignItems: "center",
        gap: 60,
        padding: "0 80px",
        boxSizing: "border-box",
        overflow: "hidden",
        boxShadow: "0 30px 0 rgba(0,16,48,0.25)",
      }}
    >
      <div style={{ width: 120, height: 120, borderRadius: 28, background: B.lime, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 ${20 + Math.sin(frame / 4) * 18}px ${B.lime}` }}>
        <div style={{ width: 64, height: 64, borderRadius: 14, border: `6px solid ${B.night}` }} />
      </div>
      {Array.from({ length: 6 }, (_, k) => (
        <div key={k} style={{ flexShrink: 0, opacity: 0.9 }}>
          <AftrMarkInline />
        </div>
      ))}
    </div>
  );
}
function AftrMarkInline() {
  return (
    <svg viewBox="0 0 100 100" width={90} height={90} aria-hidden>
      <path d="M14 78 L39 10 L61 10 L86 78 L64 78 L50 38 L36 78 Z" fill={B.magenta} />
      <path d="M40 78 A10 10 0 0 1 60 78 Z" fill={B.white} />
      <rect x="14" y="84" width="72" height="6" rx="3" fill={B.magenta} />
    </svg>
  );
}
