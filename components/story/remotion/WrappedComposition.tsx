"use client";

import type { ComponentType } from "react";
import { AbsoluteFill, Series } from "remotion";
import { slideTheme } from "@/lib/slideTheme";
import type { SlideData } from "@/lib/types";
import { SceneExit } from "./primitives";
import {
  IntroScene,
  MomentsScene,
  MoshScene,
  NightScene,
  OutroScene,
  PersonaScene,
  type SceneProps,
  SetsScene,
  type StoryExtras,
  WristbandScene,
} from "./scenes";

export const FPS = 30;
export const STORY_W = 1080;
export const STORY_H = 1920;

const SCENES: Record<string, { C: ComponentType<SceneProps>; frames: number }> = {
  intro: { C: IntroScene, frames: 165 },
  sets: { C: SetsScene, frames: 165 },
  night: { C: NightScene, frames: 165 },
  mosh: { C: MoshScene, frames: 180 },
  wristband: { C: WristbandScene, frames: 150 },
  moments: { C: MomentsScene, frames: 165 },
  persona: { C: PersonaScene, frames: 210 },
  outro: { C: OutroScene, frames: 180 },
};
const FALLBACK = SCENES.night;

/** Începutul și durata fiecărui slide (în cadre), pentru barele de progres și tap. */
export function timeline(slides: SlideData[]) {
  let at = 0;
  return slides.map((s) => {
    const frames = (SCENES[s.key] ?? FALLBACK).frames;
    const t = { key: s.key, start: at, frames };
    at += frames;
    return t;
  });
}

export type WrappedProps = { slides: SlideData[]; extras: StoryExtras };

export function WrappedComposition({ slides, extras }: WrappedProps) {
  return (
    <AbsoluteFill style={{ background: "#001030" }}>
      <Series>
        {slides.map((s, k) => {
          const { C, frames } = SCENES[s.key] ?? FALLBACK;
          const last = k === slides.length - 1;
          const scene = <C slide={s} c={slideTheme(s.key)} x={extras} duration={frames} />;
          return (
            <Series.Sequence key={s.key + k} durationInFrames={frames}>
              {last ? scene : <SceneExit duration={frames}>{scene}</SceneExit>}
            </Series.Sequence>
          );
        })}
      </Series>
    </AbsoluteFill>
  );
}
