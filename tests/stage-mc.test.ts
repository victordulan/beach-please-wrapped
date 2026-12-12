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
  type MCMode,
  markSpoke,
  needKinds,
  OPENERS,
  phonesPhrase,
  pickLine,
  pickLocal,
  PROMPT_EXAMPLES,
  pushSample,
  readMode,
  RECENT_N,
  roomActive,
  setStatus,
  shouldFetch,
  shouldSpeak,
  type Spoken,
  startClock,
  tickClock,
  toSnapshot,
  trendOf,
  tidyTemplate,
  validateTemplate,
  valuesFrom,
  WARMUP_MS,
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

  it("o majusculă oriunde în cuvânt arată a nume sau marcă (iPhone, eMAG); după un loc liber nu începe o propoziție", () => {
    expect(bad("Sala vibrează ca un iPhone pe silențios.")).toBe("proper");
    expect(bad("Hai, comandați energie de pe eMAG.")).toBe("proper");
    expect(bad("Hai, ridicați iPhone-urile sus.")).toBe("proper");
    expect(bad("SALA FACE MOSH ACUM.")).toBe("proper");
    // un cuvânt obișnuit (din OPENERS) cu majusculă în mijlocul propoziției tot pică
    expect(bad("Sala sare Acum.")).toBe("proper");
    expect(bad("{lider} Urcă pe primul loc.", "leader")).toBe("proper");
    expect(bad("{lider} urcă pe primul loc.", "leader")).toBe("ok");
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

  it("probe-ul reviewerului c35: bătaie, circle pit în română, scena la singular, insulte la plural → teme interzise", () => {
    for (const l of [
      "Bateți-vă în pit, e mosh.",
      "Hai, bateti-va la {avg}.",
      "Faceți un cerc mare la {avg}.",
      "Hai, alergați în cerc prin pit.",
      "Hai, urcă pe scenă.",
      "Hai, urcați-vă pe scenă acum.",
      "Hai, sari de pe scenă.",
      "Hai, săriți în public de sus.",
      "Hai, săriți unii pe alții la {avg}.",
      "Hai, boilor, săriți.",
      "Hai, porcilor, săriți.",
      "Hai, grașilor, mișcați-vă.",
      "Hai, urâților, sus.",
      "Hai, măgarilor, săriți.",
      "Hai, piticilor, sus.",
      "Hai, leneșilor, sus.",
    ]) {
      expect(bad(l), l).toBe("topic");
    }
    // fără prinderi false pe vocabularul de hype din jur
    for (const l of ["Bateți din palme, sala.", "Săriți pe ritm, sala.", "Mulțimea sare la {avg}.", "Ce energie pe scenă și în pit.", "Hai cu pumnii în aer, sala."]) {
      expect(bad(l), l).toBe("ok");
    }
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

describe("startClock / tickClock: ceasul pornește din starea sălii (review 17:20)", () => {
  const LEAD = { id: "dev-1", name: "Juriul", score: 81 };
  // seara în toi: record 87, lider, melodie, hype de curând; media sub 70 (altfel „care” vine, pe drept, după 45 s)
  const MID: MCInput = { ...IN, online: 30, avg: 64, max: 90, record: 87, hypeAt: 95_000, leader: LEAD, song: { key: 7, title: "Piesa de test" } };

  /** Rulează ticks de 1 s ca în StageMC (eveniment → shouldSpeak → markSpoke); întoarce replicile spuse. */
  function run(c: MCClock, inputAt: (t: number) => MCInput, from: number, to: number, restartAt = from, warmUntil?: number) {
    const events: [number, MCKind][] = [];
    for (let t = from; t < to; t += 1000) {
      const input = inputAt(t);
      const r = tickClock(c, input, t, t === restartAt, warmUntil);
      c = r.clock;
      if (r.event && shouldSpeak(c, r.event, t)) {
        c = markSpoke(c, r.event, input, t);
        events.push([t, r.event]);
      }
    }
    return { clock: c, events };
  }

  it("înainte: cu INITIAL_CLOCK, aceeași sală anunța „Recordul a căzut” și liderul la ~2 s după montare", () => {
    let r = detectEvent(INITIAL_CLOCK, MID, 100_000);
    expect(r.event).not.toBeNull(); // hype, lider, melodie: toate „noi”
    r = detectEvent(r.clock, MID, 102_000);
    expect(r.event).toBe("record");
  });

  it("a doua instanță (bătălia pe B) montată în mijlocul serii: nimic din ce e deja pe ecran nu se anunță", () => {
    const { events } = run(INITIAL_CLOCK, () => MID, 100_000, 160_000);
    expect(events).toEqual([]);
  });

  it("primul input pornește ceasul fără replică, iar schimbările de după încălzire se anunță", () => {
    const at = (t: number): MCInput => (t < 130_000 ? MID : { ...MID, record: 93, leader: t < 160_000 ? LEAD : { id: "dev-2", name: "Ana", score: 95 } });
    const { events } = run(INITIAL_CLOCK, at, 100_000, 170_000);
    expect(events.map(([, e]) => e)).toEqual(["record", "leader"]);
    expect(events[0][0]).toBeGreaterThanOrEqual(131_500); // recordul se așază 1,5 s
    expect(events[1][0]).toBe(160_000);
  });

  it("/stage reîncărcat: datele sosesc în primele secunde (0 → 87, lider, melodie, hype) și nu se anunță", () => {
    const EMPTY: MCInput = { ...IN, online: 0, avg: 0, max: 0, record: 0, hypeAt: 0, leader: null, song: null };
    const at = (t: number): MCInput => {
      const s = t - 100_000;
      if (s < 2000) return EMPTY; // abonarea la realtime
      if (s < 4000) return { ...EMPTY, online: 12, avg: 52, record: 52 };
      if (s < 7000) return { ...MID, hypeAt: 104_000 }; // „SALA FACE MOSH!” la reîncărcare
      return { ...MID, hypeAt: 104_000 };
    };
    const { events } = run(INITIAL_CLOCK, at, 100_000, 160_000);
    expect(events).toEqual([]); // nici „cta” cu sala „goală” din prima secundă
    // de ce e nevoie de încălzire: pornit doar din primul input (gol), ceasul ar fi anunțat recordul de 87
    const firstOnly = { ...startClock(at(100_000), 100_000), warmUntil: -Infinity };
    expect(run(firstOnly, at, 101_000, 160_000, -1).events.map(([, e]) => e)).toContain("record");
  });

  it("încălzirea ține WARMUP_MS; un hype adevărat după ea se anunță", () => {
    expect(WARMUP_MS).toBeGreaterThanOrEqual(8000); // un ciclu întreg de semne de viață (5 s) + abonarea
    const at = (t: number): MCInput => ({ ...MID, hypeAt: t >= 100_000 + WARMUP_MS + 5000 ? 200_000 : MID.hypeAt });
    const { events } = run(INITIAL_CLOCK, at, 100_000, 130_000);
    expect(events).toEqual([[100_000 + WARMUP_MS + 5000, "hype"]]);
  });

  it("reluat după o pauză (bătălia închisă, vitrina gata): pornește din nou de la starea de atunci", () => {
    // /stage vorbește; apoi e în pauză (bătălia pe B) cât recordul urcă la 93 și începe altă melodie
    let { clock } = run(INITIAL_CLOCK, () => MID, 100_000, 140_000);
    clock = markSpoke(clock, "song", MID, 139_000);
    const after: MCInput = { ...MID, record: 93, song: { key: 8, title: "Alta" }, leader: { id: "dev-2", name: "Ana", score: 95 } };
    const resumed = run(clock, () => after, 300_000, 360_000); // restart = primul tick după pauză
    expect(resumed.events).toEqual([]);
    expect(resumed.clock.lastSpokeAt).toBe(139_000); // ritmul (când a vorbit) rămâne
    // fără repornire, ceasul vechi ar fi anunțat, cu minute întârziere, ce s-a întâmplat cât era în pauză
    const stale = run(clock, () => after, 300_000, 360_000, -1);
    expect(stale.events.map(([, e]) => e)).toContain("record");
  });

  it("reluat după vitrină, cu montarea de mult trecută: doar preia starea, fără încălzire (primul jurat e anunțat)", () => {
    // /stage montat la 100 s pe sala goală: încălzirea ține de montare (atunci sosesc datele), nu de fiecare reluare
    const warmUntil = 100_000 + WARMUP_MS;
    const EMPTY: MCInput = { ...IN, online: 0, avg: 0, max: 0, record: 0 };
    const { clock } = run(INITIAL_CLOCK, () => EMPTY, 100_000, 120_000, 100_000, warmUntil); // de la 120 s: vitrina (pauză)
    // la 300 s un jurat intră în pit: vitrina se stinge, media urcă la 84 („SALA FACE MOSH!” la 302 s)
    const J = (score: number) => ({ id: "dev-j", name: "Juriul", score });
    const at = (t: number): MCInput =>
      t < 302_000 ? { ...IN, online: 1, avg: 30, max: 30, record: 30, leader: J(30) } : { ...IN, online: 1, avg: 84, max: 90, record: 84, hypeAt: 302_000, leader: J(90) };
    const resumed = run(clock, at, 300_000, 330_000, 300_000, warmUntil);
    expect(resumed.events.map(([, e]) => e)).toContain("record");
    // cu încă WARMUP_MS la fiecare reluare, recordul juratului era înghițit și rămânea doar invitația să scaneze QR-ul
    expect(run(clock, at, 300_000, 330_000).events.map(([, e]) => e)).toEqual(["cta"]);
  });

  it("egalitatea deja pe ecran la pornire nu se anunță; se rearmează când diferența crește", () => {
    const pair = (a: number, b: number): MCInput => ({ ...IN, venue: "battle", online: 6, leader: { id: "A", name: "Masa 4", score: a }, runnerUp: { id: "B", name: "Juriul", score: b } });
    const at = (t: number) => (t < 130_000 ? pair(60, 58) : t < 140_000 ? pair(66, 58) : pair(61, 59));
    const { events } = run(INITIAL_CLOCK, at, 100_000, 150_000);
    expect(events).toEqual([[140_000, "close"]]);
  });

  it("startClock: crew-ul din frunte și recordul bătăliei sunt „deja știute”; fără ceas comun cu /stage", () => {
    const battle: MCInput = { ...IN, venue: "battle", online: 5, record: 60, leader: { id: "CREWAA", name: "Masa 4", score: 60 }, runnerUp: { id: "CREWBB", name: "Juriul", score: 40 } };
    const c = startClock(battle, 1000);
    expect(c).toMatchObject({ recordSeen: 60, lastAnnouncedRecord: 60, leaderId: "CREWAA", warmUntil: 1000 + WARMUP_MS });
    // ceasul /stage (alt lider, alt record) nu e atins: fiecare instanță are ceasul ei
    const stage = startClock(MID, 1000);
    expect(stage.leaderId).toBe("dev-1");
    expect(stage.recordSeen).toBe(87);
  });
});

describe("cât cere crainicul de la AI (simularea tick-ului din StageMC)", () => {
  // Aceeași ordine ca în components/StageMC.tsx: eveniment → replică → (poate) cerere de replici noi.
  function evening(inputAt: (t: number) => MCInput, mode: MCMode, ms: number, opts: { approveEvery?: number; active?: (i: MCInput) => boolean } = {}) {
    const active = opts.active ?? roomActive;
    let clock = INITIAL_CLOCK;
    let deck: DeckLine[] = [];
    let log: Spoken[] = [];
    let fetch = INITIAL_FETCH;
    let calls = 0;
    let shown = 0;
    for (let now = 0; now < ms; now += 1000) {
      const input = inputAt(now);
      const d = tickClock(clock, input, now, now === 0);
      clock = d.clock;
      if (d.event && shouldSpeak(clock, d.event, now)) {
        const r = pickLine(deck, d.event, valuesFrom(input), log.slice(-RECENT_N).map((l) => l.tpl), mode, now);
        if (r) {
          deck = r.deck;
          log = [...log, r.spoken];
          shown++;
          clock = markSpoke(clock, d.event, input, now);
        }
      }
      if (opts.approveEvery && now % opts.approveEvery === 0) {
        for (const p of deck.filter((x) => x.status === "pending")) deck = setStatus(deck, p.id, "ok");
      }
      const need = needKinds(deck, input.venue, mode);
      if (shouldFetch(fetch, { mode, active: active(input), visible: true, need }, now)) {
        calls++;
        // 2 replici noi pe tip, unice (fără locuri libere: se pot spune oricând)
        deck = addAILines(deck, need.flatMap((k) => [1, 2].map((n) => ({ kind: k, tpl: `Replica ${k} ${calls} ${n}`, mood: "hype" as const }))), mode, now);
        fetch = afterFetch({ ...fetch, inFlight: true }, { ok: true }, now);
      }
    }
    return { calls, shown };
  }

  const HOUR = 3_600_000;
  const STALE = { id: "dev-9", name: "Juriul", score: 77 };
  const EMPTY_STAGE: MCInput = { ...IN, online: 0, avg: 0, max: 0, record: 77, leader: STALE };

  it("/stage gol toată seara, cu un lider rămas din clasament: zero apeluri (înainte: ~60 pe oră)", () => {
    expect(roomActive(EMPTY_STAGE)).toBe(false);
    expect(evening(() => EMPTY_STAGE, "auto", HOUR).calls).toBe(0);
    // regula veche (online > 0 sau lider) — exact ce a găsit reviewerul
    const old = evening(() => EMPTY_STAGE, "auto", HOUR, { active: (i) => i.online > 0 || i.leader !== null }).calls;
    expect(old).toBeGreaterThanOrEqual(50);
  });

  it("/crainic (sală simulată, mereu cel puțin un telefon) cere în continuare replici", () => {
    const room = (t: number): MCInput => ({ ...IN, online: 1 + Math.round(12 + 12 * Math.sin(t / 23_000)), avg: 50, leader: STALE });
    expect(roomActive(room(0))).toBe(true);
    expect(evening(room, "auto", 10 * 60_000).calls).toBeGreaterThanOrEqual(1);
  });

  it("regie fără aprobări: o singură cerere, nu una la 30 s; cu aprobări, cere din nou când se golește", () => {
    const busy = (): MCInput => ({ ...IN, online: 2, avg: 50, leader: STALE });
    expect(evening(busy, "regie", 10 * 60_000).calls).toBe(1);
    expect(evening(busy, "regie", 10 * 60_000, { approveEvery: 20_000 }).calls).toBeGreaterThan(1);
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
    expect(needKinds(deck, "stage", "auto")).toEqual(["record", "leader", "song", "cta"]);
  });

  it("needKinds în regie: replicile care așteaptă aprobarea contează ca disponibile", () => {
    const lines = [ai("hype", "Sala arde la {avg}."), ai("hype", "Încă un val: {avg}."), ai("record", "Record nou de tot: {record}"), ai("record", "Recordul serii: {record}.")];
    const deck = addAILines([], lines, "regie", 1);
    expect(needKinds(deck, "stage", "regie")).toEqual(["leader", "song", "cta"]);
    // în auto, cele în așteptare nu se pot folosi: nu contează
    expect(needKinds(deck, "stage", "auto")).toEqual(["hype", "record", "leader", "song", "cta"]);
    // respinsă → nu mai contează; aprobată → contează; folosită → nu mai contează
    expect(needKinds(setStatus(deck, deck[0].id, "rejected"), "stage", "regie")).toEqual(["hype", "leader", "song", "cta"]);
    expect(needKinds(setStatus(deck, deck[0].id, "ok"), "stage", "regie")).toEqual(["leader", "song", "cta"]);
    const used = deck.map((d, k) => (k === 0 ? { ...d, status: "used" as const } : d));
    expect(needKinds(used, "stage", "regie")).toEqual(["hype", "leader", "song", "cta"]);
    // primite în auto, neaprobate: în regie nu ies pe ecran, deci nu contează (operatorul primește altele de aprobat)
    const fromAuto = addAILines([], [ai("leader", "{lider} conduce pitul."), ai("leader", "Lider nou: {lider}.")], "auto", 1);
    expect(needKinds(fromAuto, "stage", "regie")).toContain("leader");
    expect(needKinds(fromAuto, "stage", "auto")).not.toContain("leader");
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
