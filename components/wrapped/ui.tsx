"use client";

// Piesele comune ale ecranelor Wrapped (L1), în sistemul AFTR (lib/brand.ts) și după principiile apple-design:
// feedback pe apăsare (nu la ridicarea degetului), material translucid pentru bara de jos, haptic doar la momente
// care contează, tipografie cu tracking pe mărime, variante pentru reduce-motion / reduce-transparency (globals.css).
import { type ButtonHTMLAttributes, type ReactNode, useEffect } from "react";
import { BRAND } from "@/lib/brand";

/** Vibrație scurtă (Android; pe iPhone Safari nu există API, deci nu face nimic). */
export function haptic(kind: "tap" | "success" | "error" = "tap") {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  navigator.vibrate(kind === "tap" ? 8 : kind === "success" ? [12, 40, 18] : [30, 50, 30]);
}

/** Fundalul de noapte cu apusul jos (static: fără bucle lente, care obosesc ochiul). */
export function Screen({ children, className = "" }: { children: ReactNode; className?: string }) {
  // iOS Safari activează :active pe atingere doar dacă documentul ascultă touchstart
  useEffect(() => {
    const noop = () => {};
    document.addEventListener("touchstart", noop, { passive: true });
    return () => document.removeEventListener("touchstart", noop);
  }, []);
  return (
    <main
      className={`relative min-h-dvh text-white ${className}`}
      style={{
        background: `radial-gradient(120% 60% at 50% 115%, ${BRAND.deep}55 0%, ${BRAND.plum}66 45%, transparent 75%), ${BRAND.night}`,
        fontFamily: "var(--font-text), system-ui, sans-serif",
      }}
    >
      {children}
    </main>
  );
}

/** Titlu mare: Archivo 900 condensat, leading strâns, tracking ușor negativ (textul mare se citește prea rar). */
export function Title({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h1
      className={`text-[2.75rem] leading-[0.92] font-black tracking-[-0.01em] uppercase ${className}`}
      style={{ fontFamily: "var(--font-display)", fontStretch: "75%", fontVariationSettings: '"wdth" 75' }}
    >
      {children}
    </h1>
  );
}

/** Etichetă mică deasupra secțiunilor: text mic → tracking pozitiv. */
export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-xs font-semibold tracking-[0.18em] text-[#A9A6C0] uppercase ${className}`}>{children}</p>;
}

/** Butonul principal (lime, ca pe landing). */
export function PrimaryButton({ className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...p}
      className={`press w-full rounded-full bg-[#73F94C] px-6 py-5 text-xl font-extrabold text-[#001030] disabled:bg-white/15 disabled:text-white/50 ${className}`}
    />
  );
}

/** Bara de jos: material translucid, conținutul curge pe dedesubt; respectă zona home indicator. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="material fixed inset-x-0 bottom-0 z-20 border-t border-white/10 px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}

/** Cerc de bifă: lime plin când e ales, inel când nu. */
export function Check({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`check flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base font-black ${
        on ? "bg-[#73F94C] text-[#001030]" : "ring-2 ring-white/25 ring-inset"
      }`}
      data-on={on}
    >
      {on ? "✓" : ""}
    </span>
  );
}
