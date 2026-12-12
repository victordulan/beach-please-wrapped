"use client";

// Piesele comune ale ecranelor Wrapped (L1): AFTR (lib/brand.ts) în tiparul beach-please.ro, cu disciplina
// apple-design (docs/design-direction.md). Un singur buton lime pe ecran, muchii de 1px în loc de bordere,
// etichete mici 800 cu tracking larg, un singur easing. Stilurile partajate stau în app/globals.css (blocul L1):
// .btn / .btn-primary / .btn-quiet, .label, .edge / .edge-2 / .depth, .field, .press, .material.
import { type ButtonHTMLAttributes, type ReactNode, useEffect } from "react";
import { BRAND } from "@/lib/brand";

/** Vibrație scurtă (Android; pe iPhone Safari nu există API, deci nu face nimic). */
export function haptic(kind: "tap" | "success" | "error" = "tap") {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  navigator.vibrate(kind === "tap" ? 8 : kind === "success" ? [12, 40, 18] : [30, 50, 30]);
}

/** Display Archivo 900 condensat (wdth 75 = titluri, 62 = cifre uriașe). */
export const displayFont = (w: 62 | 75 = 75) =>
  ({ fontFamily: "var(--font-display)", fontStretch: `${w}%`, fontVariationSettings: `"wdth" ${w}` }) as const;

/**
 * Fundalul de noapte: apusul static jos + UN halou lime foarte discret sus (ca pe site-ul festivalului).
 * Static: fără bucle lente, care obosesc ochiul.
 */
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
        background: [
          "radial-gradient(70% 320px at 50% -40px, rgb(115 249 76 / 0.10), transparent)",
          `radial-gradient(120% 50% at 50% 118%, ${BRAND.deep}4d 0%, ${BRAND.plum}59 45%, transparent 75%)`,
          BRAND.night,
        ].join(", "),
        fontFamily: "var(--font-text), system-ui, sans-serif",
      }}
    >
      {children}
    </main>
  );
}

/** Titlu de ecran: 44px, leading .9, tracking ușor negativ (textul mare se citește prea rar), rânduri echilibrate. */
export function Title({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h1 className={`text-[44px] leading-[0.9] font-black tracking-[-0.01em] text-balance uppercase ${className}`} style={displayFont()}>
      {children}
    </h1>
  );
}

/** Etichetă mică deasupra secțiunilor (11px / 800 / .1em). `accent` = lime, doar pe prima etichetă din ecran. */
export function Eyebrow({ children, accent = false, className = "" }: { children: ReactNode; accent?: boolean; className?: string }) {
  return <p className={`label ${accent ? "text-[#73F94C]" : ""} ${className}`}>{children}</p>;
}

/** Butonul principal: lime, 52px, uppercase. Unul singur pe ecran. */
export function PrimaryButton({ className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} className={`press btn btn-primary ${className}`} />;
}

/** Acțiune secundară („quiet”): aceeași formă, fără culoare de accent. */
export function SecondaryButton({ className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} className={`press btn btn-quiet ${className}`} />;
}

/** Bara de jos: material translucid, conținutul curge pe dedesubt; respectă zona home indicator. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="material fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.09] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}

/** Cerc de bifă: lime plin când e ales, inel când nu. */
export function Check({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`check flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black ${
        on ? "bg-[#73F94C] text-[#001030]" : "shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.3)]"
      }`}
      data-on={on}
    >
      {on ? "✓" : ""}
    </span>
  );
}

/** Punctul de eroare (8px), în fața etichetei. Singurul loc cu roșu. */
export function ErrorDot() {
  return <span aria-hidden className="mt-[0.45em] h-2 w-2 shrink-0 rounded-full bg-[#ff453a]" />;
}
