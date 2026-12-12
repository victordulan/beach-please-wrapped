"use client";

// W3 (#31 §4): în browserul din aplicație (Instagram, TikTok, Facebook…) foaia de share nu primește fișiere, deci
// cardul cu scorul nu se poate distribui la final. Card de informare (nu eroare) pe intro-ul din /mosh, în același
// stil ca bannerul de pe /wrapped. Pit-ul în sine merge mai departe: nu blocăm nimic.
import { useSyncExternalStore } from "react";
import { haptic, SecondaryButton } from "@/components/wrapped/ui";
import { inAppBlocksSharing } from "@/lib/inApp";

type Kind = "android" | "other" | null;
let cached: Kind | undefined; // userAgent-ul nu se schimbă: îl citim o singură dată
const readKind = (): Kind =>
  (cached ??= inAppBlocksSharing() ? (/Android/i.test(navigator.userAgent) ? "android" : "other") : null);
const subscribeNever = () => () => {};

/** Aceeași adresă, deschisă în Chrome (Android). */
const chromeIntent = () =>
  `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`;

/** Pe server și la hidratare e null (aceeași pagină ca în Safari); apare după hidratare, doar în aplicații. */
export function InAppNote() {
  const kind = useSyncExternalStore(subscribeNever, readKind, () => null);
  if (!kind) return null;
  return (
    <aside aria-label="Browserul din aplicație" className="edge space-y-3 rounded-[20px] bg-[#0B1B45] p-4">
      <div className="space-y-1">
        <p className="text-[17px] leading-snug font-semibold tracking-[-0.01em]">Ești în browserul din aplicație</p>
        <p className="text-[15px] leading-snug text-pretty text-white/65">Aici nu vei putea distribui scorul la final.</p>
      </div>
      {kind === "android" ? (
        <SecondaryButton
          type="button"
          className="h-11"
          onClick={() => {
            haptic();
            location.href = chromeIntent();
          }}
        >
          Deschide în browser
        </SecondaryButton>
      ) : (
        // iOS: nicio adresă nu scoate sigur pagina din aplicație, deci arătăm unde e meniul
        <p className="text-[15px] leading-snug text-pretty">
          Apasă{" "}
          <span className="inline-flex h-6 min-w-8 items-center justify-center rounded-md bg-white/[0.12] px-1.5 align-middle font-bold">
            ⋯
          </span>{" "}
          sus, apoi „Deschide în browser”.
        </p>
      )}
    </aside>
  );
}
