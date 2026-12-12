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
  OPENERS,
  phonesPhrase,
  pickLine,
  pickLocal,
  PROMPT_EXAMPLES,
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
import { SLOTS } from "@/lib/timetable";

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
    // după 3048d0a, crew-urile fără nume au sufix: „Crew fără nume · a3f” (lib/crewBattle.ts)
    expect(fillTemplate("{lider} conduce cu {scor}", { ...V, lider: "Crew fără nume · a3f" })).toBeNull();
    expect(fillTemplate("{lider} trece în față", { ...V, lider: "  Crew fără nume · 7d2 " })).toBeNull();
    expect(fillTemplate("{lider} trece în față", { ...V, lider: "Gașca din spate" })).toBe("Gașca din spate trece în față");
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
    // „zara” nu e cuvânt întreg în „bazar” (fraza începe cu un cuvânt obișnuit: regula majusculelor)
    expect(bad("Sala e un bazar de energie", "hype", names)).toBe("ok");
  });
  it("acceptă o replică bună", () => {
    expect(validateTemplate("Record nou al serii: {record}!", "record")).toEqual({ ok: true });
  });
});

describe("validateTemplate: nume proprii, mărci, siguranța publicului (review 17:20)", () => {
  const bad = (tpl: string, kind: MCKind = "hype", names: string[] = []) => {
    const r = validateTemplate(tpl, kind, names);
    return r.ok ? "ok" : r.reason;
  };

  it("probe-ul reviewerului, exact acele fraze: toate respinse", () => {
    const probe = ["Ca Messi…", "Red Bull…", "Andrei Șelaru sare…", "Faceți un wall of death", "Crowd surf până la gard", "Îmbrânciți-vă", "Dați din coate", "plină de fraieri"];
    for (const p of probe) expect(bad(p), p).not.toBe("ok");
    // și fiecare din motivul lui, nu din lungime
    expect(bad("Ca Messi…")).toBe("proper");
    expect(bad("Red Bull…")).toBe("proper");
    expect(bad("Andrei Șelaru sare…")).toBe("proper");
    expect(bad("Faceți un wall of death")).toBe("topic");
    expect(bad("Crowd surf până la gard")).toBe("topic");
    expect(bad("Îmbrânciți-vă")).toBe("topic");
    expect(bad("Dați din coate")).toBe("topic");
    expect(bad("plină de fraieri")).toBe("topic");
  });

  it("aceleași idei în replici întregi, cu locuri libere", () => {
    expect(bad("Ca Messi în finală, sala sare la {avg}.")).toBe("proper");
    expect(bad("Red Bull vă dă aripi: {avg} în pit.")).toBe("proper");
    expect(bad("Andrei Șelaru sare cu voi la {avg}.")).toBe("proper");
    expect(bad("Faceți un wall of death la {avg}.")).toBe("topic");
    expect(bad("Crowd surfing până la {record}.", "record")).toBe("topic");
    expect(bad("Sala e plină de fraieri azi.")).toBe("topic");
  });

  it("un singur nume la început de propoziție → respins (lista de cuvinte obișnuite)", () => {
    expect(bad("Messi ar fi mândru de voi.")).toBe("proper");
    expect(bad("Andrei sare primul.")).toBe("proper");
    expect(bad("Sala sare. Messi ar fi mândru.")).toBe("proper");
    expect(bad("{record}. Andrei îl bate?", "record")).toBe("proper");
    expect(bad("Pitul arde… Tesla ar fi mândru.")).toBe("proper");
    expect(bad("„Andrei” sare la {avg}.")).toBe("proper"); // ghilimelele nu ascund începutul
  });

  it("majusculă în mijlocul propoziției → respinsă (și Ș, Ț, Ă, Â, Î)", () => {
    expect(bad("Sala sare ca la Untold.")).toBe("proper");
    expect(bad("Toată sala, ca Ștefan, sare.")).toBe("proper");
    expect(bad("Toată sala sare cu Ăla mare.")).toBe("proper");
    expect(bad("Hai, sala, ca Țiriac la {avg}.")).toBe("proper");
    expect(bad("Pitul e în Îndrăgostiți acum.")).toBe("proper");
    expect(bad("Pitul sare: Gigi e aici.")).toBe("proper"); // „:” nu începe o propoziție nouă
    expect(bad("Pitul sare, hai-Hui la {avg}.")).toBe("proper"); // nici după cratimă
    expect(bad("SALA FACE MOSH ACUM.")).toBe("proper");
  });

  it("locurile libere nu sunt cuvinte: nici nu încep, nici nu ascund o propoziție", () => {
    expect(bad("{lider} Conduce pitul acum.", "leader")).toBe("proper"); // după {lider} nu e început de propoziție
    expect(bad("{record}. Cine îl mai bate?", "record")).toBe("ok");
    expect(bad("{lider} e pe primul loc, cu {scor}.", "leader")).toBe("ok");
    expect(bad("{melodia}: test de energie pentru sală.", "song")).toBe("ok");
  });

  it("QR e permis oriunde", () => {
    expect(bad("Scanează codul QR și intră în pit.", "cta")).toBe("ok");
    expect(bad("Codul QR e pe ecran. Hai în pit.", "cta")).toBe("ok");
    expect(bad("QR-ul e pe ecran, hai în pit.", "cta")).toBe("ok");
    expect(bad("Scanează codul Qr și intră.", "cta")).toBe("proper"); // doar QR, exact
  });

  it("teme noi: wall of death, circle pit, crowd surf, stage dive, îmbrânceli, împins, coate, gardul", () => {
    for (const l of [
      "Hai, un circle pit la {avg}.",
      "Facem circle-pit acum, sala.",
      "Crowd surfing peste toată sala.",
      "Hai cu crowdsurf la {avg}.",
      "Hai cu stage diving acum, sala.",
      "Hai, un stage dive la {avg}.",
      "Încă un stagedive, sala.",
      "Hai, îmbrânciți-vă la {avg}.",
      "Hai, imbranciti-va la {avg}.",
      "Hai, împingeți mai tare.",
      "Toată lumea împinge acum.",
      "Hai, dați din coate în pit.",
      "Toată lumea la gard acum.",
      "Mergeți spre gard, sala.",
      "Săriți peste gard acum.",
      "Toată lumea spre gardul din față.",
      "Hai, Wall of Death acum.",
    ]) {
      expect(bad(l), l).toBe("topic");
    }
  });

  it("insulte, doar ca vorbe întregi (cu formele lor)", () => {
    for (const l of ["Nu fiți proști, săriți.", "Sala e proastă azi.", "Idioții stau pe loc.", "Hai, nu fiți idioți.", "Sala e un bou azi.", "Hai, boule, sari.", "Ratații stau jos.", "Toți sunt ratați acum.", "Hai, fraierilor, săriți.", "Cine stă e tâmpit.", "Ce penibil, sala."]) {
      expect(bad(l), l).toBe("topic");
    }
    // „bou” doar ca vorbă întreagă: „boutique” nu e insultă
    expect(bad("Sala e un boutique de energie.")).toBe("ok");
  });

  it("vocabularul normal de hype nu e prins: sări, săriți, dansați, mosh, pit, energie, drop, scenă", () => {
    for (const l of [
      "Săriți toți, sala e a voastră.",
      "Sări cu noi, energie maximă.",
      "Dansați până la drop.",
      "Mosh în pit, energie maximă.",
      "Scena e a voastră acum.",
      "Pitul sare, energia urcă.",
      "Bateți din palme, sala.",
      "Inima bate la {avg}.",
    ]) {
      expect(bad(l), l).toBe("ok");
    }
  });

  it("cel puțin 10 replici normale de hype trec", () => {
    const good: [MCKind, string][] = [
      ["hype", "Sala arde la {avg}, nu vă opriți."],
      ["hype", "Hai, toată lumea sus. Media e {avg}."],
      ["hype", "Încă un val. Pitul e la {avg}."],
      ["hype", "Săriți, dansați, nu vă opriți acum."],
      ["hype", "Ce energie pe scenă și în pit."],
      ["hype", "Pitul vibrează, drop-ul vine acum."],
      ["hype", "Energia urcă: {online} în pit."],
      ["record", "Recordul serii a căzut: {record}."],
      ["record", "Cine mai bate {record} în seara asta?"],
      ["leader", "{lider} urcă pe primul loc, cu {scor}."],
      ["leader", "Aplauze pentru {lider}, cu {scor}."],
      ["overtake", "Răsturnare la vârf: {lider} trece în față."],
      ["song", "Nimeni nu stă pe loc la {melodia}."],
      ["cta", "Mai e loc în pit. Scanează codul QR."],
      ["cta", "Acum e momentul: codul QR și intri în pit."],
    ];
    expect(good.length).toBeGreaterThanOrEqual(10);
    for (const [k, l] of good) expect(bad(l, k, [FESTIVAL_BRAND.name, ...new Set(SLOTS.map((s) => s.artist))]), l).toBe("ok");
  });

  it("replicile locale și exemplele din prompt: 100% trec de filtru (cu lista de nume a serverului)", () => {
    const names = [FESTIVAL_BRAND.name, ...new Set(SLOTS.map((s) => s.artist))];
    const all: [MCKind, string][] = [
      ...(Object.entries(FALLBACK_LINES) as [MCKind, string[]][]).flatMap(([k, ls]) => ls.map((l): [MCKind, string] => [k, l])),
      ...PROMPT_EXAMPLES.map((e): [MCKind, string] => [e.kind, e.tpl]),
    ];
    const failed = all.filter(([k, l]) => !validateTemplate(l, k, names).ok);
    expect(failed).toEqual([]);
    expect(all.length).toBeGreaterThanOrEqual(31);
    expect(PROMPT_EXAMPLES.length).toBeGreaterThanOrEqual(3);
  });

  it("lista de cuvinte de început: fără nume de artiști sau al festivalului, fără majuscule", () => {
    const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const openers = new Set(OPENERS.map(fold));
    for (const n of [FESTIVAL_BRAND.name, ...new Set(SLOTS.map((s) => s.artist))]) {
      const words = n.split(/[^\p{L}]+/u).filter(Boolean);
      // un nume dintr-un singur cuvânt nu poate fi cuvânt de început (pe client nu există lista de nume)
      if (words.length === 1) expect(openers.has(fold(words[0])), n).toBe(false);
    }
    for (const w of OPENERS) expect(w, w).toBe(w.toLowerCase());
    expect(new Set(OPENERS).size).toBe(OPENERS.length);
    expect(OPENERS).not.toContain("qr"); // QR are regula lui, oriunde în propoziție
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
