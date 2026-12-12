"use client";

// design-v2 §6.16 „Există 8 tipuri de festivalieri.” (persona, PEAK 3, deschidere TITLE, aliniere centrată: card radial).
// Scena: propoziția, grila celor 8 insigne stinse (.16), „Tu ești…”, apoi un follow-spot care sare peste 3 momeli
// (alese determinist din persona, salturi tot mai scurte) și se oprește pe insigna ta (f44–84). Oprire la f84: tap pe tot
// cardul sau 8 s. În player, scena nu trece de f84 până la tap (x.personaHold + <Freeze>), oricâte cadre ar sări un
// telefon lent: insigna nu se vede niciodată înainte de tap. Dezvăluirea: grila se demontează (id-urile de gradient din
// PersonaBadge nu se ciocnesc), insigna ta se aprinde și se ridică din celulă, zboară în centru pe arcul celebrate (singurul din poveste) și se întoarce o dată ca o
// monedă (rotateY 360 → 0, arcul flip): fața, spatele cu semnul AFTR, iar fața; fără schimb brusc al insignei în grilă.
// Aura se aprinde și discul bloom crește; apoi numele, rândul (+ eticheta AI) și chip-urile cu motivele adevărate
// (x.personaFacts). §1.0: fundalul trăiește: lumini de scenă înainte, apoi aura respiră și trimite inele lente din insignă
// (continuă și pe rezumat). Numele vine din PERSONAS (fără emoji), nimic scris de mână.
import { memo, type CSSProperties } from "react";
import { AbsoluteFill, Freeze, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { AftrMark } from "@/components/brand/Logo";
import PersonaBadge from "@/components/brand/PersonaBadge";
import { PERSONA_IDS, PERSONAS } from "@/lib/ai/personas";
import { PERSONA_HOLD } from "@/lib/quizFlow";
import { aura, auraBloomCss, auraCss } from "@/lib/aura";
import { alpha, BRAND as B, TYPE } from "@/lib/brand";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import type { PersonaId } from "@/lib/types";
import { AiLabel, Beat, Capsule, Exit, Field, fitName, Hero, Line } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

const W = 1080;
const CONTENT_W = W - 2 * PAD; // 936
const TAU = Math.PI * 2;

// ── Geometria (px de compoziție). Rezumatul (Summary.tsx) pornește zborul insignei din PERSONA_BADGE. ──
/** Grila 4×2 a celor 8 tipuri (ordinea PERSONA_IDS): insigne de 180, gol 72, y 560–992, centrată pe x. */
export const PERSONA_GRID = { x: 72, y: 560, size: 180, gap: 72, cols: 4, rows: 2 } as const;
/** Insigna-erou după dezvăluire: 400 px, centrată în (540, 620). */
export const PERSONA_BADGE = { cx: 540, cy: 620, size: 400 } as const;
/** Întoarcerea pe două fețe (rotateY). false = intrare prin scale, dacă rotateY pâlpâie pe iPhone (spec §6.16). */
export const PERSONA_FLIP = true;

/** Centrul celulei `i` din grilă. */
export function personaCell(i: number): { cx: number; cy: number } {
  const { x, y, size, gap, cols } = PERSONA_GRID;
  return { cx: x + size / 2 + (i % cols) * (size + gap), cy: y + size / 2 + Math.floor(i / cols) * (size + gap) };
}

// ── Timeline (cadre la 30 fps; HOLD = HOLDS.persona.at din lib/quizFlow) ──
const HOLD = PERSONA_HOLD; // 84: player-ul îngheață aici până la tap (sau 8 s); f84 arată încă grila, dezvăluirea curge din f85
const R = HOLD; // +0 al dezvăluirii: toate arcurile pornesc de aici (la +0 valorile lor = starea de dinainte)
const GRID_IN = 12; // insignele se aprind la .16, câte una la 2 cadre (f12–40)
const YOU_AT = 40; // „Tu ești…”
const HINT_AT = 70; // „Atinge ca să afli.”: așezat (16 f) exact când spotul aterizează: întâi căutarea, apoi invitația
const HOPS = [44, 52, 62, 73, 84] as const; // spotul se aprinde pe prima momeală, apoi 3 salturi tot mai lente (TIME)
// Întoarcerea pornește după ce insigna s-a aprins și s-a desprins din celulă (bătaia de anticipare): pe muchie la +5,
// spatele AFTR la +6…+9 (aproape de centru), iar fața din +10, când arcul celebrate o duce peste mărimea finală.
const FLIP_AT = R + 2;
const AURA_AT = R + 2;
const NAME_AT = R + 26;
const LINE_AT = R + 42;
const AI_AT = R + 50;
const CHIPS_AT = R + 52; // + 3 cadre între chip-uri (snappy)
/** Primul inel al aurei pleacă după ce dezvăluirea s-a așezat; rezumatul continuă din aceeași fază. */
export const PERSONA_AURA_T0 = R + 20;

const DIM = 0.16; // insignele stinse
const LIT = 0.55; // insigna de sub spot
const SPOT_D = 300;
const START_SCALE = PERSONA_GRID.size / PERSONA_BADGE.size; // .45: eroul pornește exact cât celula

// ── Traseul spotului: determinist din persona ──
/** FNV-1a pe 32 de biți: același id → aceleași momeli. */
function seedOf(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
const colRow = (i: number) => [i % PERSONA_GRID.cols, Math.floor(i / PERSONA_GRID.cols)] as const;
const cells = (a: number, b: number) => {
  const [ax, ay] = colRow(a);
  const [bx, by] = colRow(b);
  return Math.hypot(ax - bx, ay - by);
};
/** Distanța (în celule) de la celula `p` la segmentul a → b: spotul nu trece peste insigna ta înainte de final. */
function offPath(p: number, a: number, b: number): number {
  const [px, py] = colRow(p);
  const [ax, ay] = colRow(a);
  const [bx, by] = colRow(b);
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Cele 4 opriri ale spotului (indici în PERSONA_IDS): 3 momeli, apoi insigna ta. Primul salt traversează grila (≥ 2 celule),
 * fiecare salt e cel mult cât cel dinainte, ultimul e de o celulă (vecina ta), iar niciun salt nu trece peste a ta.
 */
export function spotPath(persona: string): [number, number, number, number] {
  const you = Math.max(0, PERSONA_IDS.indexOf(persona as PersonaId));
  const others = PERSONA_IDS.map((_, i) => i).filter((i) => i !== you);
  const options: [number, number, number, number][] = [];
  for (const a of others)
    for (const b of others)
      for (const c of others) {
        if (a === b || b === c || a === c || cells(c, you) !== 1) continue;
        const h1 = cells(a, b);
        const h2 = cells(b, c);
        if (h1 < 2 || h2 <= 1 || h2 > h1) continue;
        if (offPath(you, a, b) < 0.7 || offPath(you, b, c) < 0.7) continue;
        options.push([a, b, c, you]);
      }
  return options.length ? options[seedOf(persona) % options.length] : [others[0], others[1], others[2], you];
}

/** Poziția spotului la cadrul f: pe prima momeală până la f52, apoi 3 salturi cu easing TIME (pornește și oprește moale). */
function spotAt(f: number, path: readonly number[]): { x: number; y: number } {
  const pts = path.map(personaCell);
  for (let j = 0; j < pts.length - 1; j++) {
    const [t0, t1] = [HOPS[j + 1], HOPS[j + 2]];
    if (f > t1) continue;
    const u = interpolate(f, [t0, t1], [0, 1], { ...clamp, easing: EASE.time });
    return { x: pts[j].cx + (pts[j + 1].cx - pts[j].cx) * u, y: pts[j].cy + (pts[j + 1].cy - pts[j].cy) * u };
  }
  const last = pts[pts.length - 1];
  return { x: last.cx, y: last.cy };
}

// ── Straturi statice (memo: nu depind de cadru) ──
const GridBadge = memo(function GridBadge({ id }: { id: PersonaId }) {
  return <PersonaBadge id={id} size={PERSONA_GRID.size} />;
});

/** Fața insignei-erou (400 px), cu umbra statică a obiectelor fizice (spec §2.4) pe forma insignei. Rezumatul o refolosește. */
export const PersonaHeroBadge = memo(function PersonaHeroBadge({ id }: { id: PersonaId }) {
  return (
    <div style={{ filter: "drop-shadow(0 4px 8px rgb(0 16 48 / .16)) drop-shadow(0 32px 40px rgb(0 16 48 / .24))" }}>
      <PersonaBadge id={id} size={PERSONA_BADGE.size} />
    </div>
  );
});

/** Spatele insignei: semnul AFTR pe un disc night800 (lumina de sus + firul alb/9, ca obiectele de pe noapte). Simetric: nu trebuie oglindit. */
const HeroBack = memo(function HeroBack() {
  const d = 360;
  return (
    <div
      style={{
        position: "absolute",
        left: (PERSONA_BADGE.size - d) / 2,
        top: (PERSONA_BADGE.size - d) / 2,
        width: d,
        height: d,
        borderRadius: d / 2,
        background: B.night800,
        boxShadow: `inset 0 3px 0 ${alpha(B.white, 0.12)}, inset 0 0 0 2px ${alpha(B.white, 0.09)}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <AftrMark size={180} />
    </div>
  );
});

const AuraGradient = memo(function AuraGradient({ persona }: { persona: string }) {
  return <AbsoluteFill style={{ background: auraCss(persona) }} />;
});

// ── Aura vie (§1.0): discul bloom respiră, inele moi pleacă din insignă; doar transform și opacitate ──
const BLOOM = 1440; // discul de 1200 px la scara finală 1.2 (randat la mărimea finală, crește din .5)
const RING_D = 2000; // inelele: randate la raza finală (1000), pornesc de la .21 (chiar lângă insignă)
const RING_LIFE = 120; // 4 s de la insignă până se sting
const RING_GAP = 60; // un inel nou la 2 s; câte două în aer
const BREATH = RING_LIFE; // discul se umflă o dată pe ciclu, odată cu inelul care pleacă

/**
 * Inelul: o bandă moale (fără border tăios) la marginea discului; scale o deschide din insignă spre marginile ecranului.
 * Alb: lumină pe aurele deschise (.32), abia vizibil pe cele închise (.12), ca textul să-și păstreze contrastul.
 */
const Ring = memo(function Ring({ a }: { a: number }) {
  const w = alpha(B.white, a);
  const z = alpha(B.white, 0);
  return <div style={{ width: RING_D, height: RING_D, borderRadius: "50%", background: `radial-gradient(closest-side, ${z} 84%, ${w} 96%, ${z} 100%)` }} />;
});

/**
 * Aura tipului de festivalier ca fundal viu: gradientul static (lib/aura), discul bloom (scara `bloom` la dezvăluire,
 * apoi respiră lent) și inelele care pleacă din insignă. `t` = cadre de la primul inel (≤ 0: încă nimic). Folosită și de rezumat.
 */
export function AuraField({ persona, t, bloom = 1, still = false, moving = false }: { persona: string; t: number; bloom?: number; still?: boolean; moving?: boolean }) {
  const a = aura(persona);
  const live = !still && t > 0;
  const breath = live ? (0.035 * (1 - Math.cos((TAU * t) / BREATH))) / 2 : 0;
  const ringA = a.ink === B.night ? 0.32 : 0.12;
  return (
    <AbsoluteFill aria-hidden>
      <AuraGradient persona={persona} />
      <div
        style={{
          position: "absolute",
          left: PERSONA_BADGE.cx - BLOOM / 2,
          top: PERSONA_BADGE.cy - BLOOM / 2,
          width: BLOOM,
          height: BLOOM,
          background: auraBloomCss(persona),
          scale: (bloom * (1 + breath)).toFixed(4),
          willChange: moving || live ? "transform" : undefined,
        }}
      />
      {live &&
        [0, 1].map((k) => {
          const age = t - k * RING_GAP;
          if (age <= 0) return null;
          const p = (age % RING_LIFE) / RING_LIFE;
          const r = 0.21 + 0.79 * (1 - (1 - p) ** 2); // pleacă repede din insignă, încetinește spre margini
          const o = Math.min(1, p / 0.12) * (1 - p) ** 1.6;
          return (
            <div key={k} style={{ position: "absolute", left: PERSONA_BADGE.cx - RING_D / 2, top: PERSONA_BADGE.cy - RING_D / 2, scale: r.toFixed(4), opacity: o.toFixed(4) }}>
              <Ring a={ringA} />
            </div>
          );
        })}
    </AbsoluteFill>
  );
}

// ── Coloana numelui: sub insignă (lockup), se oprește la y 1600 ──
const COL_TOP = PERSONA_BADGE.cy + PERSONA_BADGE.size / 2 + 72; // 892
const COL_BOTTOM = 1600;
const NAME_GAP = 32;
const AI_GAP = 16;
const CHIPS_GAP = 48;
const AI_H = 34 * TYPE.floor.lineHeight; // <AiLabel/> discret: Inter 600 34
const CHIP = { h: 72, pad: 28, gap: 16, size: 40 } as const;
/** Lățimea estimată a textului Inter (em mediu ~.5 la 600/700, măsurat cu fonturile reale, plus marjă). */
const interW = (t: string, size: number) => t.length * size * 0.52;
const chipRows = (labels: string[]) => {
  let rows = labels.length ? 1 : 0;
  let x = 0;
  for (const l of labels) {
    const w = interW(l, CHIP.size) + 2 * CHIP.pad;
    if (x > 0 && x + CHIP.gap + w > CONTENT_W) {
      rows++;
      x = w;
    } else x += (x > 0 ? CHIP.gap : 0) + w;
  }
  return rows;
};

/** Mărimea numelui și ce încape: dacă coloana ar trece de y 1600, cade al treilea chip, apoi rândul se oprește la 2 linii. */
function columnPlan(name: string, line: string, ai: boolean, facts: string[]) {
  const nameSize = fitName(name, { maxWidth: CONTENT_W, size: name.length > 12 ? 130 : 150, minSize: 96, lines: 2 }).size;
  const nameLines = fitName(name, { maxWidth: CONTENT_W, size: nameSize, minSize: nameSize, lines: 1 }).fits ? 1 : 2;
  const lineH = TYPE.body.lineHeight * 48;
  const bottom = (chips: string[], maxLines: number) =>
    COL_TOP +
    nameLines * nameSize * 0.9 +
    (line ? NAME_GAP + Math.min(maxLines, Math.max(1, Math.ceil(interW(line, 48) / CONTENT_W))) * lineH : 0) +
    (ai ? AI_GAP + AI_H : 0) +
    (chips.length ? CHIPS_GAP + chipRows(chips) * CHIP.h + (chipRows(chips) - 1) * CHIP.gap : 0);
  let chips = facts.slice(0, 3);
  let maxLines = 3;
  if (bottom(chips, maxLines) > COL_BOTTOM) chips = chips.slice(0, 2);
  if (bottom(chips, maxLines) > COL_BOTTOM) maxLines = 2;
  return { nameSize, chips, maxLines };
}

/** Câmpul pus de RemotionStory (player-ul live): true = încă nu s-a dezvăluit, scena așteaptă tap-ul la HOLD. */
type LiveExtras = SceneProps["x"];

/**
 * Persona în player: cât `x.personaHold` e true (fără tap încă), tot ce e după HOLD se randează ca HOLD (<Freeze>): grila,
 * spotul pe insigna ta, „Tu ești…” și „Atinge ca să afli”. Așa, un player care sare cadre (telefon lent) sau o oprire
 * armată cu întârziere nu mai pot picta dezvăluirea înainte de tap. Fără câmp (QA, capturi): cadrul real.
 */
export function PersonaScene(props: SceneProps) {
  const frame = useCurrentFrame();
  const held = (props.x as LiveExtras).personaHold === true;
  return (
    <Freeze frame={HOLD} active={held && frame > HOLD}>
      <PersonaBody {...props} live={held} />
    </Freeze>
  );
}

/** Pulsul indiciului: un inel care pleacă din punctul de tap (doar CSS: merge și cât player-ul stă oprit la HOLD). */
const TAP_CSS = `@keyframes pz-tap{0%{transform:scale(.7);opacity:.7}70%,100%{transform:scale(2.3);opacity:0}}
.pz-tap{animation:pz-tap 1.6s cubic-bezier(.2,.7,.3,1) infinite}
@media (prefers-reduced-motion: reduce){.pz-tap{animation:none;opacity:0}}`;

/** „Atinge ca să afli”: capsulă cu un punct de tap (inelul pulsează doar în player-ul live, cât așteaptă). */
function TapHint({ ink, live }: { ink: string; live: boolean }) {
  const dot = 40;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 20,
        height: 96,
        padding: "0 44px 0 32px",
        borderRadius: 48,
        background: alpha(ink, 0.1),
        boxShadow: `inset 0 0 0 2px ${alpha(ink, 0.18)}`,
        color: ink,
        fontFamily: TYPE.body.fontFamily,
        fontSize: 42,
        fontWeight: 600,
        lineHeight: 1,
        letterSpacing: "-0.01em",
        whiteSpace: "nowrap",
      }}
    >
      <span aria-hidden style={{ position: "relative", width: dot, height: dot, flex: "none" }}>
        {live && <style>{TAP_CSS}</style>}
        {live && <span className="pz-tap" style={{ position: "absolute", inset: 0, borderRadius: "50%", boxShadow: `inset 0 0 0 3px ${ink}`, willChange: "transform, opacity" }} />}
        <span style={{ position: "absolute", inset: 0, borderRadius: "50%", boxShadow: `inset 0 0 0 3px ${alpha(ink, 0.55)}` }} />
        <span style={{ position: "absolute", inset: 11, borderRadius: "50%", background: ink }} />
      </span>
      Atinge ca să afli
    </span>
  );
}

function PersonaBody({ slide, c, x, duration, live }: SceneProps & { live: boolean }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();

  const persona = (Object.prototype.hasOwnProperty.call(PERSONAS, x.persona) ? x.persona : "night_shift") as PersonaId;
  const you = Math.max(0, PERSONA_IDS.indexOf(persona));
  const a = aura(persona);
  const name = PERSONAS[persona].name;
  const line = (slide.sub ?? PERSONAS[persona].defaultLine).trim();
  const ai = slide.badge === "text generat cu AI" || !!slide.aiNote;
  const facts = (x.personaFacts ?? []).filter((f) => f && f.label).map((f) => f.label);
  const plan = columnPlan(name, line, ai, facts);
  const path = spotPath(persona);
  const ink = c.ink;
  const revealed = frame > R; // f84 = cadrul opririi: încă grila
  // Magic Move spre rezumat: textul iese înaintea ultimelor 9 cadre, care rămân nemișcate; pe tăietură trec doar insigna și aura
  const outAt = Math.max(CHIPS_AT + 60, duration - 15);

  // ── Spotul: se aprinde pe prima momeală (f44–52), sare, aterizează pe a ta la f84; la dezvăluire se stinge ──
  const spotOn = still
    ? fadeAt(frame, fps, HOPS[3]) // fără drum: apare direct pe insigna ta
    : interpolate(frame, [HOPS[0], HOPS[1]], [0, 1], { ...clamp, easing: EASE.time });
  const spotOff = interpolate(frame, [R, R + 6], [1, 0], { ...clamp, easing: EASE.exit });
  const from = personaCell(you);
  const sp = still ? { x: from.cx, y: from.cy } : spotAt(frame, path);
  const spotMoving = !still && frame >= HOPS[1] && frame < HOPS[4];

  // ── Grila: fiecare insignă .16 → .55 cât stă spotul pe ea; la dezvăluire momelile se sting în 6 cadre ──
  const decoysOut = still ? 1 - fadeAt(frame, fps, R) : interpolate(frame, [R, R + 6], [1, 0], { ...clamp, easing: EASE.exit });
  // o singură copie a insignei tale montată odată (id-urile de gradient din PersonaBadge): grila o ține până la f84
  // inclusiv (cadrul opririi), eroul o preia din f85 exact cum era (aceeași celulă, scara .45, opacitatea .55)
  const yourInGrid = still ? frame < R + 6 : !revealed;
  const lit = (k: number) => {
    const p = personaCell(k);
    const u = Math.max(0, Math.min(1, 1 - Math.hypot(sp.x - p.cx, sp.y - p.cy) / 200));
    return u * u * (3 - 2 * u) * spotOn;
  };

  // ── Eroul: insigna se aprinde (.55 → 1, snappy: tap-ul răspunde din primul cadru), zboară în centru (celebrate) și
  // se întoarce o dată ca o monedă (flip, 360 → 0): fața, pe muchie, spatele AFTR, pe muchie, iar fața ──
  const move = still ? 1 : springAt(frame, fps, "celebrate", R);
  const turn = still || !PERSONA_FLIP ? 1 : springAt(frame, fps, "flip", FLIP_AT);
  const heroScale = START_SCALE + (1 - START_SCALE) * move;
  const heroDx = (from.cx - PERSONA_BADGE.cx) * (1 - move);
  const heroDy = (from.cy - PERSONA_BADGE.cy) * (1 - move);
  const rot = 360 * (1 - turn); // depășirea arcului flip (~1,5%) trece puțin sub 0: tot fața
  const facing = ((rot % 360) + 360) % 360;
  const flip = PERSONA_FLIP && !still;
  // o singură față montată, aleasă după unghi: schimbul cade pe muchie (90° / 270°), unde insigna nu se vede; fără
  // preserve-3d și backface-visibility (pâlpâie în Safari pe iPhone)
  const showBack = flip && facing > 90 && facing < 270;
  // reduced motion: grila se stinge (+0–6), apoi insigna apare direct în centru (+6–12), fără drum și fără întoarcere
  const heroMounted = still ? frame >= R + 6 : revealed;
  const heroOpacity = still ? fadeAt(frame, fps, R + 6) : LIT + (1 - LIT) * springAt(frame, fps, "snappy", R, true);
  const heroMoving = !still && revealed && frame < R + 30;

  // ── Aura: stratul se aprinde (+2…), discul bloom crește .5 → 1 (smooth), apoi respiră; scena de noapte se demontează ──
  const auraOn = still ? fadeAt(frame, fps, AURA_AT) : springAt(frame, fps, "smooth", AURA_AT, true);
  const bloom = still ? 1 : 0.5 + 0.5 * springAt(frame, fps, "smooth", AURA_AT);
  const auraFull = frame >= AURA_AT + 24;

  const lineStyle: CSSProperties = {
    ...TYPE.body,
    fontSize: 48,
    color: alpha(a.ink, a.lineAlpha),
    textWrap: "balance",
    display: "-webkit-box",
    WebkitLineClamp: plan.maxLines,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
  };

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {!auraFull && <Field css={c.css} motif="beams" />}

      {/* ── Aura (după tap) ── */}
      {frame >= AURA_AT && (
        <AbsoluteFill style={{ opacity: auraOn.toFixed(4) }}>
          <AuraField persona={persona} t={frame - PERSONA_AURA_T0} bloom={bloom} still={still} moving={!still && !auraFull} />
        </AbsoluteFill>
      )}

      {/* ── Înainte de tap: propoziția, spotul, grila, „Tu ești…”, indiciul ── */}
      {frame < R + 7 && (
        <>
          <div style={{ position: "absolute", left: PAD, top: 360, width: CONTENT_W, textAlign: "center" }}>
            <Exit at={R}>
              <Line at={0} style={{ ...TYPE.statement, color: ink }}>
                Există 8 tipuri de festivalieri.
              </Line>
            </Exit>
          </div>

          {frame >= HOPS[0] && (
            <div
              aria-hidden
              style={{
                position: "absolute",
                left: from.cx - SPOT_D / 2,
                top: from.cy - SPOT_D / 2,
                width: SPOT_D,
                height: SPOT_D,
                translate: `${(sp.x - from.cx).toFixed(2)}px ${(sp.y - from.cy).toFixed(2)}px`,
                background: `radial-gradient(closest-side, ${alpha(B.white, 0.26)} 0%, ${alpha(B.white, 0.16)} 40%, ${alpha(B.white, 0.05)} 72%, ${alpha(B.white, 0)} 100%)`,
                opacity: (spotOn * spotOff).toFixed(4),
                willChange: spotMoving ? "transform" : undefined,
              }}
            />
          )}

          <div aria-hidden>
            {PERSONA_IDS.map((id, k) => {
              if (k === you && !yourInGrid) return null;
              const p = personaCell(k);
              const start = GRID_IN + 2 * k;
              const shown = still ? fadeAt(frame, fps, start) : springAt(frame, fps, "smooth", start, true);
              const o = (DIM * shown + (LIT - DIM) * lit(k)) * decoysOut;
              if (o <= 0.001) return null;
              return (
                <div
                  key={id}
                  style={{ position: "absolute", left: p.cx - PERSONA_GRID.size / 2, top: p.cy - PERSONA_GRID.size / 2, width: PERSONA_GRID.size, height: PERSONA_GRID.size, opacity: o.toFixed(4) }}
                >
                  <GridBadge id={id} />
                </div>
              );
            })}
          </div>

          <div style={{ position: "absolute", left: PAD, top: 1120, width: CONTENT_W, textAlign: "center" }}>
            <Exit at={R}>
              <Line at={YOU_AT} style={{ ...TYPE.statement, fontSize: 72, fontWeight: 700, color: ink }}>
                Tu ești…
              </Line>
            </Exit>
          </div>
          <div style={{ position: "absolute", left: PAD, top: 1248, width: CONTENT_W, display: "flex", justifyContent: "center" }}>
            <Exit at={R}>
              <Beat at={HINT_AT} y={16}>
                <TapHint ink={ink} live={live} />
              </Beat>
            </Exit>
          </div>
        </>
      )}

      {/* ── Eroul: insigna ta se ridică din celulă, zboară în centru și se întoarce o dată (spatele AFTR la jumătate) ── */}
      {heroMounted && (
        <div
          aria-hidden
          style={{
            position: "absolute",
            left: PERSONA_BADGE.cx - PERSONA_BADGE.size / 2,
            top: PERSONA_BADGE.cy - PERSONA_BADGE.size / 2,
            width: PERSONA_BADGE.size,
            height: PERSONA_BADGE.size,
            translate: `${heroDx.toFixed(2)}px ${heroDy.toFixed(2)}px`,
            scale: heroScale.toFixed(4),
            transform: flip && facing > 0.05 && facing < 359.95 ? `perspective(1400px) rotateY(${rot.toFixed(2)}deg)` : undefined,
            opacity: heroOpacity.toFixed(4),
            willChange: heroMoving ? "transform, opacity" : undefined,
          }}
        >
          {showBack ? <HeroBack /> : <PersonaHeroBadge id={persona} />}
        </div>
      )}

      {/* ── Numele, rândul, eticheta AI, chip-urile: coloană centrată sub insignă, oprită la y 1600 ── */}
      {frame >= NAME_AT && (
        <Exit at={outAt}>
          <div style={{ position: "absolute", left: PAD, width: CONTENT_W, top: COL_TOP, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
            <Hero text={name} kind="name" size={plan.nameSize} minSize={plan.nameSize} at={NAME_AT} spring="smooth" color={a.ink} />
            {line && (
              <div style={{ marginTop: NAME_GAP, width: "100%" }}>
                <Line at={LINE_AT} style={{ color: lineStyle.color }}>
                  <span style={lineStyle}>{line}</span>
                </Line>
              </div>
            )}
            {ai && (
              <div style={{ marginTop: AI_GAP }}>
                <Beat at={AI_AT} y={12}>
                  <AiLabel color={a.ink} />
                </Beat>
              </div>
            )}
            {plan.chips.length > 0 && (
              <div style={{ marginTop: CHIPS_GAP, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: CHIP.gap }}>
                {plan.chips.map((label, k) => (
                  <Beat key={label} at={CHIPS_AT + 3 * k} y={16} spring="snappy">
                    <Capsule h={CHIP.h} pad={CHIP.pad} size={CHIP.size} bg={alpha(a.ink, 0.1)} color={a.ink} style={{ boxShadow: `inset 0 0 0 1px ${alpha(a.ink, 0.14)}` }}>
                      {label}
                    </Capsule>
                  </Beat>
                ))}
              </div>
            )}
          </div>
        </Exit>
      )}
    </AbsoluteFill>
  );
}
