// THE DROP (F1): legătura controlerului de pe telefon (lib/mosh/dropPhone.ts) cu browserul.
// Fără efecte la import (SSR): totul se întâmplă doar când controlerul cheamă funcțiile.
import { deviceId, isQA } from "@/lib/events";
import type { DropPhoneDeps } from "@/lib/mosh/dropPhone";
import { isRealMotion } from "@/lib/mosh/motion";
import { linearMagnitude } from "@/lib/mosh/score";
import { onDrop, onDropSummary, publishDropResult } from "@/lib/realtime";
import type { Vec3 } from "@/lib/types";

const toVec = (a: DeviceMotionEventAcceleration | null): Vec3 | null =>
  a && a.x !== null ? { x: a.x ?? 0, y: a.y ?? 0, z: a.z ?? 0 } : null;

/** Ascultătorul propriu de `devicemotion` (stă lângă cel din pit), cu aceeași magnitudine ca pit-ul. */
function listenMotion(cb: (t: number, m: number) => void): () => void {
  let gravity: Vec3 = { x: 0, y: 0, z: 9.81 };
  let prevT: number | null = null;
  const onMotion = (e: DeviceMotionEvent) => {
    if (!isRealMotion(e)) return; // Chrome pe laptop trimite valori null: nu e senzor
    const t = performance.now();
    const r = linearMagnitude(
      { acceleration: toVec(e.acceleration), accelerationIncludingGravity: toVec(e.accelerationIncludingGravity) },
      gravity,
      prevT === null ? undefined : (t - prevT) / 1000,
      prevT === null,
    );
    prevT = t;
    gravity = r.gravityEstimate;
    cb(t, r.magnitude);
  };
  window.addEventListener("devicemotion", onMotion);
  return () => window.removeEventListener("devicemotion", onMotion);
}

/** iOS: promisiunea permisiunii (chemată sincron din tap); restul browserelor nu cer nimic → null. */
function requestMotion(): Promise<boolean> | null {
  const DME = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  if (!DME || typeof DME.requestPermission !== "function") return null;
  return DME.requestPermission().then(
    (r) => r === "granted",
    () => false,
  );
}

function onHidden(cb: () => void): () => void {
  const onVis = () => {
    if (document.visibilityState === "hidden") cb();
  };
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("pagehide", cb);
  return () => {
    document.removeEventListener("visibilitychange", onVis);
    window.removeEventListener("pagehide", cb);
  };
}

/** Ca în app/mosh/page.tsx: porecla ținută minte la „Intru în pit”, cel mult 16 caractere. */
function nickname(): string {
  try {
    return (localStorage.getItem("bpw.nickname") ?? "").trim().slice(0, 16) || "Anonim";
  } catch {
    return "Anonim";
  }
}

let memoryId: string | null = null;
/** Același id ca scorurile din pit; cu stocarea blocată, un id doar pentru pagina asta. */
function safeDeviceId(): string {
  try {
    return deviceId();
  } catch {
    memoryId ??= Math.random().toString(36).slice(2, 10);
    return memoryId;
  }
}

/** Android: vibrație scurtă la 3, 2, 1 și lungă la GO. iPhone n-are API de vibrație: acolo rămâne flash-ul. */
function cue(kind: "tick" | "go") {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(kind === "go" ? 400 : 80);
  } catch {
    /* fără vibrație */
  }
}

export function browserDropDeps(): DropPhoneDeps {
  return {
    onCue: onDrop,
    onSummary: onDropSummary,
    onHidden,
    publishResult: publishDropResult,
    listenMotion,
    requestMotion,
    now: () => performance.now(),
    wallNow: () => Date.now(),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (t) => window.clearTimeout(t as number),
    random: Math.random,
    deviceId: safeDeviceId,
    nickname,
    isQA,
    cue,
  };
}
