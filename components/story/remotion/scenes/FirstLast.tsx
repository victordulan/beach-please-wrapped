"use client";

// design-v2 „De la primul la ultimul set” (firstlast, spec §6.8): COLD open, semnătura „Bookend draw”.
// Primul set sus (aliniat stânga), axa săptămânii la y 860, ultimul set jos (aliniat dreapta), între ele o linie
// care se desenează de la nodul de start la cel de final. Numele vin din StoryExtras (x.firstLast), zilele din data/.
import { useCurrentFrame, useVideoConfig } from "remotion";
import { FESTIVAL, OFFSET_MS } from "@/lib/festival";
import { alpha, BRAND as B, TYPE } from "@/lib/brand";
import { springAt } from "@/lib/motion";
import { Footer, PAD, useReducedMotion } from "../primitives";
import { Beat, Eyebrow, Field, fitName, Hero, Line, Spot } from "../kit";
import type { SceneProps } from "./shared";

const W = 1080;
const AXIS_Y = 860;
const AXIS_W = W - 2 * PAD; // 936
const NODE = 28;
const RING = 8; // inel night în jurul nodului, ca să se desprindă de linie
const DAY_MS = 86_400_000;
const WEEKDAY = ["Dum", "Lun", "Mar", "Mie", "Joi", "Vin", "Sâm"];

/** Numele pe un rând cât mai mare (150 → 112); dacă nu încape, două rânduri de cel mult 112 (blocul nu atinge axa). */
const nameFit = (t: string): { size: number; lines: 1 | 2 } => {
  const one = fitName(t, { maxWidth: AXIS_W, size: 150, minSize: 112, lines: 1 });
  return one.fits ? { size: one.size, lines: 1 } : { size: fitName(t, { maxWidth: AXIS_W, size: 112, minSize: 80, lines: 2 }).size, lines: 2 };
};

const nodeX = (p: number) => PAD + AXIS_W * Math.min(1, Math.max(0, p));

/** Zilele ferestrei festivalului: fiecare segment începe la windowStart + k·24h; eticheta stă în mijlocul segmentului. */
function windowDays(): { label: string; from: number; to: number }[] {
  const start = new Date(FESTIVAL.windowStart).getTime();
  const end = new Date(FESTIVAL.windowEnd).getTime();
  const span = end - start;
  if (!(span > 0)) return [];
  const out: { label: string; from: number; to: number }[] = [];
  for (let t = start; t < end && out.length < 8; t += DAY_MS) {
    const wd = new Date(t + OFFSET_MS).getUTCDay();
    out.push({ label: WEEKDAY[wd], from: (t - start) / span, to: Math.min(1, (t + DAY_MS - start) / span) });
  }
  return out;
}

const kickerOf = (n: number) => (n <= 0 ? null : n === 1 ? { lead: "Între ele, încă ", hi: "un set" } : { lead: "Între ele, încă ", hi: `${n} ${n < 20 ? "seturi" : "de seturi"}` });

function Node({ x, at, color }: { x: number; at: number; color: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const p = reduced ? (frame >= at ? 1 : 0) : springAt(frame, fps, "snappy", at);
  const d = NODE + 2 * RING;
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: x - d / 2,
        top: AXIS_Y - d / 2,
        width: d,
        height: d,
        borderRadius: d / 2,
        background: color,
        boxShadow: `0 0 0 ${RING}px ${B.night} inset`,
        scale: String(Math.max(0, p)),
        opacity: Math.min(1, Math.max(0, p * 2)),
      }}
    />
  );
}

export function FirstLastScene({ c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const f = x.firstLast;
  const ink = c.ink;

  const days = windowDays();
  const x0 = f ? nodeX(f.first.x) : PAD;
  const x1 = f ? nodeX(f.last.x) : PAD;
  // Linia: f30–72, arcul slow, scaleX de la stânga (de la nodul de start).
  const draw = reduced ? (frame >= 30 ? 1 : 0) : Math.min(1, Math.max(0, springAt(frame, fps, "slow", 30, true)));
  const drawnTo = (f ? f.first.x : 0) + ((f ? f.last.x : 0) - (f ? f.first.x : 0)) * draw;
  const axisIn = reduced ? 1 : Math.min(1, springAt(frame, fps, "smooth", 4, true));
  const kicker = f ? kickerOf(f.between) : null;

  return (
    <>
      <Field css={c.css} />
      <Spot color={B.magenta} opacity={0.2} x={300} y={600} r={620} at={6} />
      <Spot color={B.pink} opacity={0.12} x={820} y={1160} r={560} at={64} />
      <Eyebrow at={0} dotColor={c.accent} color={alpha(ink, 0.72)}>
        De la primul la ultimul set
      </Eyebrow>

      {f && (
        <>
          {/* Startul: eticheta, numele (D-NAME 120, max 2 rânduri), ziua și ora. */}
          <div style={{ position: "absolute", left: PAD, top: 420, width: AXIS_W }}>
            <Line at={8} style={{ ...TYPE.meta, color: alpha(ink, 0.75) }}>
              Primul set
            </Line>
            <div style={{ marginTop: 20 }}>
              <Hero text={f.first.artist} kind="name" {...nameFit(f.first.artist)} minSize={nameFit(f.first.artist).size} color={ink} at={10} spring="smooth" />
            </div>
            <Beat at={18} style={{ marginTop: 24 }}>
              <p style={{ ...TYPE.meta, fontSize: 48, color: alpha(ink, 0.8) }}>
                {f.first.when}
                {f.first.lineup && <span style={{ color: alpha(ink, 0.56) }}> · ora din program</span>}
              </p>
            </Beat>
          </div>

          {/* Axa săptămânii: hairline + zilele; zilele acoperite de linie se aprind. */}
          <div
            aria-hidden
            style={{ position: "absolute", left: PAD, top: AXIS_Y - 1, width: AXIS_W, height: 2, background: alpha(ink, 0.24), transformOrigin: "0 50%", scale: `${axisIn} 1` }}
          />
          {days.map((d, k) => {
            const mid = (d.from + d.to) / 2;
            const lit = mid >= Math.min(f.first.x, f.last.x) - 0.08 && mid <= drawnTo + 0.04 && draw > 0;
            return (
              <div key={k}>
                {k > 0 && (
                  <div aria-hidden style={{ position: "absolute", left: nodeX(d.from) - 1, top: AXIS_Y - 10, width: 2, height: 20, background: alpha(ink, 0.32 * axisIn) }} />
                )}
                <Beat at={14 + k * 2} y={12} style={{ position: "absolute", left: nodeX(mid) - 60, top: AXIS_Y + 24, width: 120, textAlign: "center" }}>
                  <p style={{ ...TYPE.floor, color: alpha(ink, lit ? 0.9 : 0.4) }}>{d.label}</p>
                </Beat>
              </div>
            );
          })}

          {/* Bookend draw: o singură bară 8 px, scaleX din nodul de start. */}
          <div
            aria-hidden
            style={{
              position: "absolute",
              left: x0,
              top: AXIS_Y - 4,
              width: Math.max(0, x1 - x0),
              height: 8,
              borderRadius: 4,
              background: `linear-gradient(90deg, ${B.pink}, ${B.magenta})`,
              transformOrigin: "0 50%",
              scale: `${draw} 1`,
            }}
          />
          <Node x={x0} at={10} color={B.pink} />
          <Node x={x1} at={68} color={B.magenta} />

          {/* Finalul: aliniat la dreapta pe x 1008. */}
          <div style={{ position: "absolute", left: PAD, top: 968, width: AXIS_W, textAlign: "right" }}>
            <Line at={64} style={{ ...TYPE.meta, color: alpha(ink, 0.75) }}>
              Ultimul set
            </Line>
            <div style={{ marginTop: 20, display: "flex", justifyContent: "flex-end" }}>
              <Hero text={f.last.artist} kind="name" {...nameFit(f.last.artist)} minSize={nameFit(f.last.artist).size} color={ink} at={68} />
            </div>
            <Beat at={76} style={{ marginTop: 24 }}>
              <p style={{ ...TYPE.meta, fontSize: 48, color: alpha(ink, 0.8) }}>
                {f.last.lineup && <span style={{ color: alpha(ink, 0.56) }}>ora din program · </span>}
                {f.last.when}
              </p>
            </Beat>
          </div>

          {kicker && (
            <Beat at={96} style={{ position: "absolute", left: PAD, top: 1430, width: AXIS_W }}>
              <p style={{ ...TYPE.lead, color: ink }}>
                {kicker.lead}
                <span style={{ color: B.pink, fontWeight: 700 }}>{kicker.hi}</span>.
              </p>
            </Beat>
          )}
        </>
      )}

      <Footer ink={ink} mark={c.mark} festival={x.festival} />
    </>
  );
}
