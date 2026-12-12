"use client";

// design-v2 §6.11 „Ora ta de vârf” (clock): magenta, cerneală night, card radial (totul centrat).
// Eroul „23:00” sus; cadranul de 24 h cu petale (minute la concerte pe oră); acul mătură orele concertelor
// (f22–80, TIME), fiecare petală crește când trece acul (snappy); la f84 acul se stinge și petala de vârf devine albă.
// Fundal viu (spec §1.0): Field-ul cardului + o lumină moale care continuă să se rotească în cadran după ac.
// Textul și petalele aterizează și stau (gata pe la f110); apoi doar fundalul respiră până la cue.
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, FONT_TEXT, TYPE } from "@/lib/brand";
import { FESTIVAL } from "@/lib/festival";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import { Beat, Field, Hero, Line } from "../kit";
import { clamp, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

const W = 1080;
const CX = 540;
// spec: centrul la 1000, etichetele la r 380. Aici 978 și 378: aer egal (~45 px) între cifrele eroului și „00”, și
// între „12” și propoziția de dedesubt (la 1404); meta se termină la ~1596, în zona de conținut.
const CY = 978;
const RING = 340;
const LABEL_R = 378;
const LEAD_Y = 1404;
const P_START = 140; // petalele pornesc de aici (spec r 150; 24 × 32 px încap fără să se atingă la bază)
const P_W = 32;
const P_MIN = 24;
const P_MAX = 172; // capătul maxim: r 312, în interiorul inelului și al gradațiilor

// ── Cadrele (30 fps; cardul are 165, cue-ul ocupă ultimele 9) ──
const AT = {
  eyebrow: 0,
  hero: 6, // arcul hero: singura depășire a cardului
  dial: 14,
  sweep: [22, 80] as const, // acul: TIME
  peak: 84, // acul se stinge, petala de vârf devine albă
  sector: 88,
  lead: 90,
  meta: 96,
  glow: 84, // lumina care continuă să se rotească (fundal viu)
} as const;
// Lumina care se rotește în cadran după ac: o felie moale, simetrică (fără muchia tare a unui radar, care se citea ca
// un al doilea sector de date), slabă (alb .07) și lentă: o rotație la 8 s.
const GLOW_PERIOD = 240;
const GLOW_HALF = 36; // jumătatea feliei, în grade
const GLOW_BG = `conic-gradient(from 0deg, ${alpha(B.white, 0)} 0deg, ${alpha(B.white, 0.035)} ${GLOW_HALF / 2}deg, ${alpha(B.white, 0.07)} ${GLOW_HALF}deg, ${alpha(B.white, 0.035)} ${GLOW_HALF * 1.5}deg, ${alpha(B.white, 0)} ${GLOW_HALF * 2}deg, ${alpha(B.white, 0)} 360deg)`;
// „a” nu rămâne singur la capăt de rând
const NB = " ";

const START_H = FESTIVAL.dayStartHour ?? 12;
// orele în ordinea zilei de festival (12 → 23 → 00 → 11), ca acul să meargă de la primul la ultimul set
const ORDER = Array.from({ length: 24 }, (_, k) => (START_H + k) % 24);

const rad = (deg: number) => ((deg - 90) * Math.PI) / 180; // 0° = sus, în sensul acelor
const at = (deg: number, r: number) => [CX + r * Math.cos(rad(deg)), CY + r * Math.sin(rad(deg))] as const;

export function ClockScene({ c, x }: SceneProps) {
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
  const sweepP = (f: number) => interpolate(f, AT.sweep, [0, 1], { ...clamp, easing: EASE.time });
  const handDeg = a0 + span * sweepP(frame);
  // cadrul la care acul trece prin mijlocul petalei (inversăm easing-ul prin eșantionare)
  const passFrame = (h: number) => {
    const i = ORDER.indexOf(h);
    const target = ((i - first + 0.5) * 15) / span;
    for (let f = AT.sweep[0]; f <= AT.sweep[1]; f++) if (sweepP(f) >= target) return f;
    return AT.sweep[1];
  };

  const dialIn = reduced ? fadeAt(frame, fps, AT.dial) : springAt(frame, fps, "smooth", AT.dial, true);
  const handOn = reduced ? 0 : Math.min(dialIn, interpolate(frame, [AT.peak, AT.peak + 8], [1, 0], clamp));
  const peakOn = reduced ? fadeAt(frame, fps, AT.peak) : springAt(frame, fps, "smooth", AT.peak, true);
  // lumina care se rotește după ac: pornește din poziția acului, în același sens, o rotație la 4 s
  const glowOn = reduced ? 0 : interpolate(frame, [AT.glow, AT.glow + 20], [0, 1], { ...clamp, easing: EASE.time });
  const glowDeg = a0 + span + (360 * Math.max(0, frame - AT.glow)) / GLOW_PERIOD;

  const pct = k?.afterMidnightPct ?? 0;
  const lead = !k
    ? null
    : pct >= 100
      ? `Tot timpul la concerte a${NB}fost după miezul nopții.`
      : pct <= 0
        ? "Niciun minut de concert după miezul nopții."
        : `${pct}% din timpul la concerte a${NB}fost după miezul nopții.`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />

      {/* eyebrow centrat (card radial: o singură aliniere) */}
      <div style={{ position: "absolute", left: 0, top: 260, width: W, display: "flex", justifyContent: "center" }}>
        <Line at={AT.eyebrow}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, ...TYPE.eyebrow, color: alpha(ink, 0.72) }}>
            <span style={{ width: 20, height: 20, borderRadius: 10, background: ink, flexShrink: 0 }} />
            <span>Ora ta de vârf</span>
          </div>
        </Line>
      </div>

      {/* eroul */}
      <div style={{ position: "absolute", left: 0, top: 330, width: W, display: "flex", justifyContent: "center" }}>
        <Hero text={k ? k.peakHour : "–"} kind="num" size={280} at={AT.hero} color={ink} />
      </div>

      {/* lumina care se rotește în cadran (fundal viu): con moale, alb, doar rotate + opacitate */}
      {glowOn > 0 && (
        <div
          aria-hidden
          style={{
            position: "absolute",
            left: CX - RING,
            top: CY - RING,
            width: 2 * RING,
            height: 2 * RING,
            borderRadius: "50%",
            background: GLOW_BG,
            rotate: `${(glowDeg - GLOW_HALF).toFixed(2)}deg`,
            opacity: glowOn,
          }}
        />
      )}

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
              <text key={h} x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fill={alpha(ink, 0.72)} style={{ fontFamily: FONT_TEXT, fontWeight: 700, fontSize: 38, fontVariantNumeric: "tabular-nums" }}>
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
          const on = reduced ? fadeAt(frame, fps, AT.sector) : springAt(frame, fps, "smooth", AT.sector, true);
          return <path d={d} fill={alpha(ink, 0.1)} opacity={on} />;
        })()}

        {/* petalele */}
        {byHour.map((v, h) => {
          if (v <= 0) return null;
          const len = P_MIN + ((P_MAX - P_MIN) * v) / max;
          const pf = passFrame(h);
          const g = reduced ? fadeAt(frame, fps, pf) : springAt(frame, fps, "snappy", pf, true);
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

      {/* lead + meta, centrate, una sub alta (meta la 16 px sub lead) */}
      {k && (
        <div style={{ position: "absolute", left: 72, top: LEAD_Y, width: W - 144, textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
          {lead && <Line at={AT.lead} style={{ ...TYPE.body, color: ink, textWrap: "balance", maxWidth: W - 192 }}>{lead}</Line>}
          <Beat at={AT.meta} y={12}>
            <p style={{ ...TYPE.floor, color: alpha(ink, 0.85) }}>Din orele seturilor tale, adunate pe toate zilele.</p>
          </Beat>
        </div>
      )}
    </AbsoluteFill>
  );
}
