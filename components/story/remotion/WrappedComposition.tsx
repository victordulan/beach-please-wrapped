"use client";

import { type ComponentType, memo, useMemo } from "react";
import { AbsoluteFill, interpolate, Series, useCurrentFrame } from "remotion";
import { alpha, FONT_TEXT } from "@/lib/brand";
import { EASE } from "@/lib/motion";
import { CUE_FRAMES, framesOf, storyTimeline } from "@/lib/quizFlow";
import { type CardTheme, deckTheme, edgeAt, ink2On } from "@/lib/slideTheme";
import type { SlideData } from "@/lib/types";
import { clamp, PAD, useReducedMotion } from "./primitives";
import {
  ClockScene,
  FirstLastScene,
  GoldenScene,
  IntroScene,
  MinutesScene,
  MomentsScene,
  MoshScene,
  NightScene,
  OntimeScene,
  OutroScene,
  PersonaScene,
  QuizScene,
  type SceneProps,
  SetsScene,
  type StoryExtras,
  SummaryScene,
  Top5Scene,
  WristbandScene,
} from "./scenes";

export const FPS = 30;
export const STORY_W = 1080;
export const STORY_H = 1920;

/** Scena fiecărui card (ordinea: ORDER din lib/quizFlow). Duratele stau în CARD_FRAMES (lib/quizFlow), același tabel din care se face timeline-ul. */
const SCENES: Record<string, ComponentType<SceneProps>> = {
  intro: IntroScene,
  minutes: MinutesScene,
  quiz: QuizScene,
  sets: SetsScene,
  top5: Top5Scene,
  ontime: OntimeScene,
  firstlast: FirstLastScene,
  golden: GoldenScene,
  night: NightScene,
  clock: ClockScene,
  mosh: MoshScene,
  wristband: WristbandScene,
  moments: MomentsScene,
  persona: PersonaScene,
  summary: SummaryScene,
  outro: OutroScene,
};
/** Cheile fără scenă: scena de rezervă (night). */
const sceneOf = (key: string) => (Object.prototype.hasOwnProperty.call(SCENES, key) ? SCENES[key] : NightScene);

/**
 * Începutul și durata fiecărui slide (în cadre), pentru barele de progres, tap și opriri.
 * design-v2: scenele nu se mai suprapun (Series, tăieturi), deci începutul = suma duratelor de dinainte.
 */
export function timeline(slides: SlideData[]) {
  return storyTimeline(slides);
}

/** `brand: false` = fără linia de brand (chrome-ul o ascunde unde ar ieși pe jumătate de sub rândul de butoane). */
export type WrappedProps = { slides: SlideData[]; extras: StoryExtras; brand?: boolean };

/** „Wrapped · {festival} {ediție}” (spec §2.3): linia de brand de pe fiecare card, pentru capturi curate. */
export function brandLineText(x: Pick<StoryExtras, "festival" | "edition">): string {
  const name = (x.festival ?? "").trim();
  const edition = (x.edition ?? "").trim();
  if (!name) return "";
  return `Wrapped · ${name}${edition && !name.endsWith(edition) ? ` ${edition}` : ""}`;
}

/**
 * Linia de brand, statică, la y 1770: Inter 600 36, cerneala secundară a fundalului de jos (pe mare, pe aură, pe zori).
 * Pe telefoanele înalte se vede sub chrome; pe cele scurte, doar când ții apăsat (chrome-ul dispare).
 */
function BrandLine({ text, card }: { text: string; card: CardTheme }) {
  const frame = useCurrentFrame();
  const { ink, alpha: a } = ink2On(edgeAt(card, frame).bottom);
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: PAD,
        right: PAD,
        top: 1770,
        fontFamily: FONT_TEXT,
        fontWeight: 600,
        fontSize: 36,
        lineHeight: 1.2,
        letterSpacing: "-0.005em",
        color: alpha(ink, a),
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {text}
    </div>
  );
}

const CUE_D = 480; // Ø480: discul de soare
/**
 * Cue-ul de soare (spec §3, §4): în ultimele 9 cadre ale cardului, un disc Ø480 în culoarea primului cadru al
 * cardului următor urcă din (540, 2160) în (540, 960) și crește .25 → 4.8 (r 1152 acoperă cadrul), cu TIME.
 * Doar la auto-avans: tap-ul sare direct la cadrul 0 al următorului, deci cue-ul nu se vede. Reduced motion: crossfade 6 f.
 */
const SunCue = memo(function SunCue({ color, frames }: { color: string; frames: number }) {
  const frame = useCurrentFrame();
  const reduced = useReducedMotion();
  const start = frames - CUE_FRAMES;
  if (frame < start) return null;
  if (reduced) {
    const o = interpolate(frame, [frames - 6, frames - 1], [0, 1], clamp);
    return o > 0 ? <AbsoluteFill aria-hidden style={{ background: color, opacity: o }} /> : null;
  }
  const t = interpolate(frame, [start, frames - 1], [0, 1], { ...clamp, easing: EASE.time });
  const cy = 2160 - 1200 * t; // centrul: 2160 → 960
  const s = 0.25 + 4.55 * t; // .25 → 4.8
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        left: STORY_W / 2 - CUE_D / 2,
        top: STORY_H / 2 - CUE_D / 2,
        width: CUE_D,
        height: CUE_D,
        borderRadius: "50%",
        background: color,
        translate: `0 ${(cy - STORY_H / 2).toFixed(2)}px`,
        scale: s.toFixed(4),
        willChange: t < 1 ? "transform" : undefined,
      }}
    />
  );
});

/**
 * O singură scenă montată pe cadru: Series, tăieturi la tap, cue de soare la auto-avans, fără tranziții care se suprapun.
 * Peste fiecare scenă: linia de brand (y 1770) și, în ultimele 9 cadre, cue-ul (dacă are). Temele pe card vin din
 * deckTheme (persona.alt = plum după un card care se termină pe night; rezumatul pe aura reală).
 */
export function WrappedComposition({ slides, extras, brand: showBrand = true }: WrappedProps) {
  const cards = useMemo(() => deckTheme(slides.map((s) => s.key), extras), [slides, extras]);
  const brand = showBrand ? brandLineText(extras) : "";
  return (
    <AbsoluteFill style={{ background: "#001030" }}>
      <Series>
        {slides.map((s, k) => {
          const C = sceneOf(s.key);
          const frames = framesOf(s.key);
          const card = cards[k];
          return (
            <Series.Sequence key={`${s.key}-${k}`} name={s.key} durationInFrames={frames}>
              <C slide={s} c={card.c} x={extras} duration={frames} />
              {brand && <BrandLine text={brand} card={card} />}
              {card.sunCue && <SunCue color={card.sunCue} frames={frames} />}
            </Series.Sequence>
          );
        })}
      </Series>
    </AbsoluteFill>
  );
}
