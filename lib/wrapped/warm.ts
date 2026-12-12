// Ce descarcă /wrapped în avans, și când (D7, CR3, fz1). Nimic de aici nu rulează în primul paint.

type Idle = {
  requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};
type Nav = { connection?: { saveData?: boolean } };

/** Fără requestIdleCallback (Safari iOS): după primul paint, cu o pauză scurtă. */
const FALLBACK_MS = 1200;
/** Cel mult atât așteptăm un „idle” care nu mai vine (pagină ocupată). */
const IDLE_TIMEOUT_MS = 4000;

/**
 * D7: rulează `fn` când browserul e liber (requestIdleCallback, altfel setTimeout). Întoarce cancel (pentru unmount).
 * Erorile din `fn` sunt înghițite: o preîncărcare ratată nu strică pagina.
 */
export function whenIdle(fn: () => void, w: Idle = typeof window === "undefined" ? {} : (window as Idle)): () => void {
  const run = () => {
    try {
      fn();
    } catch {}
  };
  if (w.requestIdleCallback) {
    const id = w.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
    return () => w.cancelIdleCallback?.(id);
  }
  const t = setTimeout(run, FALLBACK_MS);
  return () => clearTimeout(t);
}

/**
 * fz1: chunk-ul `qrcode` al PNG-urilor de share, cerut din idle (alături de story), ca la „Distribuie” să fie deja în
 * cache: pe Wi-Fi-ul blocat din sală, importul cerut abia atunci putea întârzia PNG-urile. Prin lib/share, ca desenul
 * să refolosească același import. Nu respinge niciodată.
 */
export const warmShare = (): Promise<void> =>
  import("@/lib/share").then(
    (s) => s.warmShareAssets(),
    () => undefined,
  );

/** Economizorul de date al telefonului (Chrome Android; Safari nu are `connection`). */
export function saveDataOn(nav: Nav | undefined): boolean {
  return nav?.connection?.saveData === true;
}

/**
 * CR3: detectorul de fețe (~3,9 MB wasm) pornește la intenție (apăsarea pe „Alege pozele”, sau pozele alese),
 * nu la deschiderea paginii: pe 4G-ul de festival nu mai stă în fața /api/analyze și a story-ului. O singură dată;
 * cu Economizor de date nu-l descărcăm în avans (se încarcă oricum, plafonat, abia când sunt poze de analizat).
 * Întoarce true dacă a pornit acum sau deja pornise.
 */
export function faceWarmer(load: () => void, nav: () => Nav | undefined = () => (typeof navigator === "undefined" ? undefined : (navigator as Nav))) {
  let started = false;
  return (): boolean => {
    if (started) return true;
    if (saveDataOn(nav())) return false;
    started = true;
    try {
      load();
    } catch {}
    return true;
  };
}
