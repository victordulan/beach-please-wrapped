"use client";

import { useCurrentFrame } from "remotion";
import { BRAND as B, display } from "@/lib/brand";
import { At, Bg, Footer, KineticNumber, Pop, Rise, useReducedMotion } from "../primitives";
import { nums, text, type SceneProps } from "./shared";

/* 2 ─ SETURI: „AI PRINS 14 SETURI." + orele seturilor + cardul cu artistul. */
export function SetsScene({ slide, c, x }: SceneProps) {
  const [n] = nums(slide.big);
  const times = (x.setTimes ?? []).slice(0, 14);
  return (
    <Bg css={c.css}>
      <At y={270}>
        <Rise>
          <p style={{ ...display(120), color: c.ink }}>AI PRINS</p>
        </Rise>
      </At>
      <At x={44} y={380}>
        <Pop delay={6} origin="30% 50%">
          <p style={{ ...display(n && n.length > 2 ? 600 : 820, 62), lineHeight: 0.8, color: c.ink, textShadow: `14px 14px 0 ${B.white}` }}>
            <KineticNumber text={n ?? slide.big} start={6} />
          </p>
        </Pop>
      </At>
      <At x={890} y={420}>
        <Rise delay={18} y={-90}>
          <p style={{ ...display(130), color: c.ink, writingMode: "vertical-rl", lineHeight: 1 }}>{slide.big.replace(/^\S+\s*/, "").toUpperCase()}.</p>
        </Rise>
      </At>
      {times.length > 0 && (
        <At y={1060} w={936}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 12 }}>
            {times.map((t, k) => (
              <Pop key={k} delay={30 + k * 3} from={0.4}>
                <div style={{ height: 60, border: `3px solid ${B.night}`, background: k === times.length - 1 ? B.night : "transparent", borderRadius: 30, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ ...text(26, 800, k === times.length - 1 ? B.white : B.night) }}>{t}</span>
                </div>
              </Pop>
            ))}
          </div>
        </At>
      )}
      {slide.sub && (
        <At y={times.length > 7 ? 1230 : 1160} w={936}>
          <Rise delay={70} y={120}>
            <div style={{ background: B.white, borderRadius: 40, padding: "40px 44px", display: "flex", alignItems: "center", gap: 36, minHeight: 250 }}>
              <svg viewBox="0 0 200 200" width={200} height={200} aria-hidden style={{ flexShrink: 0 }}>
                <rect x="40" y="6" width="120" height="16" rx="8" fill={B.night} />
                {[90, 60, 30].map((r, k) => (
                  <path key={r} d={`M${100 - r} ${120 - k * 8} A${r} ${r} 0 0 1 ${100 + r} ${120 - k * 8}`} fill="none" stroke={k === 2 ? B.magenta : B.night} strokeOpacity={k === 2 ? 1 : 0.18 + k * 0.17} strokeWidth="10" />
                ))}
                <BobDot />
              </svg>
              <p style={{ ...text(46, 800, B.night), lineHeight: 1.15 }}>{slide.sub}</p>
            </div>
          </Rise>
        </At>
      )}
      <Footer ink={B.white} mark={B.white} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}

function BobDot() {
  const frame = useCurrentFrame();
  const still = useReducedMotion();
  return <circle cx="100" cy={76 + (still ? 0 : Math.sin(frame / 6) * 4)} r="12" fill={B.magenta} />;
}
