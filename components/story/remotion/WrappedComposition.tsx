"use client";

import { linearTiming, springTiming, type TransitionPresentation, type TransitionTiming, TransitionSeries } from "@remotion/transitions";
import { clockWipe } from "@remotion/transitions/clock-wipe";
import { fade } from "@remotion/transitions/fade";
import { flip } from "@remotion/transitions/flip";
import { iris } from "@remotion/transitions/iris";
import { pushCut } from "@remotion/transitions/push-cut";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { Fragment, type ComponentType } from "react";
import { AbsoluteFill } from "remotion";
import { slideTheme } from "@/lib/slideTheme";
import { QUIZ_FRAMES } from "@/lib/quizFlow";
import type { SlideData } from "@/lib/types";
import {
  IntroScene,
  MomentsScene,
  MoshScene,
  NightScene,
  OutroScene,
  PersonaScene,
  QuizScene,
  SummaryScene,
  type SceneProps,
  SetsScene,
  type StoryExtras,
  WristbandScene,
} from "./scenes";
import { useReducedMotion } from "./primitives";

export const FPS = 30;
export const STORY_W = 1080;
export const STORY_H = 1920;

const SCENES: Record<string, { C: ComponentType<SceneProps>; frames: number }> = {
  intro: { C: IntroScene, frames: 165 },
  quiz: { C: QuizScene, frames: QUIZ_FRAMES },
  sets: { C: SetsScene, frames: 165 },
  night: { C: NightScene, frames: 165 },
  mosh: { C: MoshScene, frames: 180 },
  wristband: { C: WristbandScene, frames: 150 },
  moments: { C: MomentsScene, frames: 165 },
  persona: { C: PersonaScene, frames: 210 },
  summary: { C: SummaryScene, frames: 180 },
  outro: { C: OutroScene, frames: 180 },
};
const FALLBACK = SCENES.night;

// Tranziția cu care INTRĂ fiecare scenă (doar prezentări DOM, merg pe iOS Safari; fără shadere).
// Durate explicite, ca timeline() să știe exact cât se suprapun scenele.
const T = 16;
type Enter = { presentation: TransitionPresentation<Record<string, unknown>>; timing: TransitionTiming };
const soft = springTiming({ config: { damping: 200 }, durationInFrames: T });
const p = (x: unknown) => x as TransitionPresentation<Record<string, unknown>>;
const ENTER: Record<string, Enter> = {
  quiz: { presentation: p(slide({ direction: "from-bottom" })), timing: soft },
  sets: { presentation: p(slide({ direction: "from-right" })), timing: soft },
  night: { presentation: p(wipe({ direction: "from-top" })), timing: soft }, // se lasă noaptea
  mosh: { presentation: p(pushCut({ flashColor: "#FFFFFF" })), timing: linearTiming({ durationInFrames: 12 }) }, // impact
  wristband: { presentation: p(slide({ direction: "from-left" })), timing: soft },
  moments: { presentation: p(flip({ direction: "from-right" })), timing: linearTiming({ durationInFrames: 20 }) },
  persona: { presentation: p(iris({ width: STORY_W, height: STORY_H })), timing: linearTiming({ durationInFrames: 18 }) },
  summary: { presentation: p(slide({ direction: "from-bottom" })), timing: soft },
  outro: { presentation: p(clockWipe({ width: STORY_W, height: STORY_H })), timing: linearTiming({ durationInFrames: 20 }) }, // trece timpul → anul viitor
};
const FADE = p(fade());
const enterOf = (key: string, k: number) => (k === 0 ? null : (ENTER[key] ?? ENTER.sets));
const overlap = (e: Enter | null) => (e ? e.timing.getDurationInFrames({ fps: FPS }) : 0);

/**
 * Începutul și durata fiecărui slide (în cadre), pentru barele de progres și tap.
 * Cu tranziții, scena k începe când pornește tranziția spre ea (scenele se suprapun).
 */
export function timeline(slides: SlideData[]) {
  let at = 0;
  return slides.map((s, k) => {
    const frames = (SCENES[s.key] ?? FALLBACK).frames;
    const next = slides[k + 1];
    const out = next ? overlap(enterOf(next.key, k + 1)) : 0;
    const t = { key: s.key, start: at, frames: frames - out };
    at += frames - out;
    return t;
  });
}

export type WrappedProps = { slides: SlideData[]; extras: StoryExtras };

export function WrappedComposition({ slides, extras }: WrappedProps) {
  // reduce-motion: aceleași durate (timeline-ul nu se schimbă), dar fade în loc de wipe/flip/iris
  const still = useReducedMotion();
  return (
    <AbsoluteFill style={{ background: "#001030" }}>
      <TransitionSeries>
        {slides.map((s, k) => {
          const { C, frames } = SCENES[s.key] ?? FALLBACK;
          const enter = enterOf(s.key, k);
          return (
            <Fragment key={s.key + k}>
              {enter && <TransitionSeries.Transition presentation={still ? FADE : enter.presentation} timing={enter.timing} />}
              <TransitionSeries.Sequence name={s.key} durationInFrames={frames}>
                <C slide={s} c={slideTheme(s.key)} x={extras} duration={frames} />
              </TransitionSeries.Sequence>
            </Fragment>
          );
        })}
      </TransitionSeries>
    </AbsoluteFill>
  );
}
