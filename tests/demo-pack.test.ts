import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import plan from "@/data/demo-pack-plan.json";
import { personaFromStats } from "@/lib/ai/personas";
import { buildSlides } from "@/lib/slides";
import { buildWrappedStats } from "@/lib/stats";
import { matchMedia, slotById } from "@/lib/timetable";
import type { CapturedMedia } from "@/lib/types";
import { planShots } from "../scripts/demo-pack-plan.mjs";

type Shot = { at: string; kind: "photo" | "video"; slot: string };
const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };

function statsOf(shots: Shot[]) {
  const media: CapturedMedia[] = shots.map((s, k) => ({
    id: `m${k}`,
    file: {} as File,
    kind: s.kind,
    capturedAt: new Date(s.at),
    timeSource: "exif",
  }));
  const matches = matchMedia(media.map((m) => ({ id: m.id, capturedAt: m.capturedAt })));
  return { stats: buildWrappedStats(media, matches, []), matches };
}

describe("#27 pachetul de poze demo (planul)", () => {
  const shots: Shot[] = planShots(plan, 40, 4);

  it("folosește doar sloturi reale din program", () => {
    for (const s of plan.sets) expect(slotById(s.slot), s.slot).toBeDefined();
  });
  it("40 de poze + 4 clipuri, toate cu oră +03:00", () => {
    expect(shots.filter((s) => s.kind === "photo")).toHaveLength(40);
    expect(shots.filter((s) => s.kind === "video")).toHaveLength(4);
    for (const s of shots) expect(s.at).toMatch(/^2026-07-\d\dT\d\d:\d\d:00\+03:00$/);
  });
  it("fiecare poză cade în setul planificat (nu în altul, de pe altă scenă)", () => {
    const { matches } = statsOf(shots);
    for (const m of matches) {
      const planned = new Set(shots.filter((_, k) => m.mediaIds.includes(`m${k}`)).map((s) => s.slot));
      expect([...planned], m.artist).toEqual([m.slotId]);
    }
  });
  it("rezultatul cunoscut dinainte: 14 seturi, ultima poză 04:12, 160 min la Main Stage, Night Shift", () => {
    const { stats } = statsOf(shots);
    expect(stats.sets).toHaveLength(14);
    expect(stats.latestShot?.label).toBe("04:12");
    expect(stats.mainStageMinutes).toBe(160);
    expect(stats.daysPresent).toEqual([2, 3, 4]);
    expect(personaFromStats(stats, NO_FACES)).toBe("night_shift");
  });
  it("quiz-ul apare (un singur set cel mai lung, fără egalitate) și răspunsul e top artistul", () => {
    const { stats } = statsOf(shots);
    const slides = buildSlides(stats, "night_shift", null, { festivalName: "Demo Fest", nextEdition: "2027", badges: [], wristband: null } as never);
    const q = slides.find((s) => s.quiz)?.quiz;
    expect(q).toBeDefined();
    expect(q!.options[q!.answer]).toBe(stats.topArtist);
  });
  it("cu mai puține poze (35) rămân aceleași cifre", () => {
    const { stats } = statsOf(planShots(plan, 35, 3));
    expect(stats.sets).toHaveLength(14);
    expect(stats.latestShot?.label).toBe("04:12");
    expect(stats.mainStageMinutes).toBe(160);
  });
});

// Integrare: citește JPEG-urile generate (dacă există) cu exifr, ca telefonul.
const OUT = process.env.DEMO_PACK_DIR ?? join(__dirname, "..", "demo-pack", "out");
describe.skipIf(!existsSync(OUT))("#27 pachetul generat (EXIF citit din fișiere)", () => {
  it("orele din EXIF dau aceleași cifre", async () => {
    const exifr = (await import("exifr")).default;
    const files = readdirSync(OUT).filter((f) => /\.jpe?g$/i.test(f));
    expect(files.length).toBeGreaterThanOrEqual(30);
    const shots: Shot[] = [];
    for (const f of files) {
      const t = await exifr.parse(readFileSync(join(OUT, f)), { pick: ["DateTimeOriginal", "OffsetTimeOriginal"], reviveValues: false });
      const [d, h] = String(t.DateTimeOriginal).split(" ");
      shots.push({ at: `${d.replace(/:/g, "-")}T${h}${t.OffsetTimeOriginal}`, kind: "photo", slot: "" });
    }
    const { stats } = statsOf(shots);
    expect(stats.sets).toHaveLength(14);
    expect(stats.latestShot?.label).toBe("04:12");
    expect(stats.mainStageMinutes).toBe(160);
  });
});
