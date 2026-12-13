// Poarta clasamentului din pit (noaptea de 13 dec): un telefon apare pe /stage (mosh_join, scoruri, vârful de la
// ieșire) abia după primul eșantion de mișcare valid din sesiune. Un eșantion numeric cu mișcare zero e valid
// (telefon pe masă). Fără senzor, cu refuz sau cu date nule (Chrome pe desktop) nu intră nimeni: altfel /stage
// arăta un participant cu 0.
import { isRealMotion } from "@/lib/mosh/motion";

export type PitGate = { open: boolean; sampled: boolean };

/** În afara pit-ului: nimic nu intră, nimic nu pleacă. */
export const PIT_CLOSED: PitGate = Object.freeze({ open: false, sampled: false });

/** O sesiune nouă în pit: deschisă, dar fără eșantion încă. */
export const pitGate = (): PitGate => ({ open: true, sampled: false });

/** Un eveniment `devicemotion`. `join` = true o singură dată pe sesiune, la primul eșantion valid. */
export function motionSample(g: PitGate, e: Parameters<typeof isRealMotion>[0]): { gate: PitGate; join: boolean } {
  if (!g.open || g.sampled || !isRealMotion(e)) return { gate: g, join: false };
  return { gate: { open: true, sampled: true }, join: true };
}

/** Scoruri spre /stage (inclusiv vârful de la ieșire) doar după primul eșantion valid al sesiunii. */
export const mayBroadcast = (g: PitGate) => g.open && g.sampled;
