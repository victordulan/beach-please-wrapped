"use client";

// Juriu, 13 dec: „Festivalul tău, povestit de AI” (aimoments, 285 f), chiar înaintea tipului de festivalier.
// 2–3 momente concrete scrise de Claude din cifrele anonime ale omului (x.aiMoments), verificate pe server: fiecare
// cifră, oră, zi, artist și piesă din ele e în datele lui (lib/ai/moments.ts). Cardul apare doar cu ele: fără AI,
// nimic (nu scriem local text „de AI”). Marcajul Art. 9.2: <AiLabel/> lângă subtitlu.
// Semnătura: momentele se scriu pe rând (f15, f60, f105), cuvânt cu cuvânt din mască (2 cadre pe cuvânt, pe grila
// de 15 cadre), fiecare cu numărul lui („01”) și o linie fină care se trage de la stânga. Textul e așezat de la
// început (doar opacitate și translate pe cuvinte), deci rândurile nu se rup din nou în timp ce apar.
// Fără nume în componentă: textele vin din extras (Art. 9.1). Conținutul stă între y 260 și 1600 (chrome-ul).
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, dNum, TYPE } from "@/lib/brand";
import { fadeAt, springAt } from "@/lib/motion";
import { AiLabel, Beat, Eyebrow, Field } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

const W = 1080;
const CONTENT_W = W - 2 * PAD; // 936
const TOP = 440; // primul moment
const FLOOR = 1600; // conținutul se termină aici (sub el: chrome-ul și linia de brand)
const NUM_W = 108; // coloana cu „01”
const NUM_GAP = 28;
const TEXT_W = CONTENT_W - NUM_W - NUM_GAP; // 800
const ITEM_GAP = 56;
const NOTE_H = 46 + 40; // nota de jos (floor 38) + aerul de deasupra

// ── Cadrele (30 fps; cardul are 285, cue-ul ocupă ultimele 9) ──
const AT = {
  eyebrow: 0,
  sub: 6,
  first: 15, // primul moment; apoi câte unul la STEP
  step: 45,
  word: 2, // cadre între două cuvinte
  note: 30, // după ultimul cuvânt al ultimului moment
} as const;

/** Mărimea textului: cea mai mare din listă la care toate momentele încap între TOP și FLOOR (estimare Inter 600). */
const SIZES = [64, 60, 56, 52, 48, 44, 40] as const;
const LH = 1.25;
/** Lățimea medie a unui caracter Inter 600 (em), cu rezervă pentru diacritice și majuscule. */
const CHAR_EM = 0.55;

function linesOf(text: string, size: number): number {
  const perLine = Math.max(8, Math.floor(TEXT_W / (CHAR_EM * size)));
  let lines = 1;
  let used = 0;
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const len = w.length;
    if (used === 0) used = len;
    else if (used + 1 + len <= perLine) used += 1 + len;
    else {
      lines++;
      used = len;
    }
  }
  return lines;
}

export function fitMoments(moments: readonly string[]): { size: number; heights: number[] } {
  for (const size of SIZES) {
    const heights = moments.map((m) => Math.max(linesOf(m, size) * size * LH, 72));
    const total = heights.reduce((a, b) => a + b, 0) + ITEM_GAP * Math.max(0, moments.length - 1) + NOTE_H;
    if (TOP + total <= FLOOR) return { size, heights };
  }
  const size = SIZES[SIZES.length - 1];
  return { size, heights: moments.map((m) => Math.max(linesOf(m, size) * size * LH, 72)) };
}

/** Un moment care se scrie cuvânt cu cuvânt: fiecare cuvânt urcă 0,3 em din mască, cu arcul smooth. */
function Typed({ text, at, size, color }: { text: string; at: number; size: number; color: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <p style={{ ...TYPE.body, fontSize: size, lineHeight: LH, color, textWrap: "pretty" }}>
      {words.map((w, k) => {
        const start = at + k * AT.word;
        const p = reduced ? 1 : springAt(frame, fps, "smooth", start, true);
        const o = reduced ? fadeAt(frame, fps, at) : Math.min(1, Math.max(0, p * 1.6));
        return (
          <span key={k}>
            <span style={{ display: "inline-block", opacity: o, translate: reduced ? undefined : `0 ${((1 - p) * 0.3).toFixed(3)}em` }}>{w}</span>
            {k < words.length - 1 ? " " : null}
          </span>
        );
      })}
    </p>
  );
}

export function AiMomentsScene({ c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const ink = c.ink;
  const ink2 = alpha(ink, 0.64);
  const accent = c.accent;
  const moments = (x.aiMoments ?? []).slice(0, 3);
  const { size } = fitMoments(moments);

  const rows = moments.map((m, k) => ({ m, k, at: AT.first + k * AT.step }));
  const last = rows[rows.length - 1];
  const lastWords = last ? last.m.split(/\s+/).filter(Boolean).length : 0;
  const noteAt = last ? last.at + lastWords * AT.word + AT.note : AT.first;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />

      <Eyebrow at={AT.eyebrow} color={ink2} dotColor={accent}>
        Festivalul tău, povestit de AI
      </Eyebrow>

      {/* subtitlul + marcajul AI (Art. 9.2): ce a făcut AI-ul și din ce */}
      <Beat at={AT.sub} y={12} style={{ position: "absolute", left: PAD, top: 330, width: CONTENT_W }}>
        <p style={{ ...TYPE.floor, color: ink2, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <span>Scris de AI din cifrele tale, fără poze.</span>
          <AiLabel color={ink} />
        </p>
      </Beat>

      {/* momentele curg în coloană (înălțimea reală a textului, așezat de la început); fitMoments alege doar mărimea */}
      <div style={{ position: "absolute", left: PAD, top: TOP, width: CONTENT_W, display: "flex", flexDirection: "column", gap: ITEM_GAP }}>
        {rows.map(({ m, k, at }) => {
          const line = reduced ? fadeAt(frame, fps, at) : interpolate(frame, [at, at + 18], [0, 1], { ...clamp });
          return (
            <div key={k} style={{ position: "relative", display: "flex", gap: NUM_GAP }}>
              {/* linia fină de deasupra (nu la primul): se trage de la stânga când începe momentul */}
              {k > 0 && (
                <div
                  aria-hidden
                  style={{ position: "absolute", left: 0, top: -ITEM_GAP / 2 - 1, width: CONTENT_W, height: 2, borderRadius: 1, background: alpha(ink, 0.16), transformOrigin: "0 50%", scale: `${line.toFixed(4)} 1` }}
                />
              )}
              <Beat at={at} y={16} style={{ width: NUM_W, flexShrink: 0, paddingTop: Math.round(size * 0.12) }}>
                <p aria-hidden style={{ ...dNum(Math.round(size * 1.3)), color: accent }}>{String(k + 1).padStart(2, "0")}</p>
              </Beat>
              <div style={{ width: TEXT_W }}>
                <Typed text={m} at={at + 2} size={size} color={ink} />
              </div>
            </div>
          );
        })}
        {last && (
          <Beat at={noteAt} y={12} style={{ marginTop: 40 - ITEM_GAP }}>
            <p style={{ ...TYPE.floor, color: ink2 }}>Fiecare cifră e verificată cu datele tale.</p>
          </Beat>
        )}
      </div>
    </AbsoluteFill>
  );
}
