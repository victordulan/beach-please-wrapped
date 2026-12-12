"use client";

// design-v2 „Seturile tale de top” (top5): SCHIȚĂ până la scena reală (docs/design-v2/direction_keynote.json → new_slides).
// Fundalul cardului, cheia, locul 1 mare și locurile 2–5 din StoryExtras (x.top5). Static, fără animație.
import { AbsoluteFill } from "remotion";
import { display } from "@/lib/brand";
import { text, type SceneProps } from "./shared";

export function Top5Scene({ slide, c, x }: SceneProps) {
  const [first, ...rest] = x.top5 ?? [];
  return (
    <AbsoluteFill style={{ background: c.css }}>
      <div style={{ position: "absolute", left: 72, top: 260, display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ width: 20, height: 20, borderRadius: 10, background: c.accent }} />
        <p style={{ ...text(40, 700, c.ink), opacity: 0.64 }}>{slide.key}</p>
      </div>
      {first && (
        <div style={{ position: "absolute", left: 72, top: 360, width: 936, display: "flex", alignItems: "flex-start", gap: 40 }}>
          <p style={{ ...display(200, 62), lineHeight: 0.8, color: c.accent }}>1</p>
          <div style={{ minWidth: 0 }}>
            <p
              style={{
                ...display(140),
                lineHeight: 0.9,
                color: c.ink,
                textTransform: "uppercase",
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {first.name}
            </p>
            <p style={{ ...text(52, 700, c.ink), opacity: 0.8, marginTop: 20, fontVariantNumeric: "tabular-nums" }}>{first.label}</p>
          </div>
        </div>
      )}
      {rest.map((r, k) => (
        <div key={`${k}-${r.name}`} style={{ position: "absolute", left: 72, top: 800 + k * 150, width: 936, display: "flex", alignItems: "baseline", gap: 32 }}>
          <span style={{ ...display(96, 62), color: c.ink, opacity: 0.4, width: 64, flexShrink: 0 }}>{k + 2}</span>
          <span style={{ ...display(88), color: c.ink, flex: 1, minWidth: 0, textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</span>
          <span style={{ ...text(44, 700, c.ink), flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>{r.label}</span>
        </div>
      ))}
    </AbsoluteFill>
  );
}
