"use client";

// design-v2 §6.6 „De la primul minut” (ontime): wash pink, cerneală night, accent plum. Deschidere COLD.
// Eroul „11 din 13”, apoi semnătura „Snap to line”: un rând pe set (x.ontime.rows, delte cu semn, în ordine
// cronologică). Punctul fiecărui rând pleacă din dreapta (opacitate .3), legat de linia orei din program printr-o tijă,
// și se așază la delta lui: tija se strânge odată cu el (arcul smooth), iar cele din primele 10 minute trec pe plum.
// Graficul citește ca un „lollipop”: tije scurte = poze din primul minut. Eticheta cu ora celui mai punctual set,
// kicker-ul și nota de proveniență. Fără rows: un rând de puncte (hit-urile plum).
// Abatere de la spec (x 380, 36 px/min): linia orei din program stă pe marginea de 72 (graficul e aliniat cu textul,
// fără golul din stânga), iar scara se adaptează: primele 10 minute + până la 10 în plus umplu lățimea (max 60 px/min).
// Cu poze dinaintea orei din program, linia se mută la dreapta cu minutele lor (max 10), iar zona le cuprinde.
// Fundal viu (spec §1.0): Field-ul cardului + zona de 10 minute care respiră foarte încet (5 s, contrast mic).
// Mișcarea textului și a datelor se termină pe la f96; apoi stau pe loc până la cue.
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dNum, TYPE } from "@/lib/brand";
import { fadeAt, springAt } from "@/lib/motion";
import { Beat, Eyebrow, Field, Hero, Line } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

const W = 1080;
const CONTENT_W = W - 2 * PAD;
const L = PAD; // 72
const R = W - PAD; // 1008
const ONTIME_MIN = 10;
const MAX_ROWS = 40;
const TAU = Math.PI * 2;

// Graficul: rândurile între y 846 și 1254 (13 rânduri la 34 px), scara orizontală adaptivă (vezi sus).
const ROW0 = 846; // centrul primului rând
const ROWS_SPAN = 408; // de la primul la ultimul rând
const PX_MAX = 60; // px pe minut, cel mult
const LATE_MAX = 20; // minute după ora din program care încap pe lățime (restul se opresc la marginea din dreapta)

// ── Cadrele (30 fps; cardul are 150, cue-ul ocupă ultimele 9) ──
const AT = {
  eyebrow: 0,
  hero: 4, // arcul hero: singura depășire a cardului
  din: 8,
  of: 10,
  unit: 16,
  chart: 24,
  dots: 30, // primul rând; apoi câte unul la 2 cadre, în ordine cronologică
  step: 2,
  best: 66,
  kicker: 74,
  meta: 80,
} as const;

const minuteWord = (n: number) => (n === 1 ? "un minut" : n < 20 ? `${n} minute` : `${n} de minute`);

function kickerOf(best: { artist: string; delta: number }): string {
  const d = best.delta;
  if (d === 0) return `La ${best.artist}, prima poză e fix de la ora din program.`;
  if (d < 0) return `La ${best.artist}, prima poză e cu ${minuteWord(-d)} înainte de ora din program.`;
  return `La ${best.artist}, prima poză e la ${minuteWord(d)} după ora din program.`;
}

/** Lățimea aproximativă a unui text Inter (em ≈ .56 pe caracter la 600–700). */
const textW = (t: string, size: number) => Math.ceil(t.length * 0.56 * size);

export function OntimeScene({ c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const t = reduced ? 0 : frame;
  const o = x.ontime;
  const ink = B.night;
  const ink2 = alpha(B.night, 0.72);
  const hits = o?.hits ?? 0;
  const eligible = o?.eligible ?? 0;
  const hitsT = String(hits);
  const eligT = String(eligible);
  // rândul eroului: două cifre D-NUM + „din”; micșorăm dacă nu încape în 936
  const digits = hitsT.length + eligT.length;
  const size = digits <= 4 ? 360 : digits <= 5 ? 300 : 240;
  const best = o?.best;

  const rows = (o?.rows ?? []).filter((r) => Number.isFinite(r?.delta)).slice(0, MAX_ROWS);
  const n = rows.length;
  const step = n > 1 ? Math.min(40, ROWS_SPAN / (n - 1)) : 0;
  const dot = Math.max(10, Math.min(28, Math.round(step ? step - 6 : 28)));
  const stemH = Math.max(2, Math.round(dot / 7));
  const pad = Math.max(24, dot / 2 + 12);
  const chartTop = ROW0 - pad;
  const chartBottom = ROW0 + (n - 1) * step + pad;
  const rowY = (i: number) => ROW0 + i * step;

  // Scara: minutele dinaintea orei din program (max 10) + primele 10 + până la 10 în plus încap între marginile de 72.
  const deltas = rows.map((r) => r.delta);
  const early = Math.min(ONTIME_MIN, Math.max(0, -Math.min(0, ...deltas)));
  const late = Math.min(LATE_MAX, Math.max(ONTIME_MIN, ...deltas));
  // centrul celui mai din stânga punct posibil (cu poze timpurii, zona le cuprinde cu 8 px de aer, fără să treacă de 72)
  const lo = L + dot / 2 + (early > 0 ? 8 : 0);
  const hi = R - dot / 2; // … și al celui mai din dreapta
  const px = Math.min(PX_MAX, (hi - lo) / (early + late));
  const x0 = lo + px * early; // linia orei din program
  const xOf = (d: number) => Math.min(hi, Math.max(lo, x0 + px * d));
  const zoneL = early > 0 ? Math.max(L, xOf(-early) - dot / 2 - 8) : x0;
  const zoneR = x0 + px * ONTIME_MIN;
  const bestRow = best ? rows.findIndex((r) => r.delta === best.delta) : -1;

  const chartIn = reduced ? 1 : springAt(frame, fps, "smooth", AT.chart, true);
  const chartO = reduced ? fadeAt(frame, fps, AT.chart) : Math.min(1, chartIn * 1.4);
  // zona respiră foarte încet (fundal viu, 5 s pe ciclu), cu contrast mic: nu pulsează
  const zoneA = 0.08 + 0.012 * Math.sin((TAU * t) / 150);
  const labelsY = chartBottom + 18;
  const kickerY = n > 0 ? labelsY + 46 + 44 : 1180;
  // etichetele de sub grafic: „ora din program” sub linie (aliniată la 72 când linia e pe margine), „10 min” la capătul zonei
  const progW = textW("ora din program", 38);
  const progLeft = early > 0 ? Math.max(L, Math.round(x0 - progW / 2)) : L;
  const tenW = textW("10 min", 38);
  const tenLeft = Math.min(R - tenW, Math.max(progLeft + progW + 24, Math.round(zoneR - tenW / 2)));

  // eticheta celui mai punctual set: în dreapta punctului; pentru o deltă negativă, în stânga (tija lui merge spre dreapta)
  const bestLabel = best && bestRow >= 0 ? best.at : "";
  const bestW = textW(bestLabel, 40);
  const bx = best && bestRow >= 0 ? xOf(best.delta) : 0;
  const bestLeft = best && best.delta < 0 && bx - dot / 2 - 16 - bestW >= L ? bx - dot / 2 - 16 - bestW : bx + dot / 2 + 16;
  // aer față de punctele rândurilor vecine (cifrele etichetei au ±15 px, punctele vecine încep la ±20): dacă un vecin
  // cade sub etichetă, o urcăm 4 px; dacă unul cade deasupra, o coborâm 4 px
  const near = (j: number) => j >= 0 && j < n && Math.abs(xOf(rows[j].delta) - (bestLeft + bestW / 2)) < bestW / 2 + dot / 2 + 6;
  const nudge = bestRow < 0 ? 0 : (near(bestRow + 1) ? -4 : 0) + (near(bestRow - 1) ? 4 : 0);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />

      <Eyebrow at={AT.eyebrow} color={ink2} dotColor={B.plum}>
        De la primul minut
      </Eyebrow>

      {o ? (
        <>
          {/* eroul: „11 din 13” pe aceeași linie de bază */}
          <div style={{ position: "absolute", left: PAD - 8, top: 330, display: "flex", alignItems: "flex-end", gap: 28 }}>
            <Hero text={hitsT} at={AT.hero} size={size} color={ink} />
            <Line at={AT.din} style={{ ...TYPE.lead, color: ink2, paddingBottom: Math.round(size * 0.06) }}>
              din
            </Line>
            <Line at={AT.of} pad="num" style={{ ...dNum(size), color: ink2, whiteSpace: "nowrap" }}>
              {eligT}
            </Line>
          </div>

          <Line at={AT.unit} style={{ ...TYPE.lead, color: ink, position: "absolute", left: PAD, top: 330 + Math.round(size * 0.8) + 24, width: CONTENT_W }}>
            {"seturi: prima poză,\nîn primele 10 minute."}
          </Line>

          {n > 0 ? (
            <>
              {/* zona primelor 10 minute (și a celor de dinainte, dacă există): crește din linia orei din program */}
              <div
                aria-hidden
                style={{
                  position: "absolute",
                  left: zoneL,
                  top: chartTop,
                  width: zoneR - zoneL,
                  height: chartBottom - chartTop,
                  borderRadius: early > 0 ? 20 : "0 20px 20px 0",
                  background: alpha(ink, zoneA),
                  transformOrigin: `${x0 - zoneL}px 50%`,
                  scale: `${chartIn.toFixed(4)} 1`,
                  opacity: chartO,
                }}
              />
              <div aria-hidden style={{ position: "absolute", left: x0 - 1, top: chartTop - 12, width: 2, height: chartBottom - chartTop + 24, borderRadius: 1, background: alpha(ink, 0.44), opacity: chartO }} />
              <div style={{ ...TYPE.floor, position: "absolute", left: progLeft, top: labelsY, color: ink2, whiteSpace: "nowrap", opacity: chartO }}>ora din program</div>
              <div style={{ ...TYPE.floor, position: "absolute", left: tenLeft, top: labelsY, color: ink2, whiteSpace: "nowrap", opacity: chartO }}>10 min</div>

              {/* Snap to line: fiecare rând pleacă din dreapta, legat de linie printr-o tijă care se strânge cu punctul */}
              {rows.map((r, i) => {
                const at = AT.dots + i * AT.step;
                if (!reduced && frame < at) return null;
                const p = reduced ? 1 : springAt(frame, fps, "smooth", at);
                const cx = hi + (xOf(r.delta) - hi) * p;
                const op = reduced ? fadeAt(frame, fps, at) : 0.3 + 0.7 * Math.min(1, Math.max(0, p));
                const hit = Math.abs(r.delta) <= ONTIME_MIN;
                const plum = !hit ? 0 : reduced ? 1 : interpolate(frame, [at + 10, at + 18], [0, 1], clamp);
                const y = rowY(i);
                const right = Math.max(0, cx - x0); // tija spre dreapta (delte pozitive)
                const left = Math.max(0, x0 - cx); // tija spre stânga (poze dinaintea orei din program)
                return (
                  <div key={i} aria-hidden style={{ opacity: op }}>
                    {right > 0.5 && (
                      <div style={{ position: "absolute", left: x0, top: y - stemH / 2, width: hi - x0, height: stemH, background: alpha(ink, 0.16), transformOrigin: "0 50%", scale: `${(right / (hi - x0)).toFixed(4)} 1` }} />
                    )}
                    {left > 0.5 && (
                      <div style={{ position: "absolute", left: lo, top: y - stemH / 2, width: x0 - lo, height: stemH, background: alpha(ink, 0.16), transformOrigin: "100% 50%", scale: `${(left / (x0 - lo)).toFixed(4)} 1` }} />
                    )}
                    <div style={{ position: "absolute", left: 0, top: y - dot / 2, width: dot, height: dot, translate: `${(cx - dot / 2).toFixed(2)}px 0` }}>
                      <div style={{ position: "absolute", inset: 0, borderRadius: dot / 2, background: alpha(ink, 0.3) }} />
                      <div style={{ position: "absolute", inset: 0, borderRadius: dot / 2, background: B.plum, opacity: plum }} />
                    </div>
                  </div>
                );
              })}

              {bestLabel && (
                <Beat at={AT.best} y={12} style={{ position: "absolute", left: bestLeft, top: rowY(bestRow) - 25 + nudge }}>
                  <p style={{ ...TYPE.meta, fontWeight: 700, color: ink, whiteSpace: "nowrap" }}>{bestLabel}</p>
                </Beat>
              )}
            </>
          ) : (
            /* fără delte: un rând cu câte un punct pe set, hit-urile plum (ordinea lor nu e știută: întâi hit-urile) */
            <div aria-hidden style={{ position: "absolute", left: PAD, top: 900, width: CONTENT_W, height: 48 }}>
              {Array.from({ length: Math.min(eligible, 13) }, (_, k) => {
                const nn = Math.min(eligible, 13);
                const lit = eligible > 13 ? Math.round((hits / eligible) * nn) : hits;
                const gap = nn > 1 ? Math.min(72, (CONTENT_W - 48) / (nn - 1)) : 0;
                const at = AT.dots + k * AT.step;
                const p = reduced ? 1 : springAt(frame, fps, "smooth", at);
                const startX = CONTENT_W - 48;
                const cx = startX + (k * gap - startX) * p;
                const plum = k >= lit ? 0 : reduced ? 1 : interpolate(frame, [at + 10, at + 18], [0, 1], clamp);
                return (
                  <div key={k} style={{ position: "absolute", left: 0, top: 0, width: 48, height: 48, translate: `${cx.toFixed(2)}px 0`, opacity: reduced ? fadeAt(frame, fps, at) : frame < at ? 0 : 0.3 + 0.7 * Math.min(1, Math.max(0, p)) }}>
                    <div style={{ position: "absolute", inset: 0, borderRadius: 24, background: alpha(ink, 0.16) }} />
                    <div style={{ position: "absolute", inset: 0, borderRadius: 24, background: B.plum, opacity: plum }} />
                  </div>
                );
              })}
            </div>
          )}

          <div style={{ position: "absolute", left: PAD, top: kickerY, width: CONTENT_W, display: "flex", flexDirection: "column", gap: 16 }}>
            {best && (
              <Beat at={AT.kicker}>
                <p style={{ ...TYPE.body, color: ink, textWrap: "pretty" }}>{kickerOf(best)}</p>
              </Beat>
            )}
            <Beat at={AT.meta} y={12}>
              <p style={{ ...TYPE.floor, color: ink2 }}>
                {x.source && x.source !== "photos"
                  ? "Doar seturile cu oră confirmată în program. Ora ta e prima intrare în zona scenei."
                  : "Doar seturile cu oră confirmată în program. Setul, estimat după ora pozelor."}
              </p>
            </Beat>
          </div>
        </>
      ) : (
        <Line at={6} style={{ ...TYPE.statement, color: ink, position: "absolute", left: PAD, top: 380, width: CONTENT_W }}>
          Nu avem destule seturi cu oră confirmată.
        </Line>
      )}
    </AbsoluteFill>
  );
}
