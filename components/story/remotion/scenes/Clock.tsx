"use client";

// design-v2 „Ora ta de vârf” (clock), spec §6.11: magenta, cerneală night, card radial (totul centrat).
// Eroul „23:00” sus; cadranul de 24 h cu petale (minute la concerte pe oră); acul mătură orele concertelor
// (f30–100, TIME), fiecare petală crește când trece acul (snappy); la f104 acul dispare și petala de vârf devine albă.
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, FONT_TEXT, TYPE } from "@/lib/brand";
import { FESTIVAL } from "@/lib/festival";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import { Footer, clamp, useReducedMotion } from "../primitives";
import { Beat, Field, Hero, Line, Spot } from "../kit";
import type { SceneProps } from "./shared";

const W = 1080;
const CX = 540;
const CY = 980; // spec: 1000; urcat 20 px ca „12” să nu atingă textul de dedesubt
const RING = 340;
const LABEL_R = 384;
const P_START = 140; // petalele pornesc de aici (spec r 150; 24 × 32 px încap fără să se atingă la bază)
const P_W = 32;
const P_MIN = 24;
const P_MAX = 172; // capătul maxim: r 312, în interiorul inelului și al gradațiilor
const SWEEP: readonly [number, number] = [30, 100];
const PEAK_AT = 104;

const START_H = FESTIVAL.dayStartHour ?? 12;
// orele în ordinea zilei de festival (12 → 23 → 00 → 11), ca acul să meargă de la primul la ultimul set
const ORDER = Array.from({ length: 24 }, (_, k) => (START_H + k) % 24);

const rad = (deg: number) => ((deg - 90) * Math.PI) / 180; // 0° = sus, în sensul acelor
const at = (deg: number, r: number) => [CX + r * Math.cos(rad(deg)), CY + r * Math.sin(rad(deg))] as const;

export function ClockScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const k = x.clock;
  const ink = c.ink; // night
  const byHour = k && k.byHour.length === 24 ? k.byHour : Array<number>(24).fill(0);
  const max = Math.max(1, ...byHour);
  const peakH = k ? Number.parseInt(k.peakHour, 10) : NaN;

  // fereastra acului: de la prima la ultima oră cu minute, în ordinea festivalului
  const idx = ORDER.map((h, i) => (byHour[h] > 0 ? i : -1)).filter((i) => i >= 0);
  const first = idx.length ? idx[0] : 0;
  const last = idx.length ? idx[idx.length - 1] : 0;
  const a0 = ORDER[first] * 15;
  const span = (last - first + 1) * 15;
  const sweepP = (f: number) => interpolate(f, SWEEP, [0, 1], { ...clamp, easing: EASE.time });
  const handDeg = a0 + span * sweepP(frame);
  // cadrul la care acul trece prin mijlocul petalei (inversăm easing-ul prin eșantionare)
  const passFrame = (h: number) => {
    const i = ORDER.indexOf(h);
    const target = ((i - first + 0.5) * 15) / span;
    for (let f = SWEEP[0]; f <= SWEEP[1]; f++) if (sweepP(f) >= target) return f;
    return SWEEP[1];
  };

  const dialIn = reduced ? fadeAt(frame, fps, 18) : springAt(frame, fps, "smooth", 18, true);
  const handOn = reduced ? 0 : Math.min(dialIn, interpolate(frame, [PEAK_AT, PEAK_AT + 8], [1, 0], clamp));
  const peakOn = reduced ? fadeAt(frame, fps, PEAK_AT) : springAt(frame, fps, "smooth", PEAK_AT, true);

  const pct = k?.afterMidnightPct ?? 0;
  const lead = !k
    ? null
    : pct >= 100
      ? "Tot timpul la concerte a fost după miezul nopții."
      : pct <= 0
        ? "Niciun minut de concert după miezul nopții."
        : `${pct}% din timpul la concerte a fost după miezul nopții.`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <Spot color={B.pink} opacity={0.5} x={CX} y={CY} r={620} at={14} />

      {/* eyebrow centrat (card radial: o singură aliniere) */}
      <div style={{ position: "absolute", left: 0, top: 260, width: W, display: "flex", justifyContent: "center" }}>
        <Beat at={4} y={16}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, ...TYPE.eyebrow, color: alpha(ink, 0.72) }}>
            <span style={{ width: 20, height: 20, borderRadius: 10, background: ink, flexShrink: 0 }} />
            <span>Ora ta de vârf</span>
          </div>
        </Beat>
      </div>

      {/* eroul */}
      <div style={{ position: "absolute", left: 0, top: 330, width: W, textAlign: "center" }}>
        <Hero text={k ? k.peakHour : "–"} kind="num" size={280} at={10} color={ink} />
      </div>

      {/* cadranul */}
      <svg aria-hidden width={W} height={1920} viewBox={`0 0 ${W} 1920`} style={{ position: "absolute", left: 0, top: 0 }}>
        <g style={{ opacity: dialIn, transformOrigin: `${CX}px ${CY}px`, scale: (0.94 + 0.06 * dialIn).toFixed(4) }}>
          <circle cx={CX} cy={CY} r={RING} fill="none" stroke={alpha(ink, 0.24)} strokeWidth={4} />
          <circle cx={CX} cy={CY} r={P_START - 22} fill={alpha(ink, 0.08)} />
          {Array.from({ length: 24 }, (_, h) => {
            const major = h % 6 === 0;
            const [x1, y1] = at(h * 15, RING - (major ? 30 : 18));
            const [x2, y2] = at(h * 15, RING - 6);
            return <line key={h} x1={x1} y1={y1} x2={x2} y2={y2} stroke={alpha(ink, major ? 0.6 : 0.3)} strokeWidth={major ? 6 : 4} strokeLinecap="round" />;
          })}
          {[0, 6, 12, 18].map((h) => {
            const [lx, ly] = at(h * 15, LABEL_R);
            return (
              <text key={h} x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fill={alpha(ink, 0.72)} style={{ fontFamily: FONT_TEXT, fontWeight: 700, fontSize: 36, fontVariantNumeric: "tabular-nums" }}>
                {String(h).padStart(2, "0")}
              </text>
            );
          })}
        </g>

        {/* sectorul „după miezul nopții” (00 → sfârșitul zilei de festival): leagă cadranul de propoziție */}
        {k && pct > 0 && (() => {
          const end = (FESTIVAL.dayEndHour ?? 8) * 15;
          const [ox0, oy0] = at(0, RING - 4);
          const [ox1, oy1] = at(end, RING - 4);
          const [ix1, iy1] = at(end, P_START - 22);
          const [ix0, iy0] = at(0, P_START - 22);
          const big = end > 180 ? 1 : 0;
          const d = `M${ox0} ${oy0} A${RING - 4} ${RING - 4} 0 ${big} 1 ${ox1} ${oy1} L${ix1} ${iy1} A${P_START - 22} ${P_START - 22} 0 ${big} 0 ${ix0} ${iy0} Z`;
          const on = reduced ? fadeAt(frame, fps, 106) : springAt(frame, fps, "smooth", 106, true);
          return <path d={d} fill={alpha(ink, 0.1)} opacity={on} />;
        })()}

        {/* petalele */}
        {byHour.map((v, h) => {
          if (v <= 0) return null;
          const len = P_MIN + ((P_MAX - P_MIN) * v) / max;
          const pf = passFrame(h);
          const g = reduced ? fadeAt(frame, fps, pf) : springAt(frame, fps, "snappy", pf);
          const shown = reduced ? len : Math.max(0, len * g);
          const isPeak = h === peakH;
          return (
            <g key={h} transform={`rotate(${h * 15 + 7.5} ${CX} ${CY})`} opacity={reduced ? g : Math.min(1, g * 3)}>
              <rect x={CX - P_W / 2} y={CY - P_START - shown} width={P_W} height={shown} rx={P_W / 2} fill={alpha(ink, 0.72)} />
              {isPeak && <rect x={CX - P_W / 2} y={CY - P_START - shown} width={P_W} height={shown} rx={P_W / 2} fill={B.white} opacity={peakOn} />}
            </g>
          );
        })}

        {/* acul */}
        {handOn > 0 && (
          <g transform={`rotate(${handDeg.toFixed(3)} ${CX} ${CY})`} opacity={handOn}>
            <line x1={CX} y1={CY + 28} x2={CX} y2={CY - RING + 36} stroke={ink} strokeWidth={4} strokeLinecap="round" />
          </g>
        )}
        <circle cx={CX} cy={CY} r={12} fill={ink} opacity={dialIn} />
      </svg>

      {/* lead + meta, centrate */}
      {lead && (
        <div style={{ position: "absolute", left: 96, top: 1410, width: W - 192, textAlign: "center" }}>
          <Line at={108} style={{ ...TYPE.body, color: ink, textWrap: "balance" }}>{lead}</Line>
        </div>
      )}
      {k && (
        <div style={{ position: "absolute", left: 72, top: 1558, width: W - 144, textAlign: "center" }}>
          <Beat at={118} y={16}>
            <p style={{ ...TYPE.floor, color: alpha(ink, 0.85) }}>Din orele seturilor tale, adunate pe toate zilele.</p>
          </Beat>
        </div>
      )}

      <Footer ink={ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </AbsoluteFill>
  );
}
