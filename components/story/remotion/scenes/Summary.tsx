"use client";

import { display } from "@/lib/brand";
import { At, Bg, Footer, KineticNumber, Rise } from "../primitives";
import { text, type SceneProps } from "./shared";

/* 8 ─ REZUMAT (#22): cardul de la final, ca PNG-ul din lib/share.ts (drawSummary), dar animat. */
export function SummaryScene({ slide, c, x }: SceneProps) {
  const sum = slide.summary;
  if (!sum) return <Bg css={c.css} />;
  const label = (t: string, color = "rgba(255,255,255,0.6)") => (
    <p style={{ ...text(32, 800, color), letterSpacing: "0.08em", textTransform: "uppercase" }}>{t}</p>
  );
  const STEP = 4; // ~120 ms la 30 fps
  let row = 0;
  const next = () => 6 + STEP * row++;
  return (
    <Bg css={c.css}>
      <At y={96} w={936}>
        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          <Rise delay={next()} y={30}>{label(`Wrapped · ${sum.festival}`, c.accent)}</Rise>
          {sum.persona && (
            <div style={{ marginTop: 48 }}>
              <Rise delay={next()} y={30}>{label("Tipul tău")}</Rise>
              <Rise delay={next()} y={60}>
                {/* maxim 2 rânduri, ca în PNG (drawSummary): un nume lung nu împinge cifrele în footer */}
                <p style={{ ...display(120), color: c.ink, marginTop: 8, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {sum.persona.toUpperCase()}
                </p>
              </Rise>
            </div>
          )}
          {sum.topSets.length > 0 && (
            <div style={{ marginTop: 64 }}>
              <Rise delay={next()} y={30}>{label("Top seturi")}</Rise>
              {sum.topSets.map((a, k) => (
                <Rise key={a} delay={next()} y={50}>
                  <div style={{ display: "flex", gap: 24, alignItems: "baseline", height: 92, marginTop: k ? 0 : 12 }}>
                    <span style={{ ...display(76), color: c.accent, width: 56 }}>{k + 1}</span>
                    <span style={{ ...display(76), color: c.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 856 }}>{a.toUpperCase()}</span>
                  </div>
                </Rise>
              ))}
            </div>
          )}
          {sum.stats.length > 0 && (
            <div style={{ marginTop: 56, display: "grid", gridTemplateColumns: "1fr 1fr", rowGap: 40 }}>
              {sum.stats.map((st, k) => {
                const d = next();
                return (
                  <div key={st.label}>
                    <Rise delay={d} y={30}>{label(st.label)}</Rise>
                    <p style={{ ...display(st.value.length > 5 ? 88 : 112, 62), color: k === 0 ? c.accent : c.ink, marginTop: 8 }}>
                      <KineticNumber text={st.value} start={d + 2} lineHeight={0.88} />
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </At>
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} />
    </Bg>
  );
}
