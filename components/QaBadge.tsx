"use client";

import { useEffect, useSyncExternalStore } from "react";
import { isQA, qaExitHref, readQA } from "@/lib/events";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function snapshot(): boolean {
  try {
    return readQA(location.search, localStorage.getItem("bpw.qa"));
  } catch {
    return false;
  }
}

/**
 * Pastila „Mod test”: pe un telefon deschis o dată cu ?qa nimic nu intră în cifrele de tracțiune (lib/events.ts).
 * O vezi ca să nu rămână telefonul de demo în modul ăsta. „Ieși” = aceeași pagină cu ?qa=0 (reîncărcare completă).
 * Doar pe ecranele de telefon (prin <Screen>), niciodată pe /stage sau /dashboard.
 */
export function QaBadge() {
  // ține minte ?qa / ?qa=0 din URL chiar dacă pagina asta nu trimite niciun eveniment (altfel /?qa → /mosh se număra)
  useEffect(() => {
    isQA();
  }, []);
  const on = useSyncExternalStore(subscribe, snapshot, () => false);
  if (!on) return null;
  return (
    <a
      href={qaExitHref(location.pathname, location.search)}
      className="fixed left-1/2 top-[max(6px,env(safe-area-inset-top))] z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#FD7FD2] px-3 py-1 text-[12px] font-semibold text-[#001030] shadow-[0_4px_16px_rgb(0_0_0/0.35)]"
    >
      Mod test: nu se numără. <span className="underline underline-offset-2">Ieși</span>
    </a>
  );
}
