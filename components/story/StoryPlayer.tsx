"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

const SLIDE_MS = 6000;

// Story ca pe Instagram: tap dreapta = înainte, stânga = înapoi, ții apăsat = pauză.
export default function StoryPlayer({
  slides,
  onIndexChange,
  footer,
}: {
  slides: { key: string; node: ReactNode }[];
  onIndexChange?: (i: number) => void;
  footer?: (i: number) => ReactNode;
}) {
  const [i, setI] = useState(0);
  const [progress, setProgress] = useState(0);
  const paused = useRef(false);
  const last = slides.length - 1;

  const go = useCallback(
    (n: number) => {
      const next = Math.max(0, Math.min(last, n));
      setI(next);
      setProgress(0);
      onIndexChange?.(next);
    },
    [last, onIndexChange],
  );

  useEffect(() => {
    let prev = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = now - prev;
      prev = now;
      if (!paused.current) {
        setProgress((p) => {
          const np = p + dt / SLIDE_MS;
          return np >= 1 ? 1 : np;
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (progress >= 1 && i < last) go(i + 1); // eslint-disable-line react-hooks/set-state-in-effect
  }, [progress, i, last, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, go]);

  const downAt = useRef(0);

  return (
    <div className="fixed inset-0 flex flex-col bg-black text-white">
      <div className="absolute inset-x-0 top-0 z-20 flex gap-1 p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        {slides.map((s, k) => (
          <div key={s.key} className="h-1 flex-1 overflow-hidden rounded bg-white/25">
            <div
              className="h-full bg-white"
              style={{ width: `${k < i ? 100 : k === i ? progress * 100 : 0}%` }}
            />
          </div>
        ))}
      </div>

      <div
        className="relative flex-1 select-none"
        onPointerDown={() => {
          paused.current = true;
          downAt.current = performance.now();
        }}
        onPointerUp={(e) => {
          paused.current = false;
          if (performance.now() - downAt.current > 400) return; // a fost pauză, nu tap
          const x = e.clientX / window.innerWidth;
          go(x < 0.3 ? i - 1 : i + 1);
        }}
        onPointerLeave={() => (paused.current = false)}
      >
        {slides[i]?.node}
      </div>

      {footer && <div className="z-20 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer(i)}</div>}
    </div>
  );
}
