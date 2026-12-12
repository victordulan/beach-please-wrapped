"use client";

// Instrumentul din Mosh Mode: un VU-metru cu LED-uri pe 240°, în benzile scalei HEAT (rece → maxim), ca la un
// pupitru de sunet. Benzile au aceleași praguri ca cifra, ca /stage și ca story-ul.
// Același desen pe toate ecranele: înainte de pit arată scala întreagă (ce urmează să umpli), în pit se aprinde
// până la scorul live, la final până la scorul păstrat. Cifra stă în mijloc, ca la un aparat de măsură.
import type { ReactNode } from "react";
import { HEAT } from "@/lib/brand";

const N = 6 * 7; // LED-uri: 6 pe fiecare treaptă HEAT
const SWEEP = 240; // grade, cu golul jos
const CX = 200;
const CY = 200;
const R_OUT = 190;
const R_IN = 150;
const R_TICK = 128; // cifrele scalei, în interiorul inelului
const TOP = -16; // loc pentru semnul recordului, deasupra inelului
// #28: la 0 și la 100 vârful rotunjit al semnului coboară până la y ≈ 303,3 (CY + 204·cos 60° + 2,5); cu 312 jos
// era tăiat. 324 lasă ~5 unități. viewBox-ul e acum 432 × 324, adică exact 4:3 (app/mosh/page.tsx se bazează pe asta).
const H = 324;
const PAD = 16; // semnul recordului iese din inel și în lateral (la ±90°: x între −6,5 și 406,5)

/** Culoarea scorului pe treptele HEAT (aceleași praguri ca pe /stage și în story). */
export function heatStep(score: number): string {
  return HEAT[Math.max(0, Math.min(HEAT.length - 1, Math.floor((score / 100) * HEAT.length)))];
}

/**
 * Culoarea cifrei: treptele reci (albastru, violet) nu se citesc pe noapte, deci până la roz cifra rămâne albă.
 * Contrast ≥ 3:1 pentru text mare pe #001030.
 */
export function scoreInk(score: number): string {
  return Math.floor((score / 100) * HEAT.length) >= 3 ? heatStep(score) : "#FFFFFF";
}

const rad = (deg: number) => ((deg - 90) * Math.PI) / 180; // 0° = sus
const pt = (r: number, deg: number) => [CX + r * Math.cos(rad(deg)), CY + r * Math.sin(rad(deg))] as const;
const angleOf = (v: number) => -SWEEP / 2 + (Math.max(0, Math.min(100, v)) / 100) * SWEEP;

const STEP = SWEEP / N;
const GAP = 1.6; // grade între LED-uri
const SEGMENTS = Array.from({ length: N }, (_, i) => {
  const a0 = -SWEEP / 2 + i * STEP + GAP / 2;
  const a1 = a0 + STEP - GAP;
  const [x0, y0] = pt(R_OUT, a0);
  const [x1, y1] = pt(R_OUT, a1);
  const [x2, y2] = pt(R_IN, a1);
  const [x3, y3] = pt(R_IN, a0);
  const f = (n: number) => n.toFixed(2);
  return {
    d: `M${f(x0)} ${f(y0)}A${R_OUT} ${R_OUT} 0 0 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${R_IN} ${R_IN} 0 0 0 ${f(x3)} ${f(y3)}Z`,
    color: heatStep(((i + 0.5) / N) * 100),
    at: ((i + 0.5) / N) * 100, // LED-ul se aprinde când scorul trece de mijlocul lui
  };
});

const TICKS = [0, 25, 50, 75, 100];

export function HeatGauge({
  value,
  marker,
  ticks = false,
  intro = false,
  children,
  className = "",
  label,
}: {
  /** null = previzualizare: toată scala aprinsă. Altfel, LED-urile până la scor. */
  value: number | null;
  /** semn alb în afara inelului (ex. recordul tău) */
  marker?: number | null;
  /** cifrele 0 / 25 / 50 / 75 / 100 în interiorul inelului */
  ticks?: boolean;
  /** scala se aprinde o dată, de la rece la maxim (doar la încărcare; nu și cu reduce motion) */
  intro?: boolean;
  /** ce stă în mijloc (cifra) */
  children?: ReactNode;
  className?: string;
  /** descrierea pentru cititorul de ecran; fără ea, desenul e decorativ */
  label?: string;
}) {
  const ms = Math.round(900 / N);
  const m = marker != null && marker > 0 ? angleOf(marker) : null;
  return (
    <div className={`relative @container ${className}`}>
      <svg
        viewBox={`${-PAD} ${TOP} ${400 + 2 * PAD} ${H}`}
        className="block w-full"
        role={label ? "img" : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        {SEGMENTS.map((s, i) => {
          const on = value === null || value > s.at;
          return (
            <path
              key={i}
              d={s.d}
              fill={s.color}
              // previzualizarea: o singură aprindere, LED cu LED (~0,9 s), apoi nimic nu se mai mișcă.
              // În CSS (motion-safe), nu în JS: pornește din prima randare (și din HTML-ul de pe server), fără clipire,
              // iar cu reduce motion scala apare direct.
              className={intro ? "motion-safe:animate-[fade-in_260ms_cubic-bezier(0.23,1,0.32,1)_backwards]" : undefined}
              style={{
                opacity: on ? 1 : 0.16,
                transition: "opacity var(--dur-press) var(--ease)",
                animationDelay: intro ? `${120 + i * ms}ms` : undefined,
              }}
            />
          );
        })}
        {ticks &&
          TICKS.map((t) => {
            const [x, y] = pt(R_TICK, angleOf(t));
            return (
              <text
                key={t}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="rgb(255 255 255 / 0.48)"
                style={{ font: "600 17px var(--font-text), system-ui, sans-serif", fontVariantNumeric: "tabular-nums" }}
              >
                {t}
              </text>
            );
          })}
        {m !== null && (
          <g transform={`rotate(${m} ${CX} ${CY})`}>
            <rect x={CX - 2.5} y={CY - R_OUT - 14} width="5" height={R_OUT - R_IN + 20} rx="2.5" fill="#fff" />
          </g>
        )}
      </svg>
      {children && (
        <div
          className="absolute inset-x-0 flex -translate-y-1/2 flex-col items-center text-center"
          style={{ top: `${((CY - TOP) / H) * 100}%` }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
