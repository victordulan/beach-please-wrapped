"use client";

import { Easing, random } from "remotion";
import { BRAND as B, display, HEAT } from "@/lib/brand";
import { At, Bg, Drop, Footer, KineticNumber, Pop, Rise, useT } from "../primitives";
import { nums, text, type SceneProps } from "./shared";

/* 3 ─ CEA MAI LUNGĂ ZI: cifra uriașă + bara zilei cu pozele ca puncte. */
/** Variantele ghicitorii nopții (spec §6.10): RemotionStory pune peste ele butoanele reale. Agentul nopții le păstrează exportate. */
export const GUESS_OPT = { x: 72, y: 920, w: 936, h: 140, gap: 24 };

export function NightScene({ slide, c, x }: SceneProps) {
  const [h] = nums(slide.big);
  const fill = useT(34, 70, Easing.bezier(0.4, 0, 0.2, 1));
  const d = x.day;
  // axa 14:00 → 04:00 (14 ore)
  const pos = (hour: number) => Math.max(0, Math.min(1, ((hour < 12 ? hour + 24 : hour) - 14) / 14));
  const a = d ? pos(d.firstH) : 0.143;
  const b = d ? pos(d.lastH) : 0.929;
  const dots = Array.from({ length: 9 }, (_, k) => 0.1 + 0.85 * (k / 8) + (random(`d${k}`) - 0.5) * 0.06);
  const short = slide.sub && slide.sub.length <= 22;
  return (
    <Bg css={c.css}>
      <At y={270}>
        <Rise>
          <p style={{ ...display(110), color: c.ink }}>CEA MAI LUNGĂ ZI</p>
        </Rise>
      </At>
      {d && (
        <At y={400}>
          <Pop delay={8} from={0.5} origin="0 50%">
            <div style={{ display: "inline-flex", border: `3px solid ${B.lime}`, borderRadius: 999, padding: "10px 26px" }}>
              <span style={{ ...text(32, 700, B.lime) }}>{d.label}</span>
            </div>
          </Pop>
        </At>
      )}
      <At x={40} y={500}>
        <Pop delay={12} origin="20% 60%">
          <p style={{ ...display(h && h.length > 2 ? 500 : 760, 62), lineHeight: 0.8, color: c.ink }}>
            <KineticNumber text={h ?? slide.big} start={12} />
          </p>
        </Pop>
      </At>
      <At x={h && h.length > 2 ? 740 : 820} y={560}>
        <Rise delay={30}>
          <p style={{ ...display(150, 62), color: B.lime }}>ORE</p>
        </Rise>
      </At>
      <At y={1230} w={936}>
        <Rise delay={40}>
          {short ? <p style={{ ...display(130), color: B.magenta }}>{slide.sub}</p> : <p style={{ ...text(50, 800, B.magenta) }}>{slide.sub}</p>}
        </Rise>
      </At>
      <At y={1400} w={936}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ position: "relative", height: 44, borderRadius: 22, background: "rgba(255,255,255,0.12)" }}>
            <div
              style={{
                position: "absolute",
                left: `${a * 100}%`,
                width: `${(b - a) * 100 * fill}%`,
                top: 0,
                bottom: 0,
                borderRadius: 22,
                background: `linear-gradient(90deg, ${HEAT.join(", ")})`,
                boxShadow: `0 0 ${30 * fill}px ${B.magenta}`,
              }}
            />
            {dots.map((p, k) => {
              const at = a + (b - a) * p;
              const on = fill * (b - a) + a >= at;
              return (
                <div key={k} style={{ position: "absolute", left: `${at * 100}%`, top: "50%", width: 18, height: 18, margin: "-9px 0 0 -9px", borderRadius: 9, background: B.white, boxShadow: "0 0 0 5px rgba(0,16,48,0.5)", transform: `scale(${on ? 1 : 0})` }} />
              );
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            {["14", "16", "18", "20", "22", "00", "02", "04"].map((t) => (
              <span key={t} style={{ ...text(24, 600, B.gray300) }}>
                {t}
              </span>
            ))}
          </div>
          {d && (
            <Rise delay={70} y={30}>
              <div style={{ display: "flex", justifyContent: "space-between", paddingLeft: `${a * 100 - 1}%` }}>
                <span style={{ ...text(26, 700) }}>{d.first} {d.firstWord ?? "prima poză"}</span>
                <span style={{ ...text(26, 700, B.lime) }}>{d.last} ultima</span>
              </div>
            </Rise>
          )}
        </div>
      </At>
      {slide.badge && (
        <At x={520} y={1030}>
          <Drop delay={84} rotate={-4}>
            <div style={{ background: B.lime, borderRadius: 24, padding: "16px 26px", boxShadow: `8px 8px 0 ${B.magenta}`, ...text(30, 800, B.night), maxWidth: 400 }}>{slide.badge}</div>
          </Drop>
        </At>
      )}
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}
