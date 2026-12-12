// Ecranul aprins cât procesăm pozele și scriem Wrapped-ul (W4): pe iPhone, auto-lock-ul (30 s în Low Power Mode)
// oprește JS-ul, iar iOS poate închide tab-ul. Fără suport sau cu eroare: mergem și fără, nu aruncă niciodată.

type Sentinel = { release: () => Promise<void> };
type WakeNav = { wakeLock?: { request: (type: "screen") => Promise<Sentinel> } };
type VisDoc = Pick<Document, "addEventListener" | "removeEventListener"> & { visibilityState: string };

/** Pornește wake lock-ul; îl cere din nou când pagina redevine vizibilă. Întoarce funcția de oprire. */
export function keepScreenOn(
  nav: WakeNav = typeof navigator === "undefined" ? {} : (navigator as unknown as WakeNav),
  doc: VisDoc | undefined = typeof document === "undefined" ? undefined : document,
): () => void {
  let active = true;
  let lock: Sentinel | null = null;
  const drop = (l: Sentinel | null) => {
    try {
      void l?.release().catch(() => undefined);
    } catch {}
  };
  const acquire = () => {
    if (!active || (doc && doc.visibilityState !== "visible")) return;
    try {
      const p = nav.wakeLock?.request("screen");
      void p?.then(
        (l) => {
          if (!active) return drop(l);
          drop(lock);
          lock = l;
        },
        () => undefined, // baterie slabă, mod economisire, pagină ascunsă
      );
    } catch {}
  };
  const onVis = () => acquire();
  try {
    doc?.addEventListener("visibilitychange", onVis);
  } catch {}
  acquire();
  return () => {
    if (!active) return;
    active = false;
    try {
      doc?.removeEventListener("visibilitychange", onVis);
    } catch {}
    drop(lock);
    lock = null;
  };
}
