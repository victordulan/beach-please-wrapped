"use client";

import { type CSSProperties, type ReactNode, useSyncExternalStore } from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AftrLogo, AiSpark } from "@/components/brand/Logo";
import { FONT_TEXT } from "@/lib/brand";
import { charProgress, kineticTokens } from "@/lib/kinetic";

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

/** prefers-reduced-motion: în loc de mișcare, doar o apariție scurtă (200 ms), ca în docs/design-direction.md. */
function ReducedFade({ delay = 0, children, style }: { delay?: number; children: ReactNode; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return <div style={{ opacity: interpolate(frame, [delay, delay + 0.2 * fps], [0, 1], clamp), ...style }}>{children}</div>;
}

/** aRise: urcă și apare. */
export function Rise({ delay = 0, y = 90, children, style }: { delay?: number; y?: number; children: ReactNode; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (useReducedMotion()) return <ReducedFade delay={delay} style={style}>{children}</ReducedFade>;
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
  if (useReducedMotion()) return <ReducedFade delay={delay} style={style}>{children}</ReducedFade>;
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
  if (useReducedMotion()) return <ReducedFade delay={delay} style={style}>{children}</ReducedFade>;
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
  if (useReducedMotion()) return <ReducedFade delay={delay} style={style}>{children}</ReducedFade>;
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
  const reduced = useReducedMotion();
  if (reduced) return <span style={{ opacity: interpolate(frame, [start, start + 6], [0, 1], clamp) }}>{text}</span>;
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
      // marcajul AI (Art. 9.2), discret: steluța + „AI”, fără chenar, cerneala la 56%, deasupra logo-ului
      <div role="note" aria-label="Text generat cu AI" style={{ position: "absolute", left: PAD, top: 1580, display: "inline-flex", alignItems: "center", gap: 6, opacity: 0.56 * p }}>
        <AiSpark size={16} color={ink} />
        <span aria-hidden style={{ fontFamily: FONT_TEXT, fontSize: 24, fontWeight: 700, letterSpacing: "0.06em", lineHeight: 1.2, color: ink }}>AI</span>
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

/** prefers-reduced-motion (în Player, pe telefon); la randarea fără fereastră: false. Abonare, nu setState în efect (#26). */
const RM_QUERY = "(prefers-reduced-motion: reduce)";
// Perf: zeci de componente citesc preferința la FIECARE cadru. Un singur MediaQueryList pe pagină (matchMedia() nou
// la fiecare citire costa), valoarea ținută în memorie și un singur listener „change” care anunță abonații.
let rmList: MediaQueryList | null = null;
let rmValue = false;
let rmLive = false; // fără addEventListener pe MediaQueryList (Safari vechi): citim .matches direct, ca înainte
const rmSubs = new Set<() => void>();
const rmChange = () => {
  rmValue = !!rmList?.matches;
  for (const cb of [...rmSubs]) cb();
};
const rmInit = (): boolean => {
  if (rmList) return true;
  if (typeof window === "undefined" || !window.matchMedia) return false;
  rmList = window.matchMedia(RM_QUERY);
  rmValue = rmList.matches;
  if (rmList.addEventListener) rmList.addEventListener("change", rmChange);
  else rmLive = true;
  return true;
};
const rmSubscribe = (cb: () => void) => {
  if (!rmInit()) return () => {};
  rmSubs.add(cb);
  return () => {
    rmSubs.delete(cb);
  };
};
const rmSnapshot = () => (rmInit() ? (rmLive ? !!rmList?.matches : rmValue) : false);
export function useReducedMotion() {
  return useSyncExternalStore(rmSubscribe, rmSnapshot, () => false);
}

/**
 * Cifra uriașă, cinetică (#22): fiecare caracter urcă din mască la 120 ms după cel dinainte, în 320 ms,
 * iar cifrele se rotesc ca o ruletă (3 cifre trec, apoi se oprește pe cea reală). Un singur easing (lib/kinetic).
 * Masca are loc în dreapta-jos pentru umbra textului (textShadow decalat).
 */
export function KineticNumber({ text, start = 0, lineHeight = 0.8 }: { text: string; start?: number; lineHeight?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  // Rândul ruletei e mai înalt decât glifa (1.2em), ca cifra vecină să nu se vadă peste mască;
  // marginile negative păstrează în layout aceeași înălțime ca textul normal (lineHeight).
  const H = 1.2;
  const pull = `${(lineHeight - H) / 2}em`;
  return (
    <span style={{ display: "inline-flex", alignItems: "flex-start" }} aria-label={text}>
      {kineticTokens(text).map((t, i) => {
        if (t.k < 0) return <span key={i} style={{ whiteSpace: "pre" }}>{t.ch}</span>;
        const p = charProgress(frame, fps, start, t.k, reduced);
        const column = t.digit ? [7, 8, 9, 0].map((o) => String((Number(t.ch) + o) % 10)) : [t.ch];
        // pornește de sub mască (+1 rând) și urcă până pe ultimul rând al coloanei (cifra reală)
        const rows = (1 - p) * 1 + p * -(column.length - 1);
        return (
          <span
            key={i}
            aria-hidden
            style={{ display: "inline-block", height: `${H}em`, marginTop: pull, marginBottom: pull, overflow: "hidden", paddingRight: "0.06em", marginRight: "-0.06em" }}
          >
            <span style={{ display: "flex", flexDirection: "column", translate: `0 ${(rows * H).toFixed(4)}em` }}>
              {column.map((c, r) => (
                <span key={r} style={{ display: "block", height: `${H}em`, lineHeight: H }}>
                  {c}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
