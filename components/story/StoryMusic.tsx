"use client";

// Muzica de fundal a poveștii (punctul 4). ORIGINALĂ și procedurală: oscilatoare + zgomot alb în Web Audio, fără
// sample-uri, fără fișiere și fără melodiile artiștilor (Art. 9.1). Ce se cântă și când: lib/storyAudio.ts.
//
// iOS: AudioContext-ul se creează / se reia doar într-un gest. Ascultătorul de gesturi se pune când se încarcă modulul
// (StoryScreen se preîncarcă pe /wrapped), deci prinde și tap-ul pe „Vezi un Wrapped demo” / „Gata”, nu doar tap-urile
// din poveste. Sesiunea audio e „ambient”: se amestecă cu alte aplicații și respectă butonul de silențios al iPhone-ului.
// Tace cât ții apăsat, cât e deschisă foaia de share, pe Space (pauză), cu tab-ul ascuns și când se închide povestea.
// Fără Web Audio (browser vechi, WebView ciudat): nu face nimic, nu aruncă.

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  FADE_MS,
  MASTER_GAIN,
  midiToHz,
  musicFor,
  type NoteEvent,
  PAUSE_FADE_MS,
  readMuted,
  shouldSound,
  type SoundState,
  STEP_SEC,
  stepEvents,
  transition,
  type VariationId,
  writeMuted,
} from "@/lib/storyAudio";

const LOOKAHEAD = 0.2; // s programate în avans
const TICK_MS = 50; // cât de des programăm (main thread: ~20 apeluri scurte pe secundă, doar cât se aude ceva)
const LONG_PRESS_MS = 200; // ca în RemotionStory: ținut apăsat = pauză
const SLOP = 12;

type Bus = { gain: GainNode; on: boolean; until: number };
type Flags = Omit<SoundState, "unlocked">;

function audioCtor(): (new () => AudioContext) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: new () => AudioContext; webkitAudioContext?: new () => AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

class MusicEngine {
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private fx: { send: GainNode } | null = null;
  private noise: AudioBuffer | null = null;
  private buses = new Map<VariationId, Bus>();
  private current: VariationId | null = null;
  private step = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private suspendTimer: ReturnType<typeof setTimeout> | undefined;
  private failed = false;
  /** povestea e deschisă (StoryMusic montat) */
  wanted = false;
  flags: Flags = { muted: false, hidden: false, held: false, busy: false, paused: false };

  /** Din gest: creează / reia contextul. Fără poveste deschisă îl suspendă la loc (deblocat pentru mai târziu). */
  unlock = () => {
    if (this.failed) return;
    try {
      if (!this.ctx) {
        const C = audioCtor();
        if (!C) {
          this.failed = true;
          return;
        }
        const nav = navigator as unknown as { audioSession?: { type?: string } };
        try {
          if (nav.audioSession) nav.audioSession.type = "ambient";
        } catch {}
        this.ctx = new C();
        this.build();
        // un eșantion tăcut, pornit în gest: așa se deblochează Safari-ul vechi
        const b = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = b;
        src.connect(this.ctx.destination);
        src.start(0);
      }
      const ctx = this.ctx;
      if (ctx.state !== "running") {
        // prima dată (deblocarea) sau când trebuie să se audă (iOS: „interrupted” după un apel, ecran stins…)
        if (!this.unlockedOnce || this.audible())
          void ctx.resume().then(() => (this.unlockedOnce ? this.apply() : this.first()), () => {});
      } else this.first();
    } catch {
      this.failed = true;
    }
  };
  private unlockedOnce = false;
  private first() {
    if (this.unlockedOnce) return;
    this.unlockedOnce = true;
    // cardul curent a venit înainte de deblocare: pornește-l acum
    const c = this.current;
    this.current = null;
    this.setVariation(c);
    this.apply();
  }

  private build() {
    const ctx = this.ctx!;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp);
    comp.connect(ctx.destination);
    // ecoul arpegiului (o optime cu punct), un singur nod pentru tot
    const send = ctx.createGain();
    send.gain.value = 0.28;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = STEP_SEC * 3;
    const fb = ctx.createGain();
    fb.gain.value = 0.3;
    const damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 2600;
    send.connect(delay);
    delay.connect(damp);
    damp.connect(fb);
    fb.connect(delay);
    damp.connect(this.master);
    this.fx = { send };
    // 1 s de zgomot alb (hi-hat, clap), generat o singură dată
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = n.getChannelData(0);
    let seed = 0x9e3779b9;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      d[i] = seed / 0x80000000 - 1;
    }
    this.noise = n;
  }

  private audible() {
    return shouldSound({ ...this.flags, unlocked: !!this.ctx && this.wanted });
  }

  /** Volumul general după stări: pornit = MASTER_GAIN, altfel 0 (rampă scurtă), apoi contextul se suspendă. */
  apply() {
    const ctx = this.ctx;
    const m = this.master;
    if (!ctx || !m) return;
    const on = this.audible();
    clearTimeout(this.suspendTimer);
    const now = ctx.currentTime;
    try {
      m.gain.cancelScheduledValues(now);
      m.gain.setValueAtTime(m.gain.value, now);
      m.gain.linearRampToValueAtTime(on ? MASTER_GAIN : 0, now + (on ? FADE_MS : PAUSE_FADE_MS) / 1000);
    } catch {}
    if (on) {
      if (ctx.state !== "running") void ctx.resume().then(() => this.ensureTimer(), () => {});
      else this.ensureTimer();
    } else {
      // după rampă: suspendat (ceasul stă, nimic nu mai consumă); reluarea continuă de unde a rămas
      this.suspendTimer = setTimeout(() => {
        if (this.audible() || !this.ctx) return;
        this.stopTimer();
        if (this.ctx.state === "running") void this.ctx.suspend().catch(() => {});
      }, PAUSE_FADE_MS + 60);
    }
  }

  setFlag(k: keyof Flags, v: boolean) {
    if (this.flags[k] === v) return;
    this.flags = { ...this.flags, [k]: v };
    this.apply();
  }

  /** Cardul nou: crossfade între variații (aceeași variație = merge mai departe). */
  setVariation(next: VariationId | null) {
    const { out, in: inn } = transition(this.current, next);
    this.current = next;
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const fade = FADE_MS / 1000;
    if (out) {
      const b = this.buses.get(out);
      if (b) {
        b.on = false;
        b.until = now + fade + 0.05;
        ramp(b.gain.gain, 0, now, fade);
      }
    }
    if (inn) {
      // din liniște totală: ceasul o ia de la începutul măsurii
      if (![...this.buses.values()].some((b) => b.on || b.until > now)) {
        this.step = 0;
        this.nextTime = now + 0.06;
      }
      let b = this.buses.get(inn);
      if (!b) {
        const g = ctx.createGain();
        g.gain.value = 0;
        g.connect(this.master);
        b = { gain: g, on: true, until: Infinity };
        this.buses.set(inn, b);
      }
      b.on = true;
      b.until = Infinity;
      ramp(b.gain.gain, 1, now, fade);
    }
    this.ensureTimer();
  }

  private ensureTimer() {
    if (this.timer !== undefined || !this.ctx || this.ctx.state !== "running") return;
    this.timer = setInterval(this.schedule, TICK_MS);
    this.schedule();
  }
  private stopTimer() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private schedule = () => {
    const ctx = this.ctx;
    if (!ctx) return this.stopTimer();
    const now = ctx.currentTime;
    const live = [...this.buses.entries()].filter(([, b]) => b.on || b.until > now);
    if (!live.length) return this.stopTimer();
    if (ctx.state !== "running") return this.stopTimer(); // suspendat: ceasul stă; apply() repornește după resume
    if (this.nextTime < now) this.nextTime = now + 0.02; // după o pauză lungă a firului principal: fără rafale
    try {
      while (this.nextTime < now + LOOKAHEAD) {
        for (const [id, b] of live) if (b.on || b.until > this.nextTime) this.play(stepEvents(id, this.step), this.nextTime, b.gain);
        this.step += 1;
        this.nextTime += STEP_SEC;
      }
    } catch {
      this.stopTimer();
    }
  };

  private play(evs: NoteEvent[], t: number, out: GainNode) {
    const pad = evs.filter((e) => e.kind === "pad");
    if (pad.length) this.pad(pad, t, out);
    for (const e of evs) {
      if (e.kind === "kick") this.kick(t, e.vel, out);
      else if (e.kind === "hat") this.hit(t, e.vel * 0.16, "highpass", 8000, 0.7, e.vel > 0.4 ? 0.06 : 0.03, out);
      else if (e.kind === "clap") this.hit(t, e.vel * 0.34, "bandpass", 1500, 0.9, 0.14, out);
      else if (e.kind === "bass") this.bass(e, t, out);
      else if (e.kind === "arp") this.arp(e, t, out);
    }
  }

  private env(t: number, peak: number, a: number, d: number, out: AudioNode) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(out);
    return g;
  }

  private kick(t: number, vel: number, out: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    const g = this.env(t, vel * 0.95, 0.004, 0.3, out);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.36);
    o.onended = () => g.disconnect();
  }

  private hit(t: number, peak: number, type: BiquadFilterType, freq: number, q: number, dur: number, out: AudioNode) {
    const ctx = this.ctx!;
    if (!this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.env(t, peak, 0.002, dur, out);
    src.connect(f);
    f.connect(g);
    // alt început din buffer la fiecare lovitură: nu sună identic, dar rămâne determinist
    src.start(t, (this.step * 0.137) % 0.8, dur + 0.05);
    src.onended = () => g.disconnect();
  }

  private bass(e: NoteEvent, t: number, out: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = midiToHz(e.midi!);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 420;
    f.Q.value = 1.5;
    const len = Math.max(0.08, e.steps * STEP_SEC * 0.9);
    const g = this.env(t, e.vel * 0.32, 0.006, len, out);
    o.connect(f);
    f.connect(g);
    o.start(t);
    o.stop(t + len + 0.05);
    o.onended = () => g.disconnect();
  }

  private arp(e: NoteEvent, t: number, out: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = midiToHz(e.midi!);
    const g = this.env(t, e.vel * 0.3, 0.003, 0.2, out);
    if (this.fx) g.connect(this.fx.send);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.25);
    o.onended = () => g.disconnect();
  }

  /** Pad-ul: două dinți de fierăstrău ușor dezacordați pe notă, un singur filtru și o singură anvelopă pe acord. */
  private pad(evs: NoteEvent[], t: number, out: AudioNode) {
    const ctx = this.ctx!;
    const len = evs[0].steps * STEP_SEC;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(700, t);
    f.frequency.linearRampToValueAtTime(1500, t + len * 0.6);
    f.Q.value = 0.6;
    const g = ctx.createGain();
    const peak = evs[0].vel * 0.11;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.3);
    g.gain.setValueAtTime(peak, t + len - 0.1);
    g.gain.linearRampToValueAtTime(0.0001, t + len + 0.35);
    f.connect(g);
    g.connect(out);
    let left = 0;
    for (const e of evs)
      for (const det of [-8, 8]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midiToHz(e.midi!);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + len + 0.4);
        left += 1;
        o.onended = () => {
          left -= 1;
          if (!left) g.disconnect();
        };
      }
  }

  /** Povestea s-a închis: fade out și suspendat (contextul rămâne deblocat pentru data viitoare). */
  release() {
    this.wanted = false;
    this.setVariation(null);
    this.flags = { ...this.flags, held: false, busy: false, paused: false };
    this.apply();
  }
}

function ramp(p: AudioParam, to: number, now: number, sec: number) {
  try {
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(to, now + sec);
  } catch {}
}

let engine: MusicEngine | null = null;
function getEngine(): MusicEngine {
  if (!engine) engine = new MusicEngine();
  return engine;
}

// gesturile: puse o dată, la încărcarea modulului (capturate, pasive, nu opresc nimic)
if (typeof document !== "undefined" && audioCtor()) {
  const on = () => getEngine().unlock();
  for (const t of ["pointerdown", "touchend", "click", "keydown"]) document.addEventListener(t, on, { capture: true, passive: true });
}

const storage = () => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

/** Ținta portal-ului: coloana de sus a chrome-ului (barele + rândul de 44 px), ca butonul să moștenească culorile. */
function topColumn(): HTMLElement | null {
  return (document.querySelector("[data-story-root] [data-story-bars]")?.parentElement as HTMLElement | null) ?? null;
}

/** Cardul curent (din onIndexChange): crossfade spre variația lui sau liniște. Imperativ: fără re-randări. */
export function musicCard(key: string) {
  if (!audioCtor()) return;
  const e = getEngine();
  e.setFlag("paused", false); // ca în RemotionStory: un card nou ridică pauza de la Space
  e.setVariation(musicFor(key));
}
/** Foaia de share / salvarea e deschisă (StoryControls.pause / resume). */
export function musicBusy(on: boolean) {
  if (audioCtor()) getEngine().setFlag("busy", on);
}

/**
 * Montat de StoryScreen cât e deschisă povestea Remotion (ciclul de viață + butonul de sunet din rândul de sus,
 * lângă „Închide”). Cardul vine prin musicCard(), foaia de share prin musicBusy().
 */
export default function StoryMusic() {
  const [muted, setMuted] = useState(() => readMuted(storage()));
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!audioCtor()) return;
    const e = getEngine();
    e.wanted = true;
    e.flags = { ...e.flags, hidden: document.hidden };
    e.unlock(); // creat de tap-ul de start: reia fără alt gest
    e.apply();
    return () => e.release();
  }, []);

  useEffect(() => {
    if (audioCtor()) getEngine().setFlag("muted", muted);
  }, [muted]);

  // tab ascuns, ținut apăsat (ca RemotionStory: 200 ms, fără mișcare > 12 px), Space
  useEffect(() => {
    if (!audioCtor()) return;
    const e = getEngine();
    const onVis = () => e.setFlag("hidden", document.hidden);
    let press: { id: number; x: number; y: number; t: ReturnType<typeof setTimeout> } | null = null;
    const end = () => {
      if (press) clearTimeout(press.t);
      press = null;
      e.setFlag("held", false);
    };
    const onDown = (ev: PointerEvent) => {
      const el = ev.target as HTMLElement | null;
      if (!el?.closest?.("[data-story-root]") || el.closest("button, a, input, textarea, select")) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      if (press) clearTimeout(press.t);
      const p = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: setTimeout(() => e.setFlag("held", true), LONG_PRESS_MS) };
      press = p;
    };
    const onMove = (ev: PointerEvent) => {
      if (!press || press.id !== ev.pointerId || e.flags.held) return;
      if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > SLOP) {
        clearTimeout(press.t);
        press = null;
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== " " || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if ((ev.target as HTMLElement | null)?.closest?.("button, a, input, textarea, select")) return;
      const root = document.querySelector<HTMLElement>("[data-story-root]");
      // pe o oprire (quiz, rezumat…) Space în poveste doar „reia” (nu e nimic de redat): muzica rămâne pornită
      e.setFlag("paused", root?.dataset.hold ? false : !e.flags.paused);
    };
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerup", end, true);
    document.addEventListener("pointercancel", end, true);
    window.addEventListener("keydown", onKey);
    return () => {
      if (press) clearTimeout(press.t);
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerup", end, true);
      document.removeEventListener("pointercancel", end, true);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // butonul intră în chrome-ul poveștii (care se desenează după fonturi; se poate și remonta): căutat până apare
  useEffect(() => {
    if (!audioCtor()) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const find = () => {
      const el = topColumn();
      setSlot((s) => (s === el ? s : el));
      t = setTimeout(find, el ? 1000 : 150);
    };
    find();
    return () => clearTimeout(t);
  }, []);

  // în gest: flag-ul se pune sincron (resume() din click, cum vrea iOS), apoi starea pentru iconiță
  const toggle = useCallback(() => {
    const next = !muted;
    writeMuted(storage(), next);
    const e = getEngine();
    e.unlock();
    e.setFlag("muted", next);
    setMuted(next);
  }, [muted]);

  if (!slot) return null;
  return createPortal(
    <button
      type="button"
      data-story-music
      aria-label={muted ? "Pornește muzica" : "Oprește muzica"}
      aria-pressed={!muted}
      onClick={toggle}
      className="sx-press sx-focus sx-ink pointer-events-auto absolute grid size-11 place-items-center rounded-full"
      style={{ top: "calc(env(safe-area-inset-top) + 16px)", right: 40, color: "var(--sx-ink)" }}
    >
      <svg aria-hidden viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
        {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M16 9a4.5 4.5 0 0 1 0 6M18.6 6.5a8 8 0 0 1 0 11" />}
      </svg>
    </button>,
    slot,
  );
}
