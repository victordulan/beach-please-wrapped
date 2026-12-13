import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Verificare 03:30 (D1): deschisă direct din URL (QR, reîncărcare, link salvat), fără un click pe pagină, povestea
// stătea pe cadrul 0: autoPlay-ul Remotion aștepta un AudioContext care fără gest rămâne suspendat. Povestea n-are
// <Audio>/<Video> Remotion (muzica e Web Audio, StoryMusic), deci playerul pornește mut și nu mai așteaptă audio.
describe("RemotionStory: pornește fără gest al utilizatorului", () => {
  const src = readFileSync("components/story/RemotionStory.tsx", "utf8");
  const player = src.slice(src.indexOf("<Player\n"), src.indexOf("/>", src.indexOf("<Player\n")));
  it("Player-ul e pornit mut (initiallyMuted), cu autoPlay", () => {
    expect(player).toMatch(/\bautoPlay\b/);
    expect(player).toMatch(/\binitiallyMuted\b/);
  });
  it("scenele n-au media Remotion care ar avea nevoie de sunetul playerului", () => {
    const dir = "components/story/remotion/scenes";
    for (const f of readdirSync(dir)) {
      const s = readFileSync(`${dir}/${f}`, "utf8");
      expect(s, f).not.toMatch(/<(Audio|Video|OffthreadVideo|Html5Audio|Html5Video)\b/);
    }
  });
});
