// „Aura" pe slide-ul cu tipul de festivalier (#22): un gradient generat determinist din persona + ora ultimei poze.
// Pur vizual, fără date noi. Doar culori deschise din AFTR, pentru că textul de pe slide e închis (noapte).
import { BRAND as B, MIX } from "@/lib/brand";

export const AURA_PALETTE = [B.magenta, B.pink, B.lime, B.mist, B.white] as const;

export type AuraBlob = { color: string; x: number; y: number; r: number };
export type Aura = { blobs: AuraBlob[]; angle: number };

/** FNV-1a pe 32 de biți: același text → același număr. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: șir pseudo-aleator din seed. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function aura(persona: string, lastShot?: string): Aura {
  const rand = rng(hash(`${persona}|${lastShot ?? ""}`));
  const hour = lastShot ? Number(lastShot.split(":")[0]) : NaN;
  const night = hour >= 0 && hour < 6;
  const pool: string[] = [...AURA_PALETTE];
  const pick = () => pool.splice(Math.floor(rand() * pool.length), 1)[0];
  // noaptea, prima pată e magenta (aura „rece” a celor care pleacă ultimii)
  const first = night ? pool.splice(pool.indexOf(B.magenta), 1)[0] : pick();
  const colors = [first, pick(), pick()];
  const blobs = colors.map((color, k) => ({
    color,
    x: Math.round(10 + rand() * 80),
    y: Math.round(8 + k * 30 + rand() * 20),
    r: Math.round(38 + rand() * 22),
  }));
  return { blobs, angle: Math.round(rand() * 360) };
}

/** CSS: pete radiale moi (fără filter: blur, ieftin pe iPhone) peste un fundal în unghiul aurei. */
export function auraCss(a: Aura, base: string = B.pink): string {
  const spots = a.blobs.map((b) => `radial-gradient(circle at ${b.x}% ${b.y}%, ${b.color} 0%, ${b.color}00 ${b.r}%)`);
  return [...spots, `linear-gradient(${a.angle}deg, ${base} 0%, ${a.blobs[a.blobs.length - 1].color} 100%)`].join(", ");
}

// ── design-v2 (spec §2.1 „Auras”): aure statice pe persona, culori pre-amestecate în OKLab, fără lime ──

/** Stop-urile aurei (sus → jos) pentru fiecare tip de festivalier. Agentul persona poate adăuga bloom-ul și cerneala. */
export const AURA_STOPS: Record<string, readonly string[]> = {
  mosh_pit_menace: [B.magenta, MIX.mp, B.pink],
  front_row_warrior: [B.magenta, B.pink, B.mist],
  squad_captain: [B.pink, MIX.mp, B.magenta],
  sunset_chaser: [B.pink, MIX.pm, B.mist],
  beach_bum: [B.mist, MIX.pm, B.pink],
  night_shift: [B.night, MIX.np, B.plum, MIX.pd],
  headliner_hunter: [B.deep, MIX.pd, B.plum],
  main_character: [B.magenta, B.deep, MIX.pd],
};

/** Culorile de sus și de jos ale aurei: chrome-ul (RemotionStory) vopsește marginile ecranului cu ele la dezvăluire. */
export function auraEdges(persona: string): { top: string; bottom: string } {
  const s = Object.prototype.hasOwnProperty.call(AURA_STOPS, persona) ? AURA_STOPS[persona] : AURA_STOPS.mosh_pit_menace;
  return { top: s[0], bottom: s[s.length - 1] };
}
