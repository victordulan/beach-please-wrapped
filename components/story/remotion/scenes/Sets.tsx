"use client";

// design-v2 §6.4 „Constelația” (sets, P1). Tot programul festivalului e o hartă de pastile (5 zile × 3 scene, o pastilă
// pe set), în care se aprind, în ordinea primei poze, seturile tale. Eroul bifează odată cu ele (1 → 14, fără rulare),
// ultima pastilă „sare” pe arcul hero (singura depășire a cardului), apoi o linie lime le leagă în ordinea în care
// le-ai trăit și vine kicker-ul „Cam unul din nouă.”. După f122 tipul și datele stau; fundalul trăiește (§1.0.2):
// bloom-urile Field-ului plutesc, iar o lumină moale trece o singură dată peste programul stins (f70 → f156).
// Geometria vine din SLOTS (data/), seturile tale din x.mine (slotId-uri); fără nume de artiști, scene sau festival.
// Nu arătăm slide.sub (dă răspunsul la quiz), textul AI al seturilor și nici slide.badge (un al doilea fapt, §1.1).
import { memo, useId, useMemo, type CSSProperties } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, TYPE } from "@/lib/brand";
import { FESTIVAL, OFFSET_MS, stagePriorityOf } from "@/lib/festival";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import { CUE_FRAMES } from "@/lib/quizFlow";
import { capRo, fmtInt, unitRo, weekdayRo } from "@/lib/ro";
import { SLOTS } from "@/lib/timetable";
import { Beat, Eyebrow, Field, Hero, Line, Tag } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import { estimateNote, type SceneProps } from "./shared";

// ── Programul (spec §6.4): x 72–1008, y 690–1366; 5 coloane de 168 (gol 24), 3 culoare de 48 (pas 60), 52 px pe oră ──
const CONTENT_W = 1080 - 2 * PAD;
const TT = { x: PAD, y: 690, w: CONTENT_W, h: 676 } as const;
const DAYS = 5;
const COL_W = 168;
const COL_GAP = 24;
const LANE_W = 48;
const LANE_STEP = 60;
const MIN_H = 18;
/** 3 px sus și jos: seturile lipite pe aceeași scenă (aproape toate) rămân pastile separate, nu o coloană continuă. */
const INSET = 3;
const LABEL_Y = 1384;
/** Spec: 1460. Coborât cu 28 px, ca zilele să țină de grafic (40 px deasupra lor) și nu de kicker. */
const KICKER_Y = 1488;
const HERO_SIZE = 320;
/** Spațiul alb din stânga cifrelor Archivo 900 wdth 62 (em, măsurat în Chrome): eroul stă optic pe marginea de 72. */
const LSB_EM: Record<string, number> = { "1": 0.05, "2": 0.028, "3": 0.022, "4": 0.016, "5": 0.022, "6": 0.022, "7": 0.031, "8": 0.022, "9": 0.022 };
/** Ultima linie de bază a unității pe linia de bază a eroului: Archivo .066em sub ea la lh .8, Inter .261em la lh 1.25. */
const UNIT_LIFT = 0.066 * HERO_SIZE - 0.261 * TYPE.body.fontSize;

/** Ora de festival (Europe/Bucharest, +03:00 în iulie); după miezul nopții +24: 01:05 → 25,08. */
function festHour(iso: string): number {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return Number.NaN;
  const l = new Date(t + OFFSET_MS);
  const h = l.getUTCHours() + l.getUTCMinutes() / 60;
  return h < FESTIVAL.dayStartHour ? h + 24 : h;
}

type Pill = { x: number; y: number; w: number; h: number; day: number };

const SPANS = SLOTS.map((s) => ({ s, a: festHour(s.start), b: festHour(s.end) })).filter(
  ({ s, a, b }) => Number.isFinite(a) && Number.isFinite(b) && s.day >= 1 && s.day <= DAYS,
);
// 17:00 sus, 52 px pe oră (spec); dacă alt program (Demo Fest) începe mai devreme sau ține mai mult, ora se strânge să încapă.
const H0 = Math.min(17, ...SPANS.map((v) => Math.floor(v.a)));
const PX_H = Math.min(52, TT.h / Math.max(1, Math.max(H0 + 1, ...SPANS.map((v) => v.b)) - H0));
const colX = (day: number) => TT.x + (day - 1) * (COL_W + COL_GAP);

/** slotId → pastila lui (px de compoziție), calculate o singură dată. Culoarul = prioritatea scenei − 1. */
const PILLS = new Map<string, Pill>(
  SPANS.map(({ s, a, b }) => {
    const lane = Math.min(2, Math.max(0, stagePriorityOf(s.stageId) - 1));
    const h = Math.max(MIN_H, PX_H * (b - a)) - 2 * INSET;
    return [s.id, { x: colX(s.day) + lane * LANE_STEP, y: TT.y + PX_H * (a - H0) + INSET, w: LANE_W, h, day: s.day }];
  }),
);
const TOTAL = SLOTS.length;

const r1 = (v: number) => Math.round(v * 10) / 10;
/** O capsulă (rază = latura scurtă / 2) ca subcale SVG: toate pastilele stinse încap într-un singur <path>. */
function capsule({ x, y, w, h }: Pill): string {
  const r = r1(Math.min(w, h) / 2);
  return `M${r1(x + r)} ${r1(y)}H${r1(x + w - r)}A${r} ${r} 0 0 1 ${r1(x + w)} ${r1(y + r)}V${r1(y + h - r)}A${r} ${r} 0 0 1 ${r1(x + w - r)} ${r1(y + h)}H${r1(x + r)}A${r} ${r} 0 0 1 ${r1(x)} ${r1(y + h - r)}V${r1(y + r)}A${r} ${r} 0 0 1 ${r1(x + r)} ${r1(y)}Z`;
}
const DIM_D = [...PILLS.values()].map(capsule).join("");
const DAY_LABELS = Array.from({ length: DAYS }, (_, k) => capRo(weekdayRo(k + 1)).slice(0, 2)); // Mi Jo Vi Sâ Du
const VIEW = `${TT.x} ${TT.y} ${TT.w} ${TT.h}`;
const svgBox: CSSProperties = { position: "absolute", left: TT.x, top: TT.y, overflow: "visible" };

/**
 * Programul stins (128 de pastile white/12 într-un singur path) și zilele dedesubt: static, memoizat.
 * Ziua stă centrată sub coloana ei, ca pe cardul „La concerte”: și o zi cu o singură scenă (un singur culoar) își are
 * eticheta sub pastile, nu sub un culoar gol.
 */
const Program = memo(function Program({ ink }: { ink: string }) {
  return (
    <>
      <svg aria-hidden width={TT.w} height={TT.h} viewBox={VIEW} style={svgBox}>
        <path d={DIM_D} fill={ink} fillOpacity={0.12} />
      </svg>
      {DAY_LABELS.map((d, k) => (
        <span key={k} style={{ ...TYPE.floor, position: "absolute", left: colX(k + 1), top: LABEL_Y, width: COL_W, textAlign: "center", color: alpha(ink, 0.64) }}>
          {d}
        </span>
      ))}
    </>
  );
});

// ── Fundalul viu legat de conținut (spec §1.0.2): o lumină moale trece o dată peste program, din prima zi în ultima ──
// Se vede doar prin pastilele stinse (clip pe același path): o bandă albă, moale și în mișcare, care nu se confundă cu
// pastilele tale (lime, fixe); ele și linia stau deasupra ei. Pornește după ultima pastilă și iese din program exact când
// începe cue-ul (ultimele 9 cadre rămân nemișcate). Se mută doar dreptunghiul (transform); sub reduced motion lipsește.
const SWEEP = { w: 480, peak: 0.16, after: 4 } as const;

/** Clip-ul (pastilele stinse) și profilul benzii: static, memoizat; se mută doar dreptunghiul. */
const SweepDefs = memo(function SweepDefs({ id, ink }: { id: string; ink: string }) {
  return (
    <defs>
      <clipPath id={`${id}p`}>
        <path d={DIM_D} />
      </clipPath>
      <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor={ink} stopOpacity={0} />
        <stop offset="0.28" stopColor={ink} stopOpacity={SWEEP.peak * 0.4} />
        <stop offset="0.5" stopColor={ink} stopOpacity={SWEEP.peak} />
        <stop offset="0.72" stopColor={ink} stopOpacity={SWEEP.peak * 0.4} />
        <stop offset="1" stopColor={ink} stopOpacity={0} />
      </linearGradient>
    </defs>
  );
});

// ── Timeline (cadre; spec §6.4 la 14 seturi) ─────────────────────────────────────────────────────────────────
const EYEBROW_AT = 0;
const PROGRAM_AT = 4; // f4–20: programul apare
const HERO_AT = 24; // eroul „1”, unitatea și prima pastilă
const LIGHT_END = 60; // ultima pastilă obișnuită pornește cel târziu aici
const MAX_STAGGER = 5; // puține seturi: ritm mai rar, dar tot în grila 2–5 f
const POP_GAP = 6; // bătaia de așteptare dinaintea ultimei pastile (f60 → f66)
const POP_FROM = 0.3; // ultima pastilă apare de la o treime și se așază pe arcul hero, odată cu „14”
const PATH_AFTER = 14; // f66 → f80
const PATH_DUR = 24; // f80–104, TIME
const KICKER_AFTER = PATH_AFTER + PATH_DUR + 2; // f106
/** Peste atâtea pastile aprinse, cele obișnuite se aprind pe zile (grup), nu una câte una (spec §4: „up to 30 lime divs”). */
const MAX_LIT_DIVS = 30;

/** Când pornește fiecare pastilă obișnuită (n − 1) și când sare ultima. 14 seturi: f24, 27 … 60, apoi f66. */
function scheduleOf(n: number): { starts: number[]; pop: number } {
  if (n <= 1) return { starts: [], pop: HERO_AT };
  const step = n > 2 ? Math.min(MAX_STAGGER, (LIGHT_END - HERO_AT) / (n - 2)) : 0;
  const starts = Array.from({ length: n - 1 }, (_, k) => HERO_AT + k * step);
  return { starts, pop: starts[n - 2] + POP_GAP };
}

/** x.mine: slotId-uri în ordinea primei poze (acceptă și forma { slotId } din spec §10), fără dubluri. */
function slotIdsOf(mine: unknown): string[] {
  if (!Array.isArray(mine)) return [];
  const out: string[] = [];
  for (const m of mine) {
    const id = typeof m === "string" ? m : m && typeof m === "object" && typeof (m as { slotId?: unknown }).slotId === "string" ? (m as { slotId: string }).slotId : "";
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

const NUMBER_WORDS: Record<number, string> = { 2: "două", 3: "trei", 4: "patru", 5: "cinci", 6: "șase", 7: "șapte", 8: "opt", 9: "nouă", 10: "zece" };

/**
 * Cifrele eroului în sloturi fixe, aliniate la dreapta pe șablonul final (1 → 14 fără să se miște unitatea).
 * Fără kern-ul −0.08em al kit-ului după „1”: „1”-ul Archivo are talpă lată și s-ar lipi de cifra următoare.
 */
function Digits({ text, template }: { text: string; template: string }) {
  const lead = Math.max(0, template.length - text.length);
  return (
    <span role="img" aria-label={template} style={{ whiteSpace: "nowrap" }}>
      {[...template].map((t, i) => (
        <span key={i} aria-hidden style={i < lead ? { opacity: 0 } : undefined}>
          {i < lead ? t : text[i - lead]}
        </span>
      ))}
    </span>
  );
}

const pillStyle = (p: Pill, origin: string): CSSProperties => ({
  position: "absolute",
  left: p.x,
  top: p.y,
  width: p.w,
  height: p.h,
  borderRadius: Math.min(p.w, p.h) / 2,
  background: B.lime,
  transformOrigin: origin,
});

export function SetsScene({ slide, c, x, duration }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const ink = c.ink;
  const sweepId = `sets-sweep-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;

  const ids = useMemo(() => slotIdsOf(x.mine), [x.mine]);
  const lit = useMemo(() => ids.map((id) => PILLS.get(id)).filter((p): p is Pill => !!p), [ids]);
  const n = ids.length || Number(/\d+/.exec(slide.big ?? "")?.[0] ?? 0);
  const plan = useMemo(() => scheduleOf(lit.length || n), [lit.length, n]);
  const grouped = lit.length > MAX_LIT_DIVS;

  // Linia: prin centrele pastilelor, în ordinea primei poze; lungimea pentru stroke-dashoffset (singurul de pe card).
  const route = useMemo(() => {
    if (lit.length < 2) return null;
    let d = "";
    let len = 0;
    lit.forEach((p, k) => {
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      d += `${k ? "L" : "M"}${r1(cx)} ${r1(cy)}`;
      if (k) {
        const q = lit[k - 1];
        len += Math.hypot(cx - q.x - q.w / 2, cy - q.y - q.h / 2);
      }
    });
    return { d, len: Math.ceil(len) };
  }, [lit]);

  // Peste 30: pastilele obișnuite, câte un path pe zi, apar pe zile (nivel de grup), sincron cu eroul.
  const groups = useMemo(() => {
    if (!grouped) return [];
    const by = new Map<number, { d: string; from: number; to: number }>();
    lit.slice(0, -1).forEach((p, k) => {
      const t = plan.starts[k] ?? HERO_AT;
      const g = by.get(p.day) ?? { d: "", from: t, to: t };
      g.d += capsule(p);
      g.from = Math.min(g.from, t);
      g.to = Math.max(g.to, t);
      by.set(p.day, g);
    });
    return [...by.values()];
  }, [grouped, lit, plan]);

  const final = fmtInt(n);
  const ticked = plan.starts.filter((t) => t <= frame).length + (frame >= plan.pop ? 1 : 0);
  const shown = reduced || frame >= plan.pop ? n : Math.min(n, Math.max(1, ticked));
  const unit = `din ${fmtInt(TOTAL)} ${unitRo(TOTAL, "set", "seturi")}\n${n === 1 ? "a fost al tău." : "au fost ale tale."}`;
  const ratio = n >= 2 && n / TOTAL <= 0.5 ? Math.round(TOTAL / n) : 0;
  const kicker = ratio >= 2 ? `Cam unul din ${NUMBER_WORDS[ratio] ?? fmtInt(ratio)}.` : null;

  const pathAt = plan.pop + PATH_AFTER;
  const kickerAt = plan.pop + KICKER_AFTER;
  const program = reduced ? fadeAt(frame, fps, PROGRAM_AT) : springAt(frame, fps, "smooth", PROGRAM_AT, true);
  const litFade = reduced ? fadeAt(frame, fps, HERO_AT) : 1;
  const draw = reduced ? 1 : interpolate(frame, [pathAt, pathAt + PATH_DUR], [0, 1], { ...clamp, easing: EASE.time });
  const routeOn = reduced ? fadeAt(frame, fps, pathAt) : draw > 0 ? 1 : 0;
  const last = lit[lit.length - 1];
  const pop = reduced ? 1 : springAt(frame, fps, "hero", plan.pop);
  // Lumina de peste program: liniar, din stânga programului până iese în dreapta, terminată când începe cue-ul.
  const sweepFrom = plan.pop + SWEEP.after;
  const sweepTo = Math.max(sweepFrom + 1, (duration || 165) - CUE_FRAMES);
  const sweepOn = !reduced && frame > sweepFrom && frame < sweepTo;
  const bandX = interpolate(frame, [sweepFrom, sweepTo], [-SWEEP.w, TT.w], clamp);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* Bloom-urile kit-ului rămân; fără luminile de scenă: ar trece peste programul stins și ar aprinde pastile false */}
      <Field css={c.css} motif="none" />

      <Eyebrow at={EYEBROW_AT} color={alpha(ink, 0.72)} dotColor={B.lime}>
        Din tot programul
      </Eyebrow>

      {/* Eroul (D-NUM 320, sloturi fixe) și unitatea pe două rânduri, aliniate pe linia de bază */}
      <div style={{ position: "absolute", left: PAD - Math.round((LSB_EM[final[0]] ?? 0.022) * HERO_SIZE), top: 330, display: "flex", alignItems: "flex-end", gap: 32 }}>
        <Hero text={fmtInt(shown)} template={final} size={HERO_SIZE} at={HERO_AT} spring="smooth" color={ink}>
          <Digits text={fmtInt(shown)} template={final} />
        </Hero>
        <div style={{ marginBottom: UNIT_LIFT, flexShrink: 0 }}>
          <Line at={HERO_AT} step={3} style={{ ...TYPE.body, color: alpha(ink, 0.8), whiteSpace: "nowrap" }}>
            {unit}
          </Line>
        </div>
      </div>

      {/* Programul stins (f4–20) */}
      <div style={{ position: "absolute", inset: 0, opacity: program, translate: reduced || program >= 1 ? undefined : `0 ${((1 - program) * 24).toFixed(2)}px` }}>
        <Program ink={ink} />
      </div>

      {/* Fundalul viu (§1.0.2): o lumină moale trece peste pastilele stinse, o singură dată, în hold */}
      {sweepOn && (
        <svg aria-hidden width={TT.w} height={TT.h} viewBox={VIEW} style={svgBox}>
          <SweepDefs id={sweepId} ink={ink} />
          <g clipPath={`url(#${sweepId}p)`}>
            <rect x={TT.x} y={TT.y} width={SWEEP.w} height={TT.h} fill={`url(#${sweepId}g)`} transform={`translate(${bandX.toFixed(1)} 0)`} />
          </g>
        </svg>
      )}

      {/* Linia constelației, sub pastilele aprinse */}
      {route && routeOn > 0 && (
        <svg aria-hidden width={TT.w} height={TT.h} viewBox={VIEW} style={{ ...svgBox, opacity: routeOn }}>
          <path
            d={route.d}
            fill="none"
            stroke={B.lime}
            strokeOpacity={0.55}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray={reduced ? undefined : `${route.len} ${route.len}`}
            strokeDashoffset={reduced ? undefined : (route.len * (1 - draw)).toFixed(2)}
          />
        </svg>
      )}

      {/* Pastilele tale: se umplu de sus (snappy, fără depășire), una câte una */}
      {!grouped &&
        lit.slice(0, -1).map((p, k) => {
          const v = reduced ? 1 : springAt(frame, fps, "snappy", plan.starts[k], true);
          if (v <= 0 || litFade <= 0) return null;
          return <div key={k} style={{ ...pillStyle(p, "50% 0"), scale: `1 ${v.toFixed(4)}`, opacity: litFade }} />;
        })}
      {groups.map((g, k) => {
        const o = reduced ? litFade : interpolate(frame, [g.from, g.to + 8], [0, 1], clamp);
        return o > 0 ? (
          <svg key={k} aria-hidden width={TT.w} height={TT.h} viewBox={VIEW} style={{ ...svgBox, opacity: o }}>
            <path d={g.d} fill={B.lime} />
          </svg>
        ) : null;
      })}
      {/* Ultima: sare pe arcul hero (singura depășire a cardului) */}
      {last && pop > 0 && litFade > 0 && (
        <div style={{ ...pillStyle(last, "50% 50%"), scale: (POP_FROM + (1 - POP_FROM) * pop).toFixed(4), opacity: reduced ? litFade : Math.min(1, pop * 4) }} />
      )}

      {kicker && (
        <div style={{ position: "absolute", left: PAD, top: KICKER_Y, width: CONTENT_W }}>
          <Line at={kickerAt} style={{ ...TYPE.lead, color: ink }}>
            {kicker}
          </Line>
        </div>
      )}
      {/* Seturile vin din ora pozelor (la multe ore cântau mai multe scene): nota de estimare, sub kicker */}
      <div style={{ position: "absolute", left: PAD, top: kicker ? KICKER_Y + 96 : KICKER_Y }}>
        <Beat at={kickerAt + 6} y={12}>
          <Tag kind="estimat" color={ink}>{estimateNote(x)}</Tag>
        </Beat>
      </div>
    </AbsoluteFill>
  );
}
