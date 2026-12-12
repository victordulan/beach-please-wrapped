"use client";

// design-v2 §6.9 „Ora de aur” (golden): cer roz (night ink, accent plum), cifra-erou = pozele dintre 20:00 și 21:15,
// tally de mini-sori plum, kicker, jumătatea de soare plum care apune în marea night. COLD open, fără overshoot în afara eroului.
// Fereastra vine din x.golden (from/to), niciodată „apus”. Toată mișcarea se termină până la ~f80; f80–135 stă pe loc.
import { memo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, MIX, TYPE } from "@/lib/brand";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import { unitRo } from "@/lib/ro";
import { Count, Eyebrow, Hero, heroNumSize, Line, Spot, Sun } from "../kit";
import { clamp, Footer, PAD, useReducedMotion } from "../primitives";
import type { SceneProps } from "./shared";

const W = 1080;
const H = 1920;
const HORIZON = 1600;
const INK = B.night;
const INK2 = alpha(B.night, 0.72);
const ACCENT = B.plum;

// Cerul: sus plum (chrome-ul alb și marginea ecranului rămân lizibile), roz din y ≈ 230 în jos, mai cald spre orizont.
const SKY = `linear-gradient(180deg, ${B.plum} 0%, ${B.deep} 6%, ${MIX.mp} 11%, ${B.pink} 16%, ${B.pink} 62%, ${MIX.pm} ${((HORIZON / H) * 100).toFixed(2)}%, ${B.night} ${((HORIZON / H) * 100).toFixed(2)}%, ${B.night} 100%)`;

const TALLY = 72;
const TALLY_GAP = 16;
const TALLY_MAX = 10;

// Jumătatea de soare: disc r 460 centrat la (540, 1750; spec 1700, coborât ca să lase aer sub kicker) în poza finală, tăiat la orizont; dungile cad în partea vizibilă.
const R = 460;
const SUN_CY = 1750;
const SUN_FROM = 1650; // pornește mai sus și apune 100 px (TIME, f0–80)

/** Discul plum cu trei dungi decupate în partea de deasupra orizontului (prin ele se vede cerul). */
const HalfSun = memo(function HalfSun() {
  const top = SUN_CY - R; // 1240
  const vis = HORIZON - top; // 360 vizibili în poza finală
  const D = 2 * R;
  // dungi la 52/68/84% din partea vizibilă, groase 14/20/26 px (proporțiile soarelui AFTR, mărite pentru jumătate)
  const stripes = [
    [0.4, 12],
    [0.6, 18],
    [0.8, 24],
  ].map(([f, t]) => [((f * vis) / D) * 100, ((f * vis + t) / D) * 100] as const);
  const stops = ["#000 0%"];
  for (const [a, b] of stripes) stops.push(`#000 ${a.toFixed(2)}%`, `transparent ${a.toFixed(2)}%`, `transparent ${b.toFixed(2)}%`, `#000 ${b.toFixed(2)}%`);
  stops.push("#000 100%");
  const mask = `linear-gradient(180deg, ${stops.join(", ")})`;
  return (
    <div
      aria-hidden
      style={{
        width: D,
        height: D,
        borderRadius: "50%",
        background: `linear-gradient(180deg, ${B.plum} 0%, ${MIX.np} 60%)`,
        WebkitMaskImage: mask,
        maskImage: mask,
      }}
    />
  );
});

/** Reflexiile soarelui pe mare: trei capsule plum→pink statice, centrate. */
const Glints = memo(function Glints() {
  return (
    <>
      {[
        [520, 0.42, 112],
        [340, 0.26, 142],
        [180, 0.14, 170],
      ].map(([w, o, dy]) => (
        <div key={w} aria-hidden style={{ position: "absolute", left: W / 2 - w / 2, top: HORIZON + dy, width: w, height: 12, borderRadius: 6, background: B.pink, opacity: o }} />
      ))}
    </>
  );
});

export function GoldenScene({ x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const g = x.golden;
  const count = g && Number.isFinite(g.count) ? Math.max(0, Math.round(g.count)) : null;
  const from = g?.from || "20:00";
  const to = g?.to || "21:15";
  const heroText = count !== null ? String(count) : "";
  const heroSize = count !== null ? heroNumSize(heroText) : 0;
  const heroBottom = 330 + heroSize * 0.8;
  const unitY = Math.max(960, Math.round(heroBottom + 24));
  const tallyY = unitY + 100;
  const kickerY = tallyY + TALLY + 28;
  const suns = count !== null ? Math.min(TALLY_MAX, count) : 0;

  const sunP = reduced ? 1 : interpolate(frame, [0, 80], [0, 1], { ...clamp, easing: EASE.time });
  const sunY = SUN_FROM + (SUN_CY - SUN_FROM) * sunP;

  return (
    <AbsoluteFill style={{ overflow: "hidden", background: B.night }}>
      <AbsoluteFill style={{ background: SKY }} />
      <Spot color={B.white} opacity={0.35} x={330} y={640} r={560} at={4} />

      {/* soarele care apune, tăiat la orizont, apoi marea */}
      <div style={{ position: "absolute", left: 0, top: 0, width: W, height: HORIZON, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: W / 2 - R, top: sunY - R, willChange: !reduced && frame < 80 ? "transform" : undefined }}>
          <HalfSun />
        </div>
      </div>
      <Glints />

      <Eyebrow at={0} color={INK2} dotColor={ACCENT}>{`Între ${from} și ${to}`}</Eyebrow>

      {count !== null ? (
        <>
          <div style={{ position: "absolute", left: 56, top: 330 }}>
            <Hero text={heroText} at={6} color={INK} size={heroSize}>
              <Count to={count} at={6} duration={24} />
            </Hero>
          </div>

          <div style={{ position: "absolute", left: PAD, top: unitY, width: W - 2 * PAD }}>
            <Line at={40} style={{ ...TYPE.lead, color: INK }}>{`${unitRo(count, "poză", "poze")} la ora de aur.`}</Line>
          </div>

          {suns > 0 && (
            <div aria-hidden style={{ position: "absolute", left: PAD, top: tallyY, display: "flex", gap: TALLY_GAP }}>
              {Array.from({ length: suns }, (_, i) => {
                const at = 20 + i * 3;
                const p = reduced ? 1 : springAt(frame, fps, "snappy", at, true);
                const o = reduced ? fadeAt(frame, fps, at) : 1;
                return (
                  <div key={i} style={{ scale: p.toFixed(4), opacity: o }}>
                    <Sun size={TALLY} stops={[B.plum, MIX.np]} />
                  </div>
                );
              })}
              {count > TALLY_MAX && (
                <div style={{ ...TYPE.meta, color: INK2, alignSelf: "center", marginLeft: 8, opacity: reduced ? fadeAt(frame, fps, 52) : springAt(frame, fps, "smooth", 52, true) }}>
                  {`+${count - TALLY_MAX}`}
                </div>
              )}
            </div>
          )}

          <div style={{ position: "absolute", left: PAD, top: kickerY, width: W - 2 * PAD }}>
            <Line at={56} style={{ fontFamily: TYPE.lead.fontFamily, fontSize: 56, fontWeight: 700, lineHeight: 1.18, letterSpacing: "-0.012em", color: INK }}>
              Ai prins ora de aur.
            </Line>
          </div>
        </>
      ) : (
        <div style={{ position: "absolute", left: PAD, top: 400, width: W - 2 * PAD }}>
          <Line at={6} style={{ ...TYPE.statement, color: INK }}>Ai prins ora de aur.</Line>
        </div>
      )}

      <Footer ink={B.white} mark={B.magenta} festival={x.festival} />
    </AbsoluteFill>
  );
}
