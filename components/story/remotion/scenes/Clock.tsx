"use client";

// design-v2 „Ora ta de vârf” (clock): SCHIȚĂ până la scena reală (docs/design-v2/direction_keynote.json → new_slides).
// Fundalul cardului, cheia, ora de vârf și procentul de după miezul nopții din StoryExtras (x.clock). Static.
import { AbsoluteFill } from "remotion";
import { display } from "@/lib/brand";
import { text, type SceneProps } from "./shared";

export function ClockScene({ slide, c, x }: SceneProps) {
  const k = x.clock;
  return (
    <AbsoluteFill style={{ background: c.css }}>
      <div style={{ position: "absolute", left: 72, top: 260, display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ width: 20, height: 20, borderRadius: 10, background: c.ink }} />
        <p style={{ ...text(40, 700, c.ink), opacity: 0.64 }}>{slide.key}</p>
      </div>
      <p style={{ ...display(280, 62), lineHeight: 0.8, color: c.ink, position: "absolute", left: 64, top: 330, fontVariantNumeric: "tabular-nums" }}>
        {k ? k.peakHour : "–"}
      </p>
      {k && (
        <p style={{ ...text(56, 600, c.ink), position: "absolute", left: 72, top: 620, width: 936, fontVariantNumeric: "tabular-nums" }}>
          {`${k.afterMidnightPct}% după miezul nopții`}
        </p>
      )}
    </AbsoluteFill>
  );
}
