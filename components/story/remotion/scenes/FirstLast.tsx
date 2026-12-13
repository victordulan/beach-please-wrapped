"use client";

// design-v2 §6.8 „De la primul la ultimul set” (firstlast). COLD open; semnătura „Bookend draw”.
// Primul set sus (stânga), axa săptămânii la y 860, ultimul set jos (dreapta, pe x 1008). Linia pleacă din nodul
// primului set și traversează zilele cu easing TIME (e timp care trece): zilele și seturile dintre ele (x.mine) se
// aprind când trece, nodul final apare când ajunge, iar ultimul set urcă pe arcul hero (singura depășire a cardului).
// Kicker: „Între ele, încă N seturi.” Mișcarea se termină pe la f80; apoi stă pe loc până la cue (ultimele 9 cadre).
// Numele vin din x.firstLast și x.mine (data/), niciodată din componentă.
import { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, TYPE } from "@/lib/brand";
import { FESTIVAL, OFFSET_MS } from "@/lib/festival";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import { unitRo } from "@/lib/ro";
import { slotById } from "@/lib/timetable";
import { Beat, Eyebrow, Field, fitName, Hero, Line, Tag } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import { estimateNote, type SceneProps } from "./shared";

const W = 1080;
const AXIS_W = W - 2 * PAD; // 936
const AXIS_Y = 860;
const NODE = 28;
const LINE_H = 8;
const TICK_W = 4;
const TICK_H = 24;
const DAY_MS = 86_400_000;
const WEEKDAY = ["Dum", "Lun", "Mar", "Mie", "Joi", "Vin", "Sâm"];
const WIN_START = new Date(FESTIVAL.windowStart).getTime();
const WIN_SPAN = new Date(FESTIVAL.windowEnd).getTime() - WIN_START;

// ── Cadrele (30 fps; cardul are 135, cue-ul ocupă ultimele 9) ──
const AT = {
  eyebrow: 0,
  axis: 2,
  days: 4, // etichetele zilelor, la 2 cadre una de alta
  startLabel: 4,
  startName: 6,
  startNode: 10,
  startTime: 10,
  lineFrom: 18, // linia: TIME, f18 → f50
  lineTo: 50,
  endNode: 47,
  endLabel: 50,
  endName: 52, // arcul hero
  endTime: 56,
  kicker: 64,
} as const;
/**
 * Lumina de urmărire (fundal viu, spec §1.0; „o singură lumină”): un spot roz moale, în spatele axei, care pornește din
 * primul set, merge cu vârful liniei și, după sosire, plutește încet între cele două capete (12 s dus-întors, TIME).
 * Înlocuiește strălucirea care curgea peste linie (o „lucire” pe date: interzisă, §13). Doar translate și opacitate.
 */
const FOLLOW = { r: 640, a: 0.24, period: 360 } as const;
const FOLLOW_BG = `radial-gradient(closest-side, ${alpha(B.pink, FOLLOW.a)} 0%, ${alpha(B.pink, FOLLOW.a * 0.6)} 40%, ${alpha(B.pink, FOLLOW.a * 0.18)} 72%, ${alpha(B.pink, 0)} 100%)`;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const xAt = (p: number) => PAD + AXIS_W * clamp01(p);

/** Zilele ferestrei festivalului: segmente de 24 h de la windowStart; eticheta stă în mijlocul segmentului (miezul nopții). */
const DAYS: { label: string; from: number; to: number }[] = (() => {
  if (!(WIN_SPAN > 0)) return [];
  const out: { label: string; from: number; to: number }[] = [];
  for (let t = WIN_START; t < WIN_START + WIN_SPAN && out.length < 8; t += DAY_MS) {
    out.push({ label: WEEKDAY[new Date(t + OFFSET_MS).getUTCDay()], from: (t - WIN_START) / WIN_SPAN, to: Math.min(1, (t + DAY_MS - WIN_START) / WIN_SPAN) });
  }
  return out;
})();

/** Numele pe un rând cât mai mare (150 → 112); dacă nu încape, două rânduri de cel mult 112. */
function nameFit(t: string): { size: number; lines: 1 | 2 } {
  const one = fitName(t, { maxWidth: AXIS_W, size: 150, minSize: 112, lines: 1 });
  return one.fits ? { size: one.size, lines: 1 } : { size: fitName(t, { maxWidth: AXIS_W, size: 112, minSize: 80, lines: 2 }).size, lines: 2 };
}

/** Pozițiile (0..1) seturilor dintre primul și ultimul, din x.mine (slotId-uri în ordinea primei poze) și ora din program. */
function stationsOf(mine: unknown, lo: number, hi: number): number[] {
  if (!Array.isArray(mine) || mine.length < 3) return [];
  const out: number[] = [];
  for (const m of mine.slice(1, -1)) {
    const id = typeof m === "string" ? m : m && typeof m === "object" && "slotId" in m ? String((m as { slotId: unknown }).slotId) : "";
    const slot = id ? slotById(id) : undefined;
    const t = slot ? new Date(slot.start).getTime() : NaN;
    if (Number.isFinite(t)) out.push(Math.min(hi, Math.max(lo, (t - WIN_START) / WIN_SPAN)));
  }
  return out;
}

export function FirstLastScene({ c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const f = x.firstLast;
  const ink = c.ink;
  const ink2 = alpha(ink, 0.72);
  const startInk = B.pink;
  const endInk = c.accent; // magenta pe night (5,8)
  // Perf: tot ce nu depinde de cadru se calculează o dată pe card, nu la fiecare cadru (aceleași valori).
  const geo = useMemo(() => {
    if (!f) return null;
    const p0 = clamp01(f.first.x);
    const p1 = Math.max(p0, clamp01(f.last.x));
    const x0 = xAt(p0);
    const x1 = xAt(p1);
    const len = x1 - x0;
    // Linia: TIME (timp care trece), f18 → f50; vârful ei aprinde zilele și seturile pe care le traversează.
    const tipAt = (fr: number) => x0 + len * interpolate(fr, [AT.lineFrom, AT.lineTo], [0, 1], { ...clamp, easing: EASE.time });
    const passFrame = (px: number) => {
      for (let fr = AT.lineFrom; fr <= AT.lineTo; fr++) if (tipAt(fr) >= px - 0.5) return fr;
      return AT.lineTo;
    };
    // aceeași mărime pentru ambele nume (cotoarele unei cărți): cea mai mică dintre potriviri; rândurile rămân ale fiecăruia
    const fit0 = nameFit(f.first.artist);
    const fit1 = nameFit(f.last.artist);
    const nameSize = Math.min(fit0.size, fit1.size);
    return {
      x0,
      x1,
      len,
      tipAt,
      stations: stationsOf(x.mine, p0, p1).map(xAt).map((sx) => ({ sx, pass: passFrame(sx) })),
      days: DAYS.map((d) => ({ segFrom: xAt(d.from), segTo: xAt(d.to), pass: passFrame(xAt(d.from)) })),
      s0: { size: nameSize, lines: fit0.lines },
      s1: { size: nameSize, lines: fit1.lines },
    };
  }, [f, x.mine]);

  if (!f || !geo) {
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <Field css={c.css} />
        <Eyebrow at={AT.eyebrow} dotColor={endInk} color={ink2}>De la primul la ultimul set</Eyebrow>
      </AbsoluteFill>
    );
  }

  const { x0, x1, len, tipAt } = geo;
  const lp = reduced ? 1 : interpolate(frame, [AT.lineFrom, AT.lineTo], [0, 1], { ...clamp, easing: EASE.time });
  const lit = (at: number) => (reduced ? fadeAt(frame, fps, AT.lineFrom) : interpolate(frame, [at, at + 5], [0, 1], clamp));

  const axisP = reduced ? 1 : springAt(frame, fps, "smooth", AT.axis, true);
  const axisO = reduced ? fadeAt(frame, fps, AT.axis) : 1;
  const pop = (at: number) => (reduced ? 1 : springAt(frame, fps, "snappy", at, true));
  const popO = (at: number) => (reduced ? fadeAt(frame, fps, at) : 1);

  const { s0, s1 } = geo;
  const axisTip = PAD + AXIS_W * Math.min(1, axisP); // semnele seturilor apar când ajunge axa la ele
  const n = Math.max(0, Math.round(f.between));
  const hi = n === 1 ? "un set" : `${n} ${unitRo(n, "set", "seturi")}`;

  const node = (cx: number, color: string, at: number) => (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: cx - NODE / 2,
        top: AXIS_Y - NODE / 2,
        width: NODE,
        height: NODE,
        borderRadius: NODE / 2,
        background: color,
        scale: pop(at).toFixed(4),
        opacity: popO(at),
      }}
    />
  );

  // Lumina de urmărire: pe primul set până pornește linia, cu vârful liniei cât se desenează, apoi dus-întors între capete.
  // Reduced motion: statică, la mijlocul drumului.
  let spotX = (x0 + x1) / 2;
  if (!reduced) {
    if (frame <= AT.lineTo) spotX = tipAt(frame);
    else {
      const u = ((frame - AT.lineTo) % FOLLOW.period) / FOLLOW.period;
      spotX = x1 + (x0 - x1) * EASE.time(u < 0.5 ? 2 * u : 2 - 2 * u);
    }
  }
  const spotOn = reduced ? fadeAt(frame, fps, 0) : interpolate(frame, [0, 12], [0, 1], { ...clamp, easing: EASE.time });

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Field css={c.css} />
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: -FOLLOW.r,
          top: AXIS_Y - FOLLOW.r,
          width: 2 * FOLLOW.r,
          height: 2 * FOLLOW.r,
          background: FOLLOW_BG,
          translate: `${spotX.toFixed(1)}px 0`,
          opacity: spotOn,
        }}
      />
      <Eyebrow at={AT.eyebrow} dotColor={endInk} color={ink2}>De la primul la ultimul set</Eyebrow>

      {/* Primul set: eticheta, numele (D-NAME), ziua și ora */}
      <div style={{ position: "absolute", left: PAD, top: 420, width: AXIS_W }}>
        <Line at={AT.startLabel} style={{ ...TYPE.meta, color: alpha(ink, 0.75) }}>Primul set</Line>
        <div style={{ marginTop: 16 }}>
          <Hero text={f.first.artist} kind="name" size={s0.size} minSize={s0.size} lines={s0.lines} color={ink} at={AT.startName} spring="smooth" maxWidth={AXIS_W} />
        </div>
        <Beat at={AT.startTime} y={16} style={{ marginTop: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <p style={{ ...TYPE.meta, fontSize: 48, color: alpha(ink, 0.8), whiteSpace: "nowrap" }}>{f.first.when}</p>
            {f.first.lineup && <Tag kind="estimat" color={ink}>Ora din program</Tag>}
          </div>
        </Beat>
      </div>

      {/* Axa săptămânii: hairline, granițele zilelor, etichetele (se aprind când trece linia) */}
      <div
        aria-hidden
        style={{ position: "absolute", left: PAD, top: AXIS_Y - 1, width: AXIS_W, height: 2, borderRadius: 1, background: alpha(ink, 0.24), transformOrigin: "0 50%", scale: `${axisP.toFixed(4)} 1`, opacity: axisO }}
      />
      {DAYS.map((d, k) => {
        const { segFrom, segTo, pass } = geo.days[k];
        const inRange = segTo > x0 && segFrom <= x1;
        const on = !inRange ? 0 : segFrom <= x0 ? (reduced ? 1 : pop(AT.startNode)) : lit(pass);
        return (
          <div key={k}>
            {k > 0 && (
              <div aria-hidden style={{ position: "absolute", left: segFrom - 1, top: AXIS_Y + 14, width: 2, height: 14, borderRadius: 1, background: alpha(ink, 0.24), opacity: axisO * Math.min(1, axisP) }} />
            )}
            <Beat at={AT.days + k * 2} y={12} style={{ position: "absolute", left: (segFrom + segTo) / 2 - 70, top: AXIS_Y + 34, width: 140, textAlign: "center" }}>
              <p style={{ ...TYPE.floor, color: alpha(ink, 0.4 + 0.5 * on) }}>{d.label}</p>
            </Beat>
          </div>
        );
      })}

      {/* Bookend draw: o singură linie, dezvăluită de la nodul primului set (gradientul stă pe loc: roz → magenta) */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: x0,
          top: AXIS_Y - LINE_H / 2,
          width: len,
          height: LINE_H,
          overflow: "hidden",
          borderRadius: LINE_H / 2,
          translate: `${(-(1 - lp) * len).toFixed(2)}px 0`,
          opacity: reduced ? fadeAt(frame, fps, AT.lineFrom) : lp > 0 ? 1 : 0,
        }}
      >
        <div style={{ width: len, height: LINE_H, background: `linear-gradient(90deg, ${startInk}, ${endInk})`, translate: `${((1 - lp) * len).toFixed(2)}px 0` }} />
      </div>

      {/* Seturile dintre ele: semne fine pe axă, aprinse când trece linia */}
      {geo.stations.map(({ sx, pass }, k) => {
        const on = lit(pass);
        return (
          <div key={k} aria-hidden style={{ position: "absolute", left: sx - TICK_W / 2, top: AXIS_Y - TICK_H / 2, width: TICK_W, height: TICK_H, borderRadius: TICK_W / 2, opacity: axisO * clamp01((axisTip - sx) / 40) }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: TICK_W / 2, background: alpha(ink, 0.32), opacity: 1 - on }} />
            <div style={{ position: "absolute", inset: 0, borderRadius: TICK_W / 2, background: ink, opacity: on }} />
          </div>
        );
      })}

      {node(x0, startInk, AT.startNode)}
      {node(x1, endInk, AT.endNode)}

      {/* Ultimul set: aliniat la dreapta pe x 1008; numele e eroul cardului (arcul hero) */}
      <div style={{ position: "absolute", left: PAD, top: 1000, width: AXIS_W, textAlign: "right" }}>
        <Line at={AT.endLabel} style={{ ...TYPE.meta, color: alpha(ink, 0.75) }}>Ultimul set</Line>
        <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
          <Hero text={f.last.artist} kind="name" size={s1.size} minSize={s1.size} lines={s1.lines} color={ink} at={AT.endName} maxWidth={AXIS_W} />
        </div>
        <Beat at={AT.endTime} y={16} style={{ marginTop: 20 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 16 }}>
            {f.last.lineup && <Tag kind="estimat" color={ink}>Ora din program</Tag>}
            <p style={{ ...TYPE.meta, fontSize: 48, color: alpha(ink, 0.8), whiteSpace: "nowrap" }}>{f.last.when}</p>
          </div>
        </Beat>
      </div>

      {n > 0 && (
        <Beat at={AT.kicker} style={{ position: "absolute", left: PAD, top: 1420, width: AXIS_W }}>
          <p style={{ ...TYPE.body, color: ink }}>
            Între ele, încă <span style={{ color: startInk, fontWeight: 700 }}>{hi}</span>.
          </p>
        </Beat>
      )}
      {/* Seturile din poze sunt estimate după ora lor (cele din lineup au deja „Ora din program” lângă nume) */}
      {(x.atConcerts ?? 0) > 0 && (
        <Beat at={AT.kicker + 6} y={12} style={{ position: "absolute", left: PAD, top: n > 0 ? 1514 : 1420 }}>
          <Tag kind="estimat" color={ink}>{estimateNote(x)}</Tag>
        </Beat>
      )}
    </AbsoluteFill>
  );
}
