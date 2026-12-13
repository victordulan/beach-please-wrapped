"use client";

// 13 dec: „Vârsta ta muzicală” (musicage), ca „listening age” de la Spotify. Night, cerneală albă, accent lime.
// Momentul memorabil e unul singur: cifra vârstei se rotește ca o ruletă (Odometer, fiecare coloană trece prin 9 cifre)
// și aterizează pe arcul hero. Sub ea, axa anilor: un punct pentru fiecare set la care ai stat (mărimea = minutele),
// pus pe anul pieselor lui; markerul lime arată anul tău mediu. Datele vin din x.musicAge (lib/musicAge, data/).
// 195 de cadre: mișcarea se termină pe la f125, restul e timp de citit; cue-ul chrome-ului începe la f186.
import { memo, useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, TYPE } from "@/lib/brand";
import { plural } from "@/lib/crew";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import { Beat, Capsule, Eyebrow, Field, Hero, heroNumSize, Line, Odometer, Spot } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import type { SceneProps, StoryExtras } from "./shared";

const W = 1080;
const RIGHT = W - PAD;
const CONTENT_W = W - 2 * PAD;

/** Cadrele (grila de 15 la 120 BPM). */
const AT = {
  eyebrow: 0,
  hero: 6, // ruleta: o coloană la 3 cadre, arcul hero
  statement: 45,
  note: 51,
  axis: 57, // linia se desenează de la stânga
  dots: 63, // câte un punct la 2 cadre
  dotStep: 2,
  marker: 96,
  oldest: 105,
  newest: 108,
  era: 120,
} as const;

// ── Geometrie (px de compoziție) ──
const HERO_TOP = 330;
const AXIS_Y = 1300;
const DOTS_TOP = 1100;
const AXIS_X0 = PAD + 24;
const AXIS_X1 = RIGHT - 24;
const R_MIN = 10;
const R_MAX = 24;
const NOW = 2026;

type Age = NonNullable<StoryExtras["musicAge"]>;

/** Domeniul axei: de la cel mai vechi an (rotunjit în jos la 5), măcar 10 ani, până la 2026. */
function domainOf(a: Age): [number, number] {
  const lo0 = Math.floor(Math.min(a.oldest.year, a.year) / 5) * 5;
  const lo = Math.min(lo0, NOW - 10);
  return [Math.max(1960, lo), NOW];
}

/** Punctele: x după an, raza după minute, stivuite pe verticală când cad pe același loc. */
function dotsOf(a: Age, lo: number, hi: number) {
  const xOf = (y: number) => AXIS_X0 + ((y - lo) / (hi - lo)) * (AXIS_X1 - AXIS_X0);
  const max = Math.max(1, ...a.sets.map((s) => s.minutes));
  const stacks: { x: number; top: number }[] = [];
  return a.sets.slice(0, 24).map((s) => {
    const r = Math.round(R_MIN + (R_MAX - R_MIN) * Math.sqrt(Math.max(0, s.minutes) / max));
    const x = xOf(s.year);
    // stiva: punctele care s-ar atinge pe orizontală urcă una peste alta (cel mult până la DOTS_TOP)
    let bottom = AXIS_Y - 20;
    for (const st of stacks) if (Math.abs(st.x - x) < 2 * R_MAX) bottom = Math.min(bottom, st.top - 8);
    const cy = Math.max(DOTS_TOP + r, bottom - r);
    stacks.push({ x, top: cy - r });
    return { x, cy, r };
  });
}

/** Ruleta: fiecare cifră pornește de la (d + 1) mod 10, deci coloana trece prin 9 cifre până la cea finală. */
const spinFrom = (to: string) => [...to].map((ch) => (/\d/.test(ch) ? String((Number(ch) + 1) % 10) : ch)).join("");

const Axis = memo(function Axis({ lo, hi, mark, ink }: { lo: number; hi: number; mark: number; ink: string }) {
  const xOf = (y: number) => AXIS_X0 + ((y - lo) / (hi - lo)) * (AXIS_X1 - AXIS_X0);
  const step = hi - lo > 30 ? 10 : 5;
  const ticks: number[] = [];
  for (let y = Math.ceil(lo / step) * step; y <= hi; y += step) ticks.push(y);
  const mx = xOf(mark);
  return (
    <>
      {ticks.map((y) => {
        const x = xOf(y);
        // eticheta de lângă markerul tău (anul mediu) se ascunde: acolo stă anul tău, în lime
        const hide = Math.abs(x - mx) < 90;
        return (
          <div key={y}>
            <div style={{ position: "absolute", left: x - 1, top: AXIS_Y - 10, width: 2, height: 20, background: alpha(ink, 0.4) }} />
            {!hide && (
              <p style={{ ...TYPE.floor, position: "absolute", left: x - 60, top: AXIS_Y + 22, width: 120, textAlign: "center", color: alpha(ink, 0.6), fontVariantNumeric: "tabular-nums" }}>{y}</p>
            )}
          </div>
        );
      })}
    </>
  );
});

export function MusicAgeScene({ c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();
  const a = x.musicAge;
  const ink = c.ink;
  const lime = B.lime;

  const geo = useMemo(() => {
    if (!a) return null;
    const [lo, hi] = domainOf(a);
    return { lo, hi, dots: dotsOf(a, lo, hi), mx: AXIS_X0 + ((a.year - lo) / (hi - lo)) * (AXIS_X1 - AXIS_X0) };
  }, [a]);

  if (!a || !geo) {
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <Field css={c.css} />
        <Eyebrow at={0} color={alpha(ink, 0.72)} dotColor={lime}>Vârsta ta muzicală</Eyebrow>
      </AbsoluteFill>
    );
  }

  const age = String(a.age);
  const size = heroNumSize(age);
  const heroBottom = HERO_TOP + Math.round(size * 0.8);
  const statementY = heroBottom + 48;
  const noteY = statementY + 84;
  const ease = { ...clamp, easing: EASE.time };
  const axisP = still ? fadeAt(frame, fps, AT.axis) : interpolate(frame, [AT.axis, AT.axis + 24], [0, 1], ease);
  const markP = still ? 1 : springAt(frame, fps, "smooth", AT.marker, true);
  const markOn = still ? fadeAt(frame, fps, AT.marker) : Math.min(1, markP * 1.4);
  const yearLabel = String(Math.round(a.year));

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <Spot color={B.magenta} opacity={0.22} x={300} y={HERO_TOP + 260} r={560} at={AT.hero} />

      <Eyebrow at={AT.eyebrow} color={alpha(ink, 0.72)} dotColor={lime}>Vârsta ta muzicală</Eyebrow>

      {/* ruleta: cifra vârstei. Fereastra Odometer-ului (1.2em) urcă ~0.2em peste rând; clip-ul o oprește sub eyebrow,
          altfel cifrele care se rotesc acoperă „Vârsta ta muzicală” în primele ~25 de cadre. */}
      <div style={{ position: "absolute", left: PAD - 8, top: HERO_TOP, clipPath: "inset(14px -600px -900px -600px)" }}>
        <Hero text={age} at={AT.hero} size={size} color={ink}>
          <Odometer from={spinFrom(age)} to={age} at={AT.hero + 2} stagger={4} />
        </Hero>
      </div>

      <div style={{ position: "absolute", left: PAD, top: statementY, width: CONTENT_W }}>
        <Line at={AT.statement} style={{ ...TYPE.statement, fontWeight: 700, color: ink }}>{`Ai urechi de ${plural(a.age, "an", "ani")}.`}</Line>
      </div>
      <div style={{ position: "absolute", left: PAD, top: noteY, width: CONTENT_W }}>
        <Line at={AT.note} style={{ ...TYPE.meta, color: alpha(ink, 0.72) }}>după anii pieselor din seturile tale</Line>
      </div>

      {/* axa anilor: linia se desenează, apoi câte un punct pe set */}
      <div aria-hidden style={{ position: "absolute", left: AXIS_X0, top: AXIS_Y - 2, width: AXIS_X1 - AXIS_X0, height: 4, borderRadius: 2, background: alpha(ink, 0.5), transformOrigin: "0 50%", scale: axisP >= 1 ? undefined : `${axisP.toFixed(4)} 1` }} />
      <div aria-hidden style={{ opacity: axisP }}>
        <Axis lo={geo.lo} hi={geo.hi} mark={a.year} ink={ink} />
      </div>
      {geo.dots.map((d, i) => {
        const at = AT.dots + i * AT.dotStep;
        const p = still ? 1 : springAt(frame, fps, "snappy", at, true);
        const o = still ? fadeAt(frame, fps, at) : Math.min(1, p * 1.5);
        if (o <= 0) return null;
        return (
          <div
            key={i}
            aria-hidden
            style={{ position: "absolute", left: d.x - d.r, top: d.cy - d.r, width: 2 * d.r, height: 2 * d.r, borderRadius: "50%", background: alpha(B.pink, 0.9), boxShadow: `0 0 0 3px ${alpha(B.night, 0.6)}`, scale: p >= 1 ? undefined : p.toFixed(4), opacity: o }}
          />
        );
      })}

      {/* markerul tău: linia lime urcă din axă, anul mediu sub ea */}
      <div aria-hidden style={{ position: "absolute", left: geo.mx - 3, top: DOTS_TOP - 20, width: 6, height: AXIS_Y - DOTS_TOP + 32, borderRadius: 3, background: lime, transformOrigin: "50% 100%", scale: markP >= 1 ? undefined : `1 ${markP.toFixed(4)}`, opacity: markOn }} />
      <div style={{ position: "absolute", left: Math.min(Math.max(geo.mx - 90, PAD), RIGHT - 180), top: AXIS_Y + 20, width: 180, textAlign: "center", opacity: markOn }}>
        <p style={{ ...TYPE.meta, fontWeight: 700, color: lime }}>{yearLabel}</p>
      </div>

      <div style={{ position: "absolute", left: PAD, top: 1420, width: CONTENT_W }}>
        <Beat at={AT.oldest} y={16}>
          <p style={{ ...TYPE.meta, color: ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            <span style={{ color: alpha(ink, 0.64) }}>Cel mai vechi: </span>
            {`${a.oldest.artist}, ${a.oldest.year}`}
          </p>
        </Beat>
        <Beat at={AT.newest} y={16}>
          <p style={{ ...TYPE.meta, color: ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 8 }}>
            <span style={{ color: alpha(ink, 0.64) }}>Cel mai nou: </span>
            {`${a.newest.artist}, ${a.newest.year}`}
          </p>
        </Beat>
      </div>

      <div style={{ position: "absolute", left: PAD, top: 1560 }}>
        <Beat at={AT.era} y={12} spring="snappy">
          <Capsule h={72} size={38} pad={28} bg={lime} color={B.night}>{a.era}</Capsule>
        </Beat>
      </div>
    </AbsoluteFill>
  );
}
