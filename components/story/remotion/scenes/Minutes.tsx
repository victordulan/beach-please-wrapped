"use client";

// design-v2 „La concerte” (minutes): SCHIȚĂ până la scena reală (docs/design-v2/direction_keynote.json → new_slides).
// Fundalul cardului, cheia și cifra principală din StoryExtras (x.minutes). Static, fără animație.
import { AbsoluteFill } from "remotion";
import { display } from "@/lib/brand";
import { text, type SceneProps } from "./shared";

export function MinutesScene({ slide, c, x }: SceneProps) {
  const m = x.minutes;
  return (
    <AbsoluteFill style={{ background: c.css }}>
      <div style={{ position: "absolute", left: 72, top: 260, display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ width: 20, height: 20, borderRadius: 10, background: c.ink }} />
        <p style={{ ...text(40, 700, c.ink), opacity: 0.64 }}>{slide.key}</p>
      </div>
      <p style={{ ...display(600, 62), lineHeight: 0.8, color: c.ink, position: "absolute", left: 56, top: 420, fontVariantNumeric: "tabular-nums" }}>
        {m ? m.total : "–"}
      </p>
      {m && <p style={{ ...text(56, 600, c.ink), position: "absolute", left: 72, top: 930, fontVariantNumeric: "tabular-nums" }}>{`${m.h}h ${m.m}m`}</p>}
    </AbsoluteFill>
  );
}
