"use client";

import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BRAND as B, display } from "@/lib/brand";
import { At, Bg, clamp, Footer, Letters, Pop, Rise } from "../primitives";
import { isNum, text, Sunset, type SceneProps } from "./shared";

/* 8 ─ OUTRO: „NE VEDEM LA [festival] 2027." + apus verde + recap în pastile. */
export function OutroScene({ slide, c, x }: SceneProps) {
  const parts = slide.big.trim().split(/\s+/);
  const edition = parts.length > 1 && isNum(parts[parts.length - 1]) ? parts.pop()! : "";
  const lines = parts.join(" ").toUpperCase().split(/\s+/); // fără lookbehind: nu se parsează pe iOS < 16.4
  return (
    <Bg css={c.css}>
      <Sunset r={300} horizon={1400} from={B.lime} to={B.pink} line={B.lime} delay={20} />
      <At y={270}>
        <Rise>
          <p style={{ ...display(110), color: c.ink }}>NE VEDEM LA</p>
        </Rise>
      </At>
      <At x={64} y={390}>
        <p style={{ ...display(lines.some((l) => l.length > 8) ? 190 : 230, 62), lineHeight: 0.84, color: c.ink, textShadow: `12px 12px 0 ${B.magenta}` }}>
          {lines.map((l, k) => (
            <span key={k} style={{ display: "block" }}>
              <Letters text={l} start={8 + k * 10} step={2} />
            </span>
          ))}
        </p>
      </At>
      {edition && (
        <At y={800}>
          <Pop delay={34} from={0.3} origin="0 50%">
            <p style={{ ...display(300, 62), lineHeight: 0.8, color: B.lime }}>{edition}.</p>
          </Pop>
        </At>
      )}
      {x.recap?.length ? (
        <At y={1060} w={936}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            {x.recap.map((r, k) => (
              <Pop key={r} delay={50 + k * 6} from={0.4}>
                <div style={{ border: "3px solid rgba(255,255,255,0.85)", borderRadius: 999, padding: "12px 26px" }}>
                  <span style={{ ...text(30, 700) }}>{r}</span>
                </div>
              </Pop>
            ))}
          </div>
        </At>
      ) : null}
      {slide.sub && (
        <At y={1470} w={936}>
          <PresaleLine text={slide.sub} />
        </At>
      )}
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}

function PresaleLine({ text: t }: { text: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        textAlign: "center",
        scale: interpolate(frame, [90, 90 + 0.8 * fps], [0, 1], { ...clamp, easing: Easing.spring({ damping: 8 }), output: "perceptual-scale" }) * (1 + Math.sin(frame / 6) * 0.02),
      }}
    >
      <span style={{ ...text(44, 800, B.lime) }}>{t}</span>
    </div>
  );
}
