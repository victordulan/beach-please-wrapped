"use client";

// design-v2 §6.18 outro „S-a făcut dimineață.” (P0, 150 f): închiderea arcului de noapte și ultimul card al poveștii.
// Cer de răsărit, soarele încă sub orizont; propoziția centrată urcă și iese. Soarele răsare (Ø640, până la jumătate),
// anul ediției urcă din mască, iar cifrele care diferă se rotesc pe odometru (2026 → 2027, arcul hero: singura depășire).
// Apoi prima lumină (linia lime de 2 px) se întinde din centru pe orizont, și cele două rânduri: „Ne vedem la …” și
// „Fii primul la presale.”. Tipul se așază și stă; povestea se oprește pe ultimul cadru (posterul de final).
// Fundalul e viu (spec §1.0): bloom-urile cerului plutesc, lumina zorilor crește odată cu soarele, iar reflexiile
// de pe apă se aprind și respiră încet (cicluri de 4–11 s, contrast mic, doar transform și opacitate).
// Numele festivalului și edițiile vin din StoryExtras (data/festival.json), niciodată din componentă (Art. 9.1).
// Fraza „Presale-ul pentru {an} e deschis.” din slide.sub (L1) nu apare niciodată.
import { memo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dNum, MIX, TYPE } from "@/lib/brand";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import { AiText, Beat, Exit, heroNumSize, Line, SunDisc } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import { festivalOnly, type SceneProps } from "./shared";

const W = 1080;
const CONTENT_W = W - 2 * PAD; // 936
const HORIZON = 1560;

/** Cadrele cardului (spec §6.18). */
const F = {
  statement: 0, // „S-a făcut dimineață.” urcă din mască: f0–24
  exit: 28, // ... și iese: f28–34
  sun: 30, // soarele răsare (TIME): f30–110
  sunDur: 80,
  year: 36, // anul urcă din mască: f36–60
  roll: 66, // cifrele care diferă se rotesc un rând (hero, dreapta → stânga, pas 3): f66–90
  light: 84, // prima lumină: linia lime crește din centru, f84–102 (TIME)
  lightDur: 18,
  see: 96, // „Ne vedem la …”
  presale: 108, // „Fii primul la presale.” sau textul AI
  ai: 112,
  fade: 9, // crossfade-ul anului când una dintre ediții nu e numerică
} as const;

// D-NUM 400 la y 420. Cifrele Archivo au în stânga ~.027em spațiu: containerul stă cu atât mai la stânga, ca cerneala
// să cadă pe marginea de 72 (ca eroul de pe intro: x 56 la 600 px).
const YEAR = { y: 420, bearing: 0.027 };
const LINES_Y = 800;

// SUNRISE (spec §2.1): cer static până la orizont; marea (night) o pune SunDisc, reflexiile le pune <Glints/>.
const SUNRISE = `linear-gradient(180deg, ${B.night} 0%, ${MIX.np} 30%, ${B.plum} 55%, ${MIX.pd} 75%, ${B.deep} 88%, ${B.pink} 100%)`;

const Sky = memo(function Sky() {
  return <div aria-hidden style={{ position: "absolute", left: 0, top: 0, width: W, height: HORIZON, background: SUNRISE }} />;
});

// ── Cerul viu (spec §1.0): fundalul respiră și după ce se așază textul; tipul și cifrele stau pe loc ────────
const TAU = Math.PI * 2;

/** Un bloom de culoare (gradient radial static, ca în Field-ul din kit); îl mișcă doar containerul. */
const Bloom = memo(function Bloom({ color, a, r }: { color: string; a: number; r: number }) {
  return (
    <div
      style={{
        width: 2 * r,
        height: 2 * r,
        borderRadius: "50%",
        background: `radial-gradient(closest-side, ${alpha(color, a)} 0%, ${alpha(color, a * 0.55)} 42%, ${alpha(color, a * 0.16)} 74%, ${alpha(color, 0)} 100%)`,
      }}
    />
  );
});

// Două bloom-uri care plutesc încet (perioade de 10–11 s, ca în Field): unul rece sus și lumina zorilor la orizont,
// care crește odată cu soarele (cerul se încălzește). Sub mare nu se văd: marea e desenată peste ele.
const BLOOMS = [
  { color: B.plum, a: 0.7, x: 910, y: 380, r: 760, ax: 120, ay: 90, period: 300, phase: 1.3, warm: false },
  { color: MIX.mp, a: 0.36, x: 440, y: 1480, r: 880, ax: 140, ay: 40, period: 330, phase: 3.4, warm: true },
] as const;
const PREDAWN = 0.35; // cât din lumina zorilor se vede înainte să răsară soarele

function SkyLight({ t, sunrise }: { t: number; sunrise: number }) {
  return (
    <>
      {BLOOMS.map((p) => {
        const w = (TAU * t) / p.period + p.phase;
        const dx = p.ax * Math.sin(w);
        const dy = p.ay * Math.cos(w * 0.8);
        const s = 1 + 0.06 * Math.sin(w * 0.6 + 1);
        return (
          <div
            key={p.x}
            aria-hidden
            style={{
              position: "absolute",
              left: p.x - p.r,
              top: p.y - p.r,
              transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(4)})`,
              opacity: p.warm ? PREDAWN + (1 - PREDAWN) * sunrise : 1,
              willChange: t ? "transform" : undefined,
            }}
          >
            <Bloom color={p.color} a={p.a} r={p.r} />
          </div>
        );
      })}
    </>
  );
}

// Reflexiile soarelui pe apă (spec §2.1: 470/310/170 × 14, la .35/.22/.12 cu soarele sus): se aprind odată cu
// răsăritul și respiră încet, decalat (cicluri de 4–5 s), ca lumina pe valuri. Doar scale și opacitate.
const GLINTS = [
  { w: 470, a: 0.35, dy: 30, period: 120, phase: 0.9 },
  { w: 310, a: 0.22, dy: 62, period: 138, phase: 3.1 },
  { w: 170, a: 0.12, dy: 90, period: 156, phase: 5.0 },
] as const;

function Glints({ t, sunrise }: { t: number; sunrise: number }) {
  const lit = 0.45 + 0.55 * sunrise;
  return (
    <>
      {GLINTS.map((g) => {
        const w = (TAU * t) / g.period + g.phase;
        return (
          <div
            key={g.w}
            aria-hidden
            style={{
              position: "absolute",
              left: W / 2 - g.w / 2,
              top: HORIZON + g.dy,
              width: g.w,
              height: 14,
              borderRadius: 7,
              background: B.pink,
              opacity: lit * g.a * (1 - 0.1 * (1 - Math.sin(w * 0.8 + 1.2))),
              scale: `${(1 + 0.08 * Math.sin(w)).toFixed(4)} 1`,
            }}
          />
        );
      })}
    </>
  );
}

const ENDS_IN_PUNCT = /[.!?…]$/;
const DIGITS = /^\d+$/;

/** Ediția următoare: x.nextEdition, altfel ultimul cuvânt numeric din slide.big („Beach, Please! 2027”). */
function nextOf(next: string | undefined, big: string | undefined): string {
  const n = (next ?? "").trim();
  if (n) return n;
  const last = (big ?? "").trim().split(/\s+/).pop() ?? "";
  return DIGITS.test(last) ? last : "";
}

/** Doar propozițiile AI dinaintea frazei fixe „Presale-ul pentru {an} e deschis.” (pe care n-o arătăm). */
function aiOutroOf(aiNote: boolean | undefined, sub: string | undefined): string | null {
  if (!aiNote || !sub) return null;
  const cut = sub.search(/\s*Presale-ul\b/i);
  const t = (cut >= 0 ? sub.slice(0, cut) : sub).trim();
  return t || null;
}

// Tamburul anului (ca un contor mecanic văzut prin fantă): fiecare coloană care se rotește are o fereastră cât masca
// rândului D-NUM (de la −.12em la .88em, exact cât lasă <Line pad="num"> să se vadă), cu marginile de sus și de jos
// estompate printr-o mască statică. Cifrele rămân pline și clare în banda lor (.02–.75em, unde stau și vecinele), iar
// cea care pleacă se stinge doar când trece de linia de sus, cea nouă se aprinde când urcă peste linia de bază: un
// tambur, fără tăieturi drepte prin glife și fără fantome la jumătate de opacitate. Așa „7” aterizează plin, pe arcul hero.
// Rândurile stau la 1em: la start cifra nouă e sub fereastră, la final cea veche e deasupra ei (nu se văd).
const PITCH = 1;
const DRUM = "linear-gradient(180deg, transparent 0%, #000 14%, #000 87%, transparent 100%)";
const STAGGER = 3;
const SETTLED = 30; // cadre după ultima coloană: arcul hero e sub 0,1% de țintă, deci rămâne textul simplu (posterul)

/** Odometrul (spec §6.18): doar cifrele care diferă urcă un rând, pe arcul hero, de la dreapta la stânga, la 3 cadre. */
function YearOdometer({ from, to, frame, fps }: { from: string; to: string; frame: number; fps: number }) {
  const n = Math.max(from.length, to.length);
  const a = from.padStart(n, " ");
  const b = to.padStart(n, " ");
  const order: number[] = [];
  let cols = 0;
  for (let i = n - 1; i >= 0; i--) order[i] = a[i] !== b[i] ? cols++ : -1;
  if (frame >= F.roll + (cols - 1) * STAGGER + SETTLED) return <span role="img" aria-label={to}>{to}</span>;
  return (
    <span role="img" aria-label={to}>
      <span aria-hidden>
        {[...b].map((ch, i) => {
          if (order[i] < 0) return <span key={i}>{ch}</span>;
          const p = springAt(frame, fps, "hero", F.roll + order[i] * STAGGER);
          // sloturi fixe: lățimea coloanei = cifra finală (invizibilă); tamburul stă peste ea, cu .06em lateral pentru cerneală
          return (
            <span key={i} style={{ position: "relative", display: "inline-block" }}>
              <span style={{ visibility: "hidden", whiteSpace: "pre" }}>{ch}</span>
              <span
                style={{
                  position: "absolute",
                  left: "-0.06em",
                  right: "-0.06em",
                  top: "-0.12em",
                  height: "1em",
                  overflow: "hidden",
                  WebkitMaskImage: DRUM,
                  maskImage: DRUM,
                }}
              >
                <span style={{ display: "block", padding: "0.12em 0.06em 0", translate: `0 ${(-p * PITCH).toFixed(4)}em` }}>
                  <span style={{ display: "block", height: `${PITCH}em`, whiteSpace: "pre" }}>{a[i]}</span>
                  <span style={{ display: "block", height: `${PITCH}em`, whiteSpace: "pre" }}>{ch}</span>
                </span>
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

/**
 * Anul: odometru (doar cifrele care diferă se rotesc) sau crossfade când o ediție nu e numerică / sub reduced motion.
 * Crossfade-ul trece doar pe caracterele care diferă: două straturi identice la 50% ar stinge „202” în mijlocul fade-ului.
 */
function YearRoll({ from, to, frame, fps, reduced }: { from: string; to: string; frame: number; fps: number; reduced: boolean }) {
  if (!from || from === to) return <span role="img" aria-label={to}>{to}</span>;
  if (!reduced && DIGITS.test(from) && DIGITS.test(to)) return <YearOdometer from={from} to={to} frame={frame} fps={fps} />;
  const k = reduced ? fadeAt(frame, fps, F.roll) : interpolate(frame, [F.roll, F.roll + F.fade], [0, 1], { ...clamp, easing: EASE.time });
  if (k >= 1) return <span role="img" aria-label={to}>{to}</span>;
  const pair = (a: string, b: string) => (
    <span style={{ display: "inline-grid", whiteSpace: "pre" }}>
      <span style={{ gridArea: "1 / 1", opacity: 1 - k }}>{a}</span>
      <span style={{ gridArea: "1 / 1", opacity: k }}>{b}</span>
    </span>
  );
  return (
    <span role="img" aria-label={to}>
      <span aria-hidden>
        {from.length !== to.length ? pair(from, to) : [...to].map((ch, i) => <span key={i}>{from[i] === ch ? ch : pair(from[i], ch)}</span>)}
      </span>
    </span>
  );
}

export function OutroScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const ink = c.ink;

  const festival = festivalOnly(x.festival); // „Ne vedem la {festival}.”, fără nota de demo din spate
  const from = (x.edition ?? "").trim();
  const to = nextOf(x.nextEdition, slide.big);
  const yearSize = to ? Math.min(400, heroNumSize(from.length > to.length ? from : to)) : 400;
  const see = festival ? `Ne vedem la ${festival}${ENDS_IN_PUNCT.test(festival) ? "" : "."}` : "Ne vedem la anul.";
  const ai = aiOutroOf(slide.aiNote, slide.sub);

  // Prima lumină: crește din centru pe orizont (TIME); sub reduced motion apare pe loc, cu fade.
  const light = reduced ? 1 : interpolate(frame, [F.light, F.light + F.lightDur], [0, 1], { ...clamp, easing: EASE.time });
  const lightOn = reduced ? fadeAt(frame, fps, F.light) : light > 0 ? 1 : 0;
  // Fundalul viu: timpul bloom-urilor și al reflexiilor (0 sub reduced motion) și cât a răsărit soarele (TIME, ca SunDisc).
  const t = reduced ? 0 : frame;
  const sunrise = reduced ? 1 : interpolate(frame, [F.sun, F.sun + F.sunDur], [0, 1], { ...clamp, easing: EASE.time });

  return (
    <AbsoluteFill style={{ overflow: "hidden", background: B.night }}>
      <Sky />
      <SkyLight t={t} sunrise={sunrise} />
      <SunDisc direction="rise" at={F.sun} duration={F.sunDur} glints={false} />
      <Glints t={t} sunrise={sunrise} />
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          top: HORIZON - 1,
          width: W,
          height: 2,
          background: B.lime,
          transformOrigin: "50% 50%",
          scale: `${light.toFixed(4)} 1`,
          opacity: lightOn,
        }}
      />

      {/* ── Deschiderea: propoziția singură pe scenă, centrată, apoi iese ── */}
      <Exit at={F.exit} style={{ position: "absolute", left: PAD, top: 760, width: CONTENT_W, textAlign: "center" }}>
        <Line at={F.statement} style={{ ...TYPE.statement, color: ink }}>
          S-a făcut dimineață.
        </Line>
      </Exit>

      {/* ── Semnătura: anul urcă, apoi cifrele care diferă se rotesc ── */}
      {to && (
        <div style={{ position: "absolute", left: Math.round(PAD - YEAR.bearing * yearSize), top: YEAR.y }}>
          <Line at={F.year} pad="num" style={{ ...dNum(yearSize), color: ink, whiteSpace: "nowrap" }}>
            <YearRoll from={from} to={to} frame={frame} fps={fps} reduced={reduced} />
          </Line>
        </div>
      )}

      {/* ── Kicker-ul ── */}
      <div style={{ position: "absolute", left: PAD, top: LINES_Y, width: CONTENT_W, display: "flex", flexDirection: "column", gap: 18 }}>
        <Line at={F.see} style={{ ...TYPE.lead, color: ink }}>
          {see}
        </Line>
        {ai ? (
          <>
            <Beat at={F.presale}>
              <p style={{ ...TYPE.body, fontSize: 48, color: alpha(ink, 0.85) }}>
                <AiText text={ai} color={ink} />
              </p>
            </Beat>
          </>
        ) : (
          <Line at={F.presale} style={{ ...TYPE.body, fontSize: 48, color: alpha(ink, 0.8) }}>
            Fii primul la presale.
          </Line>
        )}
      </div>
    </AbsoluteFill>
  );
}
