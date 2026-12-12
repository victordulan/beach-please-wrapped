import { describe, expect, it } from "vitest";
import tickets from "@/data/tickets-demo.json";
import badgesData from "@/data/badges.json";
import { PERSONAS, personaFromStats } from "@/lib/ai/personas";
import { WrappedAI } from "@/lib/ai/schema";
import { FESTIVAL_BRAND, festivalDay, inWindow, localHHMM, stageById } from "@/lib/festival";
import { buildSlides } from "@/lib/slides";
import { SLOTS } from "@/lib/timetable";
import {
  buildTicketWrapped,
  type GateScan,
  goldenDays,
  lookupTicket,
  scanRows,
  scansToMatches,
  SIMULATED_LABEL,
  TICKET_CODES,
  TICKET_LINK_EXP_SEC,
  ticketBadges,
  ticketErrorText,
  ticketNotice,
  type TicketProfile,
  ticketStats,
} from "@/lib/ticketWrapped";
import { buildTicketStory } from "@/lib/ticketStory";
import type { SetSlot } from "@/lib/types";

const slot = (id: string, start: string, end: string, stageId = "main", day: 1 | 2 | 3 | 4 | 5 = 2): SetSlot => ({
  id,
  artist: id,
  stageId,
  day,
  start,
  end,
  confidence: "high",
});
const scan = (inAt: string, out: string, stageId = "main"): GateScan => ({ stageId, in: inAt, out });
const T = (hm: string, d = "09") => `2026-07-${d}T${hm}:00+03:00`;
const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };
const PROFILES = tickets.profiles as TicketProfile[];
const profile = (id: string) => PROFILES.find((p) => p.id === id)!;
const CARTI = badgesData[0].title;

describe("scansToMatches", () => {
  it("o scanare care acoperă tot slotul: minutele slotului, capetele slotului", () => {
    const s = slot("a", T("20:00"), T("21:00"));
    const [m] = scansToMatches([scan(T("19:30"), T("21:30"))], [s]);
    expect(m.minutes).toBe(60);
    expect(m.firstAt.getTime()).toBe(Date.parse(s.start));
    expect(m.lastAt.getTime()).toBe(Date.parse(s.end));
    expect(m).toMatchObject({ slotId: "a", artist: "a", stageId: "main", day: 2, mediaIds: [] });
  });

  it("suprapunere parțială: 20 din 60 intră, 10 din 60 nu, 10 din 20 (jumătate) intră", () => {
    const long = slot("long", T("20:00"), T("21:00"));
    expect(scansToMatches([scan(T("20:40"), T("22:00"))], [long])[0]?.minutes).toBe(20);
    expect(scansToMatches([scan(T("20:50"), T("22:00"))], [long])).toEqual([]);
    const short = slot("short", T("20:00"), T("20:20"));
    expect(scansToMatches([scan(T("20:10"), T("22:00"))], [short])).toHaveLength(1);
  });

  it("doar scena scanată", () => {
    const other = slot("x", T("20:00"), T("21:00"), "essence");
    expect(scansToMatches([scan(T("19:00"), T("22:00"), "main")], [other])).toEqual([]);
  });

  it("scanare peste miezul nopții: sloturile de dinainte și de după 00:00, fiecare cu ziua lui", () => {
    const a = slot("a", T("23:30"), T("00:30", "10"), "main", 2);
    const b = slot("b", T("00:45", "10"), T("01:45", "10"), "main", 2);
    const ms = scansToMatches([scan(T("23:30"), T("02:10", "10"))], [a, b]);
    expect(ms.map((m) => m.slotId)).toEqual(["a", "b"]);
    expect(ms.every((m) => m.day === 2)).toBe(true);
  });

  it("același slot din două scanări: un singur set, minutele adunate și plafonate", () => {
    const s = slot("a", T("20:00"), T("21:00"));
    const [m, ...rest] = scansToMatches([scan(T("20:00"), T("20:30")), scan(T("20:40"), T("21:30"))], [s]);
    expect(rest).toEqual([]);
    expect(m.minutes).toBe(50);
    expect(localHHMM(m.firstAt)).toBe("20:00");
    expect(localHHMM(m.lastAt)).toBe("21:00");
    const [cap] = scansToMatches([scan(T("19:00"), T("21:00")), scan(T("19:30"), T("21:30"))], [s]);
    expect(cap.minutes).toBe(60);
  });

  it("scanări în ordine inversă → sortat după firstAt", () => {
    const a = slot("a", T("18:00"), T("19:00"));
    const b = slot("b", T("21:00"), T("22:00"));
    const ms = scansToMatches([scan(T("21:00"), T("22:00")), scan(T("18:00"), T("19:00"))], [b, a]);
    expect(ms.map((m) => m.slotId)).toEqual(["a", "b"]);
  });
});

describe("ticketStats / goldenDays / ticketBadges", () => {
  it("fără poze: zero la numărători, story-ul începe cu seturile", () => {
    const st = ticketStats(profile("noapte").scans);
    expect([st.photoCount, st.videoCount, st.inWindowCount, st.undatedCount]).toEqual([0, 0, 0, 0]);
    const slides = buildSlides(st, "night_shift", null, { festivalName: "X", nextEdition: "2027" });
    expect(slides[0].key).toBe("sets");
  });

  it("profilul „noapte”: zilele, ieșirea de la 05:35, cea mai lungă zi", () => {
    const st = ticketStats(profile("noapte").scans);
    expect(st.daysPresent).toEqual([2, 3]);
    expect(st.latestShot?.label).toBe("05:35");
    expect(st.longestDay?.day).toBe(3);
    expect(localHHMM(st.longestDay!.firstAt!)).toBe("22:45");
    expect(localHHMM(st.longestDay!.lastAt!)).toBe("05:35");
  });

  it("goldenDays: 20:00–21:15, o dată pe zi", () => {
    expect(goldenDays([scan(T("19:00"), T("20:05"))])).toBe(1);
    expect(goldenDays([scan(T("21:20"), T("23:00"))])).toBe(0);
    expect(goldenDays([scan(T("19:00"), T("20:10")), scan(T("20:30"), T("21:00"), "essence")])).toBe(1);
    expect(goldenDays(profile("apus").scans)).toBe(5);
  });

  it("ticketBadges: doar în ziua cerută", () => {
    expect(ticketBadges(profile("noapte").scans, 3)).toEqual([CARTI]);
    expect(ticketBadges(profile("noapte").scans, 2)).toEqual([]);
    expect(ticketBadges(profile("noapte").scans, null)).toEqual([]);
  });
});

describe("lookupTicket / buildTicketWrapped / helpere", () => {
  it("coduri întregi, scurte, cu spații sau litere mici", () => {
    for (const c of ["BP26-J1", "bp26-j1", " bp26 j1 ", "J1", "j1"]) expect(lookupTicket(c)?.code).toBe("BP26-J1");
    expect(lookupTicket("T10")?.code).toBe("BP26-T10");
    expect(lookupTicket("T1")?.code).toBe("BP26-T1");
    for (const c of ["BP26-DEMO", "", "ZZ", "J", "BP26-", "x".repeat(500)]) expect(lookupTicket(c)).toBeNull();
    expect(lookupTicket(null)).toBeNull();
    expect(buildTicketWrapped("nope")).toBeNull();
  });

  it("buildTicketWrapped(J1): brățara, simulat, scanări ordonate", () => {
    const t = buildTicketWrapped("j1")!;
    expect(t.code).toBe("BP26-J1");
    expect(t.shortCode).toBe("J1");
    expect(t.wristband).toEqual({ entries: 2, topUps: 3, topSpend: "băuturi răcoritoare" });
    expect(t.simulated).toBe(true);
    const ins = t.scans.map((s) => Date.parse(s.in));
    expect(ins).toEqual([...ins].sort((a, b) => a - b));
  });

  it("scanRows: ziua, scena din date, orele", () => {
    const rows = scanRows(profile("noapte").scans);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toEqual({ day: 2, stage: stageById("nibiru")!.name, from: "22:40", to: "01:20" });
  });

  it("ticketNotice și eticheta de date simulate", () => {
    expect(ticketNotice("BP26-J1")).toContain("date simulate");
    expect(SIMULATED_LABEL).toBe("exemplu · date simulate");
  });

  it("ticketErrorText", () => {
    const e = ["expired", "invalid", "unknown"].map((r) => ticketErrorText(r));
    expect(e.every((x) => typeof x === "string" && x.length > 0)).toBe(true);
    expect(new Set(e).size).toBe(3);
    expect(ticketErrorText("x")).toBe(ticketErrorText("invalid"));
    expect(ticketErrorText(null)).toBeNull();
    expect(ticketErrorText("")).toBeNull();
  });
});

describe("data/tickets-demo.json", () => {
  it("simulat, 13 coduri, fiecare cu profil", () => {
    expect(tickets.simulated).toBe(true);
    expect(TICKET_CODES).toEqual([
      ...["J1", "J2", "J3"].map((c) => `BP26-${c}`),
      ...Array.from({ length: 10 }, (_, k) => `BP26-T${k + 1}`),
    ]);
    for (const c of TICKET_CODES) expect(lookupTicket(c)).not.toBeNull();
  });

  it("fiecare scanare e în fereastră, într-o singură zi, pe o scenă reală", () => {
    for (const p of PROFILES)
      for (const s of p.scans) {
        expect(stageById(s.stageId), `${p.id} ${s.stageId}`).toBeTruthy();
        const a = new Date(s.in);
        const b = new Date(s.out);
        expect(a < b).toBe(true);
        expect(b.getTime() - a.getTime()).toBeLessThanOrEqual(12 * 3600_000);
        expect(inWindow(a) && inWindow(b)).toBe(true);
        expect(festivalDay(a)).not.toBeNull();
        expect(festivalDay(a)).toBe(festivalDay(b));
      }
  });

  it("scanările unui profil nu se suprapun; fiecare profil dă ≥ 3 seturi", () => {
    for (const p of PROFILES) {
      const s = [...p.scans].sort((a, b) => Date.parse(a.in) - Date.parse(b.in));
      for (let k = 1; k < s.length; k++) expect(Date.parse(s[k].in)).toBeGreaterThanOrEqual(Date.parse(s[k - 1].out));
      expect(ticketStats(p.scans).sets.length, p.id).toBeGreaterThanOrEqual(3);
    }
  });

  it("tipul de festivalier iese din date (aceeași regulă ca fluxul din poze)", () => {
    for (const p of PROFILES) expect(personaFromStats(ticketStats(p.scans), NO_FACES), p.id).toBe(p.persona);
  });

  it("textele AI: schema validă, fără numele festivalului sau artiști, fără ore pe slide-ul zilei", () => {
    const artists = [...new Set(SLOTS.map((s) => s.artist))].filter((a) => a.length >= 4).map((a) => a.toLowerCase());
    for (const p of PROFILES) {
      const ai = WrappedAI.parse(p.ai);
      expect(ai.persona).toBe(p.persona);
      const texts = [ai.personaLine, ...Object.values(ai.captions)].map((t) => t.toLowerCase());
      for (const t of texts) {
        expect(t).not.toContain(FESTIVAL_BRAND.name.toLowerCase());
        for (const a of artists) expect(t.includes(a), `${p.id}: „${a}” în „${t}”`).toBe(false);
      }
      expect(ai.captions.night).not.toMatch(/\d{1,2}[:.]\d{2}/);
    }
  });

  it("juriul primește trei tipuri diferite", () => {
    expect(["J1", "J2", "J3"].map((c) => buildTicketWrapped(c)!.persona)).toEqual(["night_shift", "headliner_hunter", "sunset_chaser"]);
  });

  it("cardurile diferă: cele 6 profiluri dau 6 combinații distincte de (tip, seturi, ultima ieșire)", () => {
    const keys = new Set(
      TICKET_CODES.map((c) => {
        const t = buildTicketWrapped(c)!;
        return `${t.persona}|${t.stats.sets.length}|${t.stats.latestShot?.label}`;
      }),
    );
    expect(keys.size).toBeGreaterThanOrEqual(6);
  });

  it("linkurile expiră după demo", () => {
    expect(TICKET_LINK_EXP_SEC * 1000).toBeGreaterThan(Date.parse("2026-12-13T12:00:00+02:00"));
  });
});

describe("buildTicketStory", () => {
  it("J1 fără vârf live: slide-urile, fără quiz, etichetele", () => {
    const t = buildTicketStory("BP26-J1", null)!;
    expect(t.slides.map((s) => s.key)).toEqual(["sets", "night", "mosh", "wristband", "persona", "outro"]);
    expect(t.slides.some((s) => s.quiz)).toBe(false);
    const by = (k: string) => t.slides.find((s) => s.key === k)!;
    expect(by("night").badge).toBe(CARTI);
    expect(by("night").sub).toBe(t.ticket.ai.captions.night);
    expect(by("mosh").big).toBe("Intră în Mosh Mode");
    expect(by("wristband").big).toBe("2 intrări");
    expect(by("wristband").badge).toBe(SIMULATED_LABEL);
    expect(by("persona").big).toContain(PERSONAS.night_shift.name);
    expect(by("persona").badge).toBe("text generat cu AI");
    const sum = by("outro").summary!;
    expect(sum.stats).toContainEqual({ label: "Ai plecat la", value: "05:35" });
    expect(sum.stats.some((s) => s.label === "Ultima poză")).toBe(false);
    expect(sum.festival).toBe(FESTIVAL_BRAND.name); // titlul cardului rămâne scurt; eticheta e în footer
    expect(by("outro").big.startsWith(FESTIVAL_BRAND.name)).toBe(true); // numele real rămâne pe outro
  });

  it("eticheta „exemplu · date simulate” e în footer-ul fiecărui slide (extras.festival) și în PNG (festivalLabel)", () => {
    const t = buildTicketStory("J2", null)!;
    expect(t.extras.festival).toContain(SIMULATED_LABEL);
    expect(t.extras.festival).toContain(FESTIVAL_BRAND.name);
    expect(t.festivalLabel).toBe(t.extras.festival);
  });

  it("cea mai lungă zi: fără „prima poză” în modul bilet (firstWord pentru NightScene)", () => {
    const t = buildTicketStory("J1", null)!;
    expect(t.extras.day).toBeTruthy();
    expect((t.extras.day as { firstWord?: string }).firstWord).toBe("prima intrare");
    expect(t.extras.day!.first).toBe("22:45");
  });

  it("cu vârf live: scorul pe slide-ul mosh, tipul rămâne cel din date", () => {
    const t = buildTicketStory("BP26-J1", { score: 92, peakG: 2.4, at: new Date(), song: null, source: "live" })!;
    expect(t.slides.find((s) => s.key === "mosh")!.big).toBe("92");
    expect(t.ticket.persona).toBe("night_shift");
    expect(t.extras.recap).toContain("mosh 92");
  });

  it("cod necunoscut → null", () => {
    expect(buildTicketStory("ZZ", null)).toBeNull();
  });

  it("regresie: buildSlides fără post-procesare păstrează quiz-ul și „Ultima poză”", () => {
    const st = ticketStats(profile("lista").scans);
    const slides = buildSlides(st, "headliner_hunter", null, { festivalName: "X", nextEdition: "2027" });
    expect(slides.find((s) => s.key === "sets")!.quiz).toBeTruthy();
    expect(slides.find((s) => s.key === "outro")!.summary!.stats.some((s) => s.label === "Ultima poză")).toBe(true);
  });
});
