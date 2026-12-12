"use client";

import { useEffect, useMemo } from "react";
import { AbsoluteFill, Easing, Img, interpolate, interpolateColors, random, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { AiSpark } from "@/components/brand/Logo";
import PersonaBadge from "@/components/brand/PersonaBadge";
import { aura, auraCss } from "@/lib/aura";
import { QUIZ_HOLD, quizVerdict } from "@/lib/quizFlow";
import { moshMoreRows } from "@/lib/storyExtras";
import { BRAND as B, display, FONT_TEXT, HEAT } from "@/lib/brand";
import type { SlideColors } from "@/lib/slideTheme";
import type { PersonaId, SlideData } from "@/lib/types";
import { At, Bg, clamp, CountText, Drop, Flip, Footer, KineticNumber, Letters, PAD, Pop, Rise, useIn, useReducedMotion, useT } from "./primitives";

/** Date în plus față de SlideData, ca să umplem machetele (ore, cronologie, recap). Fără nume în componente. */
export type StoryExtras = {
  festival: string;
  persona: PersonaId;
  lastShot?: string; // „04:12"
  setTimes?: string[]; // orele seturilor, „17:30"
  day?: { label: string; firstH: number; lastH: number; first: string; last: string };
  moshMeta?: string; // „vârf 4,8 g · 01:22"
  recap?: string[]; // pastilele de pe outro
  photoTimes?: string[];
  /** #22 quiz: varianta atinsă (null = încă nu a răspuns). */
  quizAnswer?: number | null;
};

export type SceneProps = { slide: SlideData; c: SlideColors; x: StoryExtras; duration: number };

const nums = (s: string) => s.match(/\d+(?:[.,]\d+)?/g) ?? [];
const isNum = (s: string) => /^\d+([.,]\d+)?$/.test(s);
const text = (size: number, weight = 700, color: string = B.white) => ({ fontFamily: FONT_TEXT, fontSize: size, fontWeight: weight, color, margin: 0, lineHeight: 1.22 }) as const;

/** Soarele cu dungi care apune pe mare (logo-ul, la scară mare). */
function Sunset({ cx = 540, r, horizon, from, to, line, delay = 0 }: { cx?: number; r: number; horizon: number; from: string; to: string; line: string; delay?: number }) {
  const frame = useCurrentFrame();
  const up = interpolate(frame, [delay, delay + 55], [r + 40, 0], { ...clamp, easing: Easing.out(Easing.cubic) });
  const stripes = [0.38, 0.62, 0.82].map((f, k) => ({ y: horizon - r + r * f + Math.sin(frame / 18 + k) * 3, h: 11 + k * 6 }));
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <linearGradient id={`sun${r}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
        <clipPath id={`sky${r}`}>
          <rect x="0" y="0" width="1080" height={horizon} />
        </clipPath>
      </defs>
      <g clipPath={`url(#sky${r})`}>
        <path d={`M${cx - r} ${horizon + up} A${r} ${r} 0 0 1 ${cx + r} ${horizon + up} Z`} fill={`url(#sun${r})`} />
        {stripes.map((s, k) => (
          <rect key={k} x="0" y={s.y} width="1080" height={s.h} fill={B.night} opacity="0.6" />
        ))}
      </g>
      <rect x="0" y={horizon} width="1080" height={1920 - horizon} fill={B.night} />
      {[0.44, 0.29, 0.16].map((w, k) => {
        const ww = w * 1080 * (1 + Math.sin(frame / 14 + k) * 0.06);
        return <rect key={k} x={cx - ww / 2} y={horizon + 22 + k * 25 * (r / 430)} width={ww} height={13 * (r / 430) + 2} rx="6" fill={line} opacity={0.55 - k * 0.15} />;
      })}
    </svg>
  );
}

/* 1 ─ INTRO: „5 ZILE. 312 POZE." + apusul + stickerul cu ultima poză. */
export function IntroScene({ slide, c, x }: SceneProps) {
  // „5 zile. 287 poze.” sau doar „287 poze.” (fără zile prezent): căutăm fiecare parte după cuvânt,
  // ca să nu afișăm „0 ZILE” sau numărul de poze pe post de zile.
  const days = slide.big.match(/(\d+)\s+zi(le)?\b/i)?.[1];
  const photos = slide.big.match(/(\d+)\s+poze/i)?.[1];
  const subIsDefault = !slide.sub || /^Ultima/.test(slide.sub);
  return (
    <Bg css={c.css}>
      <Sunset r={430} horizon={1560} from={B.pink} to={B.magenta} line={B.pink} delay={4} />
      {days && days !== "0" && (
        <At y={270}>
          <Rise delay={2}>
            <p style={{ ...display(150), color: c.ink }}>
              <CountText text={`${days} ${days === "1" ? "ZI" : "ZILE"}.`} start={2} duration={20} />
            </p>
          </Rise>
        </At>
      )}
      <At x={56} y={410}>
        <Pop delay={10} origin="20% 60%">
          <p style={{ ...display(photos && photos.length > 3 ? 520 : 640, 62), lineHeight: 0.8, color: c.ink, textShadow: `16px 16px 0 ${B.magenta}` }}>
            <KineticNumber text={photos ?? slide.big} start={10} />
          </p>
        </Pop>
      </At>
      <At y={940}>
        <Rise delay={26}>
          <p style={{ ...display(150), color: c.ink }}>POZE.</p>
        </Rise>
      </At>
      {x.lastShot && (
        <At x={490} y={1120}>
          <Drop delay={44} rotate={-6}>
            <div style={{ background: B.lime, borderRadius: 24, padding: "22px 34px", boxShadow: `10px 10px 0 ${B.night}` }}>
              <p style={{ ...display(78), color: B.night, whiteSpace: "nowrap" }}>ULTIMA: {x.lastShot}</p>
            </div>
          </Drop>
        </At>
      )}
      {!subIsDefault && (
        <At y={1250} w={560}>
          <Rise delay={60}>
            <p style={{ ...text(42, 800), textShadow: `0 4px 24px ${B.night}` }}>{slide.sub}</p>
          </Rise>
        </At>
      )}
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}

/* 2 ─ SETURI: „AI PRINS 14 SETURI." + orele seturilor + cardul cu artistul. */
export function SetsScene({ slide, c, x }: SceneProps) {
  const [n] = nums(slide.big);
  const times = (x.setTimes ?? []).slice(0, 14);
  return (
    <Bg css={c.css}>
      <At y={270}>
        <Rise>
          <p style={{ ...display(120), color: c.ink }}>AI PRINS</p>
        </Rise>
      </At>
      <At x={44} y={380}>
        <Pop delay={6} origin="30% 50%">
          <p style={{ ...display(n && n.length > 2 ? 600 : 820, 62), lineHeight: 0.8, color: c.ink, textShadow: `14px 14px 0 ${B.white}` }}>
            <KineticNumber text={n ?? slide.big} start={6} />
          </p>
        </Pop>
      </At>
      <At x={890} y={420}>
        <Rise delay={18} y={-90}>
          <p style={{ ...display(130), color: c.ink, writingMode: "vertical-rl", lineHeight: 1 }}>{slide.big.replace(/^\S+\s*/, "").toUpperCase()}.</p>
        </Rise>
      </At>
      {times.length > 0 && (
        <At y={1060} w={936}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 12 }}>
            {times.map((t, k) => (
              <Pop key={k} delay={30 + k * 3} from={0.4}>
                <div style={{ height: 60, border: `3px solid ${B.night}`, background: k === times.length - 1 ? B.night : "transparent", borderRadius: 30, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ ...text(26, 800, k === times.length - 1 ? B.white : B.night) }}>{t}</span>
                </div>
              </Pop>
            ))}
          </div>
        </At>
      )}
      {slide.sub && (
        <At y={times.length > 7 ? 1230 : 1160} w={936}>
          <Rise delay={70} y={120}>
            <div style={{ background: B.white, borderRadius: 40, padding: "40px 44px", display: "flex", alignItems: "center", gap: 36, minHeight: 250 }}>
              <svg viewBox="0 0 200 200" width={200} height={200} aria-hidden style={{ flexShrink: 0 }}>
                <rect x="40" y="6" width="120" height="16" rx="8" fill={B.night} />
                {[90, 60, 30].map((r, k) => (
                  <path key={r} d={`M${100 - r} ${120 - k * 8} A${r} ${r} 0 0 1 ${100 + r} ${120 - k * 8}`} fill="none" stroke={k === 2 ? B.magenta : B.night} strokeOpacity={k === 2 ? 1 : 0.18 + k * 0.17} strokeWidth="10" />
                ))}
                <BobDot />
              </svg>
              <p style={{ ...text(46, 800, B.night), lineHeight: 1.15 }}>{slide.sub}</p>
            </div>
          </Rise>
        </At>
      )}
      <Footer ink={B.white} mark={B.white} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}

function BobDot() {
  const frame = useCurrentFrame();
  const still = useReducedMotion();
  return <circle cx="100" cy={76 + (still ? 0 : Math.sin(frame / 6) * 4)} r="12" fill={B.magenta} />;
}

/* 3 ─ CEA MAI LUNGĂ ZI: cifra uriașă + bara zilei cu pozele ca puncte. */
export function NightScene({ slide, c, x }: SceneProps) {
  const [h] = nums(slide.big);
  const fill = useT(34, 70, Easing.bezier(0.4, 0, 0.2, 1));
  const d = x.day;
  // axa 14:00 → 04:00 (14 ore)
  const pos = (hour: number) => Math.max(0, Math.min(1, ((hour < 12 ? hour + 24 : hour) - 14) / 14));
  const a = d ? pos(d.firstH) : 0.143;
  const b = d ? pos(d.lastH) : 0.929;
  const dots = Array.from({ length: 9 }, (_, k) => 0.1 + 0.85 * (k / 8) + (random(`d${k}`) - 0.5) * 0.06);
  const short = slide.sub && slide.sub.length <= 22;
  return (
    <Bg css={c.css}>
      <At y={270}>
        <Rise>
          <p style={{ ...display(110), color: c.ink }}>CEA MAI LUNGĂ ZI</p>
        </Rise>
      </At>
      {d && (
        <At y={400}>
          <Pop delay={8} from={0.5} origin="0 50%">
            <div style={{ display: "inline-flex", border: `3px solid ${B.lime}`, borderRadius: 999, padding: "10px 26px" }}>
              <span style={{ ...text(32, 700, B.lime) }}>{d.label}</span>
            </div>
          </Pop>
        </At>
      )}
      <At x={40} y={500}>
        <Pop delay={12} origin="20% 60%">
          <p style={{ ...display(h && h.length > 2 ? 500 : 760, 62), lineHeight: 0.8, color: c.ink }}>
            <KineticNumber text={h ?? slide.big} start={12} />
          </p>
        </Pop>
      </At>
      <At x={h && h.length > 2 ? 740 : 820} y={560}>
        <Rise delay={30}>
          <p style={{ ...display(150, 62), color: B.lime }}>ORE</p>
        </Rise>
      </At>
      <At y={1230} w={936}>
        <Rise delay={40}>
          {short ? <p style={{ ...display(130), color: B.magenta }}>{slide.sub}</p> : <p style={{ ...text(50, 800, B.magenta) }}>{slide.sub}</p>}
        </Rise>
      </At>
      <At y={1400} w={936}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ position: "relative", height: 44, borderRadius: 22, background: "rgba(255,255,255,0.12)" }}>
            <div
              style={{
                position: "absolute",
                left: `${a * 100}%`,
                width: `${(b - a) * 100 * fill}%`,
                top: 0,
                bottom: 0,
                borderRadius: 22,
                background: `linear-gradient(90deg, ${HEAT.join(", ")})`,
                boxShadow: `0 0 ${30 * fill}px ${B.magenta}`,
              }}
            />
            {dots.map((p, k) => {
              const at = a + (b - a) * p;
              const on = fill * (b - a) + a >= at;
              return (
                <div key={k} style={{ position: "absolute", left: `${at * 100}%`, top: "50%", width: 18, height: 18, margin: "-9px 0 0 -9px", borderRadius: 9, background: B.white, boxShadow: "0 0 0 5px rgba(0,16,48,0.5)", transform: `scale(${on ? 1 : 0})` }} />
              );
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            {["14", "16", "18", "20", "22", "00", "02", "04"].map((t) => (
              <span key={t} style={{ ...text(24, 600, B.gray300) }}>
                {t}
              </span>
            ))}
          </div>
          {d && (
            <Rise delay={70} y={30}>
              <div style={{ display: "flex", justifyContent: "space-between", paddingLeft: `${a * 100 - 1}%` }}>
                <span style={{ ...text(26, 700) }}>{d.first} prima poză</span>
                <span style={{ ...text(26, 700, B.lime) }}>{d.last} ultima</span>
              </div>
            </Rise>
          )}
        </div>
      </At>
      {slide.badge && (
        <At x={520} y={1030}>
          <Drop delay={84} rotate={-4}>
            <div style={{ background: B.lime, borderRadius: 24, padding: "16px 26px", boxShadow: `8px 8px 0 ${B.magenta}`, ...text(30, 800, B.night), maxWidth: 400 }}>{slide.badge}</div>
          </Drop>
        </At>
      )}
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}

/* 4 ─ MOSH: gauge-ul de 270° cu scala de căldură, acul trece de vârf, ecranul se zguduie. */
const CX = 100;
const CY = 100;
const R = 78;
const pt = (deg: number) => {
  const r = (deg * Math.PI) / 180;
  return [CX + R * Math.cos(r), CY + R * Math.sin(r)] as const;
};
export function MoshScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const more = moshMoreRows(slide.moshMore); // #22: doar ce s-a măsurat în Mod buzunar
  const score = isNum(slide.big) ? Number(slide.big) : null;
  const g = useIn(16, { damping: 10, mass: 1, stiffness: 60 });
  const val = score !== null ? Math.max(0, Math.min(100, score * g)) : 10 + 6 * Math.sin(frame / 8);
  const HIT = 46;
  const since = frame - HIT;
  const still = useReducedMotion();
  const shake = !still && score !== null && since >= 0 && since < 18 ? (18 - since) * 2.4 : 0;
  const sx = shake * (random(`x${frame}`) - 0.5) * 2;
  const sy = shake * (random(`y${frame}`) - 0.5) * 2;
  const flash = !still && score !== null ? interpolate(since, [0, 2, 12], [0, 0.55, 0], clamp) : 0;
  const SEG = 90;
  const stops = HEAT.map((_, k) => k / (HEAT.length - 1));
  const lit = Math.round((val / 100) * SEG);
  return (
    <Bg css={c.css}>
      <AbsoluteFill style={{ transform: `translate(${sx}px, ${sy}px)` }}>
        <At y={270} w={936}>
          <Rise>
            <p style={{ ...display(104), color: c.ink }}>CEL MAI MARE MOSH AL TĂU</p>
          </Rise>
        </At>
        {score !== null &&
          !still &&
          [0, 7, 14].map((dl) => {
            const t = interpolate(since - dl, [0, 30], [0, 1], clamp);
            return t > 0 && t < 1 ? (
              <div key={dl} style={{ position: "absolute", left: 540 - 250 - t * 500, top: 905 - 250 - t * 500, width: 500 + t * 1000, height: 500 + t * 1000, borderRadius: "50%", border: `10px solid ${B.lime}`, opacity: (1 - t) * 0.8 }} />
            ) : null;
          })}
        <At x={90} y={500}>
          <svg viewBox="0 0 200 180" width={900} height={810} aria-hidden>
            <path d={`M${pt(135).join(" ")} A${R} ${R} 0 1 1 ${pt(45).join(" ")}`} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="22" strokeLinecap="round" />
            {Array.from({ length: lit }, (_, k) => {
              const a0 = 135 + (270 * k) / SEG;
              const a1 = 135 + (270 * (k + 1.15)) / SEG;
              const col = k / SEG > 0.9 ? B.lime : interpolateColors(k / SEG / 0.9, stops, [...HEAT.slice(0, -1), B.pink]);
              return <path key={k} d={`M${pt(a0).join(" ")} A${R} ${R} 0 0 1 ${pt(a1).join(" ")}`} fill="none" stroke={col} strokeWidth="22" />;
            })}
          </svg>
        </At>
        <At x={0} y={760} w={1080}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            {score !== null ? (
              <Pop delay={HIT - 6} from={0.3}>
                <p style={{ ...display(500, 62), lineHeight: 0.8, color: B.lime, textShadow: `0 0 ${40 + flash * 120}px rgba(115,249,76,0.5)` }}>
                  <KineticNumber text={String(score)} start={HIT - 6} />
                </p>
              </Pop>
            ) : (
              <Rise delay={18}>
                <p style={{ ...display(150), color: c.ink, textAlign: "center", padding: `0 ${PAD}px` }}>{slide.big.toUpperCase()}</p>
              </Rise>
            )}
            {score !== null && (
              <Rise delay={HIT + 4} y={30}>
                <p style={{ ...text(34, 700, B.gray300) }}>din 100</p>
              </Rise>
            )}
          </div>
        </At>
        {slide.sub && (
          <At x={0} y={more.length ? 1262 : 1360} w={1080}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20, padding: `0 ${PAD}px` }}>
              {more.length > 0 && (
                <div style={{ display: "flex", gap: 72, marginBottom: 8 }}>
                  {more.map((r, k) => (
                    <Rise key={r.label} delay={HIT + 8 + k * 4} y={30}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                        <p style={{ ...display(76, 62), color: c.ink }}>{r.value}</p>
                        <p style={{ ...text(26, 700, B.gray300) }}>{r.label}</p>
                      </div>
                    </Rise>
                  ))}
                </div>
              )}
              <Pop delay={HIT + 14} from={0.6}>
                <div style={{ background: B.white, borderRadius: 999, padding: "22px 44px", maxWidth: 936 }}>
                  <p style={{ ...text(slide.sub.length > 34 ? 38 : 46, 800, B.night), textAlign: "center" }}>{slide.sub}</p>
                </div>
              </Pop>
              {x.moshMeta && (
                <Rise delay={HIT + 24} y={30}>
                  <p style={{ ...text(32, 600, B.gray300) }}>{x.moshMeta}</p>
                </Rise>
              )}
            </div>
          </At>
        )}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: B.white, opacity: flash, pointerEvents: "none" }} />
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}

/* 5 ─ BRĂȚARA: banda intră din stânga, cele două cifre. */
export function WristbandScene({ slide, c, x }: SceneProps) {
  const [entries] = nums(slide.big);
  const [topUps] = nums(slide.sub ?? "");
  // „Cel mai mult ai dat pe mâncare." vine din slide.sub, după numărul de reîncărcări
  const topSpend = (slide.sub ?? "").match(/Cel mai mult[^.]*\.?/)?.[0];
  const items = [
    topUps ? { n: topUps, label: topUps === "1" ? "REÎNCĂRCARE" : "REÎNCĂRCĂRI" } : null,
    entries ? { n: entries, label: slide.big.replace(/^\S+\s*/, "").toUpperCase() } : null,
  ].filter(Boolean) as { n: string; label: string }[];
  return (
    <Bg css={c.css}>
      <At y={270}>
        <Rise>
          <p style={{ ...display(140), color: c.ink }}>BRĂȚARA TA</p>
        </Rise>
      </At>
      <Band />
      <At y={900} w={936}>
        <div style={{ display: "flex", justifyContent: items.length > 1 ? "space-between" : "flex-start" }}>
          {items.map((it, k) => (
            <div key={k} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <Pop delay={28 + k * 12} origin="30% 70%">
                <p style={{ ...display(560, 62), lineHeight: 0.8, color: c.ink }}>
                  <KineticNumber text={it.n} start={28 + k * 12} />
                </p>
              </Pop>
              <Rise delay={40 + k * 12} y={40}>
                <p style={{ ...display(68), color: c.ink }}>{it.label}</p>
              </Rise>
            </div>
          ))}
        </div>
      </At>
      {topSpend && (
        <At y={1446} w={936}>
          <Pop delay={60} from={0.6}>
            <div style={{ display: "inline-block", background: B.white, borderRadius: 999, padding: "14px 34px" }}>
              <p style={{ ...text(38, 800, B.night) }}>{topSpend}</p>
            </div>
          </Pop>
        </At>
      )}
      <At y={topSpend ? 1556 : 1480}>
        <Rise delay={70} y={30}>
          <p style={{ ...text(topSpend ? 28 : 34, 700, B.night) }}>Date de la brățara cashless · simulate în demo</p>
        </Rise>
      </At>
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}
function Band() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        position: "absolute",
        left: -120,
        top: 520,
        width: 1320,
        height: 230,
        background: B.night,
        borderRadius: 115,
        translate: interpolate(frame, [4, 4 + 0.9 * fps], ["-1500px 0px", "0px 0px"], { ...clamp, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }),
        rotate: "-8deg",
        display: "flex",
        alignItems: "center",
        gap: 60,
        padding: "0 80px",
        boxSizing: "border-box",
        overflow: "hidden",
        boxShadow: "0 30px 0 rgba(0,16,48,0.25)",
      }}
    >
      <div style={{ width: 120, height: 120, borderRadius: 28, background: B.lime, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: `0 0 ${20 + Math.sin(frame / 4) * 18}px ${B.lime}` }}>
        <div style={{ width: 64, height: 64, borderRadius: 14, border: `6px solid ${B.night}` }} />
      </div>
      {Array.from({ length: 6 }, (_, k) => (
        <div key={k} style={{ flexShrink: 0, opacity: 0.9 }}>
          <AftrMarkInline />
        </div>
      ))}
    </div>
  );
}
function AftrMarkInline() {
  return (
    <svg viewBox="0 0 100 100" width={90} height={90} aria-hidden>
      <path d="M14 78 L39 10 L61 10 L86 78 L64 78 L50 38 L36 78 Z" fill={B.magenta} />
      <path d="M40 78 A10 10 0 0 1 60 78 Z" fill={B.white} />
      <rect x="14" y="84" width="72" height="6" rx="3" fill={B.magenta} />
    </svg>
  );
}

/* 6 ─ MOMENTE: polaroid-uri care cad pe masă, cu ora sub fiecare. */
const SPOTS = [
  { x: 70, y: 660, w: 420, h: 440, r: -6 },
  { x: 560, y: 690, w: 400, h: 370, r: 5 },
  { x: 110, y: 1100, w: 360, h: 330, r: 4 },
  { x: 520, y: 1080, w: 450, h: 300, r: -4 },
  { x: 380, y: 1290, w: 300, h: 230, r: -9 },
];
export function MomentsScene({ slide, c, x }: SceneProps) {
  const urls = useMemo(() => (slide.photos ?? []).slice(0, SPOTS.length).map((b) => URL.createObjectURL(b)), [slide.photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const caption = slide.sub?.trim() || undefined; // textul AI al slide-ului (Art. 9.2: eticheta doar când există)
  return (
    <Bg css={c.css}>
      <At y={270}>
        <Rise>
          <p style={{ ...display(150), color: c.ink, lineHeight: 0.92 }}>
            MOMENTELE
            <br />
            TALE.
          </p>
        </Rise>
      </At>
      {caption && (
        <At y={566} w={936} style={{ zIndex: 10 }}>
          <Rise delay={8} y={20}>
            <p style={{ ...text(caption.length > 70 ? 30 : 36, 700, c.ink), display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{caption}</p>
          </Rise>
        </At>
      )}
      {urls.map((u, k) => {
        const s = SPOTS[k];
        return (
          <At key={u} x={s.x} y={s.y} style={{ zIndex: k + 1 }}>
            <Drop delay={14 + k * 9} rotate={s.r}>
              <div style={{ width: s.w, background: B.white, padding: "16px 16px 64px", boxShadow: "0 24px 40px rgba(0,0,0,0.35)", position: "relative" }}>
                <Img src={u} style={{ width: s.w, height: s.h, objectFit: "cover", display: "block" }} />
                {x.photoTimes?.[k] && <p style={{ ...text(30, 800, B.night), position: "absolute", left: 22, bottom: 16 }}>{x.photoTimes[k]}</p>}
              </div>
            </Drop>
          </At>
        );
      })}
      {x.lastShot && (
        <At x={780} y={1380} style={{ zIndex: 9 }}>
          <Pop delay={70} from={2}>
            <div style={{ width: 220, height: 220, borderRadius: 110, background: B.lime, transform: "rotate(10deg)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: `8px 8px 0 ${B.magenta}` }}>
              <p style={{ ...display(68, 62), color: B.night }}>{x.lastShot}</p>
              <p style={{ ...text(24, 800, B.night) }}>ultima</p>
            </div>
          </Pop>
        </At>
      )}
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote && !!caption} />
    </Bg>
  );
}

/* 7 ─ PERSONA: suspans pe noapte, apoi flash, raze, badge-ul se întoarce, numele literă cu literă. */
const REVEAL = 42;
export function PersonaScene(props: SceneProps) {
  return (
    <>
      <Sequence name="Suspans" durationInFrames={REVEAL} layout="none">
        <PersonaSuspense title={props.slide.title} />
      </Sequence>
      <Sequence name="Dezvăluire" from={REVEAL} layout="none">
        <PersonaReveal {...props} />
      </Sequence>
    </>
  );
}

function PersonaSuspense({ title }: { title: string }) {
  const frame = useCurrentFrame();
  const dots = Math.floor(frame / 7) % 4;
  return (
    <Bg css={`radial-gradient(circle at 50% 55%, ${B.plum} 0%, ${B.night} 70%)`}>
      <At y={760} w={936}>
        <div style={{ scale: 1 + Math.sin(frame / 3.5) * 0.04, transformOrigin: "0 50%" }}>
          <Rise delay={0}>
            <p style={{ ...display(150), color: B.white }}>{title.toUpperCase()}</p>
          </Rise>
          <Rise delay={8}>
            <p style={{ ...display(150), color: B.magenta }}>E{".".repeat(dots)}</p>
          </Rise>
        </div>
      </At>
    </Bg>
  );
}

const RAYS = Array.from({ length: 18 }, (_, k) => {
  const a = (k * 20 * Math.PI) / 180;
  const w = (4 * Math.PI) / 180;
  const P = (ang: number) => `${100 + 120 * Math.cos(ang)} ${100 + 120 * Math.sin(ang)}`;
  return `M100 100 L${P(a - w)} L${P(a + w)} Z`;
});

function Halftone() {
  const frame = useCurrentFrame();
  const still = useReducedMotion();
  const d = still ? 0 : (frame % 56) / 2;
  // se mișcă prin transform pe un strat mai mare, nu prin background-position (repaint pe tot ecranul, #24)
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: -28,
          backgroundImage: "radial-gradient(circle, rgba(0,16,48,0.12) 3px, rgba(0,16,48,0) 3.5px)",
          backgroundSize: "28px 28px",
          translate: `${d}px ${d}px`,
        }}
      />
    </AbsoluteFill>
  );
}

function Rays() {
  const frame = useCurrentFrame();
  const still = useReducedMotion();
  return (
    <At x={40} y={300}>
      <svg
        viewBox="0 0 200 200"
        width={1000}
        height={1000}
        aria-hidden
        style={still ? undefined : { rotate: `${frame * 0.5}deg`, scale: interpolate(frame, [0, 20], [0.3, 1], { ...clamp, output: "perceptual-scale" }) }}
      >
        {RAYS.map((d) => (
          <path key={d} d={d} fill={B.white} opacity="0.28" />
        ))}
      </svg>
    </At>
  );
}

function Bob({ children }: { children: React.ReactNode }) {
  const frame = useCurrentFrame();
  if (useReducedMotion()) return <div>{children}</div>;
  return <div style={{ translate: `0px ${Math.sin(frame / 12) * 10}px`, rotate: `${Math.sin(frame / 20) * 3}deg` }}>{children}</div>;
}

function Flash() {
  const frame = useCurrentFrame();
  if (useReducedMotion()) return null; // fără flash alb pe tot ecranul
  return <AbsoluteFill style={{ background: B.white, opacity: interpolate(frame, [0, 14], [1, 0], clamp), pointerEvents: "none" }} />;
}

/** Aura: se „așază” o singură dată (scale 1.15 → 1, 320 ms × 3), fără buclă și fără blur. */
function AuraLayer({ css }: { css: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();
  return (
    <AbsoluteFill
      style={{
        background: css,
        scale: still ? 1 : interpolate(frame, [0, 0.96 * fps], [1.15, 1], { ...clamp, easing: Easing.bezier(0.23, 1, 0.32, 1) }),
      }}
    />
  );
}

function PersonaReveal({ slide, c, x }: SceneProps) {
  const name = slide.big.replace(/^\S+\s+/, ""); // fără emoji
  const words = name.toUpperCase().split(/\s+/);
  const bg = auraCss(aura(x.persona, x.lastShot), c.from); // #22: aura ta, din persona + ora ultimei poze
  return (
    <Bg css={c.css}>
      <AuraLayer css={bg} />
      <Halftone />
      <Rays />
      <At y={270}>
        <Pop delay={0} from={1.8} origin="0 50%">
          <p style={{ ...display(120), color: c.ink }}>EȘTI:</p>
        </Pop>
      </At>
      <At x={230} y={420}>
        <Flip delay={4}>
          <Bob>
            <PersonaBadge id={x.persona} size={620} />
          </Bob>
        </Flip>
      </At>
      <At x={0} y={1060} w={1080}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
          <p style={{ ...display(words.join(" ").length > 14 ? 180 : 210, 62), lineHeight: 0.82, color: c.ink, textAlign: "center" }}>
            {words.map((w, k) => (
              <span key={k} style={{ display: "block" }}>
                <Letters text={k === words.length - 1 ? `${w}.` : w} start={18 + k * 10} />
              </span>
            ))}
          </p>
          {slide.sub && (
            <Rise delay={44} y={40}>
              <p style={{ ...text(42, 700, B.night), textAlign: "center", width: 860 }}>{slide.sub}</p>
            </Rise>
          )}
          {(slide.badge || slide.aiNote) && (
            <Rise delay={58} y={30}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 12, height: 52, padding: "0 22px", borderRadius: 26, border: "2px solid rgba(0,16,48,0.55)" }}>
                <AiSpark />
                <span style={{ ...text(24, 700, B.night) }}>Text generat cu AI</span>
              </div>
            </Rise>
          )}
        </div>
      </At>
      <Footer ink={B.night} mark={B.night} festival={x.festival} />
      <Flash />
    </Bg>
  );
}

/* 8 ─ OUTRO: „NE VEDEM LA [festival] 2027." + apus verde + recap în pastile. */
export function OutroScene({ slide, c, x }: SceneProps) {
  const parts = slide.big.trim().split(/\s+/);
  const edition = parts.length > 1 && isNum(parts[parts.length - 1]) ? parts.pop()! : "";
  const lines = parts.join(" ").toUpperCase().split(/\s+/); // fără lookbehind: nu se parsează pe iOS < 16.4
  return (
    <Bg css={c.css}>
      <Sunset r={300} horizon={1400} from={B.lime} to={B.pink} line={B.lime} delay={20} />
      <At y={270}>
        <Rise>
          <p style={{ ...display(110), color: c.ink }}>NE VEDEM LA</p>
        </Rise>
      </At>
      <At x={64} y={390}>
        <p style={{ ...display(lines.some((l) => l.length > 8) ? 190 : 230, 62), lineHeight: 0.84, color: c.ink, textShadow: `12px 12px 0 ${B.magenta}` }}>
          {lines.map((l, k) => (
            <span key={k} style={{ display: "block" }}>
              <Letters text={l} start={8 + k * 10} step={2} />
            </span>
          ))}
        </p>
      </At>
      {edition && (
        <At y={800}>
          <Pop delay={34} from={0.3} origin="0 50%">
            <p style={{ ...display(300, 62), lineHeight: 0.8, color: B.lime }}>{edition}.</p>
          </Pop>
        </At>
      )}
      {x.recap?.length ? (
        <At y={1060} w={936}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            {x.recap.map((r, k) => (
              <Pop key={r} delay={50 + k * 6} from={0.4}>
                <div style={{ border: "3px solid rgba(255,255,255,0.85)", borderRadius: 999, padding: "12px 26px" }}>
                  <span style={{ ...text(30, 700) }}>{r}</span>
                </div>
              </Pop>
            ))}
          </div>
        </At>
      ) : null}
      {slide.sub && (
        <At y={1470} w={936}>
          <PresaleLine text={slide.sub} />
        </At>
      )}
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} ai={!!slide.aiNote} />
    </Bg>
  );
}

function PresaleLine({ text: t }: { text: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        textAlign: "center",
        scale: interpolate(frame, [90, 90 + 0.8 * fps], [0, 1], { ...clamp, easing: Easing.spring({ damping: 8 }), output: "perceptual-scale" }) * (1 + Math.sin(frame / 6) * 0.02),
      }}
    >
      <span style={{ ...text(44, 800, B.lime) }}>{t}</span>
    </div>
  );
}

/* 0 ─ QUIZ (#22): „La ce concert ai stat cel mai mult?”. Player-ul se oprește la QUIZ_HOLD până la tap, apoi dezvăluie. */
export const QUIZ_OPT = { x: PAD, y: 880, w: 936, h: 170, gap: 30 };
const LETTER = ["A", "B", "C", "D"];
export function QuizScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const q = slide.quiz;
  if (!q) return <Bg css={c.css} />;
  const answered = x.quizAnswer != null && frame >= QUIZ_HOLD; // fără tap nu dezvăluim (player-ul stă la QUIZ_HOLD)
  const r = interpolate(frame, [QUIZ_HOLD, QUIZ_HOLD + 0.32 * fps], [0, 1], { ...clamp, easing: Easing.bezier(0.23, 1, 0.32, 1) });
  const v = quizVerdict(x.quizAnswer ?? null, q);
  return (
    <Bg css={c.css}>
      <At y={250}>
        <Rise>
          <p style={{ ...text(38, 700, B.deep) }}>Întrebare rapidă</p>
        </Rise>
      </At>
      <At y={320} w={936}>
        <Rise delay={4}>
          <p style={{ ...display(124), color: c.ink }}>{slide.title.toUpperCase()}</p>
        </Rise>
      </At>
      {q.options.slice(0, 4).map((o, k) => {
        const right = k === q.answer;
        const picked = x.quizAnswer === k;
        const bg = answered ? (right ? B.lime : picked ? B.magenta : B.white) : B.white;
        const fade = answered && !right && !picked ? 1 - 0.55 * r : 1;
        return (
          <At key={o} x={QUIZ_OPT.x} y={QUIZ_OPT.y + k * (QUIZ_OPT.h + QUIZ_OPT.gap)} w={QUIZ_OPT.w}>
            <Rise delay={14 + k * 4} y={60}>
              <div
                style={{
                  height: QUIZ_OPT.h,
                  borderRadius: 48,
                  background: bg,
                  boxShadow: `inset 0 0 0 6px ${B.night}, 10px 10px 0 ${B.night}`,
                  display: "flex",
                  alignItems: "center",
                  gap: 34,
                  padding: "0 44px",
                  opacity: fade,
                  scale: answered && right ? 1 + 0.06 * Math.sin(Math.min(1, r) * Math.PI) : 1,
                }}
              >
                <div style={{ width: 96, height: 96, borderRadius: 48, background: B.night, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <span style={{ ...display(64), color: answered && right ? B.lime : B.white }}>{answered && right ? "✓" : LETTER[k]}</span>
                </div>
                <p style={{ ...display(o.length > 14 ? 72 : 92), color: picked && !right ? B.white : B.night, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{o.toUpperCase()}</p>
              </div>
            </Rise>
          </At>
        );
      })}
      <At y={760} w={936}>
        {answered ? (
          <div style={{ opacity: r, translate: `0px ${(1 - r) * 30}px` }}>
            <p style={{ ...display(v.line.length > 22 ? 64 : 84), color: v.correct ? B.deep : c.ink, whiteSpace: "nowrap" }}>{v.line.toUpperCase()}</p>
          </div>
        ) : (
          <Rise delay={30} y={20}>
            <p style={{ ...text(40, 700, B.gray500) }}>Atinge varianta ta.</p>
          </Rise>
        )}
      </At>
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} />
    </Bg>
  );
}

/* 8 ─ REZUMAT (#22): cardul de la final, ca PNG-ul din lib/share.ts (drawSummary), dar animat. */
export function SummaryScene({ slide, c, x }: SceneProps) {
  const sum = slide.summary;
  if (!sum) return <Bg css={c.css} />;
  const label = (t: string, color = "rgba(255,255,255,0.6)") => (
    <p style={{ ...text(32, 800, color), letterSpacing: "0.08em", textTransform: "uppercase" }}>{t}</p>
  );
  const STEP = 4; // ~120 ms la 30 fps
  let row = 0;
  const next = () => 6 + STEP * row++;
  return (
    <Bg css={c.css}>
      <At y={96} w={936}>
        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          <Rise delay={next()} y={30}>{label(`Wrapped · ${sum.festival}`, c.accent)}</Rise>
          {sum.persona && (
            <div style={{ marginTop: 48 }}>
              <Rise delay={next()} y={30}>{label("Tipul tău")}</Rise>
              <Rise delay={next()} y={60}>
                {/* maxim 2 rânduri, ca în PNG (drawSummary): un nume lung nu împinge cifrele în footer */}
                <p style={{ ...display(120), color: c.ink, marginTop: 8, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {sum.persona.toUpperCase()}
                </p>
              </Rise>
            </div>
          )}
          {sum.topSets.length > 0 && (
            <div style={{ marginTop: 64 }}>
              <Rise delay={next()} y={30}>{label("Top seturi")}</Rise>
              {sum.topSets.map((a, k) => (
                <Rise key={a} delay={next()} y={50}>
                  <div style={{ display: "flex", gap: 24, alignItems: "baseline", height: 92, marginTop: k ? 0 : 12 }}>
                    <span style={{ ...display(76), color: c.accent, width: 56 }}>{k + 1}</span>
                    <span style={{ ...display(76), color: c.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 856 }}>{a.toUpperCase()}</span>
                  </div>
                </Rise>
              ))}
            </div>
          )}
          {sum.stats.length > 0 && (
            <div style={{ marginTop: 56, display: "grid", gridTemplateColumns: "1fr 1fr", rowGap: 40 }}>
              {sum.stats.map((st, k) => {
                const d = next();
                return (
                  <div key={st.label}>
                    <Rise delay={d} y={30}>{label(st.label)}</Rise>
                    <p style={{ ...display(st.value.length > 5 ? 88 : 112, 62), color: k === 0 ? c.accent : c.ink, marginTop: 8 }}>
                      <KineticNumber text={st.value} start={d + 2} lineHeight={0.88} />
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </At>
      <Footer ink={c.ink} mark={c.mark} festival={x.festival} />
    </Bg>
  );
}
