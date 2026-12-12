"use client";

import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AftrLogo, AiSpark } from "@/components/brand/Logo";
import { FONT_TEXT } from "@/lib/brand";

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const PAD = 72;

/** Spring 0→1 care pornește la `delay` (cadre). */
export function useIn(delay = 0, config: Parameters<typeof spring>[0]["config"] = { damping: 14, mass: 0.7 }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config });
}

/** Easing liniar între două cadre (0→1), cu ease-out. */
export function useT(from: number, to: number, ease = Easing.out(Easing.cubic)) {
  const frame = useCurrentFrame();
  return interpolate(frame, [from, to], [0, 1], { ...clamp, easing: ease });
}

export function At({ x = PAD, y, w, children, style }: { x?: number; y: number; w?: number; children: ReactNode; style?: CSSProperties }) {
  return <div style={{ position: "absolute", left: x, top: y, width: w, ...style }}>{children}</div>;
}

// Animațiile de intrare, după remotion-markup: interpolate() inline, Easing.spring, proprietățile CSS
// scale / translate / rotate (nu string-uri transform) și output „perceptual-scale" la scală.
const BOUNCY = Easing.spring({ damping: 10, mass: 0.6, stiffness: 170 });
const SOFT = Easing.spring({ damping: 14, mass: 0.7 });
const fade = { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) };

/** aRise: urcă și apare. */
export function Rise({ delay = 0, y = 90, children, style }: { delay?: number; y?: number; children: ReactNode; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        translate: interpolate(frame, [delay, delay + 0.8 * fps], [`0px ${y}px`, "0px 0px"], { ...clamp, easing: SOFT }),
        opacity: interpolate(frame, [delay, delay + 0.35 * fps], [0, 1], fade),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** aPop: intră din mare (1.6) cu overshoot. */
export function Pop({ delay = 0, from = 1.6, children, style, origin = "50% 50%" }: { delay?: number; from?: number; children: ReactNode; style?: CSSProperties; origin?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        scale: interpolate(frame, [delay, delay + 0.7 * fps], [from, 1], { ...clamp, easing: BOUNCY, output: "perceptual-scale" }),
        opacity: interpolate(frame, [delay, delay + 0.15 * fps], [0, 1], fade),
        transformOrigin: origin,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** aDrop: cade de sus, rotit, și aterizează. */
export function Drop({ delay = 0, rotate = 0, children, style }: { delay?: number; rotate?: number; children: ReactNode; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = { ...clamp, easing: Easing.spring({ damping: 11, mass: 0.8 }) };
  return (
    <div
      style={{
        translate: interpolate(frame, [delay, delay + 0.9 * fps], ["0px -420px", "0px 0px"], e),
        rotate: interpolate(frame, [delay, delay + 0.9 * fps], [`${rotate - 25}deg`, `${rotate}deg`], e),
        opacity: interpolate(frame, [delay, delay + 0.25 * fps], [0, 1], fade),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** aFlip: se întoarce ca o carte de joc (perspective + rotateY: aici transform e singura variantă). */
export function Flip({ delay = 0, children, style }: { delay?: number; children: ReactNode; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = { ...clamp, easing: Easing.spring({ damping: 12, mass: 0.9 }) };
  return (
    <div
      style={{
        transform: `perspective(1400px) rotateY(${interpolate(frame, [delay, delay + fps], [100, 0], e)}deg)`,
        scale: interpolate(frame, [delay, delay + fps], [0.5, 1], { ...e, output: "perceptual-scale" }),
        opacity: interpolate(frame, [delay, delay + 0.3 * fps], [0, 1], fade),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

const NUM = /(\d+(?:[.,]\d+)?)/g;

/** Text în care fiecare număr „crește" de la 0 (păstrează virgula). Orele (04:12) rămân fixe. */
export function CountText({ text, start = 0, duration = 36 }: { text: string; start?: number; duration?: number }) {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [start, start + duration], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const parts = text.split(NUM);
  return (
    <>
      {parts.map((part, k) => {
        if (k % 2 === 0) return <span key={k}>{part}</span>;
        const prev = parts[k - 1] ?? "";
        const next = parts[k + 1] ?? "";
        if (prev.endsWith(":") || next.startsWith(":") || part.length === 4) return <span key={k}>{part}</span>; // ore, ani
        const sep = part.includes(",") ? "," : ".";
        const dec = part.split(/[.,]/)[1]?.length ?? 0;
        const target = parseFloat(part.replace(",", "."));
        return <span key={k}>{(target * t).toFixed(dec).replace(".", sep)}</span>;
      })}
    </>
  );
}

/** Litere care urcă pe rând (aLtr). */
export function Letters({ text, start = 0, step = 2 }: { text: string; start?: number; step?: number }) {
  const frame = useCurrentFrame();
  return (
    <>
      {[...text].map((ch, k) => {
        const p = interpolate(frame, [start + k * step, start + k * step + 9], [0, 1], { ...clamp, easing: Easing.out(Easing.back(2)) });
        return (
          <span key={k} style={{ display: "inline-block", whiteSpace: "pre", transform: `translateY(${(1 - p) * 90}px)`, opacity: p }}>
            {ch}
          </span>
        );
      })}
    </>
  );
}

/** Subsolul din machete: logo AFTR stânga, festivalul în pastilă dreapta (y = 1628). */
export function Footer({ ink, mark, festival, ai = false }: { ink: string; mark: string; festival: string; ai?: boolean }) {
  const p = useIn(12);
  return (
    <>
    {ai && (
      <div style={{ position: "absolute", left: PAD, top: 1560, display: "inline-flex", alignItems: "center", gap: 10, height: 44, padding: "0 18px", borderRadius: 22, border: `2px solid ${ink}`, opacity: 0.75 * p }}>
        <AiSpark size={18} color={ink} />
        <span style={{ fontFamily: FONT_TEXT, fontSize: 22, fontWeight: 700, color: ink }}>Text generat cu AI</span>
      </div>
    )}
    <div style={{ position: "absolute", left: PAD, right: PAD, top: 1628, display: "flex", alignItems: "center", justifyContent: "space-between", opacity: p }}>
      <AftrLogo height={56} mark={mark} ink={ink} />
      <div style={{ fontFamily: FONT_TEXT, fontSize: 26, fontWeight: 700, color: ink, border: `2px solid ${ink}`, borderRadius: 999, padding: "10px 22px", whiteSpace: "nowrap", opacity: 0.85 }}>
        {festival}
      </div>
    </div>
    </>
  );
}

/** Fundal cu „respirație" lentă (zoom 1 → 1.04), ca slide-ul să nu stea pe loc. */
export function Bg({ css, children }: { css: string; children?: ReactNode }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: "#001030" }}>
      <AbsoluteFill style={{ background: css, scale: interpolate(frame, [0, 180], [1, 1.04], clamp) }} />
      {children}
    </AbsoluteFill>
  );
}
