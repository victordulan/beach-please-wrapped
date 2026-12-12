"use client";

// THE DROP (F1): stratul de drop peste orice ecran din /mosh (intro, pit, buzunar, final), montat din
// app/mosh/layout.tsx, deci pagina /mosh rămâne neatinsă. Fără drop nu desenează nimic.
// Interfața (DropOverlay) e un chunk separat: se încarcă în fundal la câteva secunde după deschiderea paginii.
// O eroare aici nu are voie să strice /mosh: granița proprie desenează null (app/mosh/error.tsx nu acoperă layout-ul).
import { Component, lazy, type ReactNode, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { browserDropDeps } from "@/components/drop/browserDeps";
import { createDropPhone, EMPTY_DROP_VIEW } from "@/lib/mosh/dropPhone";

const loadOverlay = () => import("@/components/drop/DropOverlay");
const DropOverlay = lazy(loadOverlay);
const PRELOAD_MS = 2500;
const serverView = () => EMPTY_DROP_VIEW;

class DropBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    /* drop-ul dispare, /mosh merge mai departe */
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Layer() {
  const [phone] = useState(() => createDropPhone(browserDropDeps()));
  const v = useSyncExternalStore(phone.subscribe, phone.getSnapshot, serverView);

  useEffect(() => phone.start(), [phone]);

  // chunk-ul interfeței, din timp: la un drop de 3 s nu avem când să-l mai cerem din rețea
  useEffect(() => {
    const t = window.setTimeout(() => void loadOverlay().catch(() => undefined), PRELOAD_MS);
    return () => window.clearTimeout(t);
  }, []);

  if (!v.visible) return null;
  return (
    <Suspense fallback={null}>
      <DropOverlay v={v} onJoin={phone.join} onClose={phone.close} />
    </Suspense>
  );
}

export default function DropLayer() {
  return (
    <DropBoundary>
      <Layer />
    </DropBoundary>
  );
}
