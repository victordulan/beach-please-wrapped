import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SIMULATED_REF, storyTrackRef } from "@/lib/simulated";

// Coordonator, 03:15 / 03:28 (#33): distribuirile și click-urile pe presale din Wrapped-ul demo și din biletele simulate
// intrau pe dashboard drept reale. Dashboard-ul scade doar ref-ul „demo” (n_demo, supabase/hardening.sql).
describe("storyTrackRef: datele simulate pleacă cu ref-ul pe care dashboard-ul îl scade", () => {
  it("e exact ref-ul numărat în n_demo de view", () => {
    const sql = readFileSync("supabase/hardening.sql", "utf8");
    expect(sql).toContain(`filter (where ref = '${SIMULATED_REF}')`);
  });
  it("biletul simulat și simularea GPS → „demo”", () => {
    expect(storyTrackRef({ source: "ticket" })).toBe("demo");
    expect(storyTrackRef({ source: "replay" })).toBe("demo");
  });
  it("Wrapped-ul demo → „demo”, oricare ar fi sursa", () => {
    expect(storyTrackRef({ demo: true })).toBe("demo");
    expect(storyTrackRef({ demo: true, source: "photos" })).toBe("demo");
  });
  it("pozele reale și GPS-ul real → id-ul dispozitivului (undefined)", () => {
    expect(storyTrackRef({ source: "photos" })).toBeUndefined();
    expect(storyTrackRef({ source: "gps" })).toBeUndefined();
    expect(storyTrackRef({})).toBeUndefined();
    expect(storyTrackRef(null)).toBeUndefined();
  });
});

describe("call site-uri", () => {
  const story = readFileSync("components/wrapped/StoryScreen.tsx", "utf8");
  const bilet = readFileSync("app/bilet/page.tsx", "utf8");
  it("StoryScreen: story_shared și ambele presale_click poartă ref-ul poveștii", () => {
    const calls = story.match(/track\("(story_shared|presale_click)"[^)]*\)/g) ?? [];
    expect(calls).toHaveLength(3);
    for (const c of calls) expect(c).toMatch(/track\("(story_shared|presale_click)", trackRef\)/);
    expect(story).toMatch(/const trackRef = [^;\n]*storyTrackRef\(ex\)/);
  });
  it("/bilet: wrapped_generated din biletele simulate pleacă cu SIMULATED_REF, nu „ticket”", () => {
    expect(bilet).not.toMatch(/track\("wrapped_generated", "ticket"\)/);
    expect(bilet).toMatch(/track\("wrapped_generated", SIMULATED_REF\)/);
  });
  // B: /bilet are trei surse; ref-ul vine din extras.source (StoryScreen → storyTrackRef), nu dintr-un prop fix:
  // biletul și simularea GPS → „demo”, GPS-ul real importat → dispozitivul.
  it("/bilet (B): sursele poveștilor din intervale dau ref-ul corect", async () => {
    const { readFileSync: rf } = await import("node:fs");
    const { parseAftrSession } = await import("@/lib/aftrSession");
    const { stageTimeOfSession, stageTimeOfTicket } = await import("@/lib/stageTime");
    const { buildIntervalStory, buildTicketIntervalStory } = await import("@/lib/gpsStory");
    const { buildTicketStory } = await import("@/lib/ticketStory");
    const sum = (name: string) => {
      const r = parseAftrSession(rf(`tests/fixtures/aftr/${name}`, "utf8"));
      if (!r.ok) throw new Error(r.error);
      const st = stageTimeOfSession(r.session);
      if (st.omit) throw new Error("omit");
      return st;
    };
    const pick = { kind: null, peak: null } as const;
    const replay = buildIntervalStory(sum("swift-replay.json"), { source: "replay", pick });
    expect(storyTrackRef(replay.extras)).toBe("demo");
    const gpsSession = { ...sum("swift-replay.json"), source: "gps" as const };
    const gps = buildIntervalStory(gpsSession, { source: "gps", pick });
    expect(storyTrackRef(gps.extras)).toBeUndefined();
    const ticket = buildTicketStory("J1", null)!.ticket;
    const st = stageTimeOfTicket(ticket);
    const t = buildTicketIntervalStory(ticket, st.omit ? null : st, pick);
    expect(storyTrackRef(t.extras)).toBe("demo");
    expect(bilet).not.toMatch(/trackRef=\{/); // fără prop fix: GPS-ul real nu trebuie marcat demo
  });
});

describe("AiMoments: nota de jos nu promite mai mult decât verifică validatorul (#33)", () => {
  it("fără „verificată”", () => {
    const src = readFileSync("components/story/remotion/scenes/AiMoments.tsx", "utf8");
    expect(src).not.toMatch(/cifră e verificată/);
    expect(src).toContain("Cifrele vin din datele tale.");
  });
});
