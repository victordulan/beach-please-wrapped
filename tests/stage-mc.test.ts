// F12, crainicul AI de pe proiector: logica pură (evenimente, șabloane, filtru, deck, cadența apelurilor).
import { describe, expect, it } from "vitest";
import {
  AI_KINDS,
  addAILines,
  afterFetch,
  buildRequest,
  type DeckLine,
  detectEvent,
  FALLBACK_LINES,
  type FillValues,
  fillTemplate,
  INITIAL_CLOCK,
  INITIAL_FETCH,
  type MCClock,
  type MCInput,
  type MCKind,
  markSpoke,
  needKinds,
  phonesPhrase,
  pickLine,
  pickLocal,
  pushSample,
  readMode,
  setStatus,
  shouldFetch,
  shouldSpeak,
  toSnapshot,
  trendOf,
  tidyTemplate,
  validateTemplate,
} from "@/lib/stageMC";
import { FESTIVAL_BRAND } from "@/lib/festival";

const V: FillValues = { online: 47, avg: 72, max: 91, record: 80, scor: 81, gap: 2, lider: "Juriul", melodia: "Piesa de test" };
const IN: MCInput = { venue: "stage", online: 10, avg: 50, max: 60, record: 0, hypeAt: 0, leader: null, runnerUp: null, song: null, crews: 0 };

describe("phonesPhrase", () => {
  it.each([
    [2, "2 telefoane"],
    [19, "19 telefoane"],
    [20, "20 de telefoane"],
    [47, "47 de telefoane"],
    [100, "100 de telefoane"],
    [101, "101 telefoane"],
    [120, "120 de telefoane"],
  ])("%i → %s", (n, s) => expect(phonesPhrase(n)).toBe(s));
});

describe("fillTemplate", () => {
  it("{online} devine fraza cu substantivul; sub 2 telefoane → null", () => {
    expect(fillTemplate("{online} în pit", V)).toBe("47 de telefoane în pit");
    expect(fillTemplate("{online} în pit", { ...V, online: 1 })).toBeNull();
  });
  it("{lider} și {scor}: completate local; Anonim / crew fără nume / scor 0 → null", () => {
    expect(fillTemplate("{lider} conduce cu {scor}", V)).toBe("Juriul conduce cu 81");
    expect(fillTemplate("{lider} conduce cu {scor}", { ...V, lider: "Anonim" })).toBeNull();
    expect(fillTemplate("{lider} conduce cu {scor}", { ...V, lider: "Crew fără nume" })).toBeNull();
    expect(fillTemplate("{lider} conduce cu {scor}", { ...V, lider: "fuck you" })).toBeNull();
    expect(fillTemplate("{lider} conduce cu {scor}", { ...V, scor: 0 })).toBeNull();
    expect(fillTemplate("{lider} conduce", { ...V, lider: null })).toBeNull();
  });
  it("un loc liber necunoscut → null", () => {
    expect(fillTemplate("{nume} e aici", V)).toBeNull();
  });
  it("titlul lung se taie la 24 de caractere plus „…”", () => {
    const t = "A".repeat(40);
    expect(fillTemplate("{melodia} a pornit", { ...V, melodia: t })).toBe("A".repeat(24) + "… a pornit");
  });
});

describe("validateTemplate", () => {
  const bad = (tpl: string, kind: MCKind = "hype", names: string[] = []) => {
    const r = validateTemplate(tpl, kind, names);
    return r.ok ? "ok" : r.reason;
  };
  it("respinge cifrele, locurile libere necunoscute, lungimea, link-urile", () => {
    expect(bad("Avem 47 de telefoane")).toBe("digits");
    expect(bad("{nume} conduce")).toBe("placeholder");
    expect(bad("{melodia} pornește", "hype")).toBe("placeholder");
    expect(bad("{melodia} pornește acum", "song")).toBe("ok");
    expect(bad("x".repeat(90))).toBe("length");
    expect(bad("Scurt")).toBe("length");
    expect(bad("Scrie-ne pe @fest acum")).toBe("link");
    expect(bad("Intră pe www.site.ro acum")).toBe("link");
  });
  it("respinge temele interzise (și fără diacritice)", () => {
    expect(bad("O bere pentru {lider}", "leader")).toBe("topic");
    expect(bad("Împingeți-vă în față!")).toBe("topic");
    expect(bad("Urcați pe scenă cu toții")).toBe("topic");
    expect(bad("Locuri libere în pit, hai")).toBe("ok"); // „libere” nu e „bere”
  });
  it("respinge vulgarul", () => {
    expect(bad("Fuck yeah, {avg}")).toBe("vulgar");
    expect(bad("Piesa a pornit, toată lumea sus", "song")).toBe("ok"); // „pornit” nu e vulgar
  });
  it("respinge numele festivalului și ale artiștilor, doar ca cuvinte întregi", () => {
    const names = [FESTIVAL_BRAND.name, "ZARA"];
    const brand = FESTIVAL_BRAND.name.replace(/[^\p{L}\p{N} ]/gu, "");
    expect(bad(`${brand} arde acum`, "hype", names)).toBe("name");
    expect(bad("Zara e pe scenă acum", "hype", names)).toBe("name");
    expect(bad("Bazar de energie în pit", "hype", names)).toBe("ok");
  });
  it("acceptă o replică bună", () => {
    expect(validateTemplate("Record nou al serii: {record}!", "record")).toEqual({ ok: true });
  });
});

describe("tidyTemplate", () => {
  it("fără semnul exclamării și fără spații în plus", () => {
    expect(tidyTemplate("  Sala arde la {avg}!  ")).toBe("Sala arde la {avg}.");
    expect(tidyTemplate("Hai!! Toată lumea sus!")).toBe("Hai. Toată lumea sus.");
    expect(tidyTemplate("Record!, {record}")).toBe("Record, {record}");
  });
});

describe("FALLBACK_LINES (scrise de oameni)", () => {
  it("cel puțin 3 pe fiecare tip și toate trec de filtru", () => {
    const kinds: MCKind[] = ["hype", "record", "leader", "overtake", "close", "song", "cta", "care"];
    for (const k of kinds) {
      expect(FALLBACK_LINES[k].length).toBeGreaterThanOrEqual(3);
      for (const l of FALLBACK_LINES[k]) {
        expect(validateTemplate(l, k, [FESTIVAL_BRAND.name]), `${k}: ${l}`).toEqual({ ok: true });
        expect(l).not.toContain("!");
      }
    }
  });
});

describe("detectEvent / shouldSpeak", () => {
  const step = (c: MCClock, i: Partial<MCInput>, now: number) => detectEvent(c, { ...IN, ...i }, now);

  it("hype: o singură dată pe fiecare hypeAt", () => {
    let r = step(INITIAL_CLOCK, { hypeAt: 1000 }, 1000);
    expect(r.event).toBe("hype");
    r = step(r.clock, { hypeAt: 1000 }, 2000);
    expect(r.event).toBeNull();
  });

  it("record: așteaptă să se așeze, apoi pas de 5", () => {
    let c = INITIAL_CLOCK;
    for (const [t, rec] of [[0, 40], [200, 44], [400, 52]] as const) {
      const r = step(c, { record: rec }, t);
      expect(r.event).toBeNull();
      c = r.clock;
    }
    let r = step(c, { record: 52 }, 1900);
    expect(r.event).toBe("record");
    c = markSpoke(r.clock, "record", { ...IN, record: 52 }, 1900);
    r = step(c, { record: 55 }, 30_000);
    expect(r.event).toBeNull();
    r = step(r.clock, { record: 55 }, 32_000);
    expect(r.event).toBeNull();
    r = step(r.clock, { record: 57 }, 33_000);
    expect(r.event).toBeNull();
    r = step(r.clock, { record: 57 }, 34_600);
    expect(r.event).toBe("record");
  });

  it("record: după reset-ul operatorului (recordul scade), noul record se anunță din nou", () => {
    let r = step(INITIAL_CLOCK, { record: 95 }, 0);
    r = step(r.clock, { record: 95 }, 2000);
    expect(r.event).toBe("record");
    let c = markSpoke(r.clock, "record", { ...IN, record: 95 }, 2000);
    r = step(c, { record: 0 }, 60_000); // O → reset pe /stage
    expect(r.event).toBeNull();
    c = r.clock;
    r = step(c, { record: 62 }, 70_000);
    r = step(r.clock, { record: 62 }, 72_000);
    expect(r.event).toBe("record");
  });

  it("record sub 40 → niciodată", () => {
    let c = INITIAL_CLOCK;
    for (let t = 0; t < 10_000; t += 1000) {
      const r = step(c, { record: 35, online: 10 }, t);
      expect(r.event).toBeNull();
      c = r.clock;
    }
  });

  it("lider: sub 50 nu se anunță; în bătălie e „overtake”; același lider → nimic", () => {
    let r = step(INITIAL_CLOCK, { leader: { id: "a", name: "Ana", score: 49 } }, 0);
    expect(r.event).toBeNull();
    r = step(r.clock, { leader: { id: "b", name: "Bogdan", score: 60 } }, 1000);
    expect(r.event).toBe("leader");
    const runnerUp = { id: "b", name: "Bogdan", score: 58 };
    r = step(r.clock, { leader: { id: "c", name: "Crew C", score: 70 }, runnerUp }, 2000);
    expect(r.event).toBe("overtake");
    r = step(r.clock, { leader: { id: "c", name: "Crew C", score: 75 }, runnerUp }, 3000);
    expect(r.event).toBeNull();
  });

  it("melodie nouă → song; fără melodie → nimic", () => {
    let r = step(INITIAL_CLOCK, { song: { key: 1, title: "x" } }, 0);
    expect(r.event).toBe("song");
    r = step(r.clock, { song: { key: 1, title: "x" } }, 1000);
    expect(r.event).toBeNull();
    r = step(r.clock, { song: null }, 2000);
    expect(r.event).toBeNull();
  });

  it("close: o dată, se rearmează când diferența crește", () => {
    const pair = (a: number, b: number) => ({ leader: { id: "a", name: "A", score: a }, runnerUp: { id: "b", name: "B", score: b } });
    let r = step(INITIAL_CLOCK, pair(40, 38), 0);
    // primul tick vede și liderul nou (overtake are prioritate); close rămâne armat? Nu: s-a declanșat în același tick.
    r = step({ ...r.clock, closeArmed: true }, pair(40, 38), 1000);
    expect(r.event).toBe("close");
    r = step(r.clock, pair(40, 38), 2000);
    expect(r.event).toBeNull();
    r = step(r.clock, pair(44, 38), 3000);
    expect(r.event).toBeNull();
    r = step(r.clock, pair(40, 38), 4000);
    expect(r.event).toBe("close");
    r = step({ ...r.clock, closeArmed: true }, pair(40, 40), 5000);
    expect(r.event).toBeNull();
  });

  it("care: după 45 s de sală încinsă, apoi cel mult o dată la 120 s", () => {
    let c = INITIAL_CLOCK;
    let ev: MCKind | null = null;
    for (let t = 0; t < 45_000; t += 1000) {
      const r = step(c, { avg: 75, online: 10 }, t);
      expect(r.event).not.toBe("care");
      c = r.clock;
    }
    ({ clock: c, event: ev } = step(c, { avg: 75, online: 10 }, 45_000));
    expect(ev).toBe("care");
    c = markSpoke(c, "care", { ...IN, avg: 75 }, 45_000);
    ({ clock: c, event: ev } = step(c, { avg: 75, online: 10 }, 120_000));
    expect(ev).not.toBe("care");
    ({ clock: c, event: ev } = step(c, { avg: 75, online: 10 }, 165_000));
    expect(ev).toBe("care");
    ({ clock: c } = step(c, { avg: 60, online: 10 }, 166_000));
    expect(c.hotSince).toBeNull();
  });

  it("cta: sală goală și liniște de 30 s", () => {
    const r = step({ ...INITIAL_CLOCK, lastSpokeAt: 0 }, { online: 0 }, 31_000);
    expect(r.event).toBe("cta");
    expect(step({ ...INITIAL_CLOCK, lastSpokeAt: 0 }, { online: 0 }, 20_000).event).toBeNull();
  });

  it("prioritate: hype bate liderul nou", () => {
    const r = step(INITIAL_CLOCK, { hypeAt: 500, leader: { id: "a", name: "A", score: 80 } }, 1000);
    expect(r.event).toBe("hype");
  });

  it("shouldSpeak: 6 s minim, 25 s pentru evenimentele mici", () => {
    const c = { ...INITIAL_CLOCK, lastSpokeAt: 0 };
    const all: MCKind[] = ["hype", "record", "leader", "overtake", "close", "song", "cta", "care"];
    for (const k of all) expect(shouldSpeak(c, k, 5000)).toBe(false);
    for (const k of ["record", "hype", "care"] as MCKind[]) expect(shouldSpeak(c, k, 10_000)).toBe(true);
    for (const k of ["leader", "song"] as MCKind[]) expect(shouldSpeak(c, k, 10_000)).toBe(false);
    for (const k of all) expect(shouldSpeak(c, k, 26_000)).toBe(true);
  });
});

describe("deck (replicile AI pregătite dinainte)", () => {
  const ai = (kind: (typeof AI_KINDS)[number], tpl: string) => ({ kind, tpl, mood: "hype" as const });

  it("auto → ok; regie → pending", () => {
    expect(addAILines([], [ai("hype", "Sala arde la {avg}.")], "auto", 1)[0].status).toBe("ok");
    expect(addAILines([], [ai("hype", "Sala arde la {avg}.")], "regie", 1)[0].status).toBe("pending");
  });

  it("regie: pending nu se folosește; după aprobare iese cu eticheta de regie", () => {
    let deck = addAILines([], [ai("hype", "Sala arde la {avg}.")], "regie", 1);
    let r = pickLine(deck, "hype", V, [], "regie", 2)!;
    expect(r.spoken.source).toBe("local");
    deck = setStatus(r.deck, deck[0].id, "ok");
    r = pickLine(deck, "hype", V, [], "regie", 3)!;
    expect(r.spoken).toMatchObject({ source: "ai", approved: true, text: "Sala arde la 72." });
    expect(r.deck[0].status).toBe("used");
  });

  it("în auto, replica AI nu e marcată „aprobată”", () => {
    const deck = addAILines([], [ai("hype", "Sala arde la {avg}.")], "auto", 1);
    expect(pickLine(deck, "hype", V, [], "auto", 2)!.spoken).toMatchObject({ source: "ai", approved: false });
  });

  it("trecut pe regie: replicile primite în auto așteaptă aprobarea (nu ies pe ecran)", () => {
    const deck = addAILines([], [ai("hype", "Sala arde la {avg}.")], "auto", 1);
    expect(pickLine(deck, "hype", V, [], "regie", 2)!.spoken.source).toBe("local");
  });

  it("respinsele nu se folosesc niciodată", () => {
    let deck = addAILines([], [ai("hype", "Sala arde la {avg}.")], "auto", 1);
    deck = setStatus(deck, deck[0].id, "rejected");
    expect(pickLine(deck, "hype", V, [], "auto", 2)!.spoken.source).toBe("local");
  });

  it("dedup pe text normalizat (majuscule, diacritice)", () => {
    const deck = addAILines([], [ai("hype", "Sala arde la {avg}."), ai("hype", "SALA ARDE LA {AVG}."), ai("hype", "Sală arde la {avg}")], "auto", 1);
    expect(deck).toHaveLength(1);
    expect(addAILines(deck, [ai("hype", "sala arde la {avg}")], "auto", 2)).toHaveLength(1);
  });

  it("plafonul de 40: întâi pleacă cele folosite", () => {
    let deck: DeckLine[] = addAILines([], Array.from({ length: 40 }, (_, k) => ai("hype", `Replica numărul ${"x".repeat(k + 1)} {avg}`)), "auto", 1);
    deck = deck.map((d, k) => (k === 39 ? { ...d, status: "used" as const } : d));
    deck = addAILines(deck, [ai("record", "Record nou de tot: {record}")], "auto", 2);
    expect(deck).toHaveLength(40);
    expect(deck.some((d) => d.status === "used")).toBe(false);
    expect(deck.at(-1)!.kind).toBe("record");
  });

  it("needKinds: tipurile scenei cu mai puțin de 2 replici gata", () => {
    const deck = addAILines([], [ai("hype", "Sala arde la {avg}."), ai("hype", "Încă un val: {avg}."), ai("record", "Record nou de tot: {record}")], "auto", 1);
    expect(needKinds(deck, "stage")).toEqual(["record", "leader", "song", "cta"]);
  });

  it("care e mereu local", () => {
    const deck = [{ id: "x", kind: "hype" as const, tpl: "Respirați, apoi sărim {avg}.", mood: "calm" as const, status: "ok" as const, at: 1 }];
    const r = pickLine(deck as DeckLine[], "care", V, [], "auto", 2)!;
    expect(r.spoken.source).toBe("local");
    expect(FALLBACK_LINES.care).toContain(r.spoken.tpl);
  });

  it("o replică cu {lider} fără lider se sare; o ia pe următoarea", () => {
    const deck = addAILines([], [ai("leader", "{lider} e noul șef al pitului."), ai("leader", "Clasamentul s-a schimbat la vârf.")], "auto", 1);
    const r = pickLine(deck, "leader", { ...V, lider: null }, [], "auto", 2)!;
    expect(r.spoken).toMatchObject({ source: "ai", text: "Clasamentul s-a schimbat la vârf." });
  });

  it("nimic de completat → null", () => {
    expect(pickLine([], "close", { ...V, gap: null }, [], "auto", 1)).toBeNull();
  });
});

describe("pickLocal", () => {
  it("4 replici la rând pentru hype → 4 diferite", () => {
    const recent: string[] = [];
    const seen = new Set<string>();
    for (let k = 0; k < 4; k++) {
      const r = pickLocal("hype", V, recent.slice(-3))!;
      seen.add(r.tpl);
      recent.push(r.tpl);
    }
    expect(seen.size).toBe(4);
  });
});

describe("shouldFetch / afterFetch", () => {
  const ctx = { mode: "auto" as const, active: true, visible: true, need: ["hype" as const] };
  const s = { ...INITIAL_FETCH, lastAt: 0 };
  it("blocaje", () => {
    expect(shouldFetch(s, { ...ctx, mode: "off" }, 60_000)).toBe(false);
    expect(shouldFetch(s, { ...ctx, visible: false }, 60_000)).toBe(false);
    expect(shouldFetch({ ...s, inFlight: true }, ctx, 60_000)).toBe(false);
    expect(shouldFetch({ ...s, count: 120 }, ctx, 60_000)).toBe(false);
    expect(shouldFetch(s, { ...ctx, need: [] }, 60_000)).toBe(false);
    expect(shouldFetch(s, { ...ctx, active: false }, 60_000)).toBe(false);
    expect(shouldFetch({ ...s, blockedUntil: 90_000 }, ctx, 60_000)).toBe(false);
  });
  it("cadența: 30 s; force sare peste cadență, nu peste „off”", () => {
    expect(shouldFetch(s, ctx, 10_000)).toBe(false);
    expect(shouldFetch(s, ctx, 31_000)).toBe(true);
    expect(shouldFetch(INITIAL_FETCH, ctx, 0)).toBe(true);
    expect(shouldFetch(s, { ...ctx, force: true }, 10_000)).toBe(true);
    expect(shouldFetch(s, { ...ctx, force: true, mode: "off" }, 10_000)).toBe(false);
  });
  it("afterFetch: pauza după eșec", () => {
    const busy = { ...s, inFlight: true };
    expect(afterFetch(busy, { ok: false, retryAfterMs: 90_000 }, 1000)).toEqual({ lastAt: 1000, blockedUntil: 91_000, count: 1, inFlight: false, round: 1 });
    expect(afterFetch(busy, { ok: false }, 1000).blockedUntil).toBe(61_000);
    expect(afterFetch(busy, { ok: true }, 1000)).toMatchObject({ blockedUntil: 0, inFlight: false, count: 1 });
  });
});

describe("snapshot (ce pleacă la AI)", () => {
  const i: MCInput = {
    ...IN,
    online: 20_000,
    avg: 72.6,
    leader: { id: "dev123", name: "Ion Popescu", score: 88 },
    runnerUp: { id: "dev456", name: "Maria Ionescu", score: 80 },
    song: { key: 5, title: "Melodia Secretă" },
  };
  it("doar cifre: fără nume, id-uri sau titluri; rotunjite și plafonate", () => {
    const s = toSnapshot(i, 5);
    const j = JSON.stringify(s);
    for (const leak of ["Ion", "Maria", "dev123", "dev456", "Secret"]) expect(j).not.toContain(leak);
    expect(s).toMatchObject({ avg: 73, online: 10_000, leaderScore: 88, gap: 8, hasSong: true, trend: 5 });
  });
  it("buildRequest: corpul întreg nu conține niciun nume", () => {
    const body = JSON.stringify(buildRequest(i, 5, ["hype", "record", "leader", "song", "cta", "close"], 3));
    for (const leak of ["Ion", "Popescu", "Maria", "dev123", "Secret"]) expect(body).not.toContain(leak);
    expect(JSON.parse(body).kinds).toHaveLength(5);
  });
});

describe("trendOf / pushSample", () => {
  it("diferența pe ultimele 10 s", () => {
    let b = pushSample([], 0, 40);
    b = pushSample(b, 5000, 50);
    b = pushSample(b, 10_000, 70);
    expect(trendOf(b, 10_000)).toBe(30);
    expect(trendOf(pushSample([], 0, 40), 0)).toBe(0);
    expect(pushSample(b, 30_000, 1)).toHaveLength(1); // păstrează doar ultimele 12 s
  });
});

describe("readMode", () => {
  it("?mc câștigă; altfel valoarea salvată; altfel auto", () => {
    expect(readMode("?mc=off", null)).toBe("off");
    expect(readMode("", "regie")).toBe("regie");
    expect(readMode("", "garbage")).toBe("auto");
    expect(readMode("?mc=bad", "regie")).toBe("regie");
    expect(readMode("?sim&mc=regie", "off")).toBe("regie");
  });
});
