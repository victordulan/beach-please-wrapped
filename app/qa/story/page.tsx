"use client";

// QA pentru povestea Wrapped: randează orice scenă, la orice cadru, cu datele demo (capturi deterministe pentru review).
//   /qa/story?slide=mosh&frame=90            o scenă, pe tot ecranul (9:16)
//   /qa/story?slide=top5&frame=120           un card nou din design-v2 (apare doar cu datele lui în StoryExtras)
//   /qa/story?slide=quiz&frame=80&answer=2   quiz-ul după tap pe varianta 3
//   /qa/story?sheet&frames=12,45,140         toate cardurile, în ordinea din story (expandStory), la cadrele date
//   &persona=sunset_chaser                   alt tip de festivalier (aura, badge, texte)
//   &demo=0                                  fără marcajul „Demo · date fictive” (x.demo)
//   &night=1                                 ghicitoarea nopții după tap pe varianta 2 (x.nightAnswer; -1 = a trecut singur)
//   &nick=Vlad                               porecla (x.nickname)
//   &x={"mosh":{"variant":"empty",...}}      JSON (URL-encoded) peste StoryExtras, pentru cazuri-limită
import { Thumbnail } from "@remotion/player";
import { useEffect, useState } from "react";
import { FPS, STORY_H, STORY_W, timeline, WrappedComposition } from "@/components/story/remotion/WrappedComposition";
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { personaFromStats } from "@/lib/ai/personas";
import { DEMO, DEMO_FESTIVAL_LABEL } from "@/lib/demo";
import { expandStory } from "@/lib/quizFlow";
import { buildSlides } from "@/lib/slides";
import { buildStoryExtras } from "@/lib/storyExtras";
import type { PersonaId, SlideData } from "@/lib/types";
import { DEMO_WRISTBAND_CODE, lookupWristband } from "@/lib/wristband";

const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };

function useDemoStory(persona?: string | null, demo = true, over?: Partial<StoryExtras>) {
  const st = DEMO.stats;
  const p = (persona as PersonaId | null) ?? personaFromStats(st, NO_FACES);
  const slides = buildSlides(st, p, null, {
    festivalName: DEMO.festivalName,
    nextEdition: DEMO.nextEdition,
    badges: DEMO.badges,
    wristband: lookupWristband(DEMO_WRISTBAND_CODE),
  });
  // datele demo sunt fictive: x.demo aprinde „Demo · date fictive”, ca în story-ul demo din aplicație;
  // c1: pastila și footer-ul PNG-urilor poartă și ele „exemplu · date simulate”
  const extras: StoryExtras = { ...buildStoryExtras(st, p, DEMO_FESTIVAL_LABEL), demo, ...over };
  // aceeași ordine ca în story: quiz, rezumat și cardurile v2 care au date (orig = -1 pentru cele noi)
  return { slides: expandStory(slides, extras).slides, extras };
}

function Still({ slide, extras, frame, answer, night, width }: { slide: SlideData; extras: StoryExtras; frame: number; answer: number | null; night?: number | null; width: number }) {
  const frames = Math.max(frame + 1, timeline([slide])[0]?.frames ?? 1);
  return (
    <Thumbnail
      component={WrappedComposition}
      inputProps={{ slides: [slide], extras: { ...extras, quizAnswer: answer, nightAnswer: night ?? null } }}
      compositionWidth={STORY_W}
      compositionHeight={STORY_H}
      durationInFrames={frames}
      fps={FPS}
      frameToDisplay={Math.min(frame, frames - 1)}
      style={{ width, height: (width * STORY_H) / STORY_W, display: "block" }}
    />
  );
}

/** &nick= și &x={JSON} peste StoryExtras (cazuri-limită în QA). JSON stricat = ignorat. */
function parseOver(q: URLSearchParams | null): Partial<StoryExtras> | undefined {
  if (!q) return undefined;
  let over: Partial<StoryExtras> = {};
  const raw = q.get("x");
  if (raw) {
    try {
      over = JSON.parse(raw) as Partial<StoryExtras>;
    } catch {
      over = {};
    }
  }
  const nick = q.get("nick");
  return nick ? { ...over, nickname: nick } : over;
}

export default function QaStory() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  const [vw, setVw] = useState(390);
  useEffect(() => {
    setQ(new URLSearchParams(window.location.search)); // eslint-disable-line react-hooks/set-state-in-effect
    const onResize = () => setVw(window.innerWidth);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const over = parseOver(q);
  const story = useDemoStory(q?.get("persona"), q?.get("demo") !== "0", over);
  if (!q) return null;
  const answer = q.has("answer") ? Number(q.get("answer")) : null;
  const night = q.has("night") ? Number(q.get("night")) : null;

  if (q.has("sheet")) {
    const frames = (q.get("frames") ?? "15,60,150").split(",").map(Number).filter((n) => Number.isFinite(n));
    const cell = 180;
    return (
      <main className="min-h-dvh bg-[#111] p-4 text-white" style={{ fontFamily: "var(--font-text)" }}>
        {frames.map((f) => (
          <section key={f} className="mb-6">
            <p className="mb-2 text-sm text-white/60">cadrul {f}</p>
            <div className="flex flex-wrap gap-3">
              {story.slides.map((s, k) => (
                <figure key={`${s.key}-${k}`} className="m-0">
                  <Still slide={s} extras={story.extras} frame={f} answer={answer} night={night} width={cell} />
                  <figcaption className="mt-1 text-xs text-white/60">
                    {s.key} ({timeline([s])[0].frames} cadre)
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        ))}
      </main>
    );
  }

  const key = q.get("slide") ?? story.slides[0]?.key;
  const slide = story.slides.find((s) => s.key === key);
  if (!slide) return <p className="p-6 text-white">Nu există slide-ul „{key}”. Chei: {story.slides.map((s) => s.key).join(", ")}</p>;
  const frame = Number(q.get("frame") ?? 90);
  const width = Math.min(vw, (window.innerHeight * STORY_W) / STORY_H);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-black">
      <Still slide={slide} extras={story.extras} frame={frame} answer={answer} night={night} width={width} />
    </main>
  );
}
