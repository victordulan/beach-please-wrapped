"use client";

// design-v2 „De la primul minut” (ontime): SCHIȚĂ până la scena reală (docs/design-v2/direction_keynote.json → new_slides).
// Fundalul cardului, cheia și „hits din eligible” din StoryExtras (x.ontime). Static, fără animație.
import { AbsoluteFill } from "remotion";
import { display } from "@/lib/brand";
import { text, type SceneProps } from "./shared";

export function OntimeScene({ slide, c, x }: SceneProps) {
  const o = x.ontime;
  return (
    <AbsoluteFill style={{ background: c.css }}>
      <div style={{ position: "absolute", left: 72, top: 260, display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ width: 20, height: 20, borderRadius: 10, background: c.accent }} />
        <p style={{ ...text(40, 700, c.ink), opacity: 0.64 }}>{slide.key}</p>
      </div>
      <div style={{ position: "absolute", left: 72, top: 360, display: "flex", alignItems: "baseline", gap: 32, fontVariantNumeric: "tabular-nums" }}>
        <span style={{ ...display(360, 62), lineHeight: 0.8, color: c.ink }}>{o ? o.hits : "–"}</span>
        {o && <span style={{ ...text(56, 600, c.ink), opacity: 0.64 }}>din</span>}
        {o && <span style={{ ...display(360, 62), lineHeight: 0.8, color: c.ink, opacity: 0.36 }}>{o.eligible}</span>}
      </div>
      {o?.best && (
        <p style={{ ...text(48, 600, c.ink), position: "absolute", left: 72, top: 720, width: 936, fontVariantNumeric: "tabular-nums" }}>
          {`${o.best.artist}, ${o.best.at}`}
        </p>
      )}
    </AbsoluteFill>
  );
}
