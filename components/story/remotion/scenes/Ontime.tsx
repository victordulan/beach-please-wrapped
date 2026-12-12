"use client";

// design-v2 §6.6 „De la primul minut” (ontime): wash pink, cerneală night, accent plum. Deschidere COLD.
// Eroul „11 din 13”, apoi „Snap to line”: punctele seturilor intră din dreapta și se aliniază (hit-urile trec pe plum),
// iar setul cel mai punctual se așază pe axa timpului, lângă „ora din program”. Date: x.ontime (hits, eligible, best).
// Fără deltele fiecărui set (nu sunt în StoryExtras): pe axă stă doar cel mai punctual set, cu delta lui reală.
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dNum, TYPE } from "@/lib/brand";
import { springAt } from "@/lib/motion";
import { Beat, Eyebrow, Field, Hero, Line, Spot } from "../kit";
import { Footer, PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

const W = 1080;
const ONTIME_MIN = 10;
const MAX_DOTS = 13;

// Axa timpului (spec §6.6): start la x 380, 36 px pe minut, zona de 10 minute până la x 740; puncte clamp 96–1000.
const AX_START = 380;
const PX_MIN = 36;
const AX_MIN_X = 96;
const AX_MAX_X = 1000;

const minuteWord = (n: number) => (n === 1 ? "un minut" : n < 20 ? `${n} minute` : `${n} de minute`);

function kickerOf(best: { artist: string; delta: number }): string {
  const d = best.delta;
  if (d === 0) return `La ${best.artist}, prima poză e fix de la ora din program.`;
  if (d < 0) return `La ${best.artist}, prima poză e cu ${minuteWord(-d)} înainte de ora din program.`;
  return `La ${best.artist}, prima poză e la ${minuteWord(d)} după ora din program.`;
}

/** Punctele seturilor: intră din dreapta (x 1000, opacitate .3) și se aliniază; hit-urile trec pe plum. */
function DotRow({ hits, eligible, y }: { hits: number; eligible: number; y: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const n = Math.min(eligible, MAX_DOTS);
  // dacă sunt mai multe seturi decât puncte, păstrăm proporția (fără să inventăm cifre: eticheta rămâne hits din eligible)
  const lit = eligible > MAX_DOTS ? Math.round((hits / eligible) * n) : hits;
  const size = 48;
  const step = n > 1 ? Math.min(72, (W - 2 * PAD - size) / (n - 1)) : 0;
  return (
    <div aria-hidden style={{ position: "absolute", left: PAD, top: y, width: W - 2 * PAD, height: size }}>
      {Array.from({ length: n }, (_, k) => {
        const start = 44 + k * 2;
        const p = reduced ? 1 : springAt(frame, fps, "smooth", start);
        const x0 = AX_MAX_X - PAD - size; // pornesc toate din dreapta
        const x1 = k * step;
        const x = x0 + (x1 - x0) * p;
        const op = Math.min(1, Math.max(0, p) * 1.4);
        const on = k < lit ? Math.min(1, Math.max(0, (frame - (start + 10)) / 8)) : 0;
        return (
          <div key={k} style={{ position: "absolute", left: 0, top: 0, translate: `${x.toFixed(2)}px 0`, width: size, height: size, opacity: op }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: size / 2, background: alpha(B.night, 0.16) }} />
            <div style={{ position: "absolute", inset: 0, borderRadius: size / 2, background: B.plum, opacity: reduced && k < lit ? 1 : on }} />
          </div>
        );
      })}
    </div>
  );
}

/** Axa timpului: linia de start („ora din program”), zona de 10 minute și punctul celui mai punctual set, la delta lui. */
function Axis({ best, y }: { best?: { at: string; delta: number }; y: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const H = 120; // înălțimea benzii
  const mid = y + H / 2;
  const zoneEnd = AX_START + ONTIME_MIN * PX_MIN;
  const dot = 40;
  const target = best ? Math.min(AX_MAX_X, Math.max(AX_MIN_X, AX_START + PX_MIN * best.delta)) : AX_START;
  const p = reduced ? 1 : springAt(frame, fps, "smooth", 50);
  const cx = AX_MAX_X + (target - AX_MAX_X) * p;
  const inZone = best != null && Math.abs(best.delta) <= ONTIME_MIN;
  const toPlum = inZone ? Math.min(1, Math.max(0, (frame - 66) / 8)) : 0;
  const labelP = reduced ? 1 : springAt(frame, fps, "smooth", 84);
  const zoneIn = reduced ? 1 : springAt(frame, fps, "smooth", 36);
  // eticheta orei: centrată pe punct, dar în interiorul marginilor
  const labelW = 140;
  const labelX = Math.min(W - PAD - labelW, Math.max(PAD, target - labelW / 2));
  return (
    <>
      {/* pista */}
      <div aria-hidden style={{ position: "absolute", left: AX_MIN_X, top: mid - 1, width: AX_MAX_X - AX_MIN_X, height: 2, background: alpha(B.night, 0.2), opacity: zoneIn }} />
      {/* zona de 10 minute */}
      <div aria-hidden style={{ position: "absolute", left: AX_START, top: y, width: zoneEnd - AX_START, height: H, borderRadius: 20, background: alpha(B.night, 0.08), transformOrigin: "0 50%", scale: `${Math.min(1, zoneIn).toFixed(4)} 1` }} />
      {/* linia de start */}
      <div aria-hidden style={{ position: "absolute", left: AX_START - 1, top: y - 28, width: 2, height: H + 56, background: alpha(B.night, 0.4), opacity: zoneIn }} />
      {/* etichete: „ora din program” sub linia de start, „10 min” în colțul zonei */}
      <div style={{ ...TYPE.floor, position: "absolute", left: AX_START - 1, top: y + H + 40, color: alpha(B.night, 0.72), whiteSpace: "nowrap", opacity: Math.min(1, zoneIn) }}>
        ora din program
      </div>
      <div style={{ ...TYPE.floor, position: "absolute", left: AX_START, width: zoneEnd - AX_START - 20, top: y + H - 58, textAlign: "right", color: alpha(B.night, 0.72), whiteSpace: "nowrap", opacity: Math.min(1, zoneIn) }}>
        10 min
      </div>
      {best && (
        <>
          <div
            aria-hidden
            style={{ position: "absolute", left: 0, top: mid - dot / 2, width: dot, height: dot, translate: `${(cx - dot / 2).toFixed(2)}px 0`, opacity: Math.min(1, Math.max(0, p) * 1.4) }}
          >
            <div style={{ position: "absolute", inset: 0, borderRadius: dot / 2, background: B.night }} />
            <div style={{ position: "absolute", inset: 0, borderRadius: dot / 2, background: B.plum, opacity: reduced && inZone ? 1 : toPlum }} />
          </div>
          <div
            style={{
              ...TYPE.meta,
              fontWeight: 700,
              position: "absolute",
              left: labelX,
              width: labelW,
              top: y - 84,
              textAlign: "center",
              color: B.night,
              opacity: Math.min(1, labelP),
              translate: `0 ${((1 - labelP) * 16).toFixed(2)}px`,
            }}
          >
            {best.at}
          </div>
        </>
      )}
    </>
  );
}

export function OntimeScene({ c, x }: SceneProps) {
  const o = x.ontime;
  const ink = B.night;
  const ink2 = alpha(B.night, 0.72);
  const hits = o?.hits ?? 0;
  const eligible = o?.eligible ?? 0;
  const hitsT = String(hits);
  const eligT = String(eligible);
  // rândul eroului: două cifre D-NUM + „din”; micșorăm dacă nu încape în 936
  const digits = hitsT.length + eligT.length;
  const size = digits <= 4 ? 360 : digits <= 5 ? 300 : 240;
  const best = o?.best;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <Spot color={B.white} opacity={0.35} x={300} y={500} r={620} at={0} />

      <Eyebrow at={0} color={ink2} dotColor={B.plum}>
        De la primul minut
      </Eyebrow>

      {o ? (
        <>
          {/* eroul: „11 din 13” pe aceeași linie de bază */}
          <div style={{ position: "absolute", left: PAD - 8, top: 372, display: "flex", alignItems: "flex-end", gap: 28 }}>
            <Hero text={hitsT} at={2} size={size} color={ink} />
            <Line at={8} style={{ ...TYPE.lead, color: ink2, paddingBottom: Math.round(size * 0.02) }}>
              din
            </Line>
            <Line at={6} pad="num" style={{ ...dNum(size), color: alpha(B.night, 0.72), whiteSpace: "nowrap" }}>
              {eligT}
            </Line>
          </div>

          <Line at={16} style={{ ...TYPE.lead, color: ink, position: "absolute", left: PAD, top: 690, width: W - 2 * PAD }}>
            {"seturi: prima poză,\nîn primele 10 minute."}
          </Line>

          <DotRow hits={hits} eligible={eligible} y={900} />

          <Axis best={best} y={1110} />

          <div style={{ position: "absolute", left: PAD, top: 1360, width: W - 2 * PAD, display: "flex", flexDirection: "column", gap: 20 }}>
            {best && (
              <Beat at={96}>
                <p style={{ ...TYPE.body, color: ink, textWrap: "pretty" }}>{kickerOf(best)}</p>
              </Beat>
            )}
            <Beat at={100}>
              <p style={{ ...TYPE.floor, color: ink2 }}>Doar seturile cu oră confirmată în program.</p>
            </Beat>
          </div>
        </>
      ) : (
        <Line at={6} style={{ ...TYPE.statement, color: ink, position: "absolute", left: PAD, top: 380, width: W - 2 * PAD }}>
          Nu avem destule seturi cu oră confirmată.
        </Line>
      )}

      <Footer ink={c.ink} mark={c.mark} festival={x.festival} />
    </AbsoluteFill>
  );
}
