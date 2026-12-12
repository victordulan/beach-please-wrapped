"use client";

// design-v2 §6.9 „Ora de aur” (golden). COLD open: eyebrow-ul cu fereastra și eroul vin împreună.
// Semnătura „Tally pop”: câte un mini-soare plum pentru fiecare poză (max 10), unul la 3 cadre, pe linia de bază a
// cifrei (în spațiul gol din dreapta ei); când cifra e prea lată, rândul coboară sub unitate (ca în spec).
// Cerul e al scenei: plum sus (sub chrome; = edgeTop), roz de la eyebrow în jos, mai deschis spre orizont (lumina orei
// de aur), soarele plum pe orizont, marea night dedesubt (= edgeBottom). Cerneala night pe roz (8,2), accentul plum.
// Fundal viu (spec §1.0): dungile soarelui coboară încet în orizont (se nasc subțiri, se îngroașă), reflexiile de pe
// mare respiră, o lumină caldă plutește lângă orizont. Textul și tally-ul aterizează și stau (mișcarea lor: f0–f70).
// Fereastra vine din x.golden (from/to), niciodată „apus”.
import { memo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, MIX, TYPE } from "@/lib/brand";
import { fadeAt, springAt } from "@/lib/motion";
import { unitRo } from "@/lib/ro";
import { Eyebrow, Hero, heroNumSize, Line, Spot, Sun } from "../kit";
import { PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

const W = 1080;
const H = 1920;
const RIGHT = W - PAD; // 1008
const CONTENT_W = W - 2 * PAD;
const HORIZON = 1600;
const INK = B.night;
const INK2 = alpha(B.night, 0.72);
const ACCENT = B.plum;
const TAU = Math.PI * 2;

// ── Cadrele (30 fps; cardul are 135, cue-ul ocupă ultimele 9) ──
const AT = {
  eyebrow: 0,
  hero: 6, // arcul hero: singura depășire a cardului
  tally: 20, // primul soare; apoi câte unul la 3 cadre
  step: 3,
  unit: 38,
  kicker: 52,
} as const;

// ── Geometrie ──
const HERO_X = 56;
const HERO_TOP = 330;
const TALLY_MAX = 10;
const SUN_R = 460; // jumătatea de soare: disc r 460 centrat pe x 540, tăiat la orizont
const SUN_CY = 1700;
const SUN_X = W / 2 - SUN_R;

// ── Cerul: rampă smoothstep plum → roz în primii 340 px (fără „banda” neon a lui deep), roz, apoi lumina orizontului ──
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixHex = (a: string, b: string, t: number) => {
  const A = hex(a);
  const Z = hex(b);
  return `rgb(${A.map((v, i) => Math.round(v + (Z[i] - v) * Math.min(1, Math.max(0, t)))).join(" ")})`;
};
const pct = (y: number) => `${((y / H) * 100).toFixed(3)}%`;
const RAMP_END = 340;
const GLOW_FROM = 1100; // de aici roz → pm până la orizont
const RAMP = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((t) => `${mixHex(B.plum, B.pink, t * t * (3 - 2 * t))} ${pct(t * RAMP_END)}`);
const SKY = `linear-gradient(180deg, ${RAMP.join(", ")}, ${B.pink} ${pct(GLOW_FROM)}, ${MIX.pm} ${pct(HORIZON)}, ${B.night} ${pct(HORIZON)}, ${B.night} 100%)`;
/** Culoarea cerului la y (doar în zona soarelui, sub GLOW_FROM): pentru dungile decupate. */
const skyAt = (y: number) => mixHex(B.pink, MIX.pm, (y - GLOW_FROM) / (HORIZON - GLOW_FROM));

// ── Fundalul viu: perioade lente (≥ 4 s), deterministe din cadru ──
const STRIPES = 3;
const STRIPE_PERIOD = 180; // un ciclu al unei dungi: 6 s; o dungă nouă la 2 s (calm, sub pragul de 3–4 s pe ciclu)
const STRIPE_MAX = 30;
const GLINTS = [
  { w: 470, o: 0.35, dy: 30, phase: 0 },
  { w: 310, o: 0.22, dy: 60, phase: 2.1 },
  { w: 170, o: 0.12, dy: 88, phase: 4.2 },
] as const;
const GLINT_PERIOD = 120;

/** Cerul și marea: un singur strat static. */
const Sky = memo(function Sky() {
  return <AbsoluteFill style={{ background: SKY }} />;
});

/** O lumină moale (gradient radial pre-randat); o mișcă doar containerul. */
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

/** Lățimea cifrei D-NUM (em): cifre tabulare .44, tracking −0.04, kern −0.08 după „1” (ca Numeral din kit). */
const numWidth = (t: string, size: number) => [...t].reduce((s, ch, i) => s + 0.44 - 0.04 - (ch === "1" && i < t.length - 1 ? 0.08 : 0), 0) * size;

type Grid = { size: number; gap: number; cols: number; rows: number; x: number; y: number; beside: boolean };

/** Lățimea etichetei „+N” (Inter 700 40, cifre tabulare ≈ .62 em; rotunjit în sus). */
const plusWidth = (more: number) => (more > 0 ? Math.ceil(`+${more}`.length * 0.64 * 40) : 0);

/**
 * Unde stă tally-ul: lângă cifră, pe linia ei de bază, cât mai mare (max 2 rânduri, apoi 3); altfel un singur rând
 * sub unitate, în care încap și sorii, și eticheta „+N” (fără să se rupă peste kicker).
 */
function gridOf(suns: number, more: number, heroText: string, heroSize: number, belowY: number): Grid {
  const cells = suns + (more > 0 ? 1 : 0);
  const x = Math.round(HERO_X + numWidth(heroText, heroSize) + 56);
  const baseline = HERO_TOP + Math.round(heroSize * 0.734); // linia de bază Archivo la line-height .8
  const availW = RIGHT - x;
  const availH = Math.round(heroSize * 0.7); // cât urcă cifrele
  for (const maxRows of [2, 3]) {
    for (const size of [120, 112, 104, 96, 88, 80, 72, 64]) {
      const gap = size >= 96 ? 24 : 16;
      const cols = Math.min(cells, Math.floor((availW + gap) / (size + gap)));
      if (cols < 1) continue;
      const rows = Math.ceil(cells / cols);
      const h = rows * size + (rows - 1) * gap;
      if (rows <= maxRows && h <= availH) return { size, gap, cols, rows, x, y: baseline - h, beside: true };
    }
  }
  // sub unitate, pe un rând, de la x 72: sorii (max 72 px) și, după ei, eticheta „+N”
  const gap = 16;
  const plus = more > 0 ? plusWidth(more) + gap : 0;
  const size = Math.min(72, Math.floor((CONTENT_W - plus + gap) / Math.max(1, suns)) - gap);
  return { size, gap, cols: cells, rows: 1, x: PAD, y: belowY, beside: false };
}

// Eroul și unitatea, lipite ca pe „La concerte” (Minutes): D-NUM are linia de bază la .735 em și coada cifrelor la
// .012 sub ea; T-LEAD (56/1.18) are majuscula la .227 em sub vârful rândului; 36 px de la cerneala cifrei la majusculă.
const NUM_BASE = 0.735;
const NUM_DROP = 0.012;
const LEAD_CAP = 0.227;
const UNIT_GAP = 36;

export function GoldenScene({ x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const t = reduced ? 0 : frame; // timpul fundalului viu; sub reduced motion, poza de la cadrul 0
  const g = x.golden;
  const count = g && Number.isFinite(g.count) ? Math.max(0, Math.round(g.count)) : null;
  const from = g?.from || "20:00";
  const to = g?.to || "21:15";

  // Eroul în sloturi fixe (o cifră: 760, două: 680); unitatea și kicker-ul curg sub el.
  const heroText = count !== null ? String(count) : "";
  const heroSize = count !== null ? heroNumSize(heroText) : 0;
  const unitY = HERO_TOP + Math.round((NUM_BASE + NUM_DROP) * heroSize + UNIT_GAP - LEAD_CAP * TYPE.lead.fontSize);
  const n = count !== null ? Math.min(TALLY_MAX, count) : 0;
  const more = count !== null && count > TALLY_MAX ? count - TALLY_MAX : 0;
  const grid = gridOf(Math.max(1, n), more, heroText, heroSize, unitY + 66 + 40);
  const kickerY = grid.beside ? unitY + 66 + 72 : grid.y + grid.size + 48; // unitate → kicker: 72 (spec §2.3)
  // soarele stă la poziția din spec; coboară doar dacă textul ar ajunge la mai puțin de 72 px de vârful lui
  const sunCy = count !== null ? Math.max(SUN_CY, kickerY + 66 + 72 + SUN_R) : SUN_CY;
  const sunTop = sunCy - SUN_R;
  const vis = HORIZON - sunTop;
  const lastPop = AT.tally + AT.step * Math.max(0, n - 1);

  // Dungile soarelui: ferestre de cer (gradientul stă pe loc, contra-translatat) care coboară și se îngroașă până în orizont.
  const stripes = Array.from({ length: STRIPES }, (_, k) => {
    const u = (((t / STRIPE_PERIOD + 0.1 + k / STRIPES) % 1) + 1) % 1;
    const top = sunTop + vis * (0.3 + 0.7 * u);
    const th = 4 + (STRIPE_MAX - 4) * u;
    return { k, top, th, o: Math.min(1, u / 0.12) };
  });
  const stripeSky = `linear-gradient(180deg, ${skyAt(sunTop)} 0%, ${MIX.pm} 100%)`;

  return (
    <AbsoluteFill style={{ overflow: "hidden", background: B.night }}>
      <Sky />
      {/* lumina caldă de lângă orizont și o adiere de magenta sus: plutesc încet (9–11 s), doar pe cer (nu pe mare) */}
      <div aria-hidden style={{ position: "absolute", left: 0, top: 0, width: W, height: HORIZON, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 540 - 640, top: 1470 - 640, transform: `translate(${(70 * Math.sin((TAU * t) / 300)).toFixed(1)}px, 0px) scale(${(1 + 0.05 * Math.sin((TAU * t) / 240 + 1)).toFixed(4)})` }}>
          <Bloom color={B.white} a={0.32} r={640} />
        </div>
        <div style={{ position: "absolute", left: 900 - 560, top: 560 - 560, transform: `translate(${(-60 * Math.sin((TAU * t) / 330 + 2)).toFixed(1)}px, ${(40 * Math.cos((TAU * t) / 330 + 2)).toFixed(1)}px)` }}>
          <Bloom color={B.magenta} a={0.2} r={560} />
        </div>
      </div>
      <Spot color={B.white} opacity={0.35} x={300} y={620} r={600} at={0} />

      {/* soarele: disc plum tăiat la orizont; dungile sunt ferestre de cer care coboară */}
      <div aria-hidden style={{ position: "absolute", left: 0, top: 0, width: W, height: HORIZON, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: SUN_X, top: sunTop, width: 2 * SUN_R, height: 2 * SUN_R, borderRadius: "50%", overflow: "hidden", background: `linear-gradient(180deg, ${B.plum} 0%, ${MIX.np} 60%)` }}>
          {stripes.map((s) => (
            <div
              key={s.k}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: 2 * SUN_R,
                height: STRIPE_MAX,
                overflow: "hidden",
                transformOrigin: "0 0",
                transform: `translateY(${(s.top - sunTop).toFixed(2)}px) scaleY(${(s.th / STRIPE_MAX).toFixed(4)})`,
                opacity: s.o,
              }}
            >
              <div style={{ width: 2 * SUN_R, height: vis + STRIPE_MAX, background: stripeSky, transform: `translateY(${(-(s.top - sunTop)).toFixed(2)}px)` }} />
            </div>
          ))}
        </div>
      </div>

      {/* reflexiile pe mare: respiră (scaleX + opacitate), fiecare în faza ei */}
      {GLINTS.map((gl) => {
        const w = (TAU * t) / GLINT_PERIOD + gl.phase;
        return (
          <div
            key={gl.w}
            aria-hidden
            style={{
              position: "absolute",
              left: W / 2 - gl.w / 2,
              top: HORIZON + gl.dy,
              width: gl.w,
              height: 14,
              borderRadius: 7,
              background: B.pink,
              transform: `scaleX(${(1 + 0.07 * Math.sin(w)).toFixed(4)})`,
              opacity: gl.o * (0.82 + 0.18 * Math.sin(w + 1.2)),
            }}
          />
        );
      })}

      <Eyebrow at={AT.eyebrow} color={INK2} dotColor={ACCENT}>{`Între ${from} și ${to}`}</Eyebrow>

      {count !== null ? (
        <>
          <div style={{ position: "absolute", left: HERO_X, top: HERO_TOP }}>
            <Hero text={heroText} at={AT.hero} color={INK} size={heroSize} />
          </div>

          {/* Tally pop: un mini-soare pe poză, scale 0 → 1 pe arcul snappy (fără depășire), unul la 3 cadre */}
          {n > 0 && (
            <div
              aria-hidden
              style={{
                position: "absolute",
                left: grid.x,
                top: grid.y,
                width: grid.beside ? grid.cols * grid.size + (grid.cols - 1) * grid.gap : CONTENT_W,
                display: "flex",
                flexWrap: grid.beside ? "wrap" : "nowrap",
                alignItems: "center",
                gap: grid.gap,
              }}
            >
              {Array.from({ length: n }, (_, i) => {
                const at = AT.tally + i * AT.step;
                const p = reduced ? 1 : springAt(frame, fps, "snappy", at, true);
                const o = reduced ? fadeAt(frame, fps, at) : Math.min(1, p * 1.5);
                return (
                  <div key={i} style={{ width: grid.size, height: grid.size, flexShrink: 0, scale: p.toFixed(4), opacity: o }}>
                    <Sun size={grid.size} stops={[B.plum, MIX.np]} />
                  </div>
                );
              })}
              {more > 0 && (
                <div
                  style={{
                    ...TYPE.meta,
                    fontWeight: 700,
                    color: INK2,
                    minWidth: grid.beside ? grid.size : undefined,
                    height: grid.size,
                    flexShrink: 0,
                    display: "flex",
                    alignItems: "center",
                    whiteSpace: "nowrap",
                    opacity: reduced ? fadeAt(frame, fps, lastPop + 3) : springAt(frame, fps, "smooth", lastPop + 3, true),
                  }}
                >
                  {`+${more}`}
                </div>
              )}
            </div>
          )}

          <div style={{ position: "absolute", left: PAD, top: unitY, width: CONTENT_W }}>
            <Line at={AT.unit} style={{ ...TYPE.lead, color: INK }}>{`${unitRo(count, "poză", "poze")} la ora de aur.`}</Line>
          </div>

          <div style={{ position: "absolute", left: PAD, top: kickerY, width: CONTENT_W }}>
            <Line at={AT.kicker} style={{ ...TYPE.lead, fontWeight: 700, color: INK }}>Ai prins ora de aur.</Line>
          </div>
        </>
      ) : (
        <div style={{ position: "absolute", left: PAD, top: 400, width: CONTENT_W }}>
          <Line at={AT.hero} style={{ ...TYPE.statement, color: INK }}>Ai prins ora de aur.</Line>
        </div>
      )}
    </AbsoluteFill>
  );
}
