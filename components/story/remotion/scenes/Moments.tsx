"use client";

// design-v2 §6.15 „Momentele tale” (P2, 165 f, deep; Art. 10.2: doar pozele omului, niciun nume). Semnătura: cut & collapse.
// f0–90: tăieturi pe tot ecranul, câte una pe poză (18 cadre la 5 poze; în general 90/n, deci 15 la 6 poze, pe grila
// de 120 BPM), fiecare cu un push-in liniar 1 → 1,04. f90: ultima poză se strânge (FLIP) în celula ei din grila 2×3
// (x 72, y 356, celule 456×340, gap 24, raza 28) pe arcul hero, singura depășire a cardului, și descoperă celelalte poze,
// deja la locul lor sub ea. Masca se scalează neuniform, iar poza din ea e contra-scalată: nu se deformează niciodată și
// acoperă mereu masca, exact ca object-fit: cover pe dreptunghiul de moment. Raza măștii e compensată pe fiecare axă, ca
// în zbor colțurile să rămână cercuri de 28 px (nu elipse). Grila stă la y 356 (spec: 330): marginea de sus a pozelor
// cade la 48 px sub eyebrow, ca vârful optic al eroilor de pe celelalte carduri. La 5 poze, a 6-a celulă e placa night800
// „Ultima poză” cu ora reală (x.lastShot). Kicker: eyebrow-ul, legenda (textul AI cu <AiText/>, altfel
// „Câteva cadre din festivalul tău.”) și, doar dacă L1 le trimite (x.photoTimes), orele pozelor.
// Fundalul viu (spec §1.0): wash-ul deep cu trei pete întunecate (plum, plum-deep, night) care plutesc încet. Doar
// întunecă fundalul, deci textul alb rămâne ≥ 4,7:1 (petele deschise și razele implicite ale Field-ului îl coborau la
// 3,8:1 sub eyebrow). Stratul legat de conținut sunt pozele din grilă: continuă push-in-ul tăieturilor cu un Ken Burns
// lent (zoom 1 → 1,06 și o derivă de câțiva px, fiecare în altă direcție).
import { memo, type SyntheticEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dNum, MIX, TYPE } from "@/lib/brand";
import { fadeAt, springAt } from "@/lib/motion";
import { AiText, Beat, Eyebrow, Field, Line } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

const W = 1080;
const H = 1920;
const MAX_PHOTOS = 6;

// ── Cadrele (spec §6.15; textul vine puțin mai devreme decât f118, ca după el să rămână ~45 de cadre nemișcate) ───
const CUTS_END = 90; // tăieturile se termină, începe FLIP-ul
const PUSH = 1.04; // push-in-ul fiecărei poze (liniar)
const EYEBROW_AT = 100; // poza care se strânge a eliberat deja zona de sus
const CAPTION_AT = 103; // ... și pe cea a legendei (m ≈ .99)
const TIMES_AT = 110;
const LANDED = 102; // ultima poză a aterizat (m ≈ .99): de aici își începe Ken Burns-ul
const RM_FADE = 6; // reduced motion: tăieturile devin fade-uri de 6 cadre

// ── Grila ─────────────────────────────────────────────────────────────────────────────────────────────────
// y 356: 48 px sub cutia eyebrow-ului (260 + 48), ca vârful optic al cifrelor-erou de pe celelalte carduri (≈ 350).
const GRID = { x: PAD, y: 356, w: W - 2 * PAD, gap: 24, bottom: 1424 }; // 2×3 de 456×340
const RADIUS = 28;
const CAPTION_GAP = 32; // grila → legenda (1424 → 1456)
const CAPTION_SIZE = 48;
const CAPTION_LH = 60; // 48 / 1.25
// Marcajul AI stă la capătul legendei (<AiText/>), lipit de ultimul cuvânt: îl măsurăm ca ~125 px în plus pe
// ultimul cuvânt (2 spații nedespărțitoare + steluța + „AI”), ca numărul de rânduri să-l includă.
const AI_TAIL = "AIAA";
const FLOOR_Y = 1600; // conținutul se termină aici
const DEFAULT_CAPTION = "Câteva cadre din festivalul tău.";
const ASSUMED_ASPECT = 3 / 4; // până se încarcă poza (fotografiile de telefon sunt de obicei portret 3:4)
// Umbra obiectelor fizice (spec §2.4).
const CELL_SHADOW = `0 4px 8px ${alpha(B.night, 0.18)}, 0 48px 96px -32px ${alpha(B.night, 0.4)}`;

type Rect = { x: number; y: number; w: number; h: number };

// ── URL-urile pozelor: create o dată pe Blob, revocate la 2 s după ce nicio scenă nu le mai ține ───────────────
// (React StrictMode demontează și remontează efectele: o revocare imediată ar lăsa pozele goale.)
type Held = { url: string; refs: number; timer?: ReturnType<typeof setTimeout> };
const HELD = new WeakMap<Blob, Held>();
function urlOf(b: Blob): string {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return "";
  let h = HELD.get(b);
  if (!h) {
    h = { url: URL.createObjectURL(b), refs: 0 };
    HELD.set(b, h);
  }
  return h.url;
}
function usePhotoUrls(photos: Blob[]): string[] {
  const urls = useMemo(() => photos.map(urlOf), [photos]);
  useEffect(() => {
    const held = photos.map((b) => [b, HELD.get(b)] as const).filter((e): e is readonly [Blob, Held] => !!e[1]);
    for (const [, h] of held) {
      h.refs++;
      clearTimeout(h.timer);
    }
    return () => {
      for (const [b, h] of held) {
        h.refs--;
        if (h.refs > 0) continue;
        h.timer = setTimeout(() => {
          if (h.refs > 0) return;
          URL.revokeObjectURL(h.url);
          if (HELD.get(b) === h) HELD.delete(b);
        }, 2000);
      }
    };
  }, [photos]);
  // fără URL-uri (randare pe server): fără poze, nu <Img src="">
  return useMemo(() => (urls.every(Boolean) ? urls : []), [urls]);
}

// ── Aspectul fiecărei poze (pentru FLIP), aflat la încărcare ──────────────────────────────────────────────
type Probe = { aspect: number };

// ── Geometria ─────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Celulele grilei pentru `k` (1–6) dreptunghiuri între y 330 și `bottom`: 2×3 la 6; la 5, primul rând e o celulă lată;
 * 2×2 la 4; la 3, primul rând lat; la 2, două rânduri late; la 1, toată zona.
 */
function gridRects(k: number, bottom: number): Rect[] {
  const { x, y, w, gap } = GRID;
  const h = bottom - y;
  const half = (w - gap) / 2; // 456
  const r3 = (h - 2 * gap) / 3; // 340
  const r2 = (h - gap) / 2;
  const pair = (top: number, rh: number): Rect[] => [
    { x, y: top, w: half, h: rh },
    { x: x + half + gap, y: top, w: half, h: rh },
  ];
  switch (k) {
    case 1:
      return [{ x, y, w, h }];
    case 2:
      return [{ x, y, w, h: r2 }, { x, y: y + r2 + gap, w, h: r2 }];
    case 3:
      return [{ x, y, w, h: r2 }, ...pair(y + r2 + gap, r2)];
    case 4:
      return [...pair(y, r2), ...pair(y + r2 + gap, r2)];
    case 5:
      return [{ x, y, w, h: r3 }, ...pair(y + r3 + gap, r3), ...pair(y + 2 * (r3 + gap), r3)];
    default:
      return [...pair(y, r3), ...pair(y + r3 + gap, r3), ...pair(y + 2 * (r3 + gap), r3)];
  }
}

/**
 * Dreptunghiul de pornire al FLIP-ului: tot cadrul, cu 32 px în plus pe fiecare parte, ca la pornire colțurile rotunjite
 * ale măștii (cercuri de 28 px, vezi Cell) să cadă în afara ecranului. Tot el e și „full-bleed”-ul tăieturilor, ca
 * trecerea să fie exactă. Constant: FullBleed (memo) nu se mai re-randează degeaba.
 */
const BLEED: Rect = { x: -(RADIUS + 4), y: 0, w: W + 2 * (RADIUS + 4), h: H };

// Voalul de jos din faza tăieturilor (static, ca scrim-urile chrome-ului): doar zona chrome-ului de jos (y 1600–1920),
// cu rampă ușoară (fără muchie vizibilă), ca linia de brand albă (y 1770) să nu dispară pe pozele deschise (plajă,
// confetti). Stă deasupra pozei care se strânge și se stinge în primele 8 cadre ale FLIP-ului (doar opacitate).
const SCRIM_TOP = 1600;
const SCRIM = `linear-gradient(180deg, ${[
  [0, 0],
  [20, 0.05],
  [40, 0.16],
  [60, 0.28],
  [80, 0.36],
  [100, 0.4],
]
  .map(([at, a]) => `${alpha(B.night, a)} ${at}%`)
  .join(", ")})`;
const SCRIM_OUT = 8;

/** Cutia „cover” a unei poze de aspect `a` într-o celulă (centrată în ea): poza o acoperă, fără deformare. */
function coverBox(cell: Rect, a: number): { w: number; h: number } {
  return a >= cell.w / cell.h ? { w: cell.h * a, h: cell.h } : { w: cell.w, h: cell.w / a };
}

/**
 * FLIP la progresul `m` (0 = full-bleed, 1 = celula): masca (celula) e scalată neuniform de la `from` la `cell`, iar
 * conținutul e contra-scalat, ca poza să rămână nedeformată și să acopere dreptunghiul curent. Depășirea arcului hero
 * (m până la 1,011) devine o micșorare uniformă de cel mult .7%, nu o turtire: masca își păstrează proporțiile.
 */
function flipOf(cell: Rect, from: Rect, m: number, a: number, push: number) {
  const mc = Math.min(1, m);
  const settle = m > 1 ? 1 - 0.6 * (m - 1) : 1;
  const w = (from.w + (cell.w - from.w) * mc) * settle;
  const h = (from.h + (cell.h - from.h) * mc) * settle;
  const cx = from.x + from.w / 2 + (cell.x + cell.w / 2 - from.x - from.w / 2) * m;
  const cy = from.y + from.h / 2 + (cell.y + cell.h / 2 - from.y - from.h / 2) * m;
  const sx = w / cell.w;
  const sy = h / cell.h;
  const u = (Math.max(w / a, h) / Math.max(cell.w / a, cell.h)) * push; // scara conținutului față de celulă
  return { tx: cx - (cell.x + cell.w / 2), ty: cy - (cell.y + cell.h / 2), sx, sy, ix: u / sx, iy: u / sy };
}

// Lățimi aproximative Inter 600 (em): ca să știm câte rânduri are legenda și cât loc rămâne grilei.
const emOf = (ch: string) => (ch === " " ? 0.27 : /[.,:;!'’”„-]/.test(ch) ? 0.3 : /\d/.test(ch) ? 0.6 : ch !== ch.toLocaleLowerCase("ro-RO") ? 0.68 : 0.54);
function linesOf(text: string, size: number, width: number): number {
  let lines = 1;
  let x = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const w = [...word].reduce((s, ch) => s + emOf(ch), 0) * size;
    const need = x > 0 ? x + 0.27 * size + w : w;
    if (need > width && x > 0) {
      lines++;
      x = w;
    } else x = need;
  }
  return lines;
}

/** Tăieturile: cadrul la care apare fiecare poză (0, 18, 36, 54, 72 la 5 poze; 0, 15, … la 6). */
const cutsOf = (n: number) => Array.from({ length: n + 1 }, (_, i) => Math.round((i * CUTS_END) / Math.max(1, n)));

// ── Straturile ────────────────────────────────────────────────────────────────────────────────────────────
type ImgProps = { url: string; onLoad: (e: SyntheticEvent<HTMLImageElement>) => void };

/** O poză pe tot ecranul (tăieturile): cutia full-bleed, object-fit cover, push-in în jurul centrului. */
const FullBleed = memo(function FullBleed({ url, onLoad, rect, scale, opacity }: ImgProps & { rect: Rect; scale: number; opacity: number }) {
  return (
    <div
      style={{
        position: "absolute",
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        overflow: "hidden",
        scale: scale === 1 ? undefined : scale.toFixed(5),
        opacity,
        visibility: opacity > 0 ? undefined : "hidden",
      }}
    >
      <Img src={url} data-url={url} onLoad={onLoad} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
    </div>
  );
});

type Flip = { tx: number; ty: number; sx: number; sy: number; ix: number; iy: number };

/**
 * O celulă din grilă: masca rotunjită la dimensiunea finală, cutia „cover” centrată în ea, poza în cutie.
 * În FLIP masca e scalată neuniform (sx, sy); raza ei locală e 28/sx pe orizontală și 28/sy pe verticală, deci pe ecran
 * colțurile rămân cercuri de 28 px pe tot zborul (fără „ouă” la pornire). Se schimbă doar raza măștii, nu layout-ul.
 */
const Cell = memo(function Cell({ url, onLoad, cell, aspect, flip, drift, opacity }: ImgProps & { cell: Rect; aspect: number; flip?: Flip; drift?: Drift; opacity: number }) {
  const box = coverBox(cell, aspect);
  return (
    <div
      style={{
        position: "absolute",
        left: cell.x,
        top: cell.y,
        width: cell.w,
        height: cell.h,
        borderRadius: flip ? `${(RADIUS / flip.sx).toFixed(3)}px / ${(RADIUS / flip.sy).toFixed(3)}px` : RADIUS,
        overflow: "hidden",
        background: B.night800,
        translate: flip ? `${flip.tx.toFixed(2)}px ${flip.ty.toFixed(2)}px` : undefined,
        scale: flip ? `${flip.sx.toFixed(5)} ${flip.sy.toFixed(5)}` : undefined,
        willChange: flip ? "transform" : undefined,
        opacity,
        visibility: opacity > 0 ? undefined : "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: (cell.w - box.w) / 2,
          top: (cell.h - box.h) / 2,
          width: box.w,
          height: box.h,
          translate: drift ? `${drift.dx.toFixed(2)}px ${drift.dy.toFixed(2)}px` : undefined,
          scale: flip || drift ? `${((flip?.ix ?? 1) * (drift?.s ?? 1)).toFixed(5)} ${((flip?.iy ?? 1) * (drift?.s ?? 1)).toFixed(5)}` : undefined,
        }}
      >
        <Img src={url} data-url={url} onLoad={onLoad} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      </div>
    </div>
  );
});

/** Umbra statică a unei celule (sub toate celulele, ca vecinele s-o acopere). */
const Shadow = memo(function Shadow({ cell, opacity }: { cell: Rect; opacity: number }) {
  if (opacity <= 0) return null;
  return <div aria-hidden style={{ position: "absolute", left: cell.x, top: cell.y, width: cell.w, height: cell.h, borderRadius: RADIUS, boxShadow: CELL_SHADOW, opacity }} />;
});

/** Placa „Ultima poză” (night800, hairline white/9 și lumină sus): eticheta T-META și ora în D-NUM 120. */
const LastTile = memo(function LastTile({ cell, time, opacity }: { cell: Rect; time: string; opacity: number }) {
  return (
    <div
      style={{
        position: "absolute",
        left: cell.x,
        top: cell.y,
        width: cell.w,
        height: cell.h,
        boxSizing: "border-box",
        padding: 40,
        borderRadius: RADIUS,
        background: B.night800,
        boxShadow: `inset 0 0 0 1px ${alpha(B.white, 0.09)}, inset 0 1px 0 ${alpha(B.white, 0.12)}`,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        opacity,
        visibility: opacity > 0 ? undefined : "hidden",
      }}
    >
      <p style={{ ...TYPE.meta, color: alpha(B.white, 0.6) }}>Ultima poză</p>
      <p style={{ ...dNum(120), color: B.white, marginLeft: -4 }}>{time}</p>
    </div>
  );
});

// Petele din fundal: culori mai închise decât deep, deci contrastul textului alb doar crește. Perioade de 9–11 s.
const GLOW = [
  { color: B.plum, a: 0.55, x: 170, y: 470, r: 760, ax: 110, ay: 80, period: 300, phase: 0.4 },
  { color: MIX.pd, a: 0.5, x: 960, y: 1060, r: 800, ax: 120, ay: 110, period: 330, phase: 2.3 },
  { color: B.night, a: 0.32, x: 300, y: 1640, r: 720, ax: 100, ay: 70, period: 270, phase: 4.1 },
] as const;

const GlowDisc = memo(function GlowDisc({ color, a, r }: { color: string; a: number; r: number }) {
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

function DeepGlow({ t }: { t: number }) {
  return (
    <>
      {GLOW.map((g, i) => {
        const w = (2 * Math.PI * t) / g.period + g.phase;
        return (
          <div
            key={i}
            aria-hidden
            style={{ position: "absolute", left: g.x - g.r, top: g.y - g.r, translate: `${(g.ax * Math.sin(w)).toFixed(1)}px ${(g.ay * Math.cos(w * 0.8)).toFixed(1)}px` }}
          >
            <GlowDisc color={g.color} a={g.a} r={g.r} />
          </div>
        );
      })}
    </>
  );
}

// Ken Burns în grilă: fiecare poză continuă push-in-ul tăieturilor (liniar, 1 → 1,06 până la finalul cardului) și
// derivă câțiva px, fiecare în altă direcție. Cutia „cover” are cel puțin 3% rezervă pe fiecare latură la 1,06.
const KB_ZOOM = 0.06;
const KB_DRIFT: readonly (readonly [number, number])[] = [[-10, -8], [10, -6], [-8, 8], [10, 6], [-10, 6], [8, -8]];
type Drift = { s: number; dx: number; dy: number };

export function MomentsScene({ slide, c, x, duration }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();

  const photos = useMemo(() => (slide.photos ?? []).filter((b): b is Blob => !!b).slice(0, MAX_PHOTOS), [slide.photos]);
  const urls = usePhotoUrls(photos);
  const [probe, setProbe] = useState<Record<string, Probe>>({});
  const onLoad = useCallback((e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const url = img.dataset.url;
    if (!url || !img.naturalWidth || !img.naturalHeight) return;
    const aspect = img.naturalWidth / img.naturalHeight;
    setProbe((p) => (p[url] ? p : { ...p, [url]: { aspect } }));
  }, []);

  const n = urls.length;
  const caption = slide.sub?.trim() || DEFAULT_CAPTION;
  const ai = !!slide.aiNote && !!slide.sub?.trim();
  const lastShot = x.lastShot?.trim();
  // spec: la 5 poze, a 6-a celulă e placa „Ultima poză”; la fel la 3 (grila 2×2). La o singură poză, poza ia toată grila.
  const tile = (n === 3 || n === 5) && !!lastShot;

  // Grila lasă loc legendei (1–3 rânduri) și etichetei AI, ca totul să se termine până la y 1600.
  const capLines = Math.min(3, linesOf(ai ? caption + AI_TAIL : caption, CAPTION_SIZE, GRID.w));
  const capBlock = CAPTION_GAP + capLines * CAPTION_LH;
  const bottom = Math.min(GRID.bottom, FLOOR_Y - capBlock);
  // fără nicio poză (URL-uri indisponibile): fără grilă, nu șase celule goale
  const cells = useMemo(() => (n > 0 ? gridRects(n + (tile ? 1 : 0), bottom) : []), [n, tile, bottom]);
  const last = n - 1;
  const bleed = BLEED;
  const cuts = cutsOf(n);

  // FLIP: ultima poză, de pe tot ecranul (cu push-in-ul ei la 1,04) în celula ei, pe arcul hero.
  const m = reduced ? 1 : springAt(frame, fps, "hero", CUTS_END);
  const gridOn = reduced ? fadeAt(frame, fps, CUTS_END) : frame >= CUTS_END ? 1 : 0;
  const lastShadow = reduced ? gridOn : interpolate(m, [0.85, 1], [0, 1], clamp);
  // voalul de jos al tăieturilor: plin până la f90, apoi se stinge cu poza care se strânge (reduced: cu crossfade-ul)
  const scrimOn = n === 0 ? 0 : reduced ? 1 - gridOn : interpolate(frame, [CUTS_END, CUTS_END + SCRIM_OUT], [1, 0], clamp);

  const aspectOf = (k: number) => probe[urls[k]]?.aspect ?? ASSUMED_ASPECT;
  /** Ken Burns-ul celulei `k`: de la `from` (f90; ultima poză după aterizare) până la finalul cardului. */
  const driftOf = (k: number, from: number): Drift | undefined => {
    if (reduced || frame <= from) return undefined;
    const t = interpolate(frame, [from, duration], [0, 1], clamp);
    const [dx, dy] = KB_DRIFT[k % KB_DRIFT.length];
    return { s: 1 + KB_ZOOM * t, dx: dx * t, dy: dy * t };
  };

  /** Vizibilitatea și push-in-ul pozei `k` pe tot ecranul, în faza tăieturilor. */
  const bleedState = (k: number): { opacity: number; scale: number } => {
    const [a, b] = [cuts[k], cuts[k + 1]];
    if (reduced) {
      const end = k === last ? CUTS_END + RM_FADE : b + RM_FADE;
      if (frame < a || frame >= end) return { opacity: 0, scale: 1 };
      return { opacity: frame < CUTS_END ? fadeAt(frame, fps, a) : 1 - fadeAt(frame, fps, CUTS_END), scale: 1 };
    }
    if (frame < a || frame >= b) return { opacity: 0, scale: 1 };
    return { opacity: 1, scale: interpolate(frame, [a, b], [1, PUSH], clamp) };
  };

  const times = x.photoTimes;
  const capTop = bottom + CAPTION_GAP;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} motif="none" blooms={false} />
      <DeepGlow t={reduced ? 0 : frame} />

      {/* Faza 1: tăieturile pe tot ecranul (o singură poză vizibilă); voalul de jos e desenat deasupra pozei care se strânge */}
      {urls.map((u, k) => {
        const s = bleedState(k);
        return <FullBleed key={`b${k}`} url={u} onLoad={onLoad} rect={bleed} scale={s.scale} opacity={s.opacity} />;
      })}

      {/* Faza 2: grila. Umbrele dedesubt, apoi placa, celulele statice, textul, iar deasupra poza care se strânge. */}
      {cells.map((cell, k) => (
        <Shadow key={`s${k}`} cell={cell} opacity={k === last && !reduced ? lastShadow : gridOn} />
      ))}
      {tile && <LastTile cell={cells[n]} time={lastShot!} opacity={gridOn} />}
      {urls.map((u, k) =>
        k === last ? null : <Cell key={`c${k}`} url={u} onLoad={onLoad} cell={cells[k]} aspect={aspectOf(k)} drift={driftOf(k, CUTS_END)} opacity={gridOn} />,
      )}

      <Eyebrow at={EYEBROW_AT} color={c.ink} dotColor={c.accent}>
        Momentele tale
      </Eyebrow>
      <div style={{ position: "absolute", left: PAD, top: capTop, width: GRID.w }}>
        <Line at={CAPTION_AT} style={{ ...TYPE.body, fontSize: CAPTION_SIZE, color: c.ink, textWrap: "pretty" }}>
          {ai ? <AiText text={caption} color={c.ink} /> : caption}
        </Line>
      </div>

      {n > 0 && (
        <Cell
          key={`c${last}`}
          url={urls[last]}
          onLoad={onLoad}
          cell={cells[last]}
          aspect={aspectOf(last)}
          flip={!reduced && Math.abs(1 - m) > 0.0005 ? flipOf(cells[last], bleed, m, aspectOf(last), PUSH + (1 - PUSH) * Math.min(1, m)) : undefined}
          drift={driftOf(last, LANDED)}
          opacity={gridOn}
        />
      )}
      {scrimOn > 0 && <div aria-hidden style={{ position: "absolute", left: 0, top: SCRIM_TOP, width: W, height: H - SCRIM_TOP, background: SCRIM, opacity: scrimOn }} />}

      {/* Orele pozelor (doar dacă L1 le trimite): capsulă night/72 în colțul de jos al fiecărei poze */}
      {times &&
        urls.map((_, k) => {
          const t = times[k]?.trim();
          if (!t) return null;
          const cell = cells[k];
          return (
            <div key={`t${k}`} style={{ position: "absolute", left: cell.x + 20, top: cell.y + cell.h - 20 - 56 }}>
              <Beat at={TIMES_AT + 2 * k} y={12}>
                <span style={{ ...TYPE.floor, display: "inline-flex", alignItems: "center", height: 56, padding: "0 20px", borderRadius: 28, background: alpha(B.night, 0.72), color: B.white, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {t}
                </span>
              </Beat>
            </div>
          );
        })}
    </AbsoluteFill>
  );
}
