"use client";

// design-v2 „Ora de aur” (golden): SCHIȚĂ până la scena reală (docs/design-v2/direction_keynote.json → new_slides).
// Fundalul cardului (amurgul peste apă), cheia și numărul de poze din StoryExtras (x.golden). Static, fără animație.
import { AbsoluteFill } from "remotion";
import { display } from "@/lib/brand";
import { text, type SceneProps } from "./shared";

export function GoldenScene({ slide, c, x }: SceneProps) {
  const g = x.golden;
  return (
    <AbsoluteFill style={{ background: c.css }}>
      <div style={{ position: "absolute", left: 72, top: 260, display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ width: 20, height: 20, borderRadius: 10, background: c.accent }} />
        <p style={{ ...text(40, 700, c.ink), opacity: 0.64 }}>{slide.key}</p>
      </div>
      <p style={{ ...display(g && String(g.count).length > 1 ? 600 : 760, 62), lineHeight: 0.8, color: c.ink, position: "absolute", left: 56, top: 330, fontVariantNumeric: "tabular-nums" }}>
        {g ? g.count : "–"}
      </p>
      {g && <p style={{ ...text(56, 600, c.ink), position: "absolute", left: 72, top: 960, fontVariantNumeric: "tabular-nums" }}>{`${g.from}–${g.to}`}</p>}
    </AbsoluteFill>
  );
}
