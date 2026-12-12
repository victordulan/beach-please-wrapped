"use client";

// design-v2 §6.10 „Cea mai lungă zi” (night, P1, cu ghicitoarea ultimei poze).
// Semnătura „Time scrub”: playhead-ul străbate ziua cu easing TIME, chip-ul de deasupra bifează HH:MM, seturile zilei
// se aprind (lime) pe măsură ce trece peste ele, iar cerul trece DUSK → NIGHT → DAWN după ora playhead-ului
// (trei straturi pre-construite; se animă doar opacitatea). La sosire, playhead-ul „se așază” pe arcul hero
// (singura depășire a cardului), chip-ul se retrage în el și apare ora de final.
// Cu ghicitoare (QUESTION): întrebarea și 3 ore reale; player-ul stă la f40 (RemotionStory pune butoanele reale peste
// GUESS_OPT). După tap, varianta aleasă se apasă, celelalte se sting, toate se strâng în linia timpului, întrebarea
// trece în planul doi, iar pe axă rămâne un semn la ora ghicită: playhead-ul trece de el (sau se oprește pe el).
// Fără ghicitoare (COLD): scrub-ul rulează f30–90. Fără x.night: x.day și slide.big; fără nimic: doar eroul.
// Cerul e viu (spec §1.0): lumina de la orizont și un nor plutesc încet, noaptea are stele care se rotesc lent;
// tipul și datele stau pe loc după ce s-au așezat. Fără nume de festival sau artiști aici: totul vine din StoryExtras.
import { memo, type CSSProperties } from "react";
import { AbsoluteFill, Freeze, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dNum, MIX, TYPE } from "@/lib/brand";
import { FESTIVAL } from "@/lib/festival";
import { hasNightGuess, HOLDS } from "@/lib/quizFlow";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import { capRo, dateRo, unitRo, weekdayRo } from "@/lib/ro";
import type { SlideData } from "@/lib/types";
import { AiText, Beat, Exit, Eyebrow, Hero, heroNumSize, Line } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import type { SceneProps, StoryExtras } from "./shared";

/** Variantele ghicitorii (spec §6.10): RemotionStory pune peste ele butoanele reale, în aceleași dreptunghiuri. */
export const GUESS_OPT = { x: 72, y: 920, w: 936, h: 140, gap: 24 };

const W = 1080;
const CW = W - 2 * PAD; // 936

// ── Cadrele (30 fps; cardul are 195, cue-ul ocupă ultimele 9) ───────────────────────────────────────────────
/** Oprirea ghicitorii (HOLDS.night.at în lib/quizFlow, f40): la cadrul ăsta totul e deja pe loc. */
const HOLD = HOLDS.night?.at ?? 40;
type Beats = { hero: number; unit: number; track: number; head: number; scrub: number; land: number; verdict: number; line: number; badge: number };
// `track` = arcul care aduce linia timpului; cu ghicitoare pornește la f48, ca variantele să se strângă într-o linie
// care e deja acolo (spec: f50–58). scrub/land rămân exact NIGHT_SCRUB din lib/slideTheme (marginile chrome-ului).
const WITH_GUESS: Beats = { hero: 6, unit: 10, track: 48, head: 52, scrub: 56, land: 116, verdict: 120, line: 126, badge: 132 };
const NO_GUESS: Beats = { hero: 0, unit: 4, track: 18, head: 22, scrub: 30, land: 90, verdict: -1, line: 96, badge: 108 };
const Q = { question: 18, options: 24, step: 4, hint: 32, collapse: 44, collapseDur: 8 } as const;

// ── Geometrie (px de compoziție) ────────────────────────────────────────────────────────────────────────────
const HERO_Y = 330;
// D-NUM 440 (spec); cu ghicitoare 400 (tot în plaja spec §2.2 pentru 4–5 caractere): virgula coboară .19em sub
// linia de bază, iar sub ea vin întrebarea (2 rânduri) și variantele fixate la GUESS_OPT.y = 920.
const HERO_MAX = 440;
const HERO_MAX_Q = 400;
const HERO_GAP = 24;
const UNIT_W = 300; // „în picioare.” la T-LEAD (măsurat 299)
/** Ridică unitatea ca ultima ei linie de bază să stea pe linia de bază a cifrei (Archivo .066em, Inter T-LEAD .226em de jos). */
const unitLift = (size: number) => Math.round(0.066 * size - 0.226 * 56);
const QUESTION_Y = 748; // spec 760: cu eroul 400, vârful virgulei e la ~700, iar 2 rânduri × 70 se termină la 889 (31 px până la variante)
const HINT_Y = 1420;
const CHIP = { h: 88, w: 216 }; // „16:42” Inter 700 56 tabular = 160 px + 2 × 28
const BLOCK_H = 24;
const BLOCK_GAP = 8; // două seturi lipite (unul începe când se termină celălalt) rămân două capsule
const TRACK_H = 8;
const DOT = 32;
const HELD = 1.25; // punctul „ținut” pe drum (40 px); la sosire se așază la 32 px
const TICK = { w: 6, h: 32 }; // semnul orei ghicite, pe axă (îl acoperă punctul când ai ghicit)
const COL_END = 1596;

/**
 * Geometria liniei timpului (spec: chip 944, seturi 1060, linia 1100, etichete 1140, coloana 1260), cu sau fără
 * ghicitoare: fără ea, dovada stă tot la mijlocul cardului, iar textul în treimea de jos (posterul nu e greu sus).
 */
const G = (() => {
  const chipY = 944; // spec 980: acolo chip-ul (h 88) ar acoperi seturile de la 1060
  const trackY = 1100;
  return {
    chipY,
    hairTop: chipY + CHIP.h + 12, // firul nu atinge chip-ul: chip-ul se oprește la margini, firul nu
    blockY: 1060,
    trackY,
    mid: trackY + TRACK_H / 2, // axa liniei timpului (1104)
    labelY: 1140,
    colY: 1260, // verdictul, rândul, insigna
    colMin: 1212, // sub etichetele axei + aer
  };
})();

// ── Cerul (spec §2.1): straturi statice, doar opacitatea lor se schimbă ───────────────────────────────────────
const DUSK = `linear-gradient(180deg, ${B.plum} 0%, ${B.plum} 50%, ${MIX.pd} 78%, ${B.deep} 100%)`;
const NIGHT = `linear-gradient(180deg, ${B.night} 0%, ${B.night} 70%, ${MIX.np} 100%)`;
const DAWN = `linear-gradient(180deg, ${B.night} 0%, ${MIX.np} 35%, ${B.plum} 60%, ${MIX.pd} 80%, ${MIX.mp} 92%, ${B.pink} 100%)`;
/** Netezirea cerului (cadre de o parte): la mijlocul drumului playhead-ul trece 90 de minute în ~3 cadre. */
const SKY_SOFT = 7;

const Layer = memo(function Layer({ css }: { css: string }) {
  return <AbsoluteFill style={{ background: css }} />;
});

// ── Cerul viu (spec §1.0): lumină care plutește (doar transform) și stele, peste straturile statice ────────────
const TAU = Math.PI * 2;

/** O lumină moale (gradient radial pre-randat, ca în Field); o mișcă doar containerul. */
const Glow = memo(function Glow({ color, r }: { color: string; r: number }) {
  return (
    <div
      style={{
        width: 2 * r,
        height: 2 * r,
        borderRadius: "50%",
        background: `radial-gradient(closest-side, ${alpha(color, 1)} 0%, ${alpha(color, 0.55)} 42%, ${alpha(color, 0.16)} 74%, ${alpha(color, 0)} 100%)`,
      }}
    />
  );
});

// Orizontul: lumina caldă de la amurg, aproape stinsă noaptea, „prima lumină” în zori. Norul: o adiere pd sus-dreapta.
// Perioade de 10–11 s (spec §1.0: cel mult un ciclu la 3–4 s), contrast mic: textul alb rămâne ≥ 8:1 (măsurat).
const LIGHTS = [
  { key: "horizon", color: B.pink, x: 720, y: 1880, r: 860, ax: 140, ay: 36, period: 330, phase: 0.6, w: [0.32, 0.08, 0.42] },
  { key: "cloud", color: MIX.pd, x: 880, y: 400, r: 760, ax: 120, ay: 80, period: 300, phase: 2.4, w: [0.45, 0.38, 0.4] },
] as const;

// Stelele: poziții fixe (generator determinist, calculat o dată, nu per cadru), mai dese sus; un singur element.
const STARS = (() => {
  let s = 0x2f6b9d;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const out: string[] = [];
  for (let i = 0; i < 28; i++) {
    const x = Math.round(24 + rnd() * 1032);
    const y = Math.round(36 + rnd() ** 1.6 * 900);
    const r = rnd();
    const spread = r < 0.2 ? 1 : r < 0.6 ? 0 : -0.6;
    out.push(`${x}px ${y}px 0 ${spread}px ${alpha(B.white, Number((0.3 + rnd() * 0.45).toFixed(2)))}`);
  }
  return out.join(", ");
})();
const Stars = memo(function Stars() {
  return <div style={{ position: "absolute", left: 0, top: 0, width: 4, height: 4, borderRadius: 2, boxShadow: STARS }} />;
});
/** Cerul se rotește lent în jurul unui pol de sub ecran (≈ 1° pe card): stelele curg, nu clipesc. */
const STAR_SPIN = -0.006; // grade pe cadru

/** Lumina și stelele, ponderate cu cât se vede din fiecare cer (amurg, noapte, zori). `t` = timpul fundalului. */
function SkyLight({ t, w }: { t: number; w: readonly [number, number, number] }) {
  const stars = w[1] + 0.4 * w[2]; // ultimele stele rămân slab sus, în zori
  return (
    <>
      {stars > 0.004 && (
        <div aria-hidden style={{ position: "absolute", left: 0, top: 0, width: W, height: 1000, transformOrigin: "540px 2600px", rotate: `${(STAR_SPIN * t).toFixed(4)}deg`, opacity: stars.toFixed(4), willChange: t ? "transform" : undefined }}>
          <Stars />
        </div>
      )}
      {LIGHTS.map((p) => {
        const op = p.w[0] * w[0] + p.w[1] * w[1] + p.w[2] * w[2];
        const a = (TAU * t) / p.period + p.phase;
        return (
          <div
            key={p.key}
            aria-hidden
            style={{
              position: "absolute",
              left: p.x - p.r,
              top: p.y - p.r,
              transform: `translate(${(p.ax * Math.sin(a)).toFixed(1)}px, ${(p.ay * Math.cos(a * 0.8)).toFixed(1)}px) scale(${(1 + 0.05 * Math.sin(a * 0.6 + 1)).toFixed(4)})`,
              opacity: op.toFixed(4),
              willChange: t ? "transform" : undefined,
            }}
          >
            <Glow color={p.color} r={p.r} />
          </div>
        );
      })}
    </>
  );
}

// ── Cifra-erou cu mască proprie: virgula din „11,5” coboară .19em sub linia de bază (măsurat), iar masca din kit
// lasă doar .08em sub rând; aici rămân .2em, ca s-o vedem întreagă. Kern −0.08em după „1”, ca în kit.
// Marginea optică: piciorul lui „1” tabular stă la .048em de cutie; celelalte cifre la ~.022em.
const NUM_PAD = { top: 0.12, bottom: 0.2 } as const;
const lsbOf = (t: string) => (t.startsWith("1") ? 0.048 : 0.022);

function HeroNum({ text, size, p, fade }: { text: string; size: number; p: number; fade?: number }) {
  const chars = [...text];
  return (
    <div style={{ ...dNum(size), color: B.white, whiteSpace: "nowrap" }}>
      <div style={{ overflow: "hidden", margin: `-${NUM_PAD.top}em 0 -${NUM_PAD.bottom}em` }}>
        <div style={{ padding: `${NUM_PAD.top}em 0 ${NUM_PAD.bottom}em`, translate: `0 ${((1 - p) * 100).toFixed(3)}%`, opacity: fade }}>
          <span role="img" aria-label={text}>
            {chars.map((ch, i) => (
              <span key={i} aria-hidden style={ch === "1" && i < chars.length - 1 ? { marginRight: "-0.08em" } : undefined}>
                {ch}
              </span>
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Ceasul zilei de festival (ziua începe la dayStartHour: 01:00 vine după 23:00) ─────────────────────────────
const DAY = 24 * 60;
const DAY_START = (Number.isFinite(FESTIVAL.dayStartHour) ? FESTIVAL.dayStartHour : 12) * 60;
const NIGHT_FROM = 20 * 60 + 30; // NIGHT = clamp((t − 20:30) / 90 min)
const NIGHT_DUR = 90;
const DAWN_FROM = DAY + 3 * 60; // DAWN = clamp((t − 03:00) / 60 min)
const DAWN_DUR = 60;
const pad2 = (n: number) => String(n).padStart(2, "0");
const minOf = (t?: string): number | null => {
  const m = t ? /^(\d{1,2})[:.](\d{2})$/.exec(t.trim()) : null;
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const festMin = (m: number) => (m < DAY_START ? m + DAY : m);
const clockText = (m: number) => {
  const r = ((Math.round(m) % DAY) + DAY) % DAY;
  return `${pad2(Math.floor(r / 60))}:${pad2(r % 60)}`;
};
const ramp = (m: number, from: number, dur: number) => Math.min(1, Math.max(0, (m - from) / dur));
const c01 = (v: number) => Math.min(1, Math.max(0, v));

// ── Datele cardului ─────────────────────────────────────────────────────────────────────────────────────────
/** `sky`: cerul trece DUSK → NIGHT → DAWN doar cu fromMs/toMs, ca marginile din chrome (nightLooks în lib/slideTheme). */
type Timeline = { from: string; to: string; fromF: number; span: number; blocks: { a: number; b: number }[]; sky: boolean };
type Guess = { options: string[]; answer: number };
type Model = { own: boolean; eyebrow: string; num?: string; unit?: string; big: string; tl?: Timeline; guess?: Guess; line?: string; ai: boolean; badge?: string };

/** Fracția (0..1) unei ore HH:MM pe axa zilei, sau null când e în afara ei. */
function fracOf(tl: Timeline, t: string): number | null {
  const m = minOf(t);
  if (m === null) return null;
  let d = festMin(m) - tl.fromF;
  if (d < 0) d += DAY;
  return d <= tl.span ? d / tl.span : null;
}

/**
 * x.night (contractul v2) → x.day + slide.big (L1) → doar eroul. Câmpurile lipsă scot rândurile lor.
 * WrappedComposition folosește scena asta și pentru cheile necunoscute: acolo arată doar slide-ul lui (big, title, sub).
 */
function modelOf(slide: SlideData, x: StoryExtras): Model {
  const own = slide.key === "night";
  const n = own ? x.night : undefined;
  const day = own ? x.day : undefined;

  let num: string | undefined;
  let unit: string | undefined;
  if (n?.hours) {
    num = n.hours;
    const v = Number.isFinite(n.hoursNum) ? n.hoursNum : Number(n.hours.replace(",", "."));
    unit = Number.isInteger(v) ? unitRo(v, "oră", "ore") : "ore";
  } else {
    const m = /^\s*(\d+(?:[.,]\d+)?)\s+(\S.*?)\s*$/.exec(slide.big ?? "");
    if (m) {
      num = m[1];
      unit = m[2];
    }
  }

  const dayNo = Number(/\d+/.exec(day?.label ?? "")?.[0]);
  const date = n?.dateLabel?.trim() || (dayNo >= 1 && dayNo <= 9 ? `${capRo(weekdayRo(dayNo))}, ${dateRo(dayNo)}` : "");
  const eyebrow = !own ? capRo(slide.title?.trim() ?? "") : date ? `${date} · cea mai lungă zi` : "Cea mai lungă zi";

  // capetele zilei: din x.night (lipsesc când nu e sigur că sunt din aceeași zi: atunci nu există linie a timpului)
  const fm = minOf(n ? n.from : day?.first);
  const tm = minOf(n ? n.to : day?.last);
  let tl: Timeline | undefined;
  if (fm !== null && tm !== null) {
    const fromF = festMin(fm);
    let span = festMin(tm) - fromF;
    if (span <= 0) span += DAY;
    const blocks = (Array.isArray(n?.blocks) ? n.blocks : [])
      .filter((b) => b && Number.isFinite(b.a) && Number.isFinite(b.b))
      .map((b) => ({ a: c01(b.a), b: c01(b.b) }))
      .filter((b) => b.b > b.a);
    const sky = !!n && Number.isFinite(n.fromMs) && Number.isFinite(n.toMs) && n.toMs! > n.fromMs!;
    tl = { from: clockText(fm), to: clockText(tm), fromF, span, blocks, sky };
  }

  // aceeași regulă ca oprirea din chrome (holdOf → hasNightGuess): fără ea, player-ul nu stă la f40
  const guess = tl && n?.guess && hasNightGuess(x) ? { options: n.guess.options, answer: n.guess.answer } : undefined;

  // Rândul de sub verdict: textul AI validat, altfel intervalul zilei (spec §6.10, „Without a guess”). Cu ghicitoare,
  // verdictul spune deja ora, iar axa arată capetele: intervalul ar repeta „04:12” a treia oară, deci lipsește.
  const ai = !!slide.aiNote && !!slide.sub?.trim();
  const line = ai ? slide.sub!.trim() : guess ? undefined : tl ? `De la ${tl.from} la ${tl.to}, în picioare.` : own ? undefined : slide.sub?.trim() || undefined;
  return { own, eyebrow, num, unit, big: slide.big ?? "", tl, guess, line, ai, badge: slide.badge?.trim() || undefined };
}

// ── Stiluri ─────────────────────────────────────────────────────────────────────────────────────────────────
const INK2 = alpha(B.white, 0.72);
const INK3 = alpha(B.white, 0.64);
const SAY: CSSProperties = { fontFamily: TYPE.statement.fontFamily, fontWeight: 700, fontSize: 64, lineHeight: 1.1, letterSpacing: "-0.015em", color: B.white, margin: 0 };
const UNIT: CSSProperties = { ...TYPE.lead, color: alpha(B.white, 0.8), whiteSpace: "nowrap" };
const META: CSSProperties = { ...TYPE.meta, color: INK3, whiteSpace: "nowrap" };
const LINE: CSSProperties = { ...TYPE.body, fontSize: 48, color: alpha(B.white, 0.8), textWrap: "pretty" };
// ink2: sub variante cerul e deja pd (DUSK la 74%), unde ink3 ar avea 4,4:1
const HINT: CSSProperties = { ...TYPE.body, fontSize: 44, color: INK2 };
const BADGE: CSSProperties = {
  display: "inline-block",
  maxWidth: CW,
  height: 72,
  lineHeight: "72px",
  padding: "0 28px",
  borderRadius: 36,
  background: B.white,
  color: B.night,
  fontFamily: TYPE.floor.fontFamily,
  fontSize: 40,
  fontWeight: 700,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

/** Înălțimea estimată a coloanei de jos (verdict, rând, eticheta AI, insignă), ca să rămână în zona de conținut. */
function columnHeight(verdictLines: number, line: string | undefined, ai: boolean, badge: boolean): number {
  const lineLines = !line ? 0 : ai ? Math.max(1, Math.ceil((line.length * 24) / CW)) : 1;
  let h = verdictLines * 71; // 64 × 1.1
  if (lineLines) h += (h ? 16 : 0) + lineLines * 60 + (ai ? 16 + 46 : 0);
  if (badge) h += (h ? 40 : 0) + 72;
  return h;
}

/**
 * Ghicitoarea nopții în player: cât `x.nightHold` e true (fără răspuns încă), tot ce e după oprire se randează ca oprirea
 * (<Freeze>), ca la persona. Un player care sare cadre pe un telefon lent nu mai pictează scrub-ul înainte de oprire.
 * Fără câmp (QA, capturi) sau după răspuns: cadrul real (aceeași scenă, același aspect).
 */
export function NightScene(props: SceneProps) {
  const frame = useCurrentFrame();
  const held = props.slide.key === "night" && props.x.nightHold === true && props.x.nightAnswer == null;
  return (
    <Freeze frame={HOLD} active={held && frame > HOLD}>
      <NightBody {...props} />
    </Freeze>
  );
}

function NightBody({ slide: slide0, x }: SceneProps) {
  const slide = { ...slide0, ...((x as { __qaSlide?: Partial<SlideData> }).__qaSlide ?? {}) }; // QA-TEMP
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();
  const m = modelOf(slide, x);
  const { tl, guess } = m;
  const T = guess ? WITH_GUESS : NO_GUESS;
  const t = still ? 0 : frame; // timpul fundalului viu; sub reduced motion, poza de la cadrul 0

  // Răspunsul: index = atins; -1 = a trecut singur după 8 s; null = încă așteaptă (player-ul stă la f40).
  // Dacă player-ul nu s-a oprit (fără suport de oprire), după f40 cardul merge mai departe ca „fără răspuns”.
  const ans = x.nightAnswer;
  const picked = guess && typeof ans === "number" && Number.isInteger(ans) && ans >= 0 && ans < guess.options.length ? ans : null;

  // ── Playhead-ul: TIME între scrub și land; sub reduced motion, starea finală ──
  const travel = (f: number) => interpolate(f, [T.scrub, T.land], [0, 1], { ...clamp, easing: EASE.time });
  const p = tl ? (still ? 1 : travel(frame)) : 0;
  const headX = p * CW; // de la PAD
  const readout = tl ? (p >= 1 ? tl.to : clockText(tl.fromF + p * tl.span)) : "";

  // ── Cerul după ora playhead-ului (netezit simetric ±7 cadre, ca trecerea să nu fie un flash) ──
  const intro = interpolate(frame, [0, 12], [0, 1], { ...clamp, easing: EASE.time });
  let nightOp = 0;
  let dawnOp = 0;
  let base: string = B.plum;
  if (tl?.sky) {
    const sky = (pp: number) => {
      const tt = tl.fromF + pp * tl.span;
      return [ramp(tt, NIGHT_FROM, NIGHT_DUR), ramp(tt, DAWN_FROM, DAWN_DUR)] as const;
    };
    // primul cadru = culoarea cue-ului de dinainte: night dacă ziua începe după 21:15 (stratul NIGHT ≥ 50%), altfel plum
    const [n0, d0] = sky(0);
    if (n0 >= 0.5 || d0 >= 0.5) base = B.night;
    if (still) {
      const [n1, d1] = sky(1);
      const k = fadeAt(frame, fps, T.track);
      nightOp = n0 + (n1 - n0) * k;
      dawnOp = d0 + (d1 - d0) * k;
    } else {
      let sw = 0;
      for (let k = -SKY_SOFT; k <= SKY_SOFT; k++) {
        const wk = SKY_SOFT + 1 - Math.abs(k);
        const [a, b] = sky(travel(frame + k));
        nightOp += wk * a;
        dawnOp += wk * b;
        sw += wk;
      }
      nightOp /= sw;
      dawnOp /= sw;
    }
  }
  // cât se vede din fiecare cer (straturile sunt opace: unul plin le ascunde pe cele de sub el)
  const skyW = [(1 - nightOp) * (1 - dawnOp), nightOp * (1 - dawnOp), dawnOp] as const;

  // ── Eroul ──
  const heroCap = guess ? HERO_MAX_Q : HERO_MAX;
  const heroSize = m.num ? Math.min(heroCap, heroNumSize(m.num, CW - HERO_GAP - UNIT_W)) : heroCap;

  // ── Alegerea: apăsare (snappy), celelalte se sting; apoi toate se strâng în linia timpului, întrebarea trece în spate ──
  const pressK = picked === null ? 0 : still ? fadeAt(frame, fps, HOLD) : springAt(frame, fps, "snappy", HOLD, true);
  const gone = still ? fadeAt(frame, fps, Q.collapse) : interpolate(frame, [Q.collapse, Q.collapse + Q.collapseDur], [0, 1], { ...clamp, easing: EASE.time });
  const textGone = still ? 0 : interpolate(frame, [Q.collapse, Q.collapse + 5], [0, 1], clamp);
  const qDim = still ? fadeAt(frame, fps, Q.collapse) : interpolate(frame, [Q.collapse, Q.collapse + 10], [0, 1], { ...clamp, easing: EASE.time });

  // ── Linia timpului: apare, punctul vine, chip-ul urcă; la sosire chip-ul se retrage și punctul se așază ──
  const trackOp = still ? fadeAt(frame, fps, T.track) : springAt(frame, fps, "smooth", T.track, true);
  const headIn = still ? 0 : springAt(frame, fps, "snappy", T.head, true);
  const chipIn = still ? 0 : springAt(frame, fps, "smooth", T.head, true);
  const retract = still ? 1 : springAt(frame, fps, "snappy", T.land, true); // chip-ul se retrage hotărât (~5 cadre)
  const settle = still ? 1 : springAt(frame, fps, "hero", T.land); // singura depășire a cardului
  const dotScale = still ? 1 : (0.5 + 0.5 * headIn) * (HELD - (HELD - 1) * settle);
  const dotOp = still ? fadeAt(frame, fps, T.track) : headIn;
  const chipOp = chipIn * Math.max(0, 1 - 1.4 * retract);
  const chipCx = Math.min(CW - CHIP.w / 2, Math.max(CHIP.w / 2, headX)); // chip-ul rămâne între margini

  // semnul orei ghicite (doar după un tap): urcă din axă odată cu punctul
  const guessFrac = tl && guess && picked !== null ? fracOf(tl, guess.options[picked]) : null;
  const tickIn = still ? fadeAt(frame, fps, T.track) : springAt(frame, fps, "snappy", T.head, true);

  // ── Coloana de jos ──
  const verdict = !guess
    ? undefined
    : picked === null
      ? `Ultima poză: ${tl!.to}.`
      : picked === guess.answer
        ? `Ai ghicit: ${tl!.to}.`
        : `Ai zis ${guess.options[picked]}.\nUltima a fost la ${tl!.to}.`;
  const verdictLines = verdict ? verdict.split("\n").length : 0;
  let line = m.line;
  let colH = columnHeight(verdictLines, line, m.ai, !!m.badge);
  const colStart = tl ? G.colY : 780;
  if (colStart + colH > COL_END && line) {
    // prea înalt: întâi urcăm coloana până sub axa timpului; dacă tot nu încape, renunțăm la rând (insigna rămâne)
    if (Math.max(tl ? G.colMin : 760, COL_END - colH) + colH > COL_END) {
      line = undefined;
      colH = columnHeight(verdictLines, undefined, false, !!m.badge);
    }
  }
  const colTop = Math.max(tl ? G.colMin : 760, Math.min(colStart, COL_END - colH));
  const ai = m.ai && line === m.line;

  return (
    <AbsoluteFill style={{ overflow: "hidden", background: base }}>
      {/* Cerul: culoarea cue-ului (plum sau night) → DUSK în f0–12 → NIGHT / DAWN după ora playhead-ului; lumina plutește */}
      <AbsoluteFill style={{ opacity: intro }}>
        {skyW[0] > 0 && <Layer css={DUSK} />}
        {skyW[1] > 0 && (
          <AbsoluteFill style={{ opacity: nightOp.toFixed(4) }}>
            <Layer css={NIGHT} />
          </AbsoluteFill>
        )}
        {dawnOp > 0 && (
          <AbsoluteFill style={{ opacity: dawnOp.toFixed(4) }}>
            <Layer css={DAWN} />
          </AbsoluteFill>
        )}
        <SkyLight t={t} w={skyW} />
      </AbsoluteFill>

      {m.eyebrow && (
        <Eyebrow at={0} color={INK2} dotColor={B.lime}>
          {m.eyebrow}
        </Eyebrow>
      )}

      {/* Eroul: „11,5” + „ore / în picioare.”, pe un rând flex (nu se ciocnesc), liniile de bază aliniate */}
      {m.num ? (
        <div style={{ position: "absolute", left: PAD - Math.round(heroSize * lsbOf(m.num)), top: HERO_Y, display: "flex", alignItems: "flex-end", gap: HERO_GAP }}>
          <HeroNum text={m.num} size={heroSize} p={still ? 1 : springAt(frame, fps, "smooth", T.hero)} fade={still ? fadeAt(frame, fps, T.hero) : undefined} />
          {m.unit && (
            <div style={{ marginBottom: unitLift(heroSize) }}>
              <Line at={T.unit} step={3} style={UNIT}>{m.own ? `${m.unit}\nîn picioare.` : m.unit}</Line>
            </div>
          )}
        </div>
      ) : (
        m.big && (
          <div style={{ position: "absolute", left: PAD, top: HERO_Y, width: CW }}>
            <Hero text={m.big} at={T.hero} size={heroSize} spring="smooth" color={B.white} />
          </div>
        )
      )}

      {/* ── Faza A: întrebarea și cele trei ore (doar cu ghicitoare); după tap, întrebarea trece în planul doi ── */}
      {guess && (
        <div style={{ position: "absolute", left: PAD, top: QUESTION_Y, width: CW, opacity: (1 - 0.36 * qDim).toFixed(4) }}>
          <Line at={Q.question} step={3} style={SAY}>{"La ce oră ai făcut\nultima poză în ziua asta?"}</Line>
        </div>
      )}
      {guess && frame < Q.collapse + Q.collapseDur &&
        guess.options.map((o, k) => {
          const top = GUESS_OPT.y + k * (GUESS_OPT.h + GUESS_OPT.gap);
          const at = Q.options + k * Q.step;
          const rise = still ? 1 : springAt(frame, fps, "snappy", at);
          const inOp = still ? fadeAt(frame, fps, at) : Math.min(1, Math.max(0, rise));
          const mine = k === picked;
          const press = mine && !still ? pressK : 0;
          const lit = mine ? pressK : 0;
          const dim = picked !== null && !mine ? 0.55 * pressK : 0; // răspunsul vizual imediat: rămâne doar alegerea ta
          return (
            <div
              key={k}
              aria-hidden
              style={{
                position: "absolute",
                left: GUESS_OPT.x,
                top,
                width: GUESS_OPT.w,
                height: GUESS_OPT.h,
                transformOrigin: `50% ${G.mid - top}px`, // se strâng în linia timpului
                translate: `0 ${((1 - rise) * 48).toFixed(2)}px`,
                scale: still ? undefined : `1 ${(1 - 0.8 * gone).toFixed(4)}`,
                opacity: (inOp * (1 - gone) * (1 - dim)).toFixed(4),
              }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: GUESS_OPT.h / 2,
                  background: alpha(B.white, 0.1),
                  boxShadow: `inset 0 0 0 2px ${alpha(B.white, 0.14)}`,
                  display: "flex",
                  alignItems: "center",
                  paddingLeft: 56,
                  scale: press ? (1 - 0.03 * press).toFixed(4) : undefined,
                }}
              >
                <div style={{ position: "absolute", inset: 0, borderRadius: GUESS_OPT.h / 2, background: alpha(B.white, 0.14), boxShadow: `inset 0 0 0 2px ${alpha(B.white, 0.4)}`, opacity: lit }} />
                <span style={{ ...dNum(96), color: B.white, position: "relative", opacity: 1 - textGone }}>{o}</span>
              </div>
            </div>
          );
        })}
      {guess && (
        <div style={{ position: "absolute", left: PAD, top: Math.max(HINT_Y, GUESS_OPT.y + guess.options.length * (GUESS_OPT.h + GUESS_OPT.gap) - GUESS_OPT.gap + 32) }}>
          <Exit at={Q.collapse}>
            <Beat at={Q.hint} y={12} spring="snappy">
              <p style={HINT}>Atinge varianta ta.</p>
            </Beat>
          </Exit>
        </div>
      )}

      {/* ── Faza B: linia timpului, seturile zilei, semnul ghicitorii, playhead-ul ── */}
      {tl && (
        <>
          <div style={{ position: "absolute", left: PAD, top: G.trackY, width: CW, height: TRACK_H, borderRadius: TRACK_H / 2, background: alpha(B.white, 0.16), overflow: "hidden", opacity: trackOp }}>
            <div style={{ width: "100%", height: "100%", background: B.lime, translate: `${((p - 1) * 100).toFixed(3)}% 0` }} />
          </div>

          {tl.blocks.map((b, i) => {
            const raw = (b.b - b.a) * CW;
            const inset = raw - BLOCK_GAP >= BLOCK_H ? BLOCK_GAP / 2 : 0;
            const w = Math.max(BLOCK_H, raw - 2 * inset);
            const left = Math.min(CW - w, b.a * CW + inset);
            const lit = c01((headX - left) / w);
            const s = T.track + 2 + 2 * i;
            const k = still ? fadeAt(frame, fps, s) : springAt(frame, fps, "smooth", s, true);
            return (
              <div
                key={i}
                aria-hidden
                style={{
                  position: "absolute",
                  left: PAD + left,
                  top: G.blockY,
                  width: w,
                  height: BLOCK_H,
                  borderRadius: BLOCK_H / 2,
                  background: alpha(B.white, 0.3),
                  overflow: "hidden",
                  opacity: k,
                  translate: still ? undefined : `0 ${((1 - k) * 10).toFixed(2)}px`,
                }}
              >
                <div style={{ width: "100%", height: "100%", background: B.lime, translate: `${((lit - 1) * 100).toFixed(3)}% 0` }} />
              </div>
            );
          })}

          {/* ora ghicită: un semn pe axă (sub punct); când ai ghicit, punctul se așază chiar pe el */}
          {guessFrac !== null && (
            <div
              aria-hidden
              style={{
                position: "absolute",
                left: PAD + guessFrac * CW - TICK.w / 2,
                top: G.mid - TICK.h / 2,
                width: TICK.w,
                height: TICK.h,
                borderRadius: TICK.w / 2,
                background: B.white,
                scale: still ? undefined : `1 ${tickIn.toFixed(4)}`,
                opacity: still ? tickIn : undefined,
              }}
            />
          )}

          {/* firul (nu atinge chip-ul) și punctul */}
          {chipOp > 0.001 && (
            <div aria-hidden style={{ position: "absolute", left: PAD - 1, top: G.hairTop, width: 2, height: G.mid - G.hairTop, background: B.white, transformOrigin: "50% 100%", translate: `${headX.toFixed(2)}px 0`, scale: `1 ${chipOp.toFixed(4)}`, opacity: Math.min(1, chipOp * 1.5) }} />
          )}
          <div aria-hidden style={{ position: "absolute", left: PAD - DOT / 2, top: G.mid - DOT / 2, width: DOT, height: DOT, borderRadius: DOT / 2, background: B.white, translate: `${headX.toFixed(2)}px 0`, scale: dotScale.toFixed(4), opacity: dotOp }} />

          {/* chip-ul cu ora: bifează pe drum, se retrage în punct la sosire */}
          {chipOp > 0.001 && (
            <div
              aria-hidden
              style={{
                position: "absolute",
                left: PAD,
                top: G.chipY,
                width: CHIP.w,
                height: CHIP.h,
                borderRadius: CHIP.h / 2,
                background: B.night800,
                boxShadow: `inset 0 1px 0 ${alpha(B.white, 0.14)}, inset 0 0 0 1px ${alpha(B.white, 0.09)}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transformOrigin: "50% 100%",
                translate: `${(chipCx - CHIP.w / 2).toFixed(2)}px ${((1 - chipIn) * 12 + retract * 12).toFixed(2)}px`,
                scale: (1 - 0.08 * retract).toFixed(4),
                opacity: chipOp,
              }}
            >
              <span style={{ fontFamily: TYPE.eyebrow.fontFamily, fontWeight: 700, fontSize: 56, lineHeight: 1, color: B.white, fontVariantNumeric: "tabular-nums lining-nums" }}>{readout}</span>
            </div>
          )}

          {/* capetele axei: începutul de la apariție, finalul abia când ajunge playhead-ul */}
          <div style={{ position: "absolute", left: PAD, top: G.labelY }}>
            <Beat at={T.head} y={12}>
              <span style={META}>{tl.from}</span>
            </Beat>
          </div>
          <div style={{ position: "absolute", left: PAD, top: G.labelY, width: CW, textAlign: "right" }}>
            <Beat at={still ? T.track : T.land} y={12}>
              {/* lime = răspunsul corect (spec §2.1); altfel alb */}
              <span style={{ ...META, fontWeight: 700, color: guess && picked === guess.answer ? B.lime : B.white }}>{tl.to}</span>
            </Beat>
          </div>
        </>
      )}

      {/* ── Verdictul, rândul (sau textul AI cu eticheta lui), insigna ── */}
      {(verdict || line || m.badge) && (
        <div style={{ position: "absolute", left: PAD, top: colTop, width: CW, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          {verdict && (
            <Line at={T.verdict} step={3} style={SAY}>
              {verdict}
            </Line>
          )}
          {line && (
            <div style={{ alignSelf: "stretch", marginTop: verdict ? 16 : 0 }}>
              <Line at={T.line} style={LINE}>
                {ai ? <AiText text={line} color={B.white} /> : line}
              </Line>
            </div>
          )}
          {m.badge && (
            <div style={{ marginTop: verdict || line ? 40 : 0 }}>
              <Beat at={T.badge} y={16} spring="snappy">
                <span style={BADGE}>{m.badge}</span>
              </Beat>
            </div>
          )}
        </div>
      )}
    </AbsoluteFill>
  );
}
