"use client";

// design-v2 „De la primul la ultimul set” (firstlast): SCHIȚĂ până la scena reală
// (docs/design-v2/direction_keynote.json → new_slides). Fundalul cardului, cheia, primul și ultimul set din
// StoryExtras (x.firstLast), pe axa săptămânii. Static, fără animație.
import { AbsoluteFill } from "remotion";
import { display } from "@/lib/brand";
import { text, type SceneProps } from "./shared";

export function FirstLastScene({ slide, c, x }: SceneProps) {
  const f = x.firstLast;
  const nodeX = (p: number) => 72 + 936 * Math.min(1, Math.max(0, p));
  return (
    <AbsoluteFill style={{ background: c.css }}>
      <div style={{ position: "absolute", left: 72, top: 260, display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ width: 20, height: 20, borderRadius: 10, background: c.accent }} />
        <p style={{ ...text(40, 700, c.ink), opacity: 0.64 }}>{slide.key}</p>
      </div>
      {f && (
        <>
          <div style={{ position: "absolute", left: 72, top: 600, width: 936 }}>
            <p style={{ ...text(44, 600, c.ink), opacity: 0.72, fontVariantNumeric: "tabular-nums" }}>{f.first.when}</p>
            <p style={{ ...display(120), lineHeight: 0.9, color: c.ink, textTransform: "uppercase", marginTop: 16 }}>{f.first.artist}</p>
          </div>
          <div style={{ position: "absolute", left: 72, top: 999, width: 936, height: 2, background: c.ink, opacity: 0.24 }} />
          {[f.first.x, f.last.x].map((p, k) => (
            <span key={k} style={{ position: "absolute", left: nodeX(p) - 14, top: 986, width: 28, height: 28, borderRadius: 14, background: c.accent }} />
          ))}
          <div style={{ position: "absolute", left: 72, top: 1080, width: 936, textAlign: "right" }}>
            <p style={{ ...text(44, 600, c.ink), opacity: 0.72, fontVariantNumeric: "tabular-nums" }}>{f.last.when}</p>
            <p style={{ ...display(120), lineHeight: 0.9, color: c.ink, textTransform: "uppercase", marginTop: 16 }}>{f.last.artist}</p>
          </div>
          <p style={{ ...text(48, 600, c.ink), position: "absolute", left: 72, top: 1480, fontVariantNumeric: "tabular-nums" }}>{`+${f.between}`}</p>
        </>
      )}
    </AbsoluteFill>
  );
}
