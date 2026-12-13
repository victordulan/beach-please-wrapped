"use client";

// „Scena ta” (stage): timpul petrecut în zona fiecărei scene, din intervale (GPS, simularea GPS sau scanările brățării).
// Fundal mist, cerneală night. Eyebrow, eroul = scena dominantă (sau „La egalitate”), timpul total în zone, apoi câte o
// bară pe scenă (proporția din timpul atribuit), propoziția din date și eticheta sursei. Fără nume de artiști și fără
// texte scrise aici: totul vine din x.stage (lib/stageCard.ts). Doar transform/opacity, fără straturi GPU mari (iOS).
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, FONT_TEXT, TYPE } from "@/lib/brand";
import { fadeAt, springAt } from "@/lib/motion";
import { Beat, Field, Hero, Line } from "../kit";
import { useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

const W = 1080;
const L = 96;
const BAR_W = W - 2 * L;
const AT = { eyebrow: 0, hero: 6, total: 18, bars: 30, lead: 70, meta: 80 } as const;

export function StageScene({ c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const s = x.stage;
  const ink = c.ink;
  if (!s) return <AbsoluteFill><Field css={c.css} /></AbsoluteFill>;
  const rows = s.rows.slice(0, 4);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />

      <div style={{ position: "absolute", left: L, top: 260 }}>
        <Line at={AT.eyebrow}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, ...TYPE.eyebrow, color: alpha(ink, 0.72) }}>
            <span style={{ width: 20, height: 20, borderRadius: 10, background: ink, flexShrink: 0 }} />
            <span>Scena ta</span>
          </div>
        </Line>
      </div>

      <div style={{ position: "absolute", left: L, top: 340 }}>
        <Hero text={s.hero} kind="name" size={150} minSize={96} at={AT.hero} color={ink} maxWidth={BAR_W} />
      </div>

      <div style={{ position: "absolute", left: L, top: 700, width: BAR_W }}>
        <Line at={AT.total} style={{ ...TYPE.body, color: ink }}>{s.totalLine}</Line>
      </div>

      <div style={{ position: "absolute", left: L, top: 820, width: BAR_W, display: "flex", flexDirection: "column", gap: 34 }}>
        {rows.map((r, k) => {
          const at = AT.bars + k * 6;
          const p = reduced ? fadeAt(frame, fps, at) : springAt(frame, fps, "smooth", at, true);
          const w = Math.max(r.share > 0 ? 0.04 : 0, Math.min(1, r.share));
          return (
            <div key={r.name} style={{ opacity: Math.min(1, p * 1.4) }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", ...TYPE.meta, color: ink }}>
                <span style={{ fontWeight: r.top ? 800 : 600 }}>{r.name}</span>
                <span style={{ color: alpha(ink, 0.8) }}>{r.label}</span>
              </div>
              <div style={{ marginTop: 12, height: 28, borderRadius: 14, background: alpha(ink, 0.12), overflow: "hidden" }}>
                <div
                  style={{
                    width: BAR_W,
                    height: 28,
                    borderRadius: 14,
                    background: r.top ? ink : alpha(ink, 0.55),
                    transformOrigin: "0 50%",
                    scale: `${(w * (reduced ? 1 : p)).toFixed(4)} 1`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ position: "absolute", left: L, top: 1400, width: BAR_W, display: "flex", flexDirection: "column", gap: 22 }}>
        {s.line && <Line at={AT.lead} style={{ ...TYPE.body, fontSize: 46, color: ink, textWrap: "balance" }}>{s.line}</Line>}
        <Beat at={AT.meta} y={12}>
          <span
            style={{
              ...TYPE.floor,
              display: "inline-flex",
              alignItems: "center",
              height: 56,
              padding: "0 22px",
              borderRadius: 28,
              background: alpha(ink, 0.1),
              boxShadow: `inset 0 0 0 1px ${alpha(ink, 0.14)}`,
              color: ink,
              whiteSpace: "nowrap",
              fontFamily: FONT_TEXT,
            }}
          >
            {s.sourceLabel}
          </span>
        </Beat>
        {s.note && (
          <Beat at={AT.meta + 4} y={12}>
            <p style={{ ...TYPE.floor, color: alpha(ink, 0.7), fontSize: 32 }}>{s.note}</p>
          </Beat>
        )}
      </div>
    </AbsoluteFill>
  );
}
