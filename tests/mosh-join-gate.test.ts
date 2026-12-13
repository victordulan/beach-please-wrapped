// Noaptea de 13 dec: un telefon intră în clasamentul de pe /stage (mosh_join + scoruri, inclusiv cel de la ieșire)
// abia după primul eșantion de mișcare valid din sesiune. Fără senzor, refuz sau date nule: niciun 0 pe /stage.
import { describe, expect, it } from "vitest";
import { mayBroadcast, motionSample, PIT_CLOSED, pitGate } from "@/lib/mosh/joinGate";

const v = (x: number | null, y: number | null, z: number | null) => ({ x, y, z });
const zero = { acceleration: v(0, 0, 0), accelerationIncludingGravity: v(0, 0, 9.81) };
const nulls = { acceleration: v(null, null, null), accelerationIncludingGravity: v(null, null, null) };

describe("poarta clasamentului din pit", () => {
  it("o sesiune nouă nu transmite nimic până la primul eșantion", () => {
    expect(mayBroadcast(pitGate())).toBe(false);
    expect(mayBroadcast(PIT_CLOSED)).toBe(false);
  });

  it("date nule (Chrome desktop) sau lipsă → nu intră, nu transmite", () => {
    let g = pitGate();
    for (const e of [nulls, {}, { acceleration: null, accelerationIncludingGravity: null }]) {
      const r = motionSample(g, e);
      expect(r.join).toBe(false);
      g = r.gate;
    }
    expect(mayBroadcast(g)).toBe(false);
  });

  it("un eșantion numeric cu mișcare zero e valid: mosh_join o singură dată, apoi transmite", () => {
    const r1 = motionSample(pitGate(), zero);
    expect(r1.join).toBe(true);
    expect(mayBroadcast(r1.gate)).toBe(true);
    const r2 = motionSample(r1.gate, { acceleration: v(3, -2, 5) });
    expect(r2.join).toBe(false);
    expect(mayBroadcast(r2.gate)).toBe(true);
    const r3 = motionSample(r2.gate, nulls); // un eveniment stricat după aceea nu scoate omul din clasament
    expect(r3.join).toBe(false);
    expect(mayBroadcast(r3.gate)).toBe(true);
  });

  it("reintrarea în pit: sesiune nouă, din nou fără transmisii până la primul eșantion, un singur join", () => {
    const first = motionSample(pitGate(), zero).gate;
    expect(mayBroadcast(first)).toBe(true);
    const again = pitGate();
    expect(mayBroadcast(again)).toBe(false);
    const r = motionSample(again, zero);
    expect(r.join).toBe(true);
    expect(motionSample(r.gate, zero).join).toBe(false);
  });

  it("după ieșire (poarta închisă) eșantioanele întârziate nu mai fac join", () => {
    const r = motionSample(PIT_CLOSED, zero);
    expect(r.join).toBe(false);
    expect(mayBroadcast(r.gate)).toBe(false);
  });
});
