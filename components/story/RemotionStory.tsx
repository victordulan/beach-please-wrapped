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
import type { SlideData } from "@/lib/types";
import type { StoryExtras } from "./remotion/scenes";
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
  const tl = useMemo(() => timeline(slides), [slides]);
  const total = tl.length
    ? tl[tl.length - 1].start + tl[tl.length - 1].frames
    : 1;
  const [frame, setFrame] = useState(0);
  const idx = Math.max(
    0,
    tl.findLastIndex((t) => frame >= t.start),
  );
  const inputProps = useMemo(() => ({ slides, extras }), [slides, extras]);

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

  const lastIdx = useRef(-1);
  useEffect(() => {
    if (idx !== lastIdx.current) {
      lastIdx.current = idx;
      onIndexChange?.(idx);
    }
  }, [idx, onIndexChange]);

  const go = useCallback(
    (n: number) => {
      const k = Math.max(0, Math.min(tl.length - 1, n));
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

  return (
    <div
      className="fixed inset-0 flex flex-col text-white"
      style={{ background: "#001030" }}
    >
      <div className="relative min-h-0 flex-1 select-none">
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
        {/* stratul de tap peste player */}
        <div
          className="absolute inset-0 z-10"
          onPointerDown={() => {
            downAt.current = performance.now();
            player.current?.pause();
          }}
          onPointerUp={(e) => {
            const held = performance.now() - downAt.current > 350;
            if (held) {
              player.current?.play();
              return;
            }
            const r = e.currentTarget.getBoundingClientRect();
            go((e.clientX - r.left) / r.width < 0.3 ? idx - 1 : idx + 1);
          }}
          onPointerLeave={() => player.current?.play()}
        />
        <div className="absolute inset-x-0 top-0 z-20 flex gap-1 p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          {tl.map((t) => (
            <div
              key={t.key}
              className="h-1 flex-1 overflow-hidden rounded bg-white/25"
            >
              <div
                className="h-full bg-white"
                style={{
                  width: `${Math.max(0, Math.min(1, (frame - t.start) / (t.frames - 1))) * 100}%`,
                }}
              />
            </div>
          ))}
        </div>
      </div>
      {footer && (
        <div className="z-20 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {footer(idx)}
        </div>
      )}
    </div>
  );
}
