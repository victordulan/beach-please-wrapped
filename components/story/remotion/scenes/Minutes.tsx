"use client";

// design-v2 §6.2 „La concerte” (minutes, magenta). Setup → eyebrow (Magic Move), eroul „692” numără în sloturi fixe,
// unitatea și „Adică 11 ore…” lipite de cifră, apoi coloanele pe zile urcă în val; cea mai plină se aprinde (alb),
// cu durata deasupra. Kicker-ul serii și eticheta de estimare închid cardul.
// 165 de cadre, cue-ul chrome-ului de la f156: tipul și datele se așază pe la f118, apoi ~38 de cadre nemișcate.
// În spate (§1.0.2): un cadran de minute iese din marginea dreaptă lângă erou și se rotește încet tot cardul.
// Toate valorile vin din x.minutes; fără nume de festival sau artiști în componentă.
import { memo, type CSSProperties } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, TYPE } from "@/lib/brand";
import { countAt, EASE, fadeAt, springAt } from "@/lib/motion";
import { capRo, deRo, durLong, durShort, fmtInt, unitRo, weekdayRo } from "@/lib/ro";
import { Bars, Beat, Eyebrow, Field, Hero, heroNumSize, Line, Spot, Tag } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";
import { minutesSourceRo } from "@/lib/quizFlow";

// ── Cadranul: 60 de gradații (o „secundă” pe gradație), centrul în afara ecranului, la dreapta eroului ──────────
const DIAL = { cx: 1090, cy: 560, r: 310, minor: 22, major: 46, degPerFrame: 0.2 }; // 6°/s: o gradație pe secundă
const dialPath = (major: boolean) => {
  let d = "";
  for (let i = 0; i < 60; i++) {
    if ((i % 5 === 0) !== major) continue;
    const a = (i / 60) * 2 * Math.PI;
    const r0 = DIAL.r - (major ? DIAL.major : DIAL.minor);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    d += `M${(DIAL.r + s * r0).toFixed(1)} ${(DIAL.r - c * r0).toFixed(1)}L${(DIAL.r + s * DIAL.r).toFixed(1)} ${(DIAL.r - c * DIAL.r).toFixed(1)}`;
  }
  return d;
};
const DIAL_MINOR = dialPath(false);
const DIAL_MAJOR = dialPath(true);

/** Gradațiile, desenate o dată (două path-uri); se rotește doar containerul. */
const Dial = memo(function Dial({ ink }: { ink: string }) {
  const s = 2 * DIAL.r;
  return (
    <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden style={{ display: "block", overflow: "visible" }}>
      <path d={DIAL_MINOR} stroke={alpha(ink, 0.14)} strokeWidth={4} strokeLinecap="round" fill="none" />
      <path d={DIAL_MAJOR} stroke={alpha(ink, 0.26)} strokeWidth={6} strokeLinecap="round" fill="none" />
    </svg>
  );
});

const W = 1080;
const CONTENT_W = W - 2 * PAD; // 936

/** Cadrele cardului (30 fps). Beat-urile cad pe grila de 15 cadre acolo unde se poate. */
const T = {
  setup: 2, // propoziția urcă singură pe scenă
  handoff: 18, // Magic Move în eyebrow (arcul smooth, ~16 cadre)
  spot: 20, // lumina din spatele eroului
  hero: 26, // eroul urcă pe arcul hero (singura depășire)
  count: 28, // 0 → total, f28 → f54
  unit: 50,
  lead: 58,
  cols: 64, // coloanele: f64, 68, 72, 76, 80
  colStep: 4,
  peak: 88, // cea mai plină devine albă, durata ei urcă
  kicker: 96,
  tag: 102, // ultimul beat: s-a așezat pe la f118
} as const;

// Așezarea (px de compoziție). Eroul la (56, 330): cerneala cifrei cade pe marginea de 72.
const HERO = { y: 330, max: 560 };
// max 310 (spec: 340): durata de deasupra coloanei pline are aer față de lead (≈ 78 px de la linia lui de bază).
const COL = { base: 1350, max: 310, gap: 49, label: 1368 };
const KICKER_Y = 1450;
const TAG_Y = 1540;

// Metrici măsurate (em): D-NUM (lh .80) are linia de bază la .735 și coada rotundă a cifrelor la .012 sub ea;
// T-LEAD (Inter 56/1.18) are majuscula la .227 sub vârful rândului.
const NUM_BASE = 0.735;
const NUM_DROP = 0.012;
const LEAD_CAP = 0.227;
const UNIT_GAP = 36; // de la cerneala cifrei la majuscula unității (spec §2.3: hero → unit 0–32, optic)

// ── Cifrele eroului ────────────────────────────────────────────────────────────────────────────────────────────
// Archivo 900 wdth 62, cifre tabulare de .44em, spațiul lateral măsurat în Chrome (em): cele mai multe ~.02–.03,
// „1” .05, „4” doar .013. La trackingul D-NUM de −0.04em, „4” atinge vecinii („347”, „149”, „94”), iar kern-ul
// de −0.08em după „1” din kit lipește „1” de orice cifră („12”, „110”) și înghite punctul din „1.234”.
// Aici, în sloturi fixe pe valoarea finală (lățimea nu sare în timpul numărătorii): +.05em de fiecare parte a lui
// „4” spre un vecin și un kern de doar −.02em după „1”, numai înaintea unei cifre.
const ADV = 0.44; // avansul tabular al cifrelor (em)
const DOT_ADV = 0.222; // punctul de mii
const TRACK = -0.04; // D-NUM ≥ 200 px
const FOUR_PAD = 0.05;
const ONE_KERN = -0.02;
// Spațiul din stânga cernelii primei cifre (em, măsurat), ca cerneala să cadă pe marginea de 72 oricare ar fi cifra.
const LEFT_INK: Record<string, number> = { "0": 0.025, "1": 0.05, "2": 0.025, "3": 0.025, "4": 0.013, "5": 0.021, "6": 0.021, "7": 0.029, "8": 0.021, "9": 0.021 };
const LEFT_INK_DEFAULT = 0.025;

/** Spațierea în plus a slotului `i` din `t` (em): în jurul lui „4” și kern-ul după „1”. */
function slotPad(t: string, i: number): { left: number; right: number } {
  const ch = t[i];
  const next = t[i + 1];
  const left = ch === "4" && i > 0 ? FOUR_PAD : 0;
  let right = 0;
  if (ch === "4" && next !== undefined) right = FOUR_PAD;
  else if (ch === "1" && next !== undefined && /\d/.test(next)) right = ONE_KERN;
  return { left, right };
}

/** Lățimea (em) a numeralului `t` așezat ca mai jos (cu trackingul de la final inclus). */
function numeralEm(t: string): number {
  let w = 0;
  for (let i = 0; i < t.length; i++) {
    const { left, right } = slotPad(t, i);
    w += (/\d/.test(t[i]) ? ADV : DOT_ADV) + TRACK + left + right;
  }
  return w;
}

/** Cifrele în sloturile valorii finale (`template`), aliniate la dreapta; sloturile goale din față sunt invizibile. */
const HeroDigits = memo(function HeroDigits({ text, template }: { text: string; template: string }) {
  const lead = Math.max(0, template.length - text.length);
  return (
    <span role="img" aria-label={template} style={{ fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }}>
      <span aria-hidden>
        {[...template].map((tc, i) => {
          const { left, right } = slotPad(template, i);
          const hidden = i < lead;
          const style: CSSProperties | undefined =
            left || right || hidden ? { marginLeft: left ? `${left}em` : undefined, marginRight: right ? `${right}em` : undefined, opacity: hidden ? 0 : undefined } : undefined;
          return (
            <span key={i} style={style}>
              {hidden ? tc : text[i - lead]}
            </span>
          );
        })}
      </span>
    </span>
  );
});

// ── Setup → eyebrow (Magic Move) într-un singur strat ───────────────────────────────────────────────────────
// Statement-ul din kit trece între două straturi (600 → 700, alt tracking) de lățimi diferite: 5–6 cadre de text
// dublat în mijlocul mișcării. Aici rămâne un singur strat, Inter 700 de la început (exact T-EYEBROW la final),
// care se mută și se scalează 64 → 40 din colțul stânga-sus; night → night/85 prin opacitate; punctul-cue apare
// în a doua jumătate a mișcării. Linia de bază pleacă de pe cea a unui T-STATEMENT la y 760 și aterizează pe cea a
// unui <Eyebrow y={260}> (Inter: .924 em la line-height 1.12, .964 em la 1.2).
const MM = { size: 64, eyebrow: 40, lh: 1.2, from: 760, to: 260, statementBase: 0.924, base: 0.964, dot: 20, gap: 16 } as const;
const MM_K = MM.eyebrow / MM.size; // .625
const MM_TOP0 = MM.from + (MM.statementBase - MM.base) * MM.size; // vârful stratului cât stă jos (757,4)
const MM_INDENT = (MM.dot + MM.gap) / MM_K; // 57,6: loc pentru punct și gol (36 px la scara finală)
const MM_DOT = MM.dot / MM_K; // 32 → 20
const MM_DOT_TOP = (MM.lh * MM.eyebrow) / 2 / MM_K - MM_DOT / 2; // centrul punctului = mijlocul rândului de eyebrow

function SetupLine({ text, frame, fps, still, ink, dot }: { text: string; frame: number; fps: number; still: boolean; ink: string; dot: string }) {
  const ink2 = alpha(ink, 0.85);
  if (still) {
    // reduced motion: apare jos, apoi un crossfade de 6 cadre în eyebrow-ul de sus (fără mișcare)
    const shown = fadeAt(frame, fps, T.setup);
    const moved = fadeAt(frame, fps, T.handoff);
    return (
      <>
        {moved < 1 && (
          <div style={{ position: "absolute", left: PAD, top: MM.from, width: CONTENT_W, ...TYPE.statement, fontWeight: 700, letterSpacing: 0, color: ink, opacity: shown * (1 - moved) }}>
            {text}
          </div>
        )}
        {moved > 0 && (
          <div style={{ opacity: moved }}>
            <Eyebrow color={ink2} dotColor={dot}>{text}</Eyebrow>
          </div>
        )}
      </>
    );
  }
  const m = springAt(frame, fps, "smooth", T.handoff);
  const mc = Math.min(1, Math.max(0, m));
  const dotOn = interpolate(mc, [0.35, 1], [0, 1], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: PAD,
        top: MM.to,
        width: MM_INDENT + CONTENT_W,
        transformOrigin: "0 0",
        translate: m >= 1 ? undefined : `0 ${((MM_TOP0 - MM.to) * (1 - m)).toFixed(2)}px`,
        scale: (1 + (MM_K - 1) * mc).toFixed(4),
        fontFamily: TYPE.eyebrow.fontFamily,
        fontWeight: 700,
        fontSize: MM.size,
        lineHeight: MM.lh,
        whiteSpace: "nowrap",
        color: ink,
      }}
    >
      <div aria-hidden style={{ position: "absolute", left: 0, top: MM_DOT_TOP, width: MM_DOT, height: MM_DOT, borderRadius: MM_DOT / 2, background: dot, opacity: dotOn }} />
      <div style={{ marginLeft: MM_INDENT, translate: mc >= 1 ? undefined : `${(-MM_INDENT * (1 - mc)).toFixed(2)}px 0`, opacity: 1 - 0.15 * mc }}>
        <Line at={T.setup}>{text}</Line>
      </div>
    </div>
  );
}

export function MinutesScene({ c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();
  const m = x.minutes;
  const ink = c.ink;
  // cadranul apare odată cu eroul și se rotește continuu (strat de fundal: are voie să nu se oprească)
  const dialOn = still ? fadeAt(frame, fps, T.hero) : interpolate(frame, [T.hero, T.hero + 18], [0, 1], { ...clamp, easing: EASE.time });
  const dialDeg = still ? 0 : frame * DIAL.degPerFrame;
  const ink2 = alpha(ink, 0.85); // magenta: ink2 = night/85 (5,0:1)
  const total = Math.max(0, Math.round(m?.total ?? 0));
  const final = fmtInt(total);
  const wEm = numeralEm(final);
  const heroSize = Math.min(HERO.max, heroNumSize(final), Math.floor(CONTENT_W / wEm));
  // cerneala primei cifre pe marginea de 72 (cutia D-NUM începe cu spațiul lateral al cifrei)
  const heroX = Math.round(PAD - (LEFT_INK[final[0]] ?? LEFT_INK_DEFAULT) * heroSize);
  const shown = fmtInt(still ? total : countAt(frame, 0, total, T.count, 26));
  // cadranul stă la cel puțin 48 px de cerneala cifrei
  const heroRight = heroX + heroSize * wEm;
  const dialCx = Math.max(DIAL.cx, Math.round(heroRight + 48 + DIAL.r));

  // Unitatea și lead-ul stau lipite de cifră, oricât de mare iese ea (3 cifre: 560; „1.234”: 400).
  const unitY = Math.round(HERO.y + (NUM_BASE + NUM_DROP) * heroSize + UNIT_GAP - LEAD_CAP * TYPE.lead.fontSize);
  const leadY = unitY + 80;

  // Coloanele: zilele 1–5 mereu (și ziua 6+ dacă apare); o zi fără minute primește ciotul de 8 px.
  const perDay = m?.perDay ?? [];
  const nDays = Math.max(5, ...perDay.map((d) => d.day));
  const cols = Array.from({ length: nDays }, (_, k) => {
    const day = k + 1;
    const d = perDay.find((p) => p.day === day);
    return { day, weekday: d?.weekday || weekdayRo(day), minutes: Math.max(0, d?.minutes ?? 0), sets: d?.sets ?? 0 };
  });
  const width = Math.floor((CONTENT_W - COL.gap * (nDays - 1)) / nDays);
  const colLeft = (i: number) => PAD + i * (width + COL.gap);
  const daysWithSets = cols.filter((d) => d.sets > 0).length;
  // seara cea mai plină (cele mai multe seturi, din x.minutes.fullest); fără ea, ziua cu cele mai multe minute
  let peak = m?.fullest ? cols.findIndex((d) => d.weekday === m.fullest!.weekday && d.sets > 0) : -1;
  if (peak < 0 && cols.some((d) => d.minutes > 0)) peak = cols.reduce((b, d, i) => (d.minutes > cols[b].minutes ? i : b), 0);
  const top = Math.max(1, ...cols.map((d) => d.minutes));
  const peakH = peak >= 0 ? Math.max(8, Math.round((COL.max * cols[peak].minutes) / top)) : 0;
  const showCols = perDay.length > 0;

  const unit = unitRo(total, "minut la concerte.", "minute la concerte.");
  const lead = total >= 60 ? `Adică ${durLong(total)}.` : null;
  const fullest = m?.fullest && daysWithSets >= 2 ? m.fullest : undefined;
  const kicker = fullest ? `${capRo(fullest.weekday)} a fost seara ta: ${deRo(fullest.sets, "set", "seturi")}.` : null;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* fundalul viu (blooms); motivul în mișcare al cardului e cadranul de minute, nu undele generice */}
      <Field css={c.css} motif="none" />
      <Spot color={B.pink} opacity={0.45} x={300} y={560} r={600} at={T.spot} />
      <div
        style={{
          position: "absolute",
          left: dialCx - DIAL.r,
          top: DIAL.cy - DIAL.r,
          width: 2 * DIAL.r,
          height: 2 * DIAL.r,
          rotate: `${dialDeg.toFixed(2)}deg`,
          opacity: dialOn,
          willChange: still ? undefined : "transform",
        }}
      >
        <Dial ink={ink} />
      </div>

      {/* Setup → eyebrow: punctul-cue e accentul (alb pe magenta, 3,2:1 non-text) */}
      <SetupLine text="Ai stat cu ochii pe scenă" frame={frame} fps={fps} still={still} ink={ink} dot={c.accent} />

      {/* Eroul: urcă din mască pe arcul hero și numără 0 → total în sloturile valorii finale */}
      <div style={{ position: "absolute", left: heroX, top: HERO.y }}>
        <Hero text={final} template={final} at={T.hero} size={heroSize} color={ink}>
          <HeroDigits text={shown} template={final} />
        </Hero>
      </div>

      <div style={{ position: "absolute", left: PAD, top: unitY, width: CONTENT_W }}>
        <Line at={T.unit} style={{ ...TYPE.lead, color: ink }}>{unit}</Line>
      </div>
      {lead && (
        <div style={{ position: "absolute", left: PAD, top: leadY, width: CONTENT_W }}>
          <Line at={T.lead} style={{ ...TYPE.body, color: ink2 }}>{lead}</Line>
        </div>
      )}

      {showCols && (
        <>
          <Bars
            values={cols.map((d) => d.minutes)}
            at={T.cols}
            x={PAD}
            y={COL.base}
            width={width}
            gap={COL.gap}
            max={COL.max}
            color={alpha(ink, 0.22)}
            peak={peak >= 0 ? peak : undefined}
            peakColor={B.white}
            peakAt={T.peak}
            stagger={T.colStep}
          />
          {peak >= 0 && (
            <div style={{ position: "absolute", left: colLeft(peak) - 40, width: width + 80, top: COL.base - peakH - 68, textAlign: "center" }}>
              <Beat at={T.peak} y={16}>
                <span style={{ ...TYPE.meta, fontWeight: 700, lineHeight: 1.2, color: ink, whiteSpace: "nowrap" }}>{durShort(cols[peak].minutes)}</span>
              </Beat>
            </div>
          )}
          {cols.map((d, i) => (
            <div key={d.day} style={{ position: "absolute", left: colLeft(i), width, top: COL.label, textAlign: "center" }}>
              <Beat at={T.cols + i * T.colStep} y={12}>
                <span style={{ ...TYPE.floor, fontWeight: i === peak ? 700 : 600, color: i === peak ? ink : ink2 }}>
                  {d.weekday ? capRo(d.weekday.slice(0, 2)) : `Z${d.day}`}
                </span>
              </Beat>
            </div>
          ))}
        </>
      )}

      {kicker && (
        <div style={{ position: "absolute", left: PAD, top: KICKER_Y, width: CONTENT_W }}>
          <Beat at={T.kicker}>
            <p style={{ ...TYPE.body, color: ink }}>{kicker}</p>
          </Beat>
        </div>
      )}
      <div style={{ position: "absolute", left: PAD, top: kicker ? TAG_Y : KICKER_Y }}>
        <Beat at={T.tag} y={12}>
          <Tag kind="estimat" color={ink}>{x.source && x.source !== "photos" ? `Minute ${minutesSourceRo(x.source)}.` : "Estimat din orele pozelor, set cu set."}</Tag>
        </Beat>
      </div>
    </AbsoluteFill>
  );
}
