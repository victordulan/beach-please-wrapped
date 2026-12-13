"use client";

import { type ComponentType, memo, useMemo } from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { alpha, FONT_TEXT } from "@/lib/brand";
import { EASE } from "@/lib/motion";
import { CUE_FRAMES, storyTimeline } from "@/lib/quizFlow";
import { type CardTheme, deckTheme, edgeAt, ink2On } from "@/lib/slideTheme";
import type { SlideData } from "@/lib/types";
import { clamp, PAD, useReducedMotion } from "./primitives";
import {
  AiMomentsScene,
  ClockScene,
  CrewTopScene,
  FirstLastScene,
  GoldenScene,
  IntroScene,
  MinutesScene,
  MomentsScene,
  MoshScene,
  MusicAgeScene,
  NightScene,
  OntimeScene,
  OutroScene,
  PersonaScene,
  QuizScene,
  type SceneProps,
  SetsScene,
  StageScene,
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
  musicage: MusicAgeScene, // 13 dec: vârsta muzicală
  ontime: OntimeScene,
  stage: StageScene,
  firstlast: FirstLastScene,
  golden: GoldenScene,
  night: NightScene,
  clock: ClockScene,
  mosh: MoshScene,
  wristband: WristbandScene,
  moments: MomentsScene,
  crewtop: CrewTopScene, // 13 dec: crew-ul, cu cine ai stat cel mai mult
  aimoments: AiMomentsScene, // juriu, 13 dec: „Festivalul tău, povestit de AI”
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

/**
 * Mosh → Wrapped (/wrapped?demo&from=mosh): story-ul e demo, dar cardul mosh are recordul REAL de pe telefon
 * (vârf live azi / altă zi / clip, deci nu „Simulat”). Pe cardul ăsta capsula și linia de brand nu spun „date fictive”.
 */
export function isRealMoshOnDemo(x: Pick<StoryExtras, "demo" | "mosh">): boolean {
  return !!x.demo && !!x.mosh && x.mosh.variant !== "empty" && x.mosh.simulated === false;
}

/** Nota de pe cardul mosh cu record real în demo (în locul lui „date simulate”). */
export const REAL_MOSH_NOTE = "record real";

/**
 * „Wrapped · {festival} {ediție}” (spec §2.3): linia de brand de pe fiecare card, pentru capturi curate.
 * `key` = cardul: pe „mosh” cu record real în demo, nota devine „record real” (nu „date simulate”).
 */
export function brandLineText(x: Pick<StoryExtras, "festival" | "edition"> & Partial<Pick<StoryExtras, "demo" | "mosh">>, key?: string): string {
  const name = (x.festival ?? "").trim();
  const edition = (x.edition ?? "").trim();
  if (!name) return "";
  // demo: „{festival} · exemplu · date simulate” → „{festival} {ediție} · date simulate”: ediția lângă nume, iar din
  // notă rămâne ultima parte (marcajul demo), ca linia (Inter 600 36 pe 936 px) să încapă fără „…”
  const cut = name.indexOf(" · ");
  const head = cut > 0 ? name.slice(0, cut) : name;
  const real = key === "mosh" && isRealMoshOnDemo(x);
  const note = cut > 0 ? (real ? REAL_MOSH_NOTE : name.slice(cut + 3).split(" · ").pop()) : real ? REAL_MOSH_NOTE : "";
  const withEd = `${head}${edition && !head.endsWith(edition) && !name.endsWith(edition) ? ` ${edition}` : ""}`;
  return `Wrapped · ${withEd}${note ? ` · ${note}` : ""}`;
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

type Card = { k: number; key: string; C: ComponentType<SceneProps>; slide: SlideData; start: number; frames: number; card: CardTheme };

/** Ultimul card care a început până la `frame` (căutare binară: startul e crescător). */
function activeAt(list: readonly Card[], frame: number): number {
  let lo = 0;
  let hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (list[mid].start <= frame) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Perf (telefon): Series montează câte un <Sequence> pentru FIECARE card (14), iar toate se re-randează la fiecare cadru,
 * deși doar unul are conținut. Aici montăm doar <Sequence>-ul cardului activ, cu același `from`/durată ca în Series
 * (aceeași scenă, același cadru local, același DOM): o singură secvență pe cadru în loc de 14. Cheia = cardul, deci la
 * tăietură scena se montează din nou, exact ca înainte.
 */
function ActiveCard({ list, extras, brand }: { list: readonly Card[]; extras: StoryExtras; brand: string }) {
  const frame = useCurrentFrame();
  const a = list[activeAt(list, frame)];
  if (!a) return null;
  const { C, card } = a;
  return (
    <Sequence key={`${a.key}-${a.k}`} name={a.key} from={a.start} durationInFrames={a.frames}>
      <C slide={a.slide} c={card.c} x={extras} duration={a.frames} />
      {brand && <BrandLine text={a.key === "mosh" ? brandLineText(extras, "mosh") : brand} card={card} />}
      {card.sunCue && <SunCue color={card.sunCue} frames={a.frames} />}
    </Sequence>
  );
}

/**
 * O singură scenă montată pe cadru: tăieturi la tap, cue de soare la auto-avans, fără tranziții care se suprapun.
 * Peste fiecare scenă: linia de brand (y 1770) și, în ultimele 9 cadre, cue-ul (dacă are). Temele pe card vin din
 * deckTheme (persona.alt = plum după un card care se termină pe night; rezumatul pe aura reală).
 * memo: Player-ul re-randează compoziția la fiecare cadru cu aceleași props; așa se re-randează doar ce citește cadrul.
 */
export const WrappedComposition = memo(function WrappedComposition({ slides, extras, brand: showBrand = true }: WrappedProps) {
  const list = useMemo<Card[]>(() => {
    const cards = deckTheme(slides.map((s) => s.key), extras);
    const tl = storyTimeline(slides); // aceleași starturi ca Series (suma duratelor de dinainte)
    return slides.map((s, k) => ({ k, key: s.key, C: sceneOf(s.key), slide: s, start: tl[k].start, frames: tl[k].frames, card: cards[k] }));
  }, [slides, extras]);
  const brand = showBrand ? brandLineText(extras) : "";
  return (
    <AbsoluteFill style={{ background: "#001030" }}>
      <ActiveCard list={list} extras={extras} brand={brand} />
    </AbsoluteFill>
  );
});
