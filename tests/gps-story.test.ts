// B: povestea din intervalele de scenă (GPS importat / simulare GPS) și cardul „Scena ta” în bilet.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseAftrSession } from "@/lib/aftrSession";
import { buildIntervalStory, buildTicketIntervalStory, latestExitClock, MOSH_SESSION_TITLE } from "@/lib/gpsStory";
import { expandStory, cardAria } from "@/lib/quizFlow";
import { stageProfile, stageStoryLine } from "@/lib/stageStory";
import { stageTimeOfSession, stageTimeOfTicket, type StageTimeSummary } from "@/lib/stageTime";
import { stageCard, stageView } from "@/lib/stageView";
import { buildTicketStory } from "@/lib/ticketStory";
import type { SavedMoshPeak } from "@/lib/mosh/sessions";

const summaryOf = (name: string): StageTimeSummary => {
  const r = parseAftrSession(readFileSync(path.join(__dirname, "fixtures/aftr", name), "utf8"));
  if (!r.ok) throw new Error(r.error);
  const s = stageTimeOfSession(r.session);
  if (s.omit) throw new Error("omit");
  return s;
};
const story = (name: string, pick: Parameters<typeof buildIntervalStory>[1]["pick"] = { kind: null, peak: null }) => {
  const s = summaryOf(name);
  return { s, g: buildIntervalStory(s, { source: s.source as "gps" | "replay", pick }) };
};
const allText = (g: ReturnType<typeof story>["g"]) => JSON.stringify({ slides: g.slides, extras: g.extras });

describe("povestea GPS (exportul Swift)", () => {
  it("exportul real al aplicației iOS (Simulatorul iPhone, tab „Simulare GPS”) se importă la fel: 70 min, Main 50", () => {
    const s = summaryOf("ios-app-replay.json");
    expect(s.totalMinutes).toBe(70);
    expect(s.stages.find((x) => x.stageId === "main")?.minutes).toBe(50);
    expect(s.stages.find((x) => x.stageId === "essence")?.minutes).toBe(20);
    expect(s.setMinutes).toBe(50);
  });

  // Criteriul de acceptare din brief: a doua rulare, scrisă efectiv de aplicația iOS (Traseul B, 03:18), schimbă scena
  // dominantă și textul; sesiunea GPS reală din zona de test (poziții simulate în Simulator) rămâne un rezumat separat.
  it("al doilea export al aplicației iOS (majoritar Essence) schimbă scena dominantă și propoziția", () => {
    const a = story("ios-app-replay.json");
    const b = story("ios-app-essence.json");
    expect(b.s.stages.find((x) => x.stageId === "essence")?.minutes).toBe(50);
    expect(b.s.stages.find((x) => x.stageId === "main")?.minutes).toBe(20);
    expect(b.s.dominantStageId).toBe("essence");
    expect(b.g.extras.stage?.hero).toBe("Essence Stage");
    expect(b.g.extras.stage?.hero).not.toBe(a.g.extras.stage?.hero);
    expect(b.g.extras.stage?.line).not.toBe(a.g.extras.stage?.line);
  });

  it("exportul GPS din zona de test al aplicației iOS: sursă gps, doar „test”, fără seturi și fără coordonate", () => {
    const raw = readFileSync(path.join(__dirname, "fixtures/aftr/ios-app-gps-test-zone.json"), "utf8");
    expect(raw).not.toMatch(/"lat"|"lon"|latitude|longitude/);
    const s = summaryOf("ios-app-gps-test-zone.json");
    expect(s.source).toBe("gps");
    expect(s.festivalId).toBe("test");
    expect(s.stages.map((x) => x.stageId)).toEqual(["test"]);
    expect(s.setMinutes).toBe(0);
    expect(s.totalMs).toBeGreaterThan(0);
  });

  it("cardul „Scena ta” apare o dată, cu aceeași distribuție ca în previzualizare", () => {
    const { s, g } = story("swift-replay.json");
    const deck = expandStory(g.slides, g.extras);
    expect(deck.slides.filter((x) => x.key === "stage")).toHaveLength(1);
    expect(deck.slides.length).toBeLessThanOrEqual(14);
    expect(g.extras.stage?.hero).toBe("Main Stage");
    const v = stageView(s);
    expect(g.extras.stage?.rows.map((r) => [r.name, r.label])).toEqual(v.rows.filter((r) => r.share > 0 || v.rows.length <= 3).map((r) => [r.name, r.label]));
    expect(v.totalLabel).toMatch(/1h 10m|70 min/);
  });

  it("a doua distribuție (majoritar Essence) schimbă scena dominantă și propoziția", () => {
    const a = story("swift-replay.json");
    const b = story("swift-replay-swapped.json");
    expect(b.g.extras.stage?.hero).not.toBe(a.g.extras.stage?.hero);
    expect(b.g.extras.stage?.line).not.toBe(a.g.extras.stage?.line);
  });

  it("fără poze, quiz, ghicitoarea „ultima poză” sau texte AI; sursa e marcată", () => {
    const { g } = story("swift-replay.json");
    const t = allText(g);
    expect(t).not.toMatch(/orele pozelor|ultima poză|Ultima poză/i);
    expect(g.slides.some((x) => x.quiz)).toBe(false);
    expect(g.slides.some((x) => x.aiNote)).toBe(false);
    expect(g.extras.night?.guess).toBeUndefined();
    expect(g.extras.source).toBe("replay");
    expect(g.festivalLabel).toMatch(/Simulare GPS/);
    expect(g.extras.stage?.sourceLabel).toBe("Simulare GPS");
  });

  it("minutele la concerte vin din suprapunerea reală (50), nu din reducerea de demo", () => {
    const { g } = story("swift-replay.json");
    expect(g.stats.sets.reduce((a, x) => a + x.minutes, 0)).toBe(50);
  });

  it("scorul Mosh: cel ales (sesiunea), etichetat; fără scor nu inventăm", () => {
    const peak: SavedMoshPeak = { score: 73, peakG: 3.1, at: new Date("2026-12-13T02:40:00Z"), song: null, source: "live" };
    const withPeak = story("swift-replay.json", { kind: "session", peak }).g;
    expect(withPeak.stats.topMosh?.score).toBe(73);
    expect(withPeak.extras.mosh?.eyebrow).toMatch(/^Scorul sesiunii/);
    const none = story("swift-replay.json").g;
    expect(none.stats.topMosh).toBeNull();
    expect(none.extras.mosh?.variant ?? "empty").toBe("empty");
  });

  it("profilul vine din vizite, nu din scorul mare de Mosh", () => {
    const hi: SavedMoshPeak = { score: 99, peakG: 5, at: new Date("2026-12-13T02:40:00Z"), song: null, source: "live" };
    expect(story("swift-replay.json", { kind: "record", peak: hi }).g.persona).toBe(story("swift-replay.json").g.persona);
  });

  it("descrierea accesibilă a cardului „Scena ta” spune scena și sursa", () => {
    const { g } = story("swift-replay.json");
    const deck = expandStory(g.slides, g.extras);
    const i = deck.slides.findIndex((x) => x.key === "stage");
    const aria = cardAria(deck.slides[i], g.extras, i, deck.slides.length);
    expect(aria).toMatch(/Scena ta: Main Stage/);
    expect(aria).toMatch(/Simulare GPS/);
  });
});

describe("biletul în B: „Scena ta” din scanări, fără „ultima poză”", () => {
  it.each(["J1", "J2", "J3", "T2"])("%s: cardul apare, sursa e „Scanări simulate”, minutele pe seturi = nota de pe card", (code) => {
    const t = buildTicketStory(code, null)!;
    const st = stageTimeOfTicket(t.ticket);
    expect(st.omit).toBe(false);
    if (st.omit) return;
    const b = buildTicketIntervalStory(t.ticket, st, { kind: null, peak: null });
    const deck = expandStory(b.slides, b.extras);
    expect(deck.slides.filter((x) => x.key === "stage")).toHaveLength(1);
    expect(deck.slides.length).toBeLessThanOrEqual(14);
    expect(b.extras.stage?.sourceLabel).toBe("Scanări simulate");
    expect(b.extras.night?.guess).toBeUndefined();
    expect(JSON.stringify(b.slides)).not.toMatch(/Ultima poză/);
    // aceleași minute la concerte pe carduri și în nota „Scena ta” (fără reducerea de demo dwellMinutes)
    expect(b.extras.minutes?.total).toBe(st.setMinutes);
    const sum = b.slides.find((x) => x.summary)!.summary!;
    // ca pe cardul nopții: cea mai târzie ieșire din noapte (T2: 05:15, nu 01:25 din ultima seară)
    expect(sum.stats.find((x) => x.label === "Ai plecat la")?.value).toBe(latestExitClock(st));
    if (code === "T2") expect(latestExitClock(st)).toBe("05:15");
    const night = deck.slides.findIndex((x) => x.key === "night");
    if (night >= 0) expect(cardAria(deck.slides[night], b.extras, night, deck.slides.length)).not.toMatch(/poză/);
  });
});

describe("reparațiile din review (noaptea de 13 dec)", () => {
  it("o scenă fără timp: „0 min”, nu „0 s”; sub un minut real rămân secundele", () => {
    const s = summaryOf("swift-replay.json");
    expect(stageView(s).rows.find((r) => r.name === "Nibiru Arena")?.label).toBe("0 min");
    expect(stageCard(s)?.rows.find((r) => r.name === "Nibiru Arena")?.label).toBe("0 min");
  });

  it("aria nopții în fluxul GPS: „Ultima ieșire”, nu „Ultima poză”", () => {
    const { g } = story("swift-replay.json");
    const deck = expandStory(g.slides, g.extras);
    const i = deck.slides.findIndex((x) => x.key === "night");
    expect(i).toBeGreaterThanOrEqual(0);
    const aria = cardAria(deck.slides[i], g.extras, i, deck.slides.length);
    expect(aria).not.toMatch(/poză/);
    expect(aria).toMatch(/Ultima ieșire: 00:10/);
  });

  it("scorul sesiunii nu stă sub „Cel mai mare mosh al tău”; recordul da", () => {
    const peak: SavedMoshPeak = { score: 23, peakG: 1.1, at: new Date("2026-12-13T02:40:00Z"), song: null, source: "live" };
    const sess = story("swift-replay.json", { kind: "session", peak }).g;
    const m = sess.slides.find((x) => x.key === "mosh")!;
    expect(m.title).toBe(MOSH_SESSION_TITLE);
    const deck = expandStory(sess.slides, sess.extras);
    const i = deck.slides.findIndex((x) => x.key === "mosh");
    expect(cardAria(deck.slides[i], sess.extras, i, deck.slides.length)).not.toMatch(/Cel mai mare mosh/);
    const rec = story("swift-replay.json", { kind: "record", peak }).g;
    expect(rec.slides.find((x) => x.key === "mosh")!.title).toBe("Cel mai mare mosh al tău");
  });

  it("cardul persona poartă profilul pe scene (local, fără AI), nu repetă propoziția de pe „Scena ta”", () => {
    const { s, g } = story("swift-replay.json");
    const p = g.slides.find((x) => x.key === "persona")!;
    expect(p.sub).toContain(stageProfile(s).label);
    expect(p.sub).not.toBe(stageStoryLine(s));
    expect(p.badge).toBeUndefined();
  });

  it("rezumatul GPS: „Ultima ieșire” = ora ieșirii din stageTime", () => {
    const { g } = story("swift-replay.json");
    const sum = g.slides.find((x) => x.summary)!.summary!;
    expect(sum.stats.find((x) => x.label === "Ultima ieșire")?.value).toBe("00:10");
  });
});
