// Regresie (review-mosh M2): calea principală, cu `acceleration` prezent, trebuie să dea EXACT aceleași rezultate
// după ce facem calea de rezervă (doar gravitație) independentă de rata de eșantionare.
import { describe, expect, it } from "vitest";
import { linearMagnitude, windowScore } from "@/lib/mosh/score";

// semnal determinist: săritură de 2 Hz plus zgomot pe toate axele, 60 Hz, 3 s
function signal(n = 180, hz = 60) {
  return Array.from({ length: n }, (_, i) => {
    const t = i / hz;
    const b = 14 * Math.sin(2 * Math.PI * 2 * t);
    return {
      acceleration: { x: 1.3 * Math.cos(7 * t), y: b, z: 0.7 * Math.sin(11 * t) },
      accelerationIncludingGravity: { x: 1.3 * Math.cos(7 * t), y: b + 9.81, z: 0.7 * Math.sin(11 * t) },
    };
  });
}

function run(seed: { x: number; y: number; z: number }) {
  let g = seed;
  const mags: number[] = [];
  const gs: { x: number; y: number; z: number }[] = [];
  for (const e of signal()) {
    const r = linearMagnitude(e, g);
    g = r.gravityEstimate;
    mags.push(r.magnitude);
    gs.push(g);
  }
  return { mags, gs };
}

describe("linearMagnitude cu acceleration: rezultate blocate", () => {
  it("magnitudinile și scorul ferestrei nu se schimbă", () => {
    const { mags } = run({ x: 0, y: 0, z: 9.81 });
    const sum = mags.reduce((s, m) => s + m, 0);
    expect([mags[0], mags[17], mags[93], mags[179]].map((m) => m.toFixed(9))).toMatchInlineSnapshot(`
      [
        "1.300000000",
        "5.718143952",
        "8.259340080",
        "3.047229917",
      ]
    `);
    expect(sum.toFixed(9)).toMatchInlineSnapshot(`"1622.460333304"`);
    expect([windowScore(mags.slice(0, 60)), windowScore(mags.slice(60, 120)), windowScore(mags.slice(120))]).toMatchInlineSnapshot(`
      [
        44,
        44,
        44,
      ]
    `);
  });
  it("estimarea gravitației trece neatinsă (aceeași referință)", () => {
    const seed = { x: 1, y: 2, z: 3 };
    const { gs } = run(seed);
    expect(gs.every((g) => g === seed)).toBe(true);
  });
});
