"use client";

import { Player, type PlayerRef } from "@remotion/player";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { expandWithQuiz, QUIZ_HOLD, shouldHoldQuiz } from "@/lib/quizFlow";
import type { SlideData } from "@/lib/types";
import { QUIZ_OPT, type StoryExtras } from "./remotion/scenes";
import {
  FPS,
  STORY_H,
  STORY_W,
  timeline,
  WrappedComposition,
} from "./remotion/WrappedComposition";

/**
 * Story-ul AFTR animat cu Remotion Player: tap dreapta = înainte, stânga = înapoi, ții apăsat = pauză.
 * Barele de progres urmăresc cadrul curent al player-ului.
 */
export default function RemotionStory({
  slides,
  extras,
  onIndexChange,
  footer,
}: {
  slides: SlideData[];
  extras: StoryExtras;
  onIndexChange?: (i: number) => void;
  footer?: (i: number) => ReactNode;
}) {
  const player = useRef<PlayerRef>(null);
  // #22: quiz-ul e un slide în plus înaintea seturilor; `orig` duce înapoi la slide-ul real (Salvează/Distribuie)
  const flow = useMemo(() => expandWithQuiz(slides), [slides]);
  const tl = useMemo(() => timeline(flow.slides), [flow]);
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null);
  const total = tl.length
    ? tl[tl.length - 1].start + tl[tl.length - 1].frames
    : 1;
  const [frame, setFrame] = useState(0);
  const idx = Math.max(
    0,
    tl.findLastIndex((t) => frame >= t.start),
  );
  const inputProps = useMemo(() => ({ slides: flow.slides, extras: { ...extras, quizAnswer } }), [flow, extras, quizAnswer]);

  // Cifrele uriașe sunt în Archivo: pornim abia când fonturile sunt încărcate, altfel primul cadru „sare".
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const done = () => alive && setFontsReady(true);
    const t = setTimeout(done, 2500); // plasă de siguranță pe rețea slabă
    document.fonts?.ready.then(done, done);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const onFrame = (e: { detail: { frame: number } }) =>
      setFrame(e.detail.frame);
    p.addEventListener("frameupdate", onFrame);
    return () => p.removeEventListener("frameupdate", onFrame);
  }, [fontsReady]);

  const origIdx = flow.orig[idx] ?? 0;
  const lastIdx = useRef(-1);
  useEffect(() => {
    if (origIdx !== lastIdx.current) {
      lastIdx.current = origIdx;
      onIndexChange?.(origIdx);
    }
  }, [origIdx, onIndexChange]);

  // Quiz: auto-avansul se oprește când au intrat variantele, până la tap.
  useEffect(() => {
    const t = tl[idx];
    if (t && shouldHoldQuiz(t, frame, quizAnswer)) {
      player.current?.pause();
      player.current?.seekTo(t.start + QUIZ_HOLD);
    }
  }, [frame, idx, tl, quizAnswer]);

  /** Quiz-ul așteaptă răspuns: variantele sunt butoane reale (tap, Tab + Enter), peste scenă. */
  const quizOpen = flow.slides[idx]?.key === "quiz" && quizAnswer === null ? (flow.slides[idx].quiz ?? null) : null;
  const answerQuiz = (k: number) => {
    setQuizAnswer(k);
    player.current?.pause();
    player.current?.seekTo(tl[idx].start + QUIZ_HOLD);
    player.current?.play();
  };

  const go = useCallback(
    (n: number) => {
      const k = Math.max(0, Math.min(tl.length - 1, n));
      // pauză întâi: seekTo() în timpul redării lasă în Player un „reia după seek” care, la finalul poveștii,
      // apela play() pe ultimul cadru și o lua de la capăt
      player.current?.pause();
      player.current?.seekTo(tl[k].start);
      setFrame(tl[k].start);
      player.current?.play();
    },
    [tl],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(idx + 1);
      if (e.key === "ArrowLeft") go(idx - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idx, go]);

  const downAt = useRef(0);
  const pressing = useRef(false);

  return (
    <div className="fixed inset-0 flex flex-col text-white" style={{ background: "#001030" }}>
      {/* barele de progres stau deasupra slide-ului, nu peste el (#26) */}
      <div className="mx-auto flex w-full max-w-[440px] gap-1 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        {tl.map((t) => (
          <div key={t.key} className="h-1 flex-1 overflow-hidden rounded bg-white/25">
            <div className="h-full bg-white" style={{ width: `${Math.max(0, Math.min(1, (frame - t.start) / (t.frames - 1))) * 100}%` }} />
          </div>
        ))}
      </div>
      {/* #26: slide-ul umple toată înălțimea dintre bare și butoane (9:16 după înălțime); pe telefon marginile
          laterale se taie cu câțiva pixeli, în zona de siguranță a compoziției; pe laptop rămâne o coloană centrată */}
      <div className="relative flex min-h-0 flex-1 select-none justify-center overflow-hidden">
        <div className="relative h-full shrink-0" style={{ aspectRatio: `${STORY_W} / ${STORY_H}` }}>
          {fontsReady && (
          <Player
            ref={player}
            component={WrappedComposition}
            inputProps={inputProps}
            durationInFrames={total}
            compositionWidth={STORY_W}
            compositionHeight={STORY_H}
            fps={FPS}
            autoPlay
            loop={false}
            moveToBeginningWhenEnded={false}
            clickToPlay={false}
            doubleClickToFullscreen={false}
            spaceKeyToPlayOrPause={false}
            acknowledgeRemotionLicense
            style={{ width: "100%", height: "100%" }}
          />
        )}
        </div>
        {/* Quiz: butoane reale peste variante (tastatură + cititor de ecran), doar cât se așteaptă răspunsul */}
        {quizOpen && (
          <div className="pointer-events-none absolute inset-0 z-20 flex justify-center">
            <div className="relative h-full shrink-0" style={{ aspectRatio: `${STORY_W} / ${STORY_H}` }}>
              {quizOpen.options.slice(0, 4).map((o, k) => (
                <button
                  key={o}
                  type="button"
                  autoFocus={k === 0}
                  aria-label={`Varianta ${k + 1}: ${o}`}
                  onClick={() => answerQuiz(k)}
                  className="pointer-events-auto absolute rounded-[3%] outline-none focus-visible:ring-4 focus-visible:ring-[#EE43DF]"
                  style={{
                    left: `${(QUIZ_OPT.x / STORY_W) * 100}%`,
                    width: `${(QUIZ_OPT.w / STORY_W) * 100}%`,
                    top: `${((QUIZ_OPT.y + k * (QUIZ_OPT.h + QUIZ_OPT.gap)) / STORY_H) * 100}%`,
                    height: `${(QUIZ_OPT.h / STORY_H) * 100}%`,
                  }}
                />
              ))}
            </div>
          </div>
        )}
        {/* stratul de tap peste player */}
        <div
          className="absolute inset-0 z-10"
          onPointerDown={() => {
            downAt.current = performance.now();
            pressing.current = true;
            player.current?.pause();
          }}
          onPointerUp={(e) => {
            pressing.current = false;
            const held = performance.now() - downAt.current > 350;
            if (held) {
              player.current?.play();
              return;
            }
            const r = e.currentTarget.getBoundingClientRect();
            go((e.clientX - r.left) / r.width < 0.3 ? idx - 1 : idx + 1);
          }}
          onPointerLeave={() => {
            // reluăm doar pauza pusă de apăsare; altfel, la finalul poveștii play() ar porni-o de la început
            if (!pressing.current) return;
            pressing.current = false;
            player.current?.play();
          }}
        />
      </div>
      {footer && (
        <div className="mx-auto w-full max-w-[440px] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer(origIdx)}</div>
      )}
    </div>
  );
}
