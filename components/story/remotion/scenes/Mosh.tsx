"use client";

// design-v2 §6.13 „Cel mai tare ai sărit la” (mosh, PEAK 2). Wash night (fundalul viu din kit), card radial: totul e centrat.
// Beat 1: setup + piesa ca D-NAME + meta. Magic Move: piesa scade la .5 în antet, meta doar translatează.
// Beat 2: instrumentul (arc continuu pe 240°, gradient de căldură) se umple 0 → scor; scorul se rotește (odometru) și
// aterizează cu arcul hero (1.15 → 1), cu UNICUL inel de șoc din poveste. Beat 3: statisticile, vârful în g, „Simulat”.
// Stratul de conținut din spate (spec §1.0): scântei în culorile HEAT care urcă încet din pit, mai multe la scor mare;
// textul și datele stau pe loc după ~f141. Gol: inelul stins cu „?” și invitația. Fără shake sau flash; singura aură e
// cea a vârfului arcului (pulsează o dată la aterizarea cifrei).
// Datele: x.mosh (lib/storyExtras); fără el, rezerva din slide.big / slide.sub / x.moshToday / x.moshMeta. Fără nume în cod.
import { memo, type CSSProperties, type ReactNode } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dName, dNum, HEAT, TYPE } from "@/lib/brand";
import { scoreInk } from "@/lib/heatGauge";
import { fadeAt, springAt } from "@/lib/motion";
import { moshMoreRows } from "@/lib/storyExtras";
import type { SlideColors } from "@/lib/slideTheme";
import type { SlideData } from "@/lib/types";
import { AiLabel, Beat, Exit, Field, fitName, Handoff, Line, Spot, Tag } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import { isNum, type SceneProps, type StoryExtras } from "./shared";

const W = 1080;
const CONTENT_W = W - 2 * PAD; // 936
const TAU = Math.PI * 2;

// ── Cadrele (spec §6.13; cardul are 195, cue-ul chrome-ului în ultimele 9) ─────────────────────────────────
const T = {
  eyebrow: 0,
  setup: 6, // setup-ul (sau propoziția, fără piesă)
  song: 12, // rândurile piesei, la 3 cadre
  meta: 20,
  setupOut: 34, // setup-ul iese (6 cadre) înainte ca piesa să plece, ca titlul să nu treacă prin el
  move: 40, // Magic Move: piesa în antet
  metaMove: 42, // meta vine după piesă (follow-through de 2 cadre)
  gauge: 48, // inelul stins intră după ce trece meta
  ignite: 56, // umplerea arcului pornește; ajunge la scor la f96 (land)
  land: 96, // cifra aterizează
  ring: 98, // inelul de șoc pornește la impact
  ringDur: 18,
  din: 102,
  stats: 118, // stagger 3
  kicker: 126, // vârful, apoi „Simulat” la +2 (spec f146, adus mai devreme: totul stă de la f141, 45 de cadre până la cue)
} as const;
const ROLL_DUR = 10; // 320 ms pe coloană
const ROLL_STAGGER = 2;

// Golul: totul s-a așezat până pe la f60, apoi liniște.
const E = { ring: 8, q: 20, line: 34, invite: 40 } as const;

// ── Pozițiile (px de compoziție) ────────────────────────────────────────────────────────────────────────────
const EYEBROW_Y = 260;
const EYEBROW_LINE = 48; // Inter 40 × 1.2
const DOT = 20;
const DOT_GAP = 16;
const BEAT1_CENTER = 642; // centrul grupului setup + piesă + meta (spec: 400 … 885)
const SETUP_SIZE = 60;
const SETUP_LINE = SETUP_SIZE * 1.12;
const SETUP_GAP = 16;
const META_GAP = 32;
const META_SIZE = 44;
const META_LINE = META_SIZE * 1.25;
const STATEMENT_LINE = 64 * 1.12;
const STATEMENT_SCALE = 0.875; // 64 → 56 px în antet (T-LEAD)
const HEAD_Y = 340; // antetul după Magic Move: sub eyebrow (spec y 300 l-ar suprapune pe eyebrow, care ține 260–308)
const HEAD_SCALE = 0.5;
const HEAD_MIN_SCALE = 0.36;
const HEAD_GAP = 20;
const GAUGE = { cx: 540, cy: 1010, rOut: 430, rIn: 340 } as const;
const RING_TOP = GAUGE.cy - GAUGE.rOut; // 580
const HEAD_CLEAR = 24; // aer minim între antet și LED-urile de sus
const NUM_SIZE = 380;
// Cifrele Archivo urcă .70em, linia de bază e la .734em în caseta de .8: centrul vizual al cifrelor cade pe cy.
const NUM_TOP = Math.round(GAUGE.cy - 0.384 * NUM_SIZE); // 864
const Q_SIZE = 300;
const Q_TOP = Math.round(GAUGE.cy - 0.384 * Q_SIZE);
const DIN_Y = 1180;
const STATS_Y = 1300;
const STATS_H = Math.round(96 * 0.8 + 14 + 38 * 1.2); // 136
const CONTENT_END = 1600;

// ── Instrumentul: un arc continuu de 240° (golul jos), pistă și umplere pe aceeași geometrie și cu aceleași capete ──
// Umplerea e un gradient de-a lungul arcului, desenat din felii scurte care se suprapun (fără cusături, fără conic-gradient
// sau mască, deci merge la fel în player și în PNG). Pornește de la un albastru rece, dar luminos (nu bleumarinul HEAT[0],
// care dispărea pe night), trece prin violet → magenta → roz și urcă spre lime printr-o punte de piersică (interpolare OKLab,
// fără griul din mijlocul unui amestec RGB roz–lime). Vârful arcului e un cap rotund, cu miez alb și o aură în culoarea lui.
const R_MID = (GAUGE.rOut + GAUGE.rIn) / 2; // 385
const SW = 68; // grosimea arcului
const SWEEP = 240;
const A0 = -SWEEP / 2;
const BOX = { x: GAUGE.cx - GAUGE.rOut, y: GAUGE.cy - GAUGE.rOut, w: 2 * GAUGE.rOut, h: Math.ceil(GAUGE.rOut * 1.5) + 4 };
const VIEW = `${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`;
const SVG_STYLE: CSSProperties = { position: "absolute", left: 0, top: 0, width: BOX.w, height: BOX.h, overflow: "visible" };
const ORIGIN = `${GAUGE.cx - BOX.x}px ${GAUGE.cy - BOX.y}px`;

const f2 = (v: number) => (Math.round(v * 100) / 100).toString();
/** Punct pe arcul de mijloc; 0° = sus, în sensul acelor de ceas. */
function pt(deg: number, r = R_MID): { x: number; y: number } {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: GAUGE.cx + r * Math.cos(a), y: GAUGE.cy + r * Math.sin(a) };
}
const angleAt = (score: number) => A0 + (Math.max(0, Math.min(100, score)) / 100) * SWEEP;
function arcD(a0: number, a1: number, r = R_MID): string {
  const p0 = pt(a0, r);
  const p1 = pt(a1, r);
  return `M${f2(p0.x)} ${f2(p0.y)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${f2(p1.x)} ${f2(p1.y)}`;
}
const TRACK_D = arcD(A0, A0 + SWEEP);

// Rampa de culoare (OKLab): pozițiile sunt scoruri. Lime plin de la 91; între 86 și 91 (cifra e deja lime) vârful e verde-lime.
type Lch = [number, number, number];
function hexToLch(hex: string): Lch {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B2 = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B2), ((Math.atan2(B2, A) * 180) / Math.PI + 360) % 360];
}
function lchToHex([L, C, H]: Lch): string {
  const h = (H * Math.PI) / 180;
  const A = C * Math.cos(h);
  const B2 = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B2) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B2) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B2) ** 3;
  const enc = (c: number) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055;
    return Math.round(Math.max(0, Math.min(1, v)) * 255);
  };
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return `#${rgb.map((c) => enc(c).toString(16).padStart(2, "0")).join("")}`;
}
const RAMP: { at: number; lch: Lch }[] = (
  [
    [0, "#4C63F2"], // rece, dar luminos: se vede de la primul grad pe night
    [24, "#7B45E0"],
    [42, "#B02FC4"],
    [55, B.deep],
    [66, B.magenta],
    [75, B.pink],
    [83, "#FFA98C"], // apusul scurt dintre roz și lime: piersică, nu portocaliu saturat
    [91, B.lime],
    [100, B.lime],
  ] as const
).map(([at, hex]) => ({ at, lch: hexToLch(hex) }));
/** Culoarea arcului la scorul v (0..100). */
function rampAt(v: number): string {
  const x = Math.max(0, Math.min(100, v));
  let k = 0;
  while (k < RAMP.length - 2 && x > RAMP[k + 1].at) k++;
  const a = RAMP[k];
  const b = RAMP[k + 1];
  const t = b.at === a.at ? 0 : (x - a.at) / (b.at - a.at);
  // în OKLab (linie dreaptă între două trepte vecine): fără benzi saturate de nuanțe intermediare; treptele sunt
  // destul de apropiate (piersica face puntea roz → lime) ca amestecul să nu treacă prin gri
  const lab = (c: Lch) => [c[0], c[1] * Math.cos((c[2] * Math.PI) / 180), c[1] * Math.sin((c[2] * Math.PI) / 180)];
  const [la, aa, ba] = lab(a.lch);
  const [lb, ab, bb] = lab(b.lch);
  const A = aa + (ab - aa) * t;
  const B2 = ba + (bb - ba) * t;
  return lchToHex([la + (lb - la) * t, Math.hypot(A, B2), ((Math.atan2(B2, A) * 180) / Math.PI + 360) % 360]);
}

// Feliile umplerii: 240 × 1°, fiecare cu 0,6° peste următoarea (vecina o acoperă cu aproape aceeași culoare: fără cusătură;
// la 2° se vedeau trepte în zona unde culoarea se schimbă repede).
const SLICES = 240;
const SLICE_DEG = SWEEP / SLICES;
const SLICE_OVER = 0.6;
const SLICE = Array.from({ length: SLICES }, (_, k) => ({
  a0: A0 + k * SLICE_DEG,
  from: (k / SLICES) * 100,
  color: rampAt(((k + 0.5) / SLICES) * 100),
  d: arcD(A0 + k * SLICE_DEG, A0 + (k + 1) * SLICE_DEG + SLICE_OVER),
}));
const START = pt(A0);
const START_COLOR = rampAt(0);
/** Perf: feliile întregi ca elemente JSX create o dată (aceleași obiecte la fiecare cadru: React nu le mai compară). */
const SLICE_EL = SLICE.map((s, k) => <path key={k} d={s.d} fill="none" stroke={s.color} strokeWidth={SW} />);

/** Pista: același arc, cu capete rotunde. Statică (memo). */
const Track = memo(function Track({ color }: { color: string }) {
  return (
    <svg aria-hidden viewBox={VIEW} style={SVG_STYLE}>
      <path d={TRACK_D} fill="none" stroke={color} strokeWidth={SW} strokeLinecap="round" />
    </svg>
  );
});

/**
 * Umplerea până la scorul `v` (0..100). Capetele sunt cercuri desenate SUB felii: la început și la vârf se vede doar
 * jumătatea din afară, deci capătul e rotund ca la pistă, fără un disc de altă culoare peste gradient. Miezul alb al
 * vârfului stă deasupra. Memo: după ce umplerea ajunge la scor, `v` nu se mai schimbă.
 */
const Fill = memo(function Fill({ v }: { v: number }) {
  if (v <= 0) return null;
  const end = angleAt(v);
  const tip = pt(end);
  const tipColor = rampAt(v);
  const full = Math.floor((v / 100) * SLICES);
  return (
    <svg aria-hidden viewBox={VIEW} style={SVG_STYLE}>
      <circle cx={f2(START.x)} cy={f2(START.y)} r={SW / 2} fill={START_COLOR} />
      <circle cx={f2(tip.x)} cy={f2(tip.y)} r={SW / 2} fill={tipColor} />
      {SLICE.slice(0, full).map((s, k) => {
        // ultima felie întreagă nu trece de vârf (altfel suprapunerea ei ar ieși în fața capului rotund)
        if (k === full - 1 && (v / 100) * SLICES - full < SLICE_OVER / SLICE_DEG) return <path key={k} d={arcD(s.a0, end)} fill="none" stroke={s.color} strokeWidth={SW} />;
        return SLICE_EL[k];
      })}
      {full < SLICES && end > SLICE[full].a0 + 0.01 && <path d={arcD(SLICE[full].a0, end)} fill="none" stroke={rampAt(v)} strokeWidth={SW} />}
      <circle cx={f2(tip.x)} cy={f2(tip.y)} r={SW * 0.16} fill={B.white} opacity={0.92} />
    </svg>
  );
});

/** Aura vârfului: radial-gradient în culoarea scorului, mai puternică o clipă la aterizarea cifrei. */
function TipGlow({ v, boost }: { v: number; boost: number }) {
  if (v <= 0) return null;
  const tip = pt(angleAt(v));
  const color = rampAt(v);
  const size = 300;
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: size,
        height: size,
        transform: `translate(${(tip.x - BOX.x - size / 2).toFixed(1)}px, ${(tip.y - BOX.y - size / 2).toFixed(1)}px)`,
        background: `radial-gradient(circle, ${alpha(color, 0.55)} 0%, ${alpha(color, 0.22)} 32%, ${alpha(color, 0)} 68%)`,
        opacity: Number(Math.min(1, 0.75 + 0.25 * boost).toFixed(3)),
        scale: (1 + 0.18 * boost).toFixed(3),
      }}
    />
  );
}

/** Umplerea: pornește la f56 și ajunge la scor exact când aterizează cifra (f96), lent la plecare, apoi „trântește”. */
const SWEEP_EASE = Easing.bezier(0.55, 0, 0.2, 1);
const fillAt = (frame: number, score: number) => score * SWEEP_EASE(interpolate(frame, [T.ignite, T.land], [0, 1], clamp));
const EASE_OUT = { ...clamp, easing: Easing.out(Easing.cubic) };

// ── Scânteile din spate (stratul de conținut care respiră și în hold, spec §1.0) ─────────────────────────────
// Căldura scorului urcă din „pit”: scântei în culorile HEAT ies din golul de jos al instrumentului (y 1230) și urcă
// prin el până sub LED-urile de sus (y 640), răsfirându-se ușor, în 4–7 s; se aprind jos, se sting sus. Mai multe
// la scor mare. Deterministe (fără random): poziție, perioadă și fază din indice (secvențe cu raportul de aur).
const EMBERS = Array.from({ length: 16 }, (_, j) => ({
  x: 330 + ((j * 0.618034) % 1) * 420,
  period: 120 + ((j * 37) % 91),
  phase: (j * 0.381966) % 1,
  size: [20, 28, 24, 32][j % 4],
  color: HEAT[3 + (j % 3)],
  sway: 10 + (j % 4) * 6,
}));
const EMBER_Y0 = 1230;
const EMBER_RISE = 590;
const emberBg = (c: string) => `radial-gradient(circle, ${c} 0%, ${c} 30%, ${alpha(c, 0)} 70%)`;
// După aterizare, cifra stă în aer curat: scânteile se sting când trec prin spatele ei (și al lui „din 100”), cu o
// margine moale de 56 px, și reapar deasupra ei. Fără asta, se vedeau puncte prin ochiul lui „9” și lipite de cifre.
type Box = { x0: number; x1: number; y0: number; y1: number };
const CLEAR_EDGE = 56;

function Embers({ frame, count, shift, clear, box }: { frame: number; count: number; shift: number; clear: number; box: Box }) {
  const layer = interpolate(frame, [T.ignite, T.ignite + 30], [0, 1], clamp);
  return (
    <div aria-hidden style={{ position: "absolute", inset: 0, opacity: layer }}>
      {EMBERS.slice(0, count).map((e, j) => {
        const u = (((frame / e.period + e.phase) % 1) + 1) % 1;
        const x = e.x + (e.x - GAUGE.cx) * 0.4 * u + e.sway * Math.sin(TAU * (u * 1.4 + e.phase));
        const y = EMBER_Y0 + shift - u * EMBER_RISE;
        const away = Math.hypot(Math.max(box.x0 - x, 0, x - box.x1), Math.max(box.y0 - y, 0, y - box.y1));
        const keep = 1 - clear * (1 - Math.min(1, away / CLEAR_EDGE));
        const o = 0.6 * Math.min(1, u / 0.2) * Math.min(1, (1 - u) / 0.45) * keep;
        return (
          <div
            key={j}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: e.size,
              height: e.size,
              background: emberBg(e.color),
              transform: `translate(${(x - e.size / 2).toFixed(1)}px, ${(y - e.size / 2).toFixed(1)}px) scale(${(1 - 0.45 * u).toFixed(3)})`,
              opacity: Number(o.toFixed(3)),
            }}
          />
        );
      })}
    </div>
  );
}

// ── Odometrul scorului (doar aici în poveste, plus anul de pe outro) ─────────────────────────────────────────
// Fereastra unei coloane = caseta rândului (.8em) plus .1em aer sus, cu margini moi (mască statică), ca un tambur:
// cifra veche se stinge sus, cea nouă intră de jos fără să iasă sub casetă (peste „din 100”). Coloanele pornesc de la
// dreapta, la 2 cadre; cea din dreapta face o tură în plus (se rotește mai repede), fiecare în 320 ms, cu ease-out.
// Rândurile au pasul 1em, cu linia de bază la .834em: în fereastra care începe la −.1em, exact pe linia de bază statică.
// Sub reduced motion: textul final.
const ROLL_MASK = "linear-gradient(180deg, transparent 0%, #000 13%, #000 96%, transparent 100%)";
/** Cadrul de la care toate coloanele stau: de aici cifra e text static (aceeași linie de bază, ~30 de noduri mai puțin). */
const ROLL_END = (text: string) => T.land + ROLL_STAGGER * (text.length - 1) + ROLL_DUR;

// Perechile de cifre în Archivo 900 wdth 62, cu tracking-ul D-NUM (văzute la 380 și 96 px): „4” are diagonala mult în
// stânga, așa că fără aer intră în cifra dinainte („94”, „14”, „44”); „1” are talpa pe toată lățimea tabulară, iar
// kern-ul de −0.08em din spec §2.2 o lipea de vecină („100”, „19”). Deci: +0.04em înainte de „4”, nimic după „1”.
const K4 = 0.04;
/** Aerul de după caracterul `i` (em), același pe tambur și pe cifra statică, ca trecerea dintre ele să nu sară. */
const kernAt = (a: readonly string[], i: number) => (a[i + 1] === "4" && /\d/.test(a[i]) ? K4 : 0);
/** Lățimea cifrei-erou (em): sloturi tabulare de .44em, tracking-ul D-NUM, plus aerul dinainte de „4”. */
const numWidthEm = (text: string) => {
  const a = [...text];
  return a.reduce((s, _, i) => s + 0.44 - 0.04 + kernAt(a, i), 0);
};

function Roll({ text, frame }: { text: string; frame: number }) {
  const chars = [...text];
  const n = chars.length;
  return (
    <span role="img" aria-label={text} style={{ whiteSpace: "nowrap" }}>
      {chars.map((ch, i) => {
        const order = n - 1 - i;
        const d = /\d/.test(ch) ? Number(ch) : 0;
        const rows = Array.from({ length: d + 1 + (order === 0 ? 10 : 0) }, (_, k) => String(k % 10));
        const start = T.land + order * ROLL_STAGGER;
        const p = interpolate(frame, [start, start + ROLL_DUR], [0, 1], EASE_OUT);
        return (
          <span
            key={i}
            aria-hidden
            style={{
              display: "inline-block",
              verticalAlign: "top",
              height: "0.9em",
              // fereastra e cu .05em mai lată în ambele părți (padding, compensat de margini), ca bara lui „4”, care
              // iese din slot, să nu fie tăiată în tambur și să nu „crească” la trecerea pe cifra statică
              padding: "0 0.05em",
              margin: `-0.1em ${(kernAt(chars, i) - 0.05).toFixed(2)}em 0 -0.05em`,
              overflow: "hidden",
              WebkitMaskImage: ROLL_MASK,
              maskImage: ROLL_MASK,
            }}
          >
            <span style={{ display: "block", translate: `0 ${(-(rows.length - 1) * p).toFixed(4)}em` }}>
              {rows.map((r, k) => (
                <span key={k} style={{ display: "block", height: "1em", lineHeight: 1 }}>
                  {r}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Cifre statice cu aerul din kernAt: scorul după tambur și valorile din rândul de statistici. */
function Kerned({ text }: { text: string }) {
  const a = [...text];
  const parts: ReactNode[] = [];
  let run = "";
  a.forEach((ch, i) => {
    const k = kernAt(a, i);
    if (!k) {
      run += ch;
      return;
    }
    if (run) parts.push(run);
    run = "";
    parts.push(<span key={i} style={{ marginRight: `${k}em` }}>{ch}</span>);
  });
  if (run) parts.push(run);
  return <>{parts}</>;
}

// ── Datele cardului ─────────────────────────────────────────────────────────────────────────────────────────
type Mosh = NonNullable<StoryExtras["mosh"]>;
type Variant = Mosh["variant"];
type Song = NonNullable<Mosh["song"]>;
type Model = {
  variant: Variant;
  eyebrow: string;
  score: number | null;
  song: Song | null;
  stats: { value: string; label: string }[];
  peak: string | null;
  ai: string | null;
  simulated: boolean;
};

const LIVE: ReadonlySet<Variant> = new Set<Variant>(["festival", "today", "other"]);
const SONG_SUB = /^La [„"](.+?)[”"] – (.+?)(?: \((estimat)\))?$/;
const SET_SUB = /^În timpul setului (.+?)(?: \((estimat)\))?$/;
const toScore = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && isNum(v.trim()) ? Number(v.trim().replace(",", ".")) : NaN;
  return Number.isFinite(n) && n >= 1 ? Math.min(100, Math.round(n)) : null;
};

/** x.mosh când există; altfel rezerva din slide (scorul din big, piesa din sub) și ora din x.moshToday / x.moshMeta. */
function modelOf(slide: SlideData, x: StoryExtras): Model {
  const stats = moshMoreRows(slide.moshMore);
  const sub = (slide.sub ?? "").trim();
  const ai = slide.aiNote && sub ? sub : null;
  const m = x.mosh;
  if (m) {
    const score = m.variant === "empty" ? null : toScore(m.score);
    const variant: Variant = score === null ? "empty" : m.variant;
    return {
      variant,
      eyebrow: m.eyebrow ?? "",
      score,
      song: m.song?.artist ? m.song : null,
      stats,
      peak: LIVE.has(variant) && m.peakG ? `Vârf ${m.peakG} g` : null,
      ai,
      simulated: score !== null && (!!m.simulated || (!!x.demo && variant === "festival")),
    };
  }
  const score = toScore(slide.big);
  const meta = x.moshMeta ?? "";
  const clip = /^din clip/i.test(meta);
  const time = /\b(\d{2}:\d{2})\b/.exec(meta)?.[1];
  const g = /vârf\s+([\d.,]+)\s*g/i.exec(meta)?.[1];
  const variant: Variant = score === null ? "empty" : x.moshToday ? "today" : clip ? "clip" : "festival";
  let song: Song | null = null;
  if (!ai) {
    let hit = SONG_SUB.exec(sub);
    if (hit) song = { title: hit[1], artist: hit[2], exact: !hit[3] };
    else if ((hit = SET_SUB.exec(sub))) song = { artist: hit[1], exact: !hit[2] };
  }
  if (song && variant === "today" && !song.exact) song = null; // în afara festivalului: doar piesa exactă de pe ecran
  const eyebrow =
    variant === "empty" ? "" : x.moshToday ? `Măsurat azi, la ${x.moshToday.at}, în Mosh Mode` : time ? (clip ? `Din clipul tău · ${time}` : `Vârful tău · ${time}`) : "";
  return { variant, eyebrow, score, song, stats, peak: LIVE.has(variant) && g ? `Vârf ${g} g` : null, ai, simulated: score !== null && !!x.demo && variant === "festival" };
}

/** `parts`: artistul și sursa, pe două rânduri (fără „·”) când meta nu încape pe unul. */
type Head = { kind: "song"; setup: string; name: string; meta: string | null; parts?: readonly [string, string] } | { kind: "statement"; text: string };

function headOf(song: Song | null, title?: string): Head {
  if (song?.title) {
    const src = song.exact ? "melodia de pe ecranul mare" : "piesă estimată după program";
    return { kind: "song", setup: "Cel mai tare ai sărit la", name: `„${song.title}”`, meta: `${song.artist} · ${src}`, parts: [song.artist, src] };
  }
  if (song?.artist) return { kind: "song", setup: "Cel mai tare ai sărit în timpul setului", name: song.artist, meta: song.exact ? null : "după programul scenelor" };
  // B3: scorul sesiunii (nu recordul) vine cu titlul lui; altfel formularea pentru record
  return { kind: "statement", text: title && title !== "Cel mai mare mosh al tău" ? `${title}.` : "Cel mai mare mosh al tău." };
}

// ── Măsurători estimate (fără DOM): câte rânduri are un text Inter și cum se rupe numele ───────────────────
/** Avansuri aproximative Inter 600–700 (em), puțin largi: doar ca să știm dacă un rând se rupe. */
function interEm(s: string): number {
  let w = 0;
  for (const ch of s) {
    if (ch === " ") w += 0.26;
    else if ("il.,:;'’!|íîìïjIÎ".includes(ch)) w += 0.3;
    else if ("ftr".includes(ch)) w += 0.39;
    else if ("mwMW".includes(ch)) w += 0.88;
    else if (/[A-ZĂÂȘȚ]/.test(ch)) w += 0.68;
    else if (/\d/.test(ch)) w += 0.62;
    else w += 0.58;
  }
  return w;
}
const linesOf = (s: string, size: number, width: number) => (interEm(s) * size > width * 0.94 ? 2 : 1);

// Treptele D-NAME din spec (160 → 150 → 128 → 112), plus 96 și 88 doar pentru titlurile foarte lungi: în antet
// (la .5) rămân ≥ 44 px, iar o elipsă în mijlocul unui titlu se citește mai rău decât o treaptă în plus.
const NAME_SIZES = [160, 150, 128, 112, 96, 88] as const;
const NAME_MIN = NAME_SIZES[NAME_SIZES.length - 1];
const fitsAt = (t: string, s: number) => fitName(t, { size: s, minSize: s, lines: 1 }).fits;
/** Taie un rând prea lung cu „…” la capăt, ca să încapă la mărimea `s`. */
function ellipsize(t: string, s: number): string {
  let out = t;
  while (out.length > 1 && !fitsAt(`${out}…`, s)) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

/**
 * Piesa ca D-NAME: un rând la 160 → 150 → 128 dacă încape (antetul rămâne compact), altfel două rânduri echilibrate
 * (după caractere) la cea mai mare treaptă la care încap amândouă; altfel, la 88, rânduri umplute în ordine și
 * elipsa la capătul celui de-al doilea (ordinea de citire rămâne).
 */
function songLayout(name: string): { lines: string[]; size: number } {
  for (const s of NAME_SIZES.slice(0, 3)) if (fitsAt(name, s)) return { lines: [name], size: s };
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return { lines: [ellipsize(name, NAME_MIN)], size: NAME_MIN };
  const split = (i: number) => [words.slice(0, i).join(" "), words.slice(i).join(" ")];
  for (const s of NAME_SIZES) {
    // dintre rupturile la care încap ambele rânduri, cea mai echilibrată (după caractere)
    let best: string[] | null = null;
    for (let i = 1; i < words.length; i++) {
      const l = split(i);
      if (l.every((x) => fitsAt(x, s)) && (!best || Math.max(l[0].length, l[1].length) < Math.max(best[0].length, best[1].length))) best = l;
    }
    if (best) return { lines: best, size: s };
  }
  let n = 1;
  while (n < words.length - 1 && fitsAt(words.slice(0, n + 1).join(" "), NAME_MIN)) n++;
  const first = words.slice(0, n).join(" ");
  const rest = words.slice(n).join(" ");
  return { lines: [fitsAt(first, NAME_MIN) ? first : ellipsize(first, NAME_MIN), fitsAt(rest, NAME_MIN) ? rest : ellipsize(rest, NAME_MIN)], size: NAME_MIN };
}

// ── Piese mici ──────────────────────────────────────────────────────────────────────────────────────────────
const center: CSSProperties = { position: "absolute", left: PAD, width: CONTENT_W, textAlign: "center" };
const setupStyle = (ink: string): CSSProperties => ({ ...TYPE.statement, fontSize: SETUP_SIZE, color: alpha(ink, 0.8), textWrap: "balance" });
const metaStyle = (ink: string): CSSProperties => ({ fontFamily: TYPE.meta.fontFamily, fontWeight: 600, fontSize: META_SIZE, lineHeight: 1.25, color: alpha(ink, 0.72), textWrap: "balance", margin: 0 });

/** Eyebrow centrat (T-EYEBROW cu punctul-cue), urcă din mască la `at`. */
function CenterEyebrow({ text, at, ink, dot }: { text: string; at: number; ink: string; dot: string }) {
  if (!text) return null;
  return (
    <div style={{ ...center, top: EYEBROW_Y }}>
      <Line at={at} style={{ ...TYPE.eyebrow, color: alpha(ink, 0.72), textWrap: "balance" }}>
        <span>
          <span style={{ display: "inline-block", verticalAlign: "top", width: DOT, height: DOT, borderRadius: DOT / 2, marginTop: (EYEBROW_LINE - DOT) / 2, marginRight: DOT_GAP, background: dot }} />
          {text}
        </span>
      </Line>
    </div>
  );
}

/** Rândul de statistici: coloane centrate; cu 3, cea din mijloc stă exact pe axa instrumentului. */
function Stats({ rows, y, ink }: { rows: { value: string; label: string }[]; y: number; ink: string }) {
  const cols = rows.length === 3 ? "1fr auto 1fr" : `repeat(${rows.length}, 1fr)`;
  return (
    <div style={{ position: "absolute", left: PAD, width: CONTENT_W, top: y, display: "grid", gridTemplateColumns: cols, columnGap: 40 }}>
      {rows.map((r, k) => (
        <Beat key={r.label} at={T.stats + 3 * k}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
            <p style={{ ...dNum(96), color: ink, whiteSpace: "nowrap" }}>
              <Kerned text={r.value} />
            </p>
            <p style={{ ...TYPE.floor, color: alpha(ink, 0.72), whiteSpace: "nowrap" }}>{r.label}</p>
          </div>
        </Beat>
      ))}
    </div>
  );
}

/** Inelul de șoc (o dată pe poveste): cerc fix de 1000 px, bordură lime 6 px, scale .6 → 1.4, opacitate .5 → 0, 18 cadre. */
function ShockRing({ frame, cy }: { frame: number; cy: number }) {
  const k = frame - T.ring;
  if (k < 0 || k >= T.ringDur) return null;
  const p = k / T.ringDur;
  const s = 0.6 + 0.8 * Easing.out(Easing.cubic)(p);
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: GAUGE.cx - 500,
        top: cy - 500,
        width: 1000,
        height: 1000,
        boxSizing: "border-box",
        borderRadius: "50%",
        border: `6px solid ${B.lime}`,
        scale: s.toFixed(4),
        opacity: Number((0.5 * (1 - p)).toFixed(3)),
        willChange: "transform, opacity",
      }}
    />
  );
}

// ── Scena ───────────────────────────────────────────────────────────────────────────────────────────────────
export function MoshScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const md = modelOf(slide, x);
  if (md.score === null) return <EmptyMosh slide={slide} c={c} frame={frame} fps={fps} reduced={reduced} />;

  const ink = c.ink;
  const score = md.score;
  const head = headOf(md.song, slide.title);
  const headY = HEAD_Y + (md.eyebrow && linesOf(md.eyebrow, 40, CONTENT_W - DOT - DOT_GAP) > 1 ? EYEBROW_LINE : 0);

  // Beat 1: grupul setup + piesă + meta, centrat pe BEAT1_CENTER (cu 2 rânduri de piesă = pozițiile din spec).
  const song = head.kind === "song" ? songLayout(head.name) : null;
  const songH = song ? song.lines.length * song.size * 0.9 : 0;
  const setupH = head.kind === "song" ? linesOf(head.setup, SETUP_SIZE, CONTENT_W) * SETUP_LINE : 0;
  // un artist lung: artistul și sursa pe rânduri separate, nu un rând nou care începe cu „·”
  const meta = head.kind === "song" && head.meta ? (head.parts && linesOf(head.meta, META_SIZE, CONTENT_W) > 1 ? head.parts.join("\n") : head.meta) : null;
  const metaH = meta ? meta.split("\n").reduce((n, l) => n + linesOf(l, META_SIZE, CONTENT_W), 0) * META_LINE : 0;
  const groupTop = Math.round(BEAT1_CENTER - (setupH + SETUP_GAP + songH + (metaH ? META_GAP + metaH : 0)) / 2);
  const songY1 = groupTop + setupH + SETUP_GAP;
  const metaY1 = songY1 + songH + META_GAP;
  const statementY1 = Math.round(BEAT1_CENTER - STATEMENT_LINE / 2);

  // Antetul (după Magic Move) trebuie să încapă deasupra LED-urilor de sus (y 580): întâi piesa se micșorează mai mult,
  // abia apoi (eyebrow pe 2 rânduri + piesă și meta lungi) instrumentul coboară.
  let hs = HEAD_SCALE;
  let headBottom: number;
  if (song) {
    const room = RING_TOP - HEAD_CLEAR - headY - (metaH ? HEAD_GAP + metaH : 0);
    if (songH * hs > room) hs = Math.max(HEAD_MIN_SCALE, 40 / song.size, room / songH); // nimic sub 38 px în antet
    headBottom = headY + songH * hs + (metaH ? HEAD_GAP + metaH : 0);
  } else {
    headBottom = headY + STATEMENT_LINE * STATEMENT_SCALE;
  }
  const metaY2 = headY + songH * hs + HEAD_GAP;
  // plafonat ca rândul de jos (statistici + vârf) să se termine tot până la y 1600
  const shift = Math.min(74, Math.max(0, Math.ceil(headBottom - (RING_TOP - HEAD_CLEAR))));
  const cy = GAUGE.cy + shift;

  // Beat 3: statistici → vârful (sau textul AI) → „Simulat”, de sus în jos, fiecare doar dacă există.
  const kicker = md.peak ? ({ kind: "peak", text: md.peak } as const) : md.ai && !md.stats.length ? ({ kind: "ai", text: md.ai } as const) : null;
  let y = STATS_Y + shift;
  const statsY = md.stats.length ? y : null;
  if (statsY !== null) y += STATS_H + 40;
  const kickerY = kicker ? y : null;
  if (kicker) y += (kicker.kind === "peak" ? 50 : linesOf(kicker.text, 48, CONTENT_W) * 60 + 16 + 42) + 16;
  const tagInline = md.simulated && kicker?.kind === "peak" && y + 56 > CONTENT_END;
  const tagY = md.simulated && !tagInline ? y : null;

  // Instrumentul intră (opacitate + scale .94 → 1) după ce trece meta; LED-urile se aprind de la f56.
  // reduced motion: arcul plin, doar cu fade; altfel umplerea 0 → scor (memo-ul Fill o îngheață după f96)
  const fillV = reduced ? score : frame < T.ignite ? 0 : frame >= T.land ? score : Number(fillAt(frame, score).toFixed(2));
  const fillO = reduced ? fadeAt(frame, fps, T.ignite) : 1;
  const boost = reduced ? 0 : interpolate(frame, [T.land, T.land + 3, T.land + 22], [0, 1, 0], clamp);
  const gIn = reduced ? 1 : springAt(frame, fps, "smooth", T.gauge);
  const gOpacity = reduced ? fadeAt(frame, fps, T.gauge) : Math.min(1, springAt(frame, fps, "smooth", T.gauge, true));
  const gMoving = !reduced && frame >= T.gauge && frame < T.gauge + 16;

  // Cifra: tamburul 0 → scor, aterizează de la 1.15 pe arcul hero (singura depășire a cardului).
  const text = String(score);
  const land = reduced ? 1 : springAt(frame, fps, "hero", T.land);
  const numOpacity = reduced ? fadeAt(frame, fps, T.land) : interpolate(frame, [T.land, T.land + 4], [0, 1], clamp);
  const numMoving = !reduced && frame >= T.land && frame < T.land + 20;
  // aerul curat din jurul cifrei (cerneala cifrelor ≈ .35em deasupra centrului) și al lui „din 100”, pentru scântei
  const half = (numWidthEm(text) * NUM_SIZE) / 2 + 12;
  const clearBox = { x0: GAUGE.cx - half, x1: GAUGE.cx + half, y0: cy - 0.35 * NUM_SIZE - 12, y1: DIN_Y + shift + 50 };
  const clearOn = interpolate(frame, [T.land, T.land + 10], [0, 1], clamp);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <Spot color={B.pink} opacity={0.2} x={GAUGE.cx} y={cy} r={640} at={T.ignite} />
      {!reduced && frame >= T.ignite && <Embers frame={frame} count={6 + Math.round(score / 10)} shift={shift} clear={clearOn} box={clearBox} />}
      {!reduced && <ShockRing frame={frame} cy={cy} />}

      <CenterEyebrow text={md.eyebrow} at={T.eyebrow} ink={ink} dot={c.accent} />

      {/* Beat 1 → antet */}
      {head.kind === "song" && song ? (
        <>
          {frame < T.setupOut + 6 && (
            <div style={{ ...center, top: groupTop }}>
              <Exit at={T.setupOut}>
                <Line at={T.setup} style={setupStyle(ink)}>{head.setup}</Line>
              </Exit>
            </div>
          )}
          <Handoff at={T.move} from={{ x: PAD, y: songY1 }} to={{ x: PAD + (CONTENT_W * (1 - hs)) / 2, y: headY }} scale={hs} style={{ width: CONTENT_W }}>
            <Line at={T.song} pad="name" style={{ ...dName(song.size), color: ink, textAlign: "center", whiteSpace: "nowrap" }}>
              {song.lines.join("\n")}
            </Line>
          </Handoff>
          {meta && (
            <Handoff at={T.metaMove} from={{ x: PAD, y: metaY1 }} to={{ x: PAD, y: metaY2 }} style={{ width: CONTENT_W, textAlign: "center" }}>
              <Line at={T.meta} style={metaStyle(ink)}>{meta}</Line>
            </Handoff>
          )}
        </>
      ) : head.kind === "statement" ? (
        <Handoff
          at={T.move}
          from={{ x: PAD, y: statementY1 }}
          to={{ x: PAD + (CONTENT_W * (1 - STATEMENT_SCALE)) / 2, y: headY }}
          scale={STATEMENT_SCALE}
          style={{ width: CONTENT_W, textAlign: "center" }}
        >
          <Line at={T.setup} style={{ ...TYPE.statement, color: ink, textWrap: "balance" }}>{head.text}</Line>
        </Handoff>
      ) : null}

      {/* Beat 2: instrumentul */}
      <div
        style={{
          position: "absolute",
          left: BOX.x,
          top: BOX.y + shift,
          width: BOX.w,
          height: BOX.h,
          transformOrigin: ORIGIN,
          scale: (0.94 + 0.06 * gIn).toFixed(4),
          opacity: gOpacity,
          willChange: gMoving ? "transform, opacity" : undefined,
        }}
      >
        <Track color={alpha(ink, 0.1)} />
        {frame >= T.ignite && (
          <div style={{ position: "absolute", inset: 0, opacity: fillO }}>
            <TipGlow v={fillV} boost={boost} />
            <Fill v={fillV} />
          </div>
        )}
      </div>

      {frame >= T.land && (
        <div
          style={{
            position: "absolute",
            left: 0,
            width: W,
            top: NUM_TOP + shift,
            textAlign: "center",
            transformOrigin: `50% ${GAUGE.cy - NUM_TOP}px`,
            scale: (1.15 - 0.15 * land).toFixed(4),
            opacity: numOpacity,
            willChange: numMoving ? "transform, opacity" : undefined,
          }}
        >
          <p style={{ ...dNum(NUM_SIZE), color: scoreInk(score), whiteSpace: "nowrap" }}>
            {reduced || frame >= ROLL_END(text) ? <Kerned text={text} /> : <Roll text={text} frame={frame} />}
          </p>
        </div>
      )}

      <div style={{ ...center, top: DIN_Y + shift }}>
        <Beat at={T.din} y={16}>
          <p style={{ ...TYPE.meta, color: alpha(ink, 0.72) }}>din 100</p>
        </Beat>
      </div>

      {/* Beat 3 */}
      {statsY !== null && <Stats rows={md.stats} y={statsY} ink={ink} />}
      {kicker && kickerY !== null && (
        <div style={{ ...center, top: kickerY, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <Beat at={T.kicker}>
            {kicker.kind === "peak" ? (
              <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
                <p style={{ ...TYPE.meta, color: alpha(ink, 0.64) }}>{kicker.text}</p>
                {tagInline && <Tag kind="simulat" color={ink} />}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <p style={{ ...TYPE.body, fontSize: 48, color: alpha(ink, 0.72), textWrap: "balance", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {kicker.text}
                </p>
                <div style={{ marginTop: 16 }}>
                  <AiLabel color={ink} />
                </div>
              </div>
            )}
          </Beat>
        </div>
      )}
      {tagY !== null && (
        <div style={{ ...center, top: tagY, display: "flex", justifyContent: "center" }}>
          <Beat at={T.kicker + 2} y={12}>
            <Tag kind="simulat" color={ink} />
          </Beat>
        </div>
      )}
    </AbsoluteFill>
  );
}

/** Starea goală: inelul stins (pista segmentată), „?” și invitația în Mosh Mode. Totul stă după ~f60; nimic nu buclează. */
function EmptyMosh({ slide, c, frame, fps, reduced }: { slide: SlideData; c: SlideColors; frame: number; fps: number; reduced: boolean }) {
  const ink = c.ink;
  const ring = reduced ? 1 : springAt(frame, fps, "smooth", E.ring);
  const ringOpacity = reduced ? fadeAt(frame, fps, E.ring) : Math.min(1, springAt(frame, fps, "smooth", E.ring, true));
  const q = reduced ? 1 : springAt(frame, fps, "hero", E.q);
  const qOpacity = reduced ? fadeAt(frame, fps, E.q) : interpolate(frame, [E.q, E.q + 4], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <CenterEyebrow text={slide.title || "Cel mai mare mosh al tău"} at={0} ink={ink} dot={c.accent} />
      <div style={{ position: "absolute", left: BOX.x, top: BOX.y, width: BOX.w, height: BOX.h, transformOrigin: ORIGIN, scale: (0.94 + 0.06 * ring).toFixed(4), opacity: ringOpacity }}>
        <Track color={alpha(ink, 0.12)} />
      </div>
      <div style={{ position: "absolute", left: 0, width: W, top: Q_TOP, textAlign: "center", transformOrigin: `50% ${GAUGE.cy - Q_TOP}px`, scale: (1.15 - 0.15 * q).toFixed(4), opacity: qOpacity }}>
        <p aria-hidden style={{ ...dNum(Q_SIZE), color: alpha(ink, 0.25) }}>?</p>
      </div>
      <div style={{ ...center, top: 1300 }}>
        <Line at={E.line} style={{ ...TYPE.statement, fontSize: 60, fontWeight: 700, lineHeight: 1.2, color: ink, textWrap: "balance" }}>
          Încă n-ai un vârf măsurat.
        </Line>
      </div>
      <div style={{ ...center, top: 1390 }}>
        <Line at={E.invite} style={{ ...TYPE.body, fontSize: 48, color: alpha(ink, 0.8), textWrap: "balance" }}>
          Intră în Mosh Mode la următorul concert și aflăm la ce piesă ai sărit cel mai tare.
        </Line>
      </div>
    </AbsoluteFill>
  );
}
