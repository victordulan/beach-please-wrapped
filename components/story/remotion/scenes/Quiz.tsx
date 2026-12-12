"use client";

import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { QUIZ_HOLD, quizVerdict } from "@/lib/quizFlow";
import { BRAND as B, display } from "@/lib/brand";
import { At, Bg, clamp, Footer, PAD, Rise } from "../primitives";
import { text, type SceneProps } from "./shared";

/* 0 ─ QUIZ (#22): „La ce concert ai stat cel mai mult?”. Player-ul se oprește la QUIZ_HOLD până la tap, apoi dezvăluie. */
export const QUIZ_OPT = { x: PAD, y: 880, w: 936, h: 170, gap: 30 };
const LETTER = ["A", "B", "C", "D"];
export function QuizScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const q = slide.quiz;
  if (!q) return <Bg css={c.css} />;
  const answered = x.quizAnswer != null && frame >= QUIZ_HOLD; // fără tap nu dezvăluim (player-ul stă la QUIZ_HOLD)
  const r = interpolate(frame, [QUIZ_HOLD, QUIZ_HOLD + 0.32 * fps], [0, 1], { ...clamp, easing: Easing.bezier(0.23, 1, 0.32, 1) });
  const v = quizVerdict(x.quizAnswer ?? null, q);
  return (
    <Bg css={c.css}>
      <At y={250}>
        <Rise>
          <p style={{ ...text(38, 700, B.deep) }}>Întrebare rapidă</p>
        </Rise>
      </At>
      <At y={320} w={936}>
        <Rise delay={4}>
          <p style={{ ...display(124), color: c.ink }}>{slide.title.toUpperCase()}</p>
        </Rise>
      </At>
      {q.options.slice(0, 4).map((o, k) => {
        const right = k === q.answer;
        const picked = x.quizAnswer === k;
        const bg = answered ? (right ? B.lime : picked ? B.magenta : B.white) : B.white;
        const fade = answered && !right && !picked ? 1 - 0.55 * r : 1;
        return (
          <At key={o} x={QUIZ_OPT.x} y={QUIZ_OPT.y + k * (QUIZ_OPT.h + QUIZ_OPT.gap)} w={QUIZ_OPT.w}>
            <Rise delay={14 + k * 4} y={60}>
              <div
                style={{
                  height: QUIZ_OPT.h,
                  borderRadius: 48,
                  background: bg,
                  boxShadow: `inset 0 0 0 6px ${B.night}, 10px 10px 0 ${B.night}`,
                  display: "flex",
                  alignItems: "center",
                  gap: 34,
                  padding: "0 44px",
                  opacity: fade,
                  scale: answered && right ? 1 + 0.06 * Math.sin(Math.min(1, r) * Math.PI) : 1,
                }}
              >
                <div style={{ width: 96, height: 96, borderRadius: 48, background: B.night, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <span style={{ ...display(64), color: answered && right ? B.lime : B.white }}>{answered && right ? "✓" : LETTER[k]}</span>
                </div>
                <p style={{ ...display(o.length > 14 ? 72 : 92), color: picked && !right ? B.white : B.night, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{o.toUpperCase()}</p>
              </div>
            </Rise>
          </At>
        );
      })}
      <At y={760} w={936}>
        {answered ? (
          <div style={{ opacity: r, translate: `0px ${(1 - r) * 30}px` }}>
            <p style={{ ...display(v.line.length > 22 ? 64 : 84), color: v.correct ? B.deep : c.ink, whiteSpace: "nowrap" }}>{v.line.toUpperCase()}</p>
          </div>
        ) : (
          <Rise delay={30} y={20}>
            <p style={{ ...text(40, 700, B.gray500) }}>Atinge varianta ta.</p>
          </Rise>
        )}
      </At>
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} />
    </Bg>
  );
}
