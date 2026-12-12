"use client";

import type { ComponentType } from "react";
import { AbsoluteFill, Series } from "remotion";
import { framesOf, storyTimeline } from "@/lib/quizFlow";
import { slideTheme } from "@/lib/slideTheme";
import type { SlideData } from "@/lib/types";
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

/**
 * Scena fiecărui card (ordinea: ORDER din lib/quizFlow). Duratele stau în CARD_FRAMES (lib/quizFlow), același tabel
 * din care se face timeline-ul: intro 150, minutes 150, quiz 150, sets 165, top5 210, ontime 150, firstlast 135,
 * golden 135, night 180, clock 165, mosh 195, wristband 150, moments 165, persona 225, summary 180, outro 150.
 */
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
/** Cheile necunoscute: scena de rezervă (night), cu durata ei (framesOf face la fel). */
const sceneOf = (key: string) => (Object.prototype.hasOwnProperty.call(SCENES, key) ? SCENES[key] : NightScene);

/**
 * Începutul și durata fiecărui slide (în cadre), pentru barele de progres, tap și opriri.
 * design-v2: scenele nu se mai suprapun (Series, tăieturi), deci începutul = suma duratelor de dinainte.
 */
export function timeline(slides: SlideData[]) {
  return storyTimeline(slides);
}

export type WrappedProps = { slides: SlideData[]; extras: StoryExtras };

/** O singură scenă montată pe cadru: Series, tăieturi la tap și la auto-avans, fără tranziții care se suprapun. */
export function WrappedComposition({ slides, extras }: WrappedProps) {
  return (
    <AbsoluteFill style={{ background: "#001030" }}>
      <Series>
        {slides.map((s, k) => {
          const C = sceneOf(s.key);
          const frames = framesOf(s.key);
          return (
            <Series.Sequence key={`${s.key}-${k}`} name={s.key} durationInFrames={frames}>
              <C slide={s} c={slideTheme(s.key)} x={extras} duration={frames} />
            </Series.Sequence>
          );
        })}
      </Series>
    </AbsoluteFill>
  );
}
