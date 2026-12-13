"use client";

// design-v2 §6.17 „Cardul tău” (summary), redesign „Festival pass” (12 dec, punctul 8 al lui Victor).
// Rezumatul e un permis de festival: antetul (insigna + tipul) e despărțit de restul printr-o perforație cu două
// crestături, ca un bilet cu cotor. Coregrafia pe grila de 15 cadre (120 BPM):
//   f0–15   cardul urcă, insigna zboară din persona în slot (Magic Move pe arcul smooth, aterizează odată cu cardul)
//   f15     „ștampila”: insigna pulsează o dată și lasă o undă în card; eyebrow-ul și numele urcă din mască
//   f16–30  perforația se desenează de la stânga la dreapta
//   f22–45  topul: rândurile #1 → #5 intră la 3 cadre unul de altul, barele de minute cresc și minutele numără
//   f44–75  cifrele 2×2 (numără f48–72), metrul de mosh se umple în culorile HEAT
//   f84     cardul se așază la .965 ca un obiect pus jos; f96–120 sheen-ul (singurul din poveste) și folia de pe margine
// Chrome-ul ține ultimul cadru până la tap: tot ce e mai sus trebuie să arate bine și ca PNG (captură).
// Doar transform și opacitate în mișcare (fără filtre animate, fără lățimi animate). Numele tipului vine din PERSONAS;
// topul din x.top5 (același clasament ca pe cardul Top 5), altfel din rezumatul L1. Fără nume scrise de mână (Art. 9.1).
import { memo, type ReactNode, useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { PERSONAS } from "@/lib/ai/personas";
import { AURA_BLOOM } from "@/lib/aura";
import { alpha, BRAND as B, dName, dNum, HEAT, MIX, TYPE } from "@/lib/brand";
import { countAt, EASE, fadeAt, springAt } from "@/lib/motion";
import { framesOf, minutesSourceShortRo } from "@/lib/quizFlow";
import { deRo } from "@/lib/ro";
import type { PersonaId } from "@/lib/types";
import { Beat, fitName, Line, Tag } from "../kit";
import { clamp, useReducedMotion } from "../primitives";
import { AuraField, PERSONA_AURA_T0, PERSONA_BADGE, PersonaHeroBadge } from "./Persona";
import type { SceneProps } from "./shared";

/** Cardul fizic (px de compoziție): night800, rază 56, padding 64. */
export const SUMMARY_CARD = { x: 48, y: 230, w: 984, h: 1410, r: 56, pad: 64 } as const;
/** Slotul insignei pe card: 112 px, colțul stânga-sus în (112, 300). Aici aterizează insigna de pe persona. */
export const SUMMARY_BADGE = { x: 112, y: 300, size: 112 } as const;

const IN_X = SUMMARY_CARD.x + SUMMARY_CARD.pad; // 112
const IN_W = SUMMARY_CARD.w - 2 * SUMMARY_CARD.pad; // 856
const HEAD_X = SUMMARY_BADGE.x + SUMMARY_BADGE.size + 24; // 248: eyebrow-ul și numele stau lângă insignă (lockup)
const HEAD_W = IN_X + IN_W - HEAD_X; // 720
const CARD_CX = SUMMARY_CARD.x + SUMMARY_CARD.w / 2;
const CARD_CY = SUMMARY_CARD.y + SUMMARY_CARD.h / 2;
const SLOT = { x: SUMMARY_BADGE.x + SUMMARY_BADGE.size / 2, y: SUMMARY_BADGE.y + SUMMARY_BADGE.size / 2 }; // centrul slotului
const BADGE_END = SUMMARY_BADGE.size / PERSONA_BADGE.size; // .28: insigna de 400 px se micșorează (nu se mărește)

// ── Timeline (cadre, 30 fps) ──
const RISE = 120;
const EYEBROW_AT = 12;
const NAME_AT = 15;
const STAMP = [14, 18, 28] as const; // pulsul insignei la aterizare: 1 → 1.12 → 1
const RIPPLE = [14, 40] as const; // unda din slot
const PERF_AT = 16;
const TOP_AT = 22;
const ROWS_AT = 26; // + 3 cadre pe rând, #1 primul
const ROW_STAGGER = 3;
const ROW_COUNT_DUR = 20;
const STATS_AT = 44; // + 2 cadre pe celulă
const COUNT_AT = 48;
const COUNT_DUR = 24; // f48–72
const METER_AT = 50;
const META_AT = 58;
const TAG_AT = 62;
const SETTLE_AT = 84;
const SETTLED = 0.965;
const SHEEN = [96, 120] as const;
const FOIL = [98, 122] as const;

// ── Așezarea (coordonate absolute pe canvas, pentru cardul întreg: 230–1640) ──
const PERF_Y = 612; // perforația și crestăturile (sub numele pe 2 rânduri, care se termină pe la 580)
const NOTCH_R = 24;
const TOP_LABEL_Y = 644;
const ROW_Y = 702; // primul rând (cutia barei)
const ROW_STEP = 76;
const ROW_H = 66; // bara; 10 px între bare
const ROW_R = 20;
const RANK_W = 64; // „1”…„5” în stânga barei
const NAME_SIZE = 60;
const NAME_MIN = 50;
const MIN_W = 156; // coloana minutelor, aliniată la dreapta în bară
const ROW_NAME_W = IN_W - RANK_W - 24 - MIN_W; // 612
const BAR_W = IN_W - MIN_W - 4; // 696: lungimea barei lui #1
const ROW_NAME_W_FULL = IN_W - RANK_W - 24; // fără minute (topul din rezumatul L1)
const STAT_GUTTER = 32;
const STAT_X = [IN_X, IN_X + IN_W / 2 + STAT_GUTTER / 2] as const;
const STAT_W = IN_W / 2 - STAT_GUTTER / 2; // 412
const STAT_STEP = 156;
const STAT_H = 135; // eticheta (38 × 1,2) + 6 + cifra (104 × ,8)
const METER = { gap: 16, h: 8 } as const;
const META_H = 50; // T-META 40 × 1,25
const TAG_H = 56;
const PAD_BOTTOM = 66;
// fluxurile fără poze: „Ai plecat la” (bilet) / „Ultima ieșire” (GPS) iau locul „Ultimei poze” (doar una e prezentă)
const STAT_ORDER = ["Seturi", "La concerte", "Ultima poză", "Ai plecat la", "Ultima ieșire", "Mosh"] as const;
const NUM_BASE = 0.734; // linia de bază D-NUM de la vârful rândului (line-height .8), în em

/**
 * Așezarea pe verticală: totul curge de sus în jos. Cu 5 rânduri și 4 cifre: grila de cifre la 1120 și 1276, meta la
 * 1454, eticheta la 1518, cardul 230–1640. Cu mai puține (top scurt, cifre lipsă), cardul se scurtează și rămâne
 * centrat, în loc să lase o gaură în mijloc: `shift` = cât coboară cardul (jumătate din înălțimea pierdută).
 */
function layoutOf(rows: number, statCount: number, meta: boolean, tag: boolean, dy = 0) {
  const statRows = Math.ceil(statCount / 2);
  const statY0 = dy + (rows > 0 ? ROW_Y + (rows - 1) * ROW_STEP + ROW_H + 52 : TOP_LABEL_Y + 8); // 5 rânduri → 1120
  const lastStatY = statY0 + Math.max(0, statRows - 1) * STAT_STEP;
  const metaY = statRows > 0 ? lastStatY + 178 : statY0; // 1276 → 1454
  const tagY = meta ? metaY + 64 : metaY;
  const bottom = tag
    ? tagY + TAG_H
    : meta
      ? metaY + META_H
      : statRows > 0
        ? lastStatY + STAT_H + METER.gap + METER.h
        : rows > 0
          ? dy + ROW_Y + (rows - 1) * ROW_STEP + ROW_H
          : dy + PERF_Y;
  const h = Math.min(SUMMARY_CARD.h, bottom + PAD_BOTTOM - SUMMARY_CARD.y);
  return { statY: [statY0, statY0 + STAT_STEP] as const, metaY, tagY, h, shift: (SUMMARY_CARD.h - h) / 2, dy };
}

const INK2 = alpha(B.white, 0.6);
const HAIR = alpha(B.white, 0.1);
// umbra stă pe un strat separat, sub card: crestăturile (mască) nu o taie, iar prin ele se vede aura
const CARD_SHADOW = `0 4px 8px ${alpha(B.night, 0.18)}, 0 48px 96px -32px ${alpha(B.night, 0.45)}`;
const rel = (x: number, y: number) => ({ left: x - SUMMARY_CARD.x, top: y - SUMMARY_CARD.y });
const RANK_FONT = { fontFamily: TYPE.eyebrow.fontFamily, fontWeight: 700, fontSize: 36, lineHeight: 1, fontVariantNumeric: "tabular-nums" } as const;
const MIN_FONT = { ...TYPE.meta, fontSize: 34, lineHeight: 1 } as const;
// bara lui #1: deep → magenta (alb pe ea: ≥ 3,2 la 60 px bold, text mare); restul: magenta translucid peste night800
const FILL_TOP = `linear-gradient(90deg, ${B.deep} 0%, ${MIX.dm} 55%, ${B.magenta} 100%)`;
const FILL_REST = `linear-gradient(90deg, ${alpha(B.magenta, 0.16)} 0%, ${alpha(B.magenta, 0.3)} 100%)`;
// metrul de mosh: scala de căldură fără lime (lime nu intră în gradiente), de la rece la maxim
const HEAT_CSS = `linear-gradient(90deg, ${HEAT[0]} 0%, ${HEAT[1]} 22%, ${HEAT[2]} 44%, ${HEAT[3]} 64%, ${HEAT[4]} 84%, ${HEAT[5]} 100%)`;
// folia de pe marginea cardului, după ce se așază (holografic, în paletă)
const FOIL_CSS = `conic-gradient(from 210deg at 30% 20%, ${B.pink}, ${MIX.pm}, ${B.magenta}, ${MIX.pd}, ${B.plum}, ${MIX.dm}, ${B.pink})`;

/** Eyebrow-ul: „{poreclă} · Wrapped · {festival} {ediție}”; ediția stă lângă numele festivalului, înaintea notei din spate. */
function brandOf(fest: string, edition: string): string {
  if (!fest) return "Wrapped";
  if (!edition || fest.includes(edition)) return `Wrapped · ${fest}`;
  const cut = fest.indexOf(" · "); // demo: „{festival} · exemplu · date simulate” → „{festival} 2026 · exemplu · date simulate”
  return cut > 0 ? `Wrapped · ${fest.slice(0, cut)}\u00a0${edition}${fest.slice(cut)}` : `Wrapped · ${fest}\u00a0${edition}`;
}

/**
 * Mărimea numelui tipului: 96 → 72 pe 2 rânduri, cât timp încape deasupra perforației. Cu un eyebrow pe 3 rânduri
 * (poreclă lungă + eticheta demo), numele trece pe un rând (până la 56) sau se micșorează pe 2, ca să nu atingă perforația.
 */
function headName(name: string, eyebrow: string): { size: number; fits: boolean; dy: number } {
  const r = headNameFit(name, eyebrow);
  // perforația urcă sub numele pe un rând (fără gol mare în antet), dar nu peste slotul insignei; tot ce e dedesubt urcă odată cu ea
  const perf = Math.min(PERF_Y, Math.max(SUMMARY_BADGE.y + SUMMARY_BADGE.size + 60, r.bottom + 44));
  return { size: r.size, fits: r.fits, dy: Math.round(perf - PERF_Y) };
}

function headNameFit(name: string, eyebrow: string): { size: number; fits: boolean; bottom: number } {
  const ebLines = eyebrow.split("\n").reduce((n, seg) => n + (seg.length * TYPE.floor.fontSize * 0.53 > HEAD_W ? 2 : 1), 0);
  const nameTop = 294 + ebLines * TYPE.floor.fontSize * TYPE.floor.lineHeight + 14;
  const avail = PERF_Y - 28 - nameTop;
  const two = fitName(name, { maxWidth: HEAD_W, size: 96, minSize: 72, lines: 2 });
  const lines = fitName(name, { maxWidth: HEAD_W, size: two.size, minSize: two.size, lines: 1 }).fits ? 1 : 2;
  if (lines * two.size * 0.9 <= avail) return { ...two, bottom: nameTop + lines * two.size * 0.9 };
  const one = fitName(name, { maxWidth: HEAD_W, size: Math.min(96, Math.floor(avail / 0.9)), minSize: 56, lines: 1 });
  if (one.fits) return { ...one, bottom: nameTop + one.size * 0.9 };
  const size = Math.max(56, Math.floor(avail / 1.8));
  return { size, fits: false, bottom: nameTop + 2 * size * 0.9 };
}

/** Valoarea care numără (fără rolă): întregi, „11h 32m” și „55 min”; ora („04:12”) rămâne fixă. */
function countText(value: string, frame: number, still: boolean, at = COUNT_AT, dur = COUNT_DUR): string {
  if (still || frame >= at + dur) return value;
  const n = (to: number) => Math.round(countAt(frame, 0, to, at, dur));
  let m = /^(\d+)$/.exec(value);
  if (m) return String(n(Number(m[1])));
  m = /^(\d+)h (\d{2})m$/.exec(value);
  if (m) {
    const v = n(Number(m[1]) * 60 + Number(m[2]));
    return v < 60 ? `${v} min` : `${Math.floor(v / 60)}h ${String(v % 60).padStart(2, "0")}m`;
  }
  m = /^(\d+)h$/.exec(value);
  if (m) {
    const v = n(Number(m[1]) * 60);
    return v < 60 ? `${v} min` : v % 60 ? `${Math.floor(v / 60)}h ${String(v % 60).padStart(2, "0")}m` : `${v / 60}h`;
  }
  m = /^(\d+) min$/.exec(value);
  if (m) return `${n(Number(m[1]))} min`;
  return value;
}

/** Cifre în sloturi fixe: textul curent aliniat la dreapta pe lățimea finalului; kern −0.08em după fiecare „1” din final. */
function Slots({ text, final }: { text: string; final: string }) {
  const tpl = text.length > final.length ? text : final;
  const lead = tpl.length - text.length;
  const out: ReactNode[] = [];
  for (let i = 0; i < tpl.length; i++) {
    const hidden = i < lead;
    const kern = tpl[i] === "1" && i < tpl.length - 1;
    out.push(
      <span key={i} style={hidden || kern ? { opacity: hidden ? 0 : undefined, marginRight: kern ? "-0.08em" : undefined } : undefined}>
        {hidden ? tpl[i] : text[i - lead]}
      </span>,
    );
  }
  return (
    <span role="img" aria-label={final} style={{ whiteSpace: "pre", fontVariantNumeric: "tabular-nums lining-nums" }}>
      <span aria-hidden>{out}</span>
    </span>
  );
}

// ── Straturi statice (memo: nu depind de cadru, nu se re-randează la fiecare cadru) ──

/** Masca cardului: două crestături semicirculare la înălțimea perforației (bilet cu cotor). */
const notchMask = (py: number) => {
  const hole = (x: string) => `radial-gradient(circle at ${x} ${py}px, transparent ${NOTCH_R}px, #000 ${NOTCH_R + 0.5}px)`;
  return { maskImage: `${hole("0")}, ${hole("100%")}`, WebkitMaskImage: `${hole("0")}, ${hole("100%")}`, maskComposite: "intersect", WebkitMaskComposite: "source-in" } as const;
};

/** Fața cardului: night800, lumina tipului în colțul insignei, firul alb/9 pe margine. */
const CardFace = memo(function CardFace({ persona }: { persona: string }) {
  const glow = Object.prototype.hasOwnProperty.call(AURA_BLOOM, persona) ? AURA_BLOOM[persona] : B.pink;
  return (
    <>
      <div aria-hidden style={{ position: "absolute", inset: 0, background: B.night800 }} />
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: -360,
          top: -420,
          width: 1100,
          height: 1000,
          background: `radial-gradient(closest-side, ${alpha(glow, 0.2)} 0%, ${alpha(glow, 0.08)} 50%, ${alpha(glow, 0)} 100%)`,
        }}
      />
      <div aria-hidden style={{ position: "absolute", inset: 0, borderRadius: SUMMARY_CARD.r, boxShadow: `inset 0 0 0 1px ${alpha(B.white, 0.09)}` }} />
    </>
  );
});

/** Perforația: liniuțe alb/18 între crestături. */
const Perforation = memo(function Perforation({ w }: { w: number }) {
  return (
    <div
      aria-hidden
      style={{
        width: w,
        height: 4,
        borderRadius: 2,
        background: `repeating-linear-gradient(90deg, ${alpha(B.white, 0.2)} 0 14px, transparent 14px 26px)`,
      }}
    />
  );
});

/** Folia holografică de pe marginea cardului (3 px), un inel decupat cu mask-composite. */
const Foil = memo(function Foil() {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: SUMMARY_CARD.r,
        padding: 3,
        background: FOIL_CSS,
        maskImage: "linear-gradient(#000 0 0), linear-gradient(#000 0 0)",
        WebkitMaskImage: "linear-gradient(#000 0 0), linear-gradient(#000 0 0)",
        maskClip: "content-box, border-box",
        WebkitMaskClip: "content-box, border-box",
        maskComposite: "exclude",
        WebkitMaskComposite: "xor",
      }}
    />
  );
});

/** Un rând din top: bara de minute (crește din stânga), locul, numele (urcă din mască) și minutele care numără. */
function TopRow({ k, dy, name, frac, label, frame, fps, still }: { k: number; dy: number; name: string; frac: number | null; label: string; frame: number; fps: number; still: boolean }) {
  const at = ROWS_AT + ROW_STAGGER * k;
  const nameW = label ? ROW_NAME_W : ROW_NAME_W_FULL;
  const fit = fitName(name, { maxWidth: nameW, size: NAME_SIZE, minSize: NAME_MIN, lines: 1 });
  const track = still ? fadeAt(frame, fps, at) : interpolate(frame, [at, at + 8], [0, 1], { ...clamp, easing: EASE.time });
  const grow = still ? 1 : springAt(frame, fps, "smooth", at + 2, true);
  const top = k === 0;
  // o singură scară pentru toate barele: #1 = pista minus coloana minutelor, ca eticheta să nu stea pe marginea unei bare
  const fillW = frac === null ? 0 : Math.max(RANK_W + 40, frac * BAR_W);
  return (
    <div style={{ position: "absolute", ...rel(IN_X, ROW_Y + dy + k * ROW_STEP), width: IN_W, height: ROW_H }}>
      {/* pista și umplerea: umplerea e decupată (overflow) și intră prin translate, nu prin lățime */}
      <div aria-hidden style={{ position: "absolute", inset: 0, borderRadius: ROW_R, background: alpha(B.white, 0.05), opacity: track.toFixed(4) }} />
      {fillW > 0 && grow > 0.002 && (
        <div aria-hidden style={{ position: "absolute", left: 0, top: 0, width: fillW, height: ROW_H, borderRadius: ROW_R, overflow: "hidden", opacity: still ? track : undefined }}>
          <div style={{ width: "100%", height: "100%", background: top ? FILL_TOP : FILL_REST, translate: `${((grow - 1) * (fillW + 2)).toFixed(2)}px 0` }} />
        </div>
      )}
      <div style={{ position: "absolute", left: 0, top: 0, width: RANK_W, height: ROW_H, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Line at={at}>
          <span style={{ ...RANK_FONT, color: top ? B.white : INK2 }}>{k + 1}</span>
        </Line>
      </div>
      <div style={{ position: "absolute", left: RANK_W + 4, top: Math.round((ROW_H - fit.size * 0.9) / 2) + 1, width: nameW }}>
        <Line at={at} pad="name" style={{ ...dName(fit.size), color: B.white }}>
          <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", padding: "0.14em 0 0.26em", margin: "-0.14em 0 -0.26em" }}>{name}</div>
        </Line>
      </div>
      {label && (
        <div style={{ position: "absolute", right: 22, top: 0, height: ROW_H, display: "flex", alignItems: "center" }}>
          <Beat at={at + 3} y={12}>
            <span style={{ ...MIN_FONT, color: top ? B.white : INK2, whiteSpace: "nowrap" }}>{countText(label, frame, still, at + 4, ROW_COUNT_DUR)}</span>
          </Beat>
        </div>
      )}
    </div>
  );
}

export function SummaryScene({ slide, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const still = useReducedMotion();

  // Perf: datele cardului (topul, cifrele, eyebrow-ul, potrivirea numelui, așezarea) nu depind de cadru: o dată pe card.
  const data = useMemo(() => {
    const persona = (Object.prototype.hasOwnProperty.call(PERSONAS, x.persona) ? x.persona : "night_shift") as PersonaId;
    const name = PERSONAS[persona].name;
    const sum = slide.summary;
    const nick = x.nickname?.trim();
    const brand = brandOf((x.festival ?? "").trim(), (x.edition ?? "").trim());
    const withNick = nick && nick !== "Anonim" ? `${nick} · ${brand}` : brand;
    // o poreclă lungă nu rupe rândul la „·”: porecla pe un rând, „Wrapped · {festival} {ediție}” pe următorul
    const eyebrowRaw = withNick !== brand && withNick.length * TYPE.floor.fontSize * 0.53 > HEAD_W ? `${nick}\n${brand}` : withNick;
    // „·” rămâne la capătul rândului, nu în fața rândului următor
    const eyebrow = eyebrowRaw.replaceAll(" · ", "\u00a0· ");

    // topul: din x.top5 (cu minute → bare), altfel din rezumatul L1 (doar nume, fără bare)
    const top5 = (x.top5 ?? []).filter((r) => r.name).slice(0, 5);
    const maxMin = Math.max(1, ...top5.map((r) => r.minutes || 0));
    const rows = top5.length
      ? top5.map((r) => ({ name: r.name, frac: r.minutes > 0 ? r.minutes / maxMin : null, label: r.label ?? "" }))
      : (sum?.topSets ?? []).filter(Boolean).slice(0, 5).map((n) => ({ name: n, frac: null, label: "" }));

    const byLabel = new Map((sum?.stats ?? []).map((s) => [s.label, s.value]));
    const stats = STAT_ORDER.filter((l) => byLabel.has(l)).map((label) => ({ label, value: byLabel.get(label)! }));
    const days = Number(byLabel.get("Zile"));
    const meta = [days > 0 ? deRo(days, "zi", "zile") : null, x.photos ? deRo(x.photos, "poză sau clip", "poze și clipuri") : null].filter(Boolean).join(" · ");
    const moshSimulated = x.mosh?.simulated ?? !!x.demo; // demo: vârful e fictiv → „Simulat” lângă cifră
    const moshScore = Math.max(0, Math.min(100, Number(byLabel.get("Mosh")) || x.mosh?.score || 0));
    const minutesShown = byLabel.has("La concerte");
    const nameFit = headName(name, eyebrow);
    const L = layoutOf(rows.length, stats.length, !!meta, minutesShown, nameFit.dy);
    return { persona, name, eyebrow, rows, stats, meta, moshSimulated, moshScore, minutesShown, nameFit, L };
  }, [slide, x]);
  const { persona, name, eyebrow, rows, stats, meta, moshSimulated, moshScore, minutesShown, nameFit, L } = data;
  const cardTop = SUMMARY_CARD.y + L.shift;

  // ── Cardul: urcă 120 px (smooth) și apare; se așază la .965; insigna zboară în slot (smooth) și rămâne lipită de card ──
  const rise = still ? 1 : springAt(frame, fps, "smooth", 0);
  const cardDy = RISE * (1 - rise);
  const cardOn = still ? fadeAt(frame, fps, 0) : springAt(frame, fps, "snappy", 0, true);
  const settle = still ? SETTLED : 1 - (1 - SETTLED) * springAt(frame, fps, "smooth", SETTLE_AT);
  const fly = still ? 1 : rise; // același arc ca urcarea: insigna și cardul aterizează în același cadru
  const stamp = still ? 0 : interpolate(frame, STAMP, [0, 1, 0], { ...clamp, easing: EASE.time });
  const bx = PERSONA_BADGE.cx + (SLOT.x - PERSONA_BADGE.cx) * fly;
  const by = PERSONA_BADGE.cy + (SLOT.y + L.shift + cardDy - PERSONA_BADGE.cy) * fly;
  const bs = (1 + (BADGE_END - 1) * fly) * (1 + 0.12 * stamp);
  // reduced motion (ca Handoff din kit): insigna se stinge 100 ms în centru (unde a lăsat-o persona), reapare 100 ms în slot
  const rmT = frame / (0.1 * fps);
  const rmFrom = still && rmT < 1 ? 1 - Math.max(0, rmT) : 0;
  const rmTo = still ? Math.min(1, Math.max(0, rmT - 1)) : 1;

  const ripple = interpolate(frame, RIPPLE, [0, 1], clamp);
  const rippleOn = !still && frame >= RIPPLE[0] && frame < RIPPLE[1];
  const perf = still ? fadeAt(frame, fps, PERF_AT) : springAt(frame, fps, "slow", PERF_AT, true);
  const meter = still ? 1 : springAt(frame, fps, "slow", METER_AT, true);
  const sheenOn = !still && frame >= SHEEN[0] && frame <= SHEEN[1];
  const sheenX = interpolate(frame, SHEEN, [-1300, 1300], { ...clamp, easing: EASE.time });
  const foil = still ? fadeAt(frame, fps, FOIL[0]) : interpolate(frame, FOIL, [0, 1], { ...clamp, easing: EASE.time });

  // ── Fundalul: aura persona-ului, cu inelele în faza în care le-a lăsat cardul de dinainte ──
  const auraT = frame + framesOf("persona") - PERSONA_AURA_T0;
  const perfW = SUMMARY_CARD.w - 2 * (NOTCH_R + 18);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AuraField persona={persona} t={auraT} still={still} />

      <AbsoluteFill style={{ scale: settle.toFixed(4), transformOrigin: `${CARD_CX}px ${CARD_CY}px`, willChange: !still && frame >= SETTLE_AT && frame < SETTLE_AT + 20 ? "transform" : undefined }}>
        {/* ── Umbra (strat separat, ca masca crestăturilor să n-o taie) ── */}
        <div
          aria-hidden
          style={{
            position: "absolute",
            left: SUMMARY_CARD.x,
            top: cardTop,
            width: SUMMARY_CARD.w,
            height: L.h,
            borderRadius: SUMMARY_CARD.r,
            boxShadow: CARD_SHADOW,
            translate: `0 ${cardDy.toFixed(2)}px`,
            opacity: cardOn.toFixed(4),
          }}
        />

        {/* ── Cardul fizic: permisul, cu două crestături la perforație ── */}
        <div
          style={{
            position: "absolute",
            left: SUMMARY_CARD.x,
            top: cardTop,
            width: SUMMARY_CARD.w,
            height: L.h,
            borderRadius: SUMMARY_CARD.r,
            overflow: "hidden",
            translate: `0 ${cardDy.toFixed(2)}px`,
            opacity: cardOn.toFixed(4),
            willChange: !still && frame < 24 ? "transform, opacity" : undefined,
            ...notchMask(PERF_Y + L.dy - SUMMARY_CARD.y),
          }}
        >
          <CardFace persona={persona} />

          {/* unda „ștampilei”: pleacă din slotul insignei când aterizează */}
          {rippleOn && (
            <div
              aria-hidden
              style={{
                position: "absolute",
                ...rel(SLOT.x - 120, SLOT.y - 120),
                width: 240,
                height: 240,
                borderRadius: "50%",
                boxShadow: `inset 0 0 0 3px ${alpha(B.white, 0.5)}`,
                scale: (0.5 + 1.3 * (1 - (1 - ripple) ** 2)).toFixed(4),
                opacity: ((1 - ripple) ** 1.5).toFixed(4),
              }}
            />
          )}

          {/* eyebrow + numele tipului, lângă slotul insignei */}
          <div style={{ position: "absolute", ...rel(HEAD_X, 294), width: HEAD_W }}>
            <Line at={EYEBROW_AT} style={{ ...TYPE.floor, color: INK2, textWrap: "balance" }}>
              {eyebrow}
            </Line>
            <div style={{ marginTop: 14 }}>
              <Line at={NAME_AT} pad="name" style={{ ...dName(nameFit.size), color: B.white }}>
                <div style={nameFit.fits ? undefined : { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{name}</div>
              </Line>
            </div>
          </div>

          {/* perforația: se desenează de la stânga la dreapta, între crestături */}
          <div style={{ position: "absolute", ...rel(SUMMARY_CARD.x + NOTCH_R + 18, PERF_Y + L.dy - 2), width: perfW, transformOrigin: "0 50%", scale: `${perf.toFixed(4)} 1` }}>
            <Perforation w={perfW} />
          </div>

          {/* „Seturile tale de top” + rândurile cu bare */}
          {rows.length > 0 && (
            <>
              <div style={{ position: "absolute", ...rel(IN_X, TOP_LABEL_Y + L.dy), width: IN_W, display: "flex", justifyContent: "space-between" }}>
                <Line at={TOP_AT} style={{ ...TYPE.floor, color: INK2 }}>
                  Seturile tale de top
                </Line>
                {rows.some((r) => r.label) && (
                  <Line at={TOP_AT + 2} style={{ ...TYPE.floor, color: INK2 }}>
                    Minute
                  </Line>
                )}
              </div>
              {rows.map((r, k) => (
                <TopRow key={`${k}-${r.name}`} k={k} dy={L.dy} name={r.name} frac={r.frac} label={r.label} frame={frame} fps={fps} still={still} />
              ))}
            </>
          )}

          {/* grila de cifre: o linie deasupra, un fir vertical între coloane */}
          {stats.length > 0 && (
            <>
              <div aria-hidden style={{ position: "absolute", ...rel(IN_X, L.statY[0] - 30), width: IN_W, height: 2, background: HAIR, transformOrigin: "0 50%", scale: `${(still ? 1 : springAt(frame, fps, "slow", STATS_AT - 4, true)).toFixed(4)} 1`, opacity: still ? fadeAt(frame, fps, STATS_AT) : undefined }} />
              {stats.length > 1 && (
                <div
                  aria-hidden
                  style={{
                    position: "absolute",
                    ...rel(IN_X + IN_W / 2 - 1, L.statY[0] - 4),
                    width: 2,
                    height: (Math.ceil(stats.length / 2) - 1) * STAT_STEP + STAT_H + 8,
                    background: HAIR,
                    transformOrigin: "50% 0",
                    scale: `1 ${(still ? 1 : springAt(frame, fps, "slow", STATS_AT, true)).toFixed(4)}`,
                    opacity: still ? fadeAt(frame, fps, STATS_AT) : undefined,
                  }}
                />
              )}
            </>
          )}

          {/* cifrele: 2×2, în ordinea Seturi, La concerte, Ultima poză, Mosh (doar cele prezente) */}
          {stats.map((s, k) => {
            const size = s.value.length > 5 ? 88 : 104;
            const at = STATS_AT + 2 * k;
            const isMosh = s.label === "Mosh";
            const cellY = L.statY[Math.floor(k / 2)];
            return (
              <div key={s.label} style={{ position: "absolute", ...rel(STAT_X[k % 2], cellY), width: STAT_W }}>
                <Line at={at} style={{ ...TYPE.floor, color: INK2 }}>
                  {s.label}
                </Line>
                <div style={{ marginTop: 6 + (104 - size) * NUM_BASE, display: "flex", alignItems: "center", gap: 20 }}>
                  <Line at={at + 1} pad="num" style={{ ...dNum(size), color: B.white, whiteSpace: "nowrap" }}>
                    <Slots text={countText(s.value, frame, still)} final={s.value} />
                  </Line>
                  {isMosh && moshSimulated && (
                    <Beat at={COUNT_AT + COUNT_DUR} y={8}>
                      <Tag kind="simulat" color={B.white} />
                    </Beat>
                  )}
                </div>
                {/* metrul de mosh: pista alb/10, umplerea HEAT până la scor (cu vârful cel mai fierbinte în față) */}
                {isMosh && moshScore > 0 && meter > 0.002 && (
                  <div aria-hidden style={{ marginTop: METER.gap, width: STAT_W - 24, height: METER.h, borderRadius: METER.h / 2, background: HAIR, opacity: still ? fadeAt(frame, fps, at) : Math.min(1, springAt(frame, fps, "smooth", at, true)) }}>
                    <div style={{ width: `${moshScore}%`, height: "100%", borderRadius: METER.h / 2, overflow: "hidden" }}>
                      <div style={{ width: "100%", height: "100%", background: HEAT_CSS, translate: `${((meter - 1) * 101).toFixed(3)}% 0` }} />
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {meta && (
            <div style={{ position: "absolute", ...rel(IN_X, L.metaY), width: IN_W }}>
              <Line at={META_AT} style={{ ...TYPE.meta, color: INK2 }}>
                {meta}
              </Line>
            </div>
          )}
          {minutesShown && (
            <div style={{ position: "absolute", ...rel(IN_X, L.tagY) }}>
              <Beat at={TAG_AT} y={12}>
                <Tag kind="estimat" color={B.white}>
                  {`Minute estimate ${minutesSourceShortRo(x.source)}.`}
                </Tag>
              </Beat>
            </div>
          )}

          {/* folia de pe margine: apare odată cu sheen-ul și rămâne pe cadrul final */}
          {foil > 0 && (
            <div aria-hidden style={{ position: "absolute", inset: 0, opacity: (0.75 * foil).toFixed(4) }}>
              <Foil />
            </div>
          )}

          {/* sheen-ul: o bandă de lumină care trece o dată peste card */}
          {sheenOn && (
            <div
              aria-hidden
              style={{
                position: "absolute",
                left: SUMMARY_CARD.w / 2 - 110,
                top: L.h / 2 - 1300,
                width: 220,
                height: 2600,
                translate: `${sheenX.toFixed(1)}px 0`,
                rotate: "20deg",
                background: `linear-gradient(90deg, ${alpha(B.white, 0)} 0%, ${alpha(B.pink, 0.1)} 30%, ${alpha(B.white, 0.18)} 50%, ${alpha(MIX.pm, 0.1)} 70%, ${alpha(B.white, 0)} 100%)`,
                willChange: "transform",
              }}
            />
          )}
        </div>

        {/* ── Insigna: aceeași ca pe persona, zboară în slot și apoi stă lipită de card ── */}
        {rmTo > 0 && (
          <div
            aria-hidden
            style={{
              position: "absolute",
              left: PERSONA_BADGE.cx - PERSONA_BADGE.size / 2,
              top: PERSONA_BADGE.cy - PERSONA_BADGE.size / 2,
              width: PERSONA_BADGE.size,
              height: PERSONA_BADGE.size,
              translate: `${(bx - PERSONA_BADGE.cx).toFixed(2)}px ${(by - PERSONA_BADGE.cy).toFixed(2)}px`,
              scale: bs.toFixed(4),
              opacity: still ? rmTo : undefined,
              willChange: !still && frame < 30 ? "transform" : undefined,
            }}
          >
            <PersonaHeroBadge id={persona} />
          </div>
        )}

      </AbsoluteFill>

      {/* reduced motion: copia din centru (exact ca ultimul cadru al persona-ului, peste card, în afara grupului scalat)
          se stinge înainte să apară cea din slot; niciodată amândouă montate (id-urile de gradient din PersonaBadge) */}
      {rmFrom > 0 && (
        <div
          aria-hidden
          style={{
            position: "absolute",
            left: PERSONA_BADGE.cx - PERSONA_BADGE.size / 2,
            top: PERSONA_BADGE.cy - PERSONA_BADGE.size / 2,
            width: PERSONA_BADGE.size,
            height: PERSONA_BADGE.size,
            opacity: rmFrom,
          }}
        >
          <PersonaHeroBadge id={persona} />
        </div>
      )}
    </AbsoluteFill>
  );
}
