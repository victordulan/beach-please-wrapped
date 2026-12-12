"use client";

// Kit-ul poveștii v2 „Spotlight Keynote” (docs/design-v2/spec.md §2–4, §12): primitivele comune ale scenelor.
// Px de compoziție (1080×1920). Doar transform și opacitate; fără bucle, fără sin(), fără flash-uri.
// Reduced motion: același timeline; fiecare beat devine un fade de 200 ms, cifrele apar direct finale.
// Poziționare: componentele cu x/y stau absolut pe canvas; restul curg într-un <At> (primitives.tsx).
// `at` = cadrul de intrare; lipsă = static, deja pe loc. Galeria: /qa/kit.
import { memo, type CSSProperties, type ReactNode } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { AiSpark } from "@/components/brand/Logo";
import { alpha, BRAND as B, dName, dNum, MIX, TYPE } from "@/lib/brand";
import { countAt, EASE, exitAt, fadeAt, springAt, type SpringPreset } from "@/lib/motion";
import { fmtDec, fmtInt } from "@/lib/ro";
import { PAD, clamp, useReducedMotion } from "./primitives";

// ── Măsurători (Archivo 900 / Inter, măsurate în Chrome; em) ─────────────────────────────────────────────
// Archivo: ascent .878, descent .21; cifrele urcă .70, Ă Â Î .885, virgula lui Ș Ț coboară .33.
// Inter: ascent .969, descent .241; Ă Â Î .947, virgula lui ș ț .236. Măștile au loc sus și jos pentru ele.
type Pad = "text" | "num" | "name";
const MASK: Record<Pad, readonly [number, number]> = { text: [0.12, 0.1], num: [0.12, 0.08], name: [0.14, 0.26] };
const W = 1080;
const CONTENT_W = W - 2 * PAD; // 936

/** O mască (overflow hidden) cu loc pentru diacritice; interiorul urcă din ea cu progresul `p` (poate depăși 1). */
function Mask({ p, fade, pad, children }: { p: number; fade?: number; pad: Pad; children: ReactNode }) {
  const [t, b] = MASK[pad];
  return (
    <div style={{ overflow: "hidden", margin: `-${t}em 0 -${b}em` }}>
      <div style={{ padding: `${t}em 0 ${b}em`, translate: `0 ${((1 - p) * 100).toFixed(3)}%`, opacity: fade }}>{children}</div>
    </div>
  );
}

/** Line mask rise (gramatica textului): fiecare rând urcă din mască cu arcul smooth; „\n” = rânduri separate, la `step` cadre. */
export function Line({ at, children, step = 3, spring = "smooth", pad = "text", style }: { at?: number; children: ReactNode; step?: number; spring?: SpringPreset; pad?: Pad; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const lines = typeof children === "string" && children.includes("\n") ? children.split("\n") : [children];
  return (
    <div style={style}>
      {lines.map((line, k) => {
        if (at === undefined) return <div key={k}>{line}</div>;
        const start = at + k * step;
        return (
          <Mask key={k} pad={pad} p={reduced ? 1 : springAt(frame, fps, spring, start)} fade={reduced ? fadeAt(frame, fps, start) : undefined}>
            {line}
          </Mask>
        );
      })}
    </div>
  );
}

/** Un beat: copiii apar la cadrul `at` cu arcul smooth (urcă `y` = 24 px + opacitate). */
export function Beat({ at, children, y = 24, spring = "smooth", style }: { at: number; children: ReactNode; y?: number; spring?: SpringPreset; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (useReducedMotion()) return <div style={{ ...style, opacity: fadeAt(frame, fps, at) }}>{children}</div>;
  const p = springAt(frame, fps, spring, at);
  return <div style={{ ...style, translate: `0 ${((1 - p) * y).toFixed(2)}px`, opacity: Math.min(1, p) }}>{children}</div>;
}

/** Ieșirea standard la cadrul `at`: 6 cadre, Easing.in(cubic), urcă 24 px și dispare. */
export function Exit({ at, children, style }: { at: number; children: ReactNode; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const e = exitAt(frame, at);
  const opacity = reduced ? 1 - fadeAt(frame, fps, at) : e.opacity;
  return <div style={{ ...style, translate: reduced ? undefined : `0 ${e.y.toFixed(2)}px`, opacity, visibility: opacity <= 0 ? "hidden" : undefined }}>{children}</div>;
}

// ── Fundalul viu (decizia lui Victor, 12 dec, 18:50: „fără fundaluri plate”, spec §1.0) ──────────────────
// Peste wash-ul cardului: trei „bloom”-uri de lumină în culorile vecine din paletă, care plutesc încet (un mesh
// gradient ieftin: doar transform pe straturi pre-randate), plus un motiv în mișcare: lumini de scenă care se
// leagănă pe fundalurile închise, unde sonore care pornesc din colț pe cele deschise. Totul e determinist din cadru,
// lent (perioade de 7–11 s) și cu contrast mic, ca textul să rămână citibil. Reduced motion: poza de la cadrul 0.
/** Motivul în mișcare din spatele textului: lumini de scenă, unde sonore sau nimic. */
export type FieldMotif = "beams" | "ripples" | "none";

const up = (hex: string) => hex.toUpperCase();
/** Bloom-urile pe wash: [culoare, opacitate în centru]. Culorile vecine din paletă, fără lime (spec §2.1). */
const BLOOMS: Record<string, readonly (readonly [string, number])[]> = {
  [up(B.night)]: [[B.plum, 0.9], [B.deep, 0.34], [MIX.np, 0.8]],
  [up(B.night800)]: [[B.plum, 0.8], [B.deep, 0.28], [MIX.np, 0.7]],
  [up(B.plum)]: [[B.magenta, 0.36], [B.deep, 0.5], [B.night, 0.55]],
  [up(B.deep)]: [[B.magenta, 0.62], [B.plum, 0.5], [B.pink, 0.36]],
  [up(B.magenta)]: [[B.pink, 0.7], [B.deep, 0.42], [MIX.mp, 0.6]],
  [up(B.pink)]: [[B.magenta, 0.34], [MIX.pm, 0.7], [B.mist, 0.5]],
  [up(B.mist)]: [[B.pink, 0.36], [MIX.pm, 0.6], [B.white, 0.9]],
};
const LIGHT = new Set([up(B.magenta), up(B.pink), up(B.mist)]);
// Traseele bloom-urilor: centru, rază, amplitudine, perioadă (cadre), fază. Fără random(): același cadru, aceeași poză.
const BLOOM_PATH = [
  { x: 170, y: 420, r: 760, ax: 130, ay: 100, period: 270, phase: 0 },
  { x: 980, y: 1080, r: 820, ax: 150, ay: 130, period: 330, phase: 2.1 },
  { x: 300, y: 1680, r: 720, ax: 120, ay: 90, period: 300, phase: 4.2 },
] as const;
const BEAMS = [
  { x: 150, angle: -24, sway: 6, period: 300, phase: 0.6 },
  { x: 560, angle: -3, sway: 5, period: 360, phase: 2.4 },
  { x: 960, angle: 19, sway: 6, period: 330, phase: 4.4 },
] as const;
const RIPPLE = { x: 900, y: 360, life: 180, gap: 60, r0: 140, r1: 1260 } as const;
const TAU = Math.PI * 2;

/** Primul hex din `css` (wash-ul plat sau primul stop al unui cer), cu majuscule. */
const baseOf = (css: string) => up(/#[0-9a-f]{6}/i.exec(css)?.[0] ?? B.night);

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

// Un con de lumină cu margini moi: profilul orizontal se stinge spre margini, iar masca verticală îl aprinde puțin
// deasupra sursei (sub ecran) și îl stinge spre cer. Static: se rotește doar containerul.
const BEAM_MASK = "linear-gradient(0deg, transparent 0%, #000 16%, #000 42%, transparent 86%)";
const Beam = memo(function Beam() {
  return (
    <div
      style={{
        width: 560,
        height: 2400,
        background: `linear-gradient(90deg, ${alpha(B.white, 0)} 0%, ${alpha(B.white, 0.07)} 34%, ${alpha(B.white, 0.1)} 50%, ${alpha(B.white, 0.07)} 66%, ${alpha(B.white, 0)} 100%)`,
        clipPath: "polygon(44% 100%, 56% 100%, 100% 0%, 0% 0%)",
        WebkitMaskImage: BEAM_MASK,
        maskImage: BEAM_MASK,
      }}
    />
  );
});

/**
 * Fundalul cardului: wash-ul (`css`, plat sau cer) plus lumină care plutește și un motiv în mișcare.
 * `motif` implicit: lumini de scenă pe fundalurile închise, unde sonore pe cele deschise. `still` = fără mișcare.
 */
export function Field({ css, motif, still = false, blooms = true }: { css: string; motif?: FieldMotif; still?: boolean; blooms?: boolean }) {
  const frame = useCurrentFrame();
  const reduced = useReducedMotion();
  const base = baseOf(css);
  const light = LIGHT.has(base);
  const m: FieldMotif = motif ?? (light || base === up(B.plum) ? "ripples" : "beams");
  const t = still || reduced ? 0 : frame;
  const set = BLOOMS[base] ?? BLOOMS[up(B.night)];
  const ink = light ? B.night : B.white;
  return (
    <AbsoluteFill style={{ background: css, overflow: "hidden" }}>
      {blooms &&
        BLOOM_PATH.map((p, i) => {
          const [color, a] = set[i];
          const w = (TAU * t) / p.period + p.phase;
          const dx = p.ax * Math.sin(w);
          const dy = p.ay * Math.cos(w * 0.8);
          const s = 1 + 0.07 * Math.sin(w * 0.6 + 1);
          return (
            <div
              key={i}
              aria-hidden
              style={{ position: "absolute", left: p.x - p.r, top: p.y - p.r, transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(4)})`, willChange: t ? "transform" : undefined }}
            >
              <Bloom color={color} a={a} r={p.r} />
            </div>
          );
        })}
      {m === "beams" &&
        BEAMS.map((b, i) => {
          const rot = b.angle + b.sway * Math.sin((TAU * t) / b.period + b.phase);
          return (
            <div
              key={`b${i}`}
              aria-hidden
              style={{ position: "absolute", left: b.x - 280, top: 2020 - 2400, transformOrigin: "50% 100%", transform: `rotate(${rot.toFixed(2)}deg)`, willChange: t ? "transform" : undefined }}
            >
              <Beam />
            </div>
          );
        })}
      {m === "ripples" &&
        !(still || reduced) &&
        [0, 1, 2].map((k) => {
          const p = (((t + k * RIPPLE.gap) % RIPPLE.life) + RIPPLE.life) % RIPPLE.life / RIPPLE.life;
          const eased = 1 - (1 - p) ** 2;
          const r = RIPPLE.r0 + (RIPPLE.r1 - RIPPLE.r0) * eased;
          return (
            <div
              key={`r${k}`}
              aria-hidden
              style={{
                position: "absolute",
                left: RIPPLE.x - RIPPLE.r1,
                top: RIPPLE.y - RIPPLE.r1,
                width: 2 * RIPPLE.r1,
                height: 2 * RIPPLE.r1,
                borderRadius: "50%",
                border: `6px solid ${alpha(ink, light ? 0.1 : 0.12)}`,
                transform: `scale(${(r / RIPPLE.r1).toFixed(4)})`,
                opacity: (1 - p) ** 1.4,
                willChange: "transform, opacity",
              }}
            />
          );
        })}
    </AbsoluteFill>
  );
}

// ── Eyebrow și Statement (Magic Move) ─────────────────────────────────────────────────────────────────────
const DOT = 20;
const DOT_GAP = 16;
const EYEBROW_SIZE = 40;
// Linia de bază Inter (em de la vârful rândului): .964 la line-height 1.2 (eyebrow), .924 la 1.12 (statement).
const BASE_EYEBROW = 0.964;
const BASE_STATEMENT = 0.924;

function EyebrowRow({ children, color, dotColor }: { children: ReactNode; color: string; dotColor: string }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: DOT_GAP, color }}>
      <div style={{ width: DOT, height: DOT, marginTop: (TYPE.eyebrow.lineHeight * EYEBROW_SIZE - DOT) / 2, borderRadius: DOT / 2, background: dotColor, flexShrink: 0 }} />
      <span>{children}</span>
    </div>
  );
}

/** Eyebrow (T-EYEBROW): punct-cue 20 px + Inter 700 40/1.2, la (72, 260); urcă din mască la `at`. */
export function Eyebrow({ children, at, color = alpha(B.white, 0.64), dotColor = B.white, x = PAD, y = 260 }: { children: ReactNode; at?: number; color?: string; dotColor?: string; x?: number; y?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const row = <EyebrowRow color={color} dotColor={dotColor}>{children}</EyebrowRow>;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: W - x - PAD, ...TYPE.eyebrow }}>
      {at === undefined ? row : (
        <Mask pad="text" p={reduced ? 1 : springAt(frame, fps, "smooth", at)} fade={reduced ? fadeAt(frame, fps, at) : undefined}>
          {row}
        </Mask>
      )}
    </div>
  );
}

/** Magic Move generic: copiii stau la `to` (scara finală `scale`) și pornesc din `from`, nescalați; arc smooth, origine 0 0. */
export function Handoff({ at, from, to, scale = 1, children, style }: { at?: number; from: { x: number; y: number }; to: { x: number; y: number }; scale?: number; children: ReactNode; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  let m = at === undefined ? 0 : springAt(frame, fps, "smooth", at);
  let opacity: number | undefined;
  if (reduced && at !== undefined) {
    // fără mișcare: dispare 100 ms din `from`, reapare 100 ms la `to`
    const t = (frame - at) / (0.1 * fps);
    m = t < 1 ? 0 : 1;
    opacity = t < 0 ? 1 : t < 1 ? 1 - t : Math.min(1, t - 1);
  }
  return (
    <div
      style={{
        ...style,
        position: "absolute",
        left: to.x,
        top: to.y,
        transformOrigin: "0 0",
        translate: `${((from.x - to.x) * (1 - m)).toFixed(2)}px ${((from.y - to.y) * (1 - m)).toFixed(2)}px`,
        scale: (1 + (scale - 1) * m).toFixed(4),
        opacity,
      }}
    >
      {children}
    </div>
  );
}

/**
 * Propoziția-cheie (T-STATEMENT 64/1.12) singură pe scenă la y 760; cu `handoff`, Magic Move în 12 cadre (smooth) în eyebrow la y 260.
 * Pentru rânduri intenționate folosește „\n” (ambele straturi rup la fel).
 */
export function Statement({
  children,
  at,
  handoff,
  color = B.white,
  eyebrowColor,
  dotColor,
  x = PAD,
  y = 760,
  toY = 260,
  size = 64,
  weight = 600,
}: {
  children: string;
  at?: number;
  handoff?: number;
  color?: string;
  eyebrowColor?: string;
  dotColor?: string;
  x?: number;
  y?: number;
  toY?: number;
  size?: number;
  weight?: 600 | 700;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const ebColor = eyebrowColor ?? alpha(color, 0.64);
  const dot = dotColor ?? color;
  const font: CSSProperties = { fontFamily: TYPE.statement.fontFamily, fontSize: size, letterSpacing: TYPE.statement.letterSpacing, whiteSpace: "pre-line" };

  if (reduced) {
    const shown = at === undefined ? 1 : fadeAt(frame, fps, at);
    const moved = handoff === undefined ? 0 : fadeAt(frame, fps, handoff);
    return (
      <>
        <div style={{ position: "absolute", left: x, top: y, width: CONTENT_W, ...font, fontWeight: weight, lineHeight: TYPE.statement.lineHeight, color, opacity: shown * (1 - moved) }}>{children}</div>
        {handoff !== undefined && (
          <div style={{ position: "absolute", left: x, top: toY, width: W - x - PAD, ...TYPE.eyebrow, whiteSpace: "pre-line", opacity: moved }}>
            <EyebrowRow color={ebColor} dotColor={dot}>{children}</EyebrowRow>
          </div>
        )}
      </>
    );
  }

  const k = EYEBROW_SIZE / size; // scara la poziția de eyebrow (64 → .625)
  const dotL = DOT / k; // punctul și golul, în px de layout (la `size`)
  const indent = dotL + DOT_GAP / k;
  const m = handoff === undefined ? 0 : springAt(frame, fps, "smooth", handoff);
  const mc = Math.min(1, m);
  // liniile de bază: eyebrow-ul final cade exact unde ar sta un <Eyebrow y={toY}> (Inter .964 vs .924)
  const top = toY + (BASE_EYEBROW - BASE_STATEMENT) * EYEBROW_SIZE;
  const baseL = BASE_STATEMENT * size;
  const dotTop = baseL - (BASE_EYEBROW * EYEBROW_SIZE - (TYPE.eyebrow.lineHeight * EYEBROW_SIZE) / 2) / k - dotL / 2;
  const rise = at === undefined ? 1 : springAt(frame, fps, "smooth", at);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top,
        width: indent + CONTENT_W,
        transformOrigin: "0 0",
        translate: `0 ${((y - top) * (1 - m)).toFixed(2)}px`,
        scale: (1 + (k - 1) * m).toFixed(4),
        ...font,
      }}
    >
      <div style={{ position: "absolute", left: 0, top: dotTop, width: dotL, height: dotL, borderRadius: dotL / 2, background: dot, opacity: mc }} />
      <div style={{ marginLeft: indent, width: CONTENT_W, translate: `${(-indent * (1 - m)).toFixed(2)}px 0` }}>
        <Mask pad="text" p={rise}>
          <div style={{ position: "relative" }}>
            <div style={{ fontWeight: weight, lineHeight: TYPE.statement.lineHeight, color, opacity: 1 - mc }}>{children}</div>
            <div aria-hidden style={{ position: "absolute", left: 0, right: 0, top: `${BASE_STATEMENT - BASE_EYEBROW}em`, fontWeight: 700, lineHeight: TYPE.eyebrow.lineHeight, letterSpacing: 0, color: ebColor, opacity: mc }}>
              {children}
            </div>
          </div>
        </Mask>
      </div>
    </div>
  );
}

// ── Eroul: cifre în sloturi fixe și nume care se micșorează ───────────────────────────────────────────────
const NUMERIC = /^[\d\s.,:%+−-]+$/;
// Avansuri Archivo 900 wdth 62 (em): cifrele tabulare .44, separatoarele .222.
const NUM_W: Record<string, number> = { ".": 0.222, ",": 0.222, ":": 0.222, " ": 0.11, "%": 0.742, "+": 0.528, "-": 0.24, "−": 0.24 };
const numWidthEm = (t: string, tracking: number) =>
  [...t].reduce((s, ch, i) => s + (/\d/.test(ch) ? 0.44 : (NUM_W[ch] ?? 0.44)) + tracking - (ch === "1" && i < t.length - 1 ? 0.08 : 0), 0);

/** Mărimea D-NUM după lungime (spec §2.2: 1 cifră 760, 2 → 680, 3 → 600, 4–5 → 440/400, 7 → 270), micșorată să încapă în `maxWidth`. */
export function heroNumSize(text: string, maxWidth = CONTENT_W): number {
  const n = text.length;
  const base = n <= 1 ? 760 : n === 2 ? 680 : n === 3 ? 600 : n === 4 ? 440 : n === 5 ? 400 : n === 6 ? 320 : 270;
  const w = numWidthEm(text, base >= 200 ? -0.04 : -0.02) * base;
  return w <= maxWidth ? base : Math.floor((base * maxWidth) / w);
}

// Avansuri Archivo 900 wdth 75, majuscule (em), măsurate în Chrome. Necunoscute: .6.
const NAME_W: Record<string, number> = {
  A: 0.615, B: 0.594, C: 0.604, D: 0.601, E: 0.551, F: 0.493, G: 0.642, H: 0.623, I: 0.299, J: 0.526, K: 0.621, L: 0.512, M: 0.796,
  N: 0.626, O: 0.65, P: 0.566, Q: 0.65, R: 0.601, S: 0.556, T: 0.56, U: 0.616, V: 0.589, W: 0.822, X: 0.595, Y: 0.583, Z: 0.56,
  Ă: 0.615, Â: 0.615, Î: 0.299, Ș: 0.556, Ț: 0.56, "0": 0.52, "1": 0.472, "2": 0.509, "3": 0.518, "4": 0.514, "5": 0.516, "6": 0.521,
  "7": 0.489, "8": 0.512, "9": 0.521, " ": 0.134, ".": 0.26, ",": 0.26, "!": 0.289, "?": 0.488, "'": 0.235, "’": 0.229, "-": 0.272,
  "&": 0.677, ":": 0.26, "(": 0.389, ")": 0.389, "/": 0.288, "+": 0.573, "„": 0.26, "”": 0.26,
};
const nameWidthEm = (t: string) => [...t.toLocaleUpperCase("ro-RO")].reduce((s, ch) => s + (NAME_W[ch] ?? 0.6) - 0.01, 0);
const NAME_STEPS = [170, 150, 128, 112, 96, 88, 80, 72, 64]; // spec §2.2: 170 → 150 → 128 → 112, apoi treptele mici

// Perf: scenele cheamă fitName la FIECARE cadru, cu aceleași argumente (funcție pură): rezultatul se ține minte.
const FIT_CACHE = new Map<string, { size: number; fits: boolean }>();
/** Cea mai mare mărime D-NAME (din `size` în jos, până la `minSize`) la care `text` încape în `lines` rânduri echilibrate de `maxWidth`. */
export function fitName(text: string, { maxWidth = CONTENT_W, size = 170, minSize = 112, lines = 2 }: { maxWidth?: number; size?: number; minSize?: number; lines?: 1 | 2 } = {}): { size: number; fits: boolean } {
  const key = `${maxWidth}|${size}|${minSize}|${lines}|${text}`;
  const hit = FIT_CACHE.get(key);
  if (hit) return { ...hit };
  const r = fitNameRaw(text, maxWidth, size, minSize, lines);
  if (FIT_CACHE.size > 2000) FIT_CACHE.clear();
  FIT_CACHE.set(key, r);
  return { ...r };
}
function fitNameRaw(text: string, maxWidth: number, size: number, minSize: number, lines: 1 | 2): { size: number; fits: boolean } {
  const words = text.trim().split(/\s+/);
  const ww = words.map(nameWidthEm);
  const space = NAME_W[" "] - 0.01;
  const span = (a: number, b: number) => ww.slice(a, b).reduce((s, w) => s + w, 0) + Math.max(0, b - a - 1) * space;
  let best = span(0, words.length); // un rând
  if (lines === 2) for (let k = 1; k < words.length; k++) best = Math.min(best, Math.max(span(0, k), span(k, words.length)));
  const steps = [size, ...NAME_STEPS.filter((s) => s < size && s >= minSize)];
  const limit = maxWidth * 0.97; // marjă pentru măsurătoarea estimată
  for (const s of steps) if (best * s <= limit) return { size: s, fits: true };
  return { size: steps[steps.length - 1], fits: false };
}

/** Cifre în sloturi fixe: `text` aliniat la dreapta pe `template` (textul final); kern −0.08em după fiecare „1” din șablon. */
function Numeral({ text, template = text }: { text: string; template?: string }) {
  if (text.length > template.length) template = text;
  const n = template.length;
  const lead = n - text.length;
  const out: ReactNode[] = [];
  let buf = "";
  let hidden = lead > 0;
  const flush = (kern: boolean, key: number) => {
    if (!buf) return;
    out.push(
      <span key={key} aria-hidden={hidden || undefined} style={hidden || kern ? { opacity: hidden ? 0 : undefined, marginRight: kern ? "-0.08em" : undefined } : undefined}>
        {buf}
      </span>,
    );
    buf = "";
  };
  for (let i = 0; i < n; i++) {
    const h = i < lead;
    if (h !== hidden) {
      flush(false, i);
      hidden = h;
    }
    buf += h ? template[i] : text[i - lead];
    if (template[i] === "1" && i < n - 1) flush(true, i);
  }
  flush(false, n);
  return <>{out}</>;
}

/**
 * Eroul cardului (Archivo 900): cifră (D-NUM, wdth 62, sloturi fixe, kern după „1”) sau nume (D-NAME, wdth 75, majuscule,
 * max 2 rânduri echilibrate, se micșorează înainte de elipsă). Intră din mască cu arcul hero: singura depășire a cardului.
 * `template` = textul final, pentru o cifră care bifează (1 → 14) în sloturi fixe. `children` (ex. <Count/>) înlocuiește textul.
 */
export function Hero({
  text,
  children,
  at,
  kind,
  size,
  minSize,
  color = B.white,
  template,
  spring = "hero",
  maxWidth = CONTENT_W,
  lines = 2,
}: {
  text: string;
  children?: ReactNode;
  at?: number;
  kind?: "num" | "name";
  size?: number;
  minSize?: number;
  color?: string;
  template?: string;
  spring?: SpringPreset;
  maxWidth?: number;
  lines?: 1 | 2;
}) {
  const num = (kind ?? (NUMERIC.test(text) ? "num" : "name")) === "num";
  if (num) {
    const s = size ?? heroNumSize(template ?? text, maxWidth);
    return (
      <Line at={at} spring={spring} pad="num" style={{ ...dNum(s), color, whiteSpace: "nowrap" }}>
        {children ?? (
          <span role="img" aria-label={template ?? text}>
            <Numeral text={text} template={template} />
          </span>
        )}
      </Line>
    );
  }
  const max = size ?? 170;
  const fit = fitName(text, { maxWidth, size: max, minSize: minSize ?? (max >= 128 ? 112 : Math.round(max * 0.8)), lines });
  const clampStyle: CSSProperties = fit.fits ? {} : { display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" };
  return (
    <Line at={at} spring={spring} pad="name" style={{ ...dName(fit.size), color, maxWidth }}>
      <div style={clampStyle}>{children ?? text}</div>
    </Line>
  );
}

/** Numărătoare în sloturi fixe (TICK, ≤ 1 s): `from` → `to` între `at` și `at + duration`; finalul e în aria-label și apare direct sub reduced motion. */
export function Count({ to, from = 0, at, duration = 30, decimals = 0 }: { to: number; from?: number; at?: number; duration?: number; decimals?: number }) {
  const frame = useCurrentFrame();
  const reduced = useReducedMotion();
  const fmt = (v: number) => (decimals > 0 ? fmtDec(v, decimals) : fmtInt(v));
  const final = fmt(to);
  const v = reduced || at === undefined ? to : countAt(frame, from, to, at, duration);
  return (
    <span role="img" aria-label={final} style={{ fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }}>
      <Numeral text={fmt(v)} template={final} />
    </span>
  );
}

/** Odometru: fiecare caracter care diferă între `from` și `to` se rotește în coloana lui (în sus), de la dreapta la stânga, `stagger` cadre între coloane. */
export function Odometer({ from, to, at, stagger = 3, spring = "hero", lineHeight = 0.8 }: { from: string; to: string; at?: number; stagger?: number; spring?: SpringPreset; lineHeight?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const label = { role: "img", "aria-label": to } as const;
  if (reduced || at === undefined || from === to) return <span {...label} style={{ fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }}>{to}</span>;
  const n = Math.max(from.length, to.length);
  const f = from.padStart(n, " ");
  const t = to.padStart(n, " ");
  const order: number[] = [];
  for (let i = n - 1, c = 0; i >= 0; i--) order[i] = f[i] !== t[i] ? c++ : -1;
  const H = 1.2; // rânduri mai înalte decât glifa, ca vecinele să nu se vadă la oprire
  const pull = (lineHeight - H) / 2;
  const out: ReactNode[] = [];
  let run = "";
  const flush = (key: number) => {
    if (run) out.push(<span key={`s${key}`}>{run}</span>);
    run = "";
  };
  for (let i = 0; i < n; i++) {
    if (order[i] < 0) {
      run += t[i];
      continue;
    }
    flush(i);
    const col: string[] = [f[i]];
    if (/\d/.test(f[i]) && /\d/.test(t[i])) for (let d = Number(f[i]); d !== Number(t[i]); ) col.push(String((d = (d + 1) % 10)));
    else col.push(t[i]);
    const p = springAt(frame, fps, spring, at + order[i] * stagger);
    out.push(
      <span key={i} style={{ display: "inline-block", verticalAlign: "top", height: `${H}em`, margin: `${pull}em 0`, overflow: "hidden" }}>
        <span style={{ display: "block", translate: `0 ${(-(col.length - 1) * p * H).toFixed(4)}em` }}>
          {col.map((ch, r) => (
            <span key={r} style={{ display: "block", height: `${H}em`, lineHeight: H, whiteSpace: "pre" }}>{ch}</span>
          ))}
        </span>
      </span>,
    );
  }
  flush(n);
  return <span {...label} style={{ fontVariantNumeric: "tabular-nums lining-nums", whiteSpace: "nowrap" }}><span aria-hidden>{out}</span></span>;
}

// ── Etichete și capsule ───────────────────────────────────────────────────────────────────────────────────
const TAG_TEXT = { estimat: "Estimat", simulat: "Simulat", demo: "Demo · date fictive" } as const;

/** Eticheta de proveniență (T-FLOOR 38, cerneală 100%, capsulă h 56): „Estimat”, „Simulat” sau „Demo · date fictive”. */
export function Tag({ kind, children, color = B.white }: { kind: keyof typeof TAG_TEXT; children?: ReactNode; color?: string }) {
  return (
    <span
      style={{
        ...TYPE.floor,
        display: "inline-flex",
        alignItems: "center",
        height: 56,
        padding: "0 22px",
        borderRadius: 28,
        background: alpha(color, 0.1),
        boxShadow: `inset 0 0 0 1px ${alpha(color, 0.14)}`,
        color,
        whiteSpace: "nowrap",
      }}
    >
      {children ?? TAG_TEXT[kind]}
    </span>
  );
}

/** Marcajul AI: Inter 700 26 (≈ 9–10 px pe telefon), majuscule spațiate, cerneala la 56%. Rândul are AI_LABEL_H px. */
export const AI_LABEL_SIZE = 26;
export const AI_LABEL_H = Math.round(AI_LABEL_SIZE * 1.2);

/**
 * Marcajul AI (Art. 9.2), discret la cererea lui Victor: steluța + „AI”, mic, cu cerneala textului la 56%, ca o
 * semnătură. `inline`: stă la capătul propoziției scrise de AI (legat de ultimul cuvânt cu un spațiu nedespărțitor,
 * deci nu rămâne singur pe rând); altfel e un rând mic sub text. Cititorul de ecran aude „Text generat cu AI”.
 */
export function AiLabel({ color = B.white, inline = false }: { color?: string; inline?: boolean }) {
  const mark = (
    <span
      role="note"
      aria-label="Text generat cu AI"
      style={{
        fontFamily: TYPE.floor.fontFamily,
        fontWeight: 700,
        fontSize: AI_LABEL_SIZE,
        lineHeight: 1.2,
        letterSpacing: "0.06em",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        color,
        opacity: 0.56,
        whiteSpace: "nowrap",
        verticalAlign: inline ? "0.12em" : undefined,
      }}
    >
      <AiSpark size={16} color={color} />
      <span aria-hidden>AI</span>
    </span>
  );
  return inline ? (
    <>
      {"  "}
      {mark}
    </>
  ) : (
    mark
  );
}

/**
 * Textul scris de AI cu marcajul la capăt: ultimul cuvânt și marcajul stau împreună (nowrap), deci marcajul nu
 * rămâne niciodată singur pe un rând (Chrome rupe după un spațiu nedespărțitor înaintea unui inline-flex).
 */
export function AiText({ text, color = B.white }: { text: string; color?: string }) {
  const t = text.trim();
  const cut = t.search(/\S+$/);
  return (
    <>
      {t.slice(0, cut)}
      <span style={{ whiteSpace: "nowrap" }}>
        {t.slice(cut)}
        <AiLabel color={color} inline />
      </span>
    </>
  );
}

/** Capsulă (rază h/2) pentru chip-uri și kicker-e; statică (pentru intrare, învelește-o în <Beat>). */
export function Capsule({ children, h = 88, bg = B.lime, color = B.night, size = 44, weight = 700, pad = 36, style }: { children: ReactNode; h?: number; bg?: string; color?: string; size?: number; weight?: 600 | 700; pad?: number; style?: CSSProperties }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: h,
        padding: `0 ${pad}px`,
        borderRadius: h / 2,
        background: bg,
        color,
        fontFamily: TYPE.floor.fontFamily,
        fontSize: size,
        fontWeight: weight,
        lineHeight: 1,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </span>
  );
}

// ── Lumină, soare, flood, coloane ─────────────────────────────────────────────────────────────────────────
/** Lumina statică din spatele eroului: disc radial `color` la `opacity` (vârf), rază `r`; cu `at`, se aprinde în 12 cadre. */
export function Spot({ color = B.pink, opacity = 0.22, x, y, r = 600, at }: { color?: string; opacity?: number; x: number; y: number; r?: number; at?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const on = at === undefined ? 1 : reduced ? fadeAt(frame, fps, at) : interpolate(frame, [at, at + 12], [0, 1], { ...clamp, easing: EASE.time });
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: x - r,
        top: y - r,
        width: 2 * r,
        height: 2 * r,
        background: `radial-gradient(closest-side, ${alpha(color, opacity)} 0%, ${alpha(color, opacity * 0.6)} 40%, ${alpha(color, opacity * 0.18)} 72%, ${alpha(color, 0)} 100%)`,
        opacity: on,
      }}
    />
  );
}

// Dungile (spec §2.1): la 52/68/84% din înălțime, groase 3,6/5,2/6,8% din diametru, decupate prin mască.
const SUN_MASK =
  "linear-gradient(180deg, #000 0%, #000 52%, transparent 52%, transparent 55.6%, #000 55.6%, #000 68%, transparent 68%, transparent 73.2%, #000 73.2%, #000 84%, transparent 84%, transparent 90.8%, #000 90.8%)";

/** Soarele AFTR static: disc cu gradient și trei dungi decupate (prin ele se vede ce e în spate). Și pentru mini-sori. */
export const Sun = memo(function Sun({ size, stops = [B.pink, MIX.mp, B.magenta], style }: { size: number; stops?: readonly string[]; style?: CSSProperties }) {
  return (
    <div
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: stops.length > 1 ? `linear-gradient(180deg, ${stops.join(", ")})` : stops[0],
        WebkitMaskImage: SUN_MASK,
        maskImage: SUN_MASK,
        ...style,
      }}
    />
  );
});

const Sea = memo(function Sea({ horizon, cx, color, glints }: { horizon: number; cx: number; color: string; glints: string | false }) {
  return (
    <>
      <div style={{ position: "absolute", left: 0, top: horizon, width: W, height: 1920 - horizon, background: color }} />
      {glints &&
        [
          [470, 0.35, 30],
          [310, 0.22, 62],
          [170, 0.12, 90],
        ].map(([w, o, dy]) => (
          <div key={w} style={{ position: "absolute", left: cx - w / 2, top: horizon + dy, width: w, height: 14, borderRadius: 7, background: glints, opacity: o }} />
        ))}
    </>
  );
});

const SUN_POSE = { sink: { size: 760, from: 1180, to: 1800 }, rise: { size: 640, from: 1900, to: 1560 } } as const;

/**
 * Soarele cu dungi peste mare: apune (`sink`, intro: Ø760, centrul 1180 → 1800) sau răsare (`rise`, outro: Ø640, 1900 → 1560),
 * tăiat la orizont, cu easing TIME între `at` și `at + duration`. Dungi statice, fără bucle; sub reduced motion stă în poza finală.
 */
export function SunDisc({
  direction = "sink",
  from,
  to,
  at = 30,
  duration = 80,
  size,
  cx = W / 2,
  horizon = 1560,
  stops,
  sea = B.night,
  glints = B.pink,
}: {
  direction?: "rise" | "sink";
  from?: number;
  to?: number;
  at?: number;
  duration?: number;
  size?: number;
  cx?: number;
  horizon?: number;
  stops?: readonly string[];
  sea?: string | false;
  glints?: string | false;
}) {
  const frame = useCurrentFrame();
  const reduced = useReducedMotion();
  const pose = SUN_POSE[direction];
  const d = size ?? pose.size;
  const y0 = from ?? pose.from;
  const y1 = to ?? pose.to;
  const p = reduced ? 1 : interpolate(frame, [at, at + duration], [0, 1], { ...clamp, easing: EASE.time });
  const moving = !reduced && frame >= at && frame < at + duration;
  return (
    <>
      <div style={{ position: "absolute", left: 0, top: 0, width: W, height: horizon, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: cx - d / 2, top: y1 - d / 2, translate: `0 ${((y0 - y1) * (1 - p)).toFixed(2)}px`, willChange: moving ? "transform" : undefined }}>
          <Sun size={d} stops={stops} />
        </div>
      </div>
      {sea && <Sea horizon={horizon} cx={cx} color={sea} glints={glints} />}
    </>
  );
}

/** Flood-ul (o dată pe poveste, la Top 5 #1): disc Ø480 din (x, y) care acoperă tot cardul în `duration` = 12 cadre (doar scale). */
export function Flood({ x, y, color = B.magenta, at, duration = 12 }: { x: number; y: number; color?: string; at: number; duration?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  if (frame < at) return null;
  if (reduced) return <AbsoluteFill style={{ background: color, opacity: fadeAt(frame, fps, at) }} />;
  if (frame >= at + duration) return <AbsoluteFill style={{ background: color }} />;
  const R = 240;
  const far = Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, 1920 - y), Math.hypot(W - x, 1920 - y));
  const s = interpolate(frame, [at, at + duration], [0, (far + 8) / R], { ...clamp, easing: EASE.time });
  return <div aria-hidden style={{ position: "absolute", left: x - R, top: y - R, width: 2 * R, height: 2 * R, borderRadius: R, background: color, scale: s.toFixed(4), willChange: "transform" }} />;
}

/**
 * Coloane verticale (ex. minutele pe seri): fiecare urcă din linia de bază `y` cu arcul smooth, la `stagger` = 4 cadre,
 * capac cu rază 24; o zi cu 0 primește un ciot de 8 px. `peak` (index) trece în `peakColor` la `peakAt` (crossfade).
 */
export function Bars({
  values,
  at,
  x = PAD,
  y,
  width = 148,
  gap = 49,
  max = 340,
  color = alpha(B.white, 0.22),
  peak,
  peakColor = B.white,
  peakAt,
  stagger = 4,
}: {
  values: number[];
  at?: number;
  x?: number;
  y: number;
  width?: number;
  gap?: number;
  max?: number;
  color?: string;
  peak?: number;
  peakColor?: string;
  peakAt?: number;
  stagger?: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const top = Math.max(1, ...values);
  const hs = values.map((v) => (v > 0 ? Math.max(8, Math.round((max * v) / top)) : 8));
  const left = (i: number) => i * (width + gap);
  const cap = `${Math.min(24, width / 2)}px ${Math.min(24, width / 2)}px 0 0`;
  const peakOn = peak === undefined ? 0 : peakAt === undefined ? 1 : reduced ? fadeAt(frame, fps, peakAt) : springAt(frame, fps, "smooth", peakAt, true);
  return (
    <div aria-hidden style={{ position: "absolute", left: x, top: y - max, width: left(values.length - 1) + width, height: max, overflow: "hidden" }}>
      {hs.map((h, i) => {
        const start = (at ?? 0) + i * stagger;
        const p = at === undefined || reduced ? 1 : springAt(frame, fps, "smooth", start);
        const o = at !== undefined && reduced ? fadeAt(frame, fps, start) : undefined;
        const box: CSSProperties = { position: "absolute", left: left(i), top: max - h, width, height: h, borderRadius: cap, translate: `0 ${((1 - p) * h).toFixed(2)}px`, opacity: o };
        return (
          <div key={i} style={{ ...box, background: color }}>
            {i === peak && <div style={{ position: "absolute", inset: 0, borderRadius: cap, background: peakColor, opacity: peakOn }} />}
          </div>
        );
      })}
    </div>
  );
}
