// THE DROP (F1): logica pură din lib/mosh/drop.ts + lib/sponsor.ts.
import { describe, expect, it } from "vitest";
import {
  acceptCue,
  canJoin,
  cleanCue,
  cleanResult,
  cleanSummary,
  collectResult,
  cueWire,
  dedupeByDevice,
  DROP_WINDOW_MS,
  dropCount,
  dropStage,
  type DropCue,
  type DropResult,
  EMPTY_DROP_MEMORY,
  emptyCollect,
  formatReaction,
  instantScore,
  LATE_SLACK_MS,
  newDropId,
  parseDropMessage,
  peakInWindow,
  placeOf,
  rankResults,
  reactionMs,
  resendGoInMs,
  resultJitterMs,
  resumeRun,
  savedRun,
  summarize,
  summaryWire,
  syncScore,
} from "@/lib/mosh/drop";
import { DEFAULT_SPONSOR_ID, sponsorFor, sponsorLine } from "@/lib/sponsor";
import { FESTIVAL_BRAND } from "@/lib/festival";

const cue = (o: Partial<DropCue> = {}): DropCue => ({
  id: "abcd1234",
  goInMs: 3000,
  windowMs: 10000,
  sponsorId: "demo",
  sentAt: 1_000_000,
  ...o,
});
const res = (deviceId: string, nickname: string, score: number, reaction: number | null, id = "d1aaaaaa"): DropResult => ({
  id,
  deviceId,
  nickname,
  score,
  reactionMs: reaction,
});

describe("cleanCue (topicul e public: validăm tot)", () => {
  it("un cue valid trece neschimbat, fără cheia qa", () => {
    expect(cleanCue(cue())).toEqual(cue());
    expect(cleanCue(cue())).not.toHaveProperty("qa");
  });
  it("goInMs: sub 300 ms → null; peste 30 s → 30 s", () => {
    expect(cleanCue(cue({ goInMs: 299 }))).toBeNull();
    expect(cleanCue(cue({ goInMs: 60000 }))?.goInMs).toBe(30000);
    expect(cleanCue({ ...cue(), goInMs: "3000" })).toBeNull();
  });
  it("windowMs limitat la 3–15 s; non-număr → 10 s", () => {
    expect(cleanCue(cue({ windowMs: 1000 }))?.windowMs).toBe(3000);
    expect(cleanCue(cue({ windowMs: 99999 }))?.windowMs).toBe(15000);
    expect(cleanCue({ ...cue(), windowMs: "x" })?.windowMs).toBe(DROP_WINDOW_MS);
  });
  it("id: doar [a-z0-9]{4,12}", () => {
    expect(cleanCue(cue({ id: "ab" }))).toBeNull();
    expect(cleanCue(cue({ id: "ABCD1234" }))).toBeNull();
    expect(cleanCue(cue({ id: "abcd1234abcd1" }))).toBeNull();
  });
  it("sponsorId necunoscut ca format → demo (pe fir pleacă doar id-uri, niciodată text liber)", () => {
    expect(cleanCue(cue({ sponsorId: "<script>" }))?.sponsorId).toBe("demo");
  });
  it("sentAt obligatoriu (respingem cue-urile întârziate după el)", () => {
    expect(cleanCue({ ...cue(), sentAt: undefined })).toBeNull();
    expect(cleanCue(cue({ sentAt: -5 }))).toBeNull();
  });
  it("replaces (drop-ul oprit cu R pe care îl înlocuiește): doar un id valid, diferit de al lui", () => {
    expect(cleanCue(cue({ replaces: "zzzz9999" }))).toEqual(cue({ replaces: "zzzz9999" }));
    expect(cleanCue({ ...cue(), replaces: "X" })).not.toHaveProperty("replaces");
    expect(cleanCue({ ...cue(), replaces: "abcd1234" })).not.toHaveProperty("replaces");
    expect(cleanCue({ ...cue(), replaces: 7 })).not.toHaveProperty("replaces");
  });
  it("qa doar dacă e exact true", () => {
    expect(cleanCue({ ...cue(), qa: "yes" })).not.toHaveProperty("qa");
    expect(cleanCue(cue({ qa: true }))?.qa).toBe(true);
  });
  it("gunoi → null", () => {
    for (const bad of [null, undefined, "str", [], 5]) expect(cleanCue(bad)).toBeNull();
  });
});

describe("cleanResult", () => {
  it("porecla trece prin cleanNickname; scorul 0–100 rotunjit; reacția limitată", () => {
    expect(cleanResult(res("d", "fuck", 50, 100))?.nickname).toBe("Anonim");
    expect(cleanResult(res("d", "A", 140, 1))?.score).toBe(100);
    expect(cleanResult(res("d", "A", -5, 1))?.score).toBe(0);
    expect(cleanResult(res("d", "A", 91.6, 1))?.score).toBe(92);
    expect(cleanResult(res("d", "A", 50, 99999))?.reactionMs).toBe(15000);
    expect(cleanResult(res("d", "A", 50, -9999))?.reactionMs).toBe(-300);
    expect(cleanResult({ ...res("d", "A", 50, 1), reactionMs: "x" })?.reactionMs).toBeNull();
    expect(cleanResult(res("d", "A", 50, null))?.reactionMs).toBeNull();
  });
  it("deviceId tăiat la 64; id greșit, deviceId gol sau scor lipsă → null", () => {
    expect(cleanResult(res("x".repeat(100), "A", 50, 1))?.deviceId).toHaveLength(64);
    expect(cleanResult(res("d", "A", 50, 1, "X"))).toBeNull();
    expect(cleanResult(res("", "A", 50, 1))).toBeNull();
    expect(cleanResult({ ...res("d", "A", 50, 1), score: "50" })).toBeNull();
    expect(cleanResult(null)).toBeNull();
  });
});

describe("cleanSummary", () => {
  const room = summarize("d1aaaaaa", "demo", [res("a", "Ana", 91, 310), res("b", "Bob", 95, 420), res("c", "Cris", 20, null)]);
  it("un rezultat valid al sălii trece neschimbat", () => {
    expect(cleanSummary(room)).toEqual(room);
  });
  it("jumped ≤ phones, top ≤ 3, scoruri sortate descrescător și limitate, porecle curățate", () => {
    const s = cleanSummary({
      ...room,
      phones: 4,
      jumped: 9,
      energy: 300,
      syncPct: -4,
      fastest: { nickname: "shit", ms: 99999 },
      top: [1, 2, 3, 4, 5].map((i) => ({ nickname: `N${i}`, score: 10 * i })),
      scores: [10, 95, 400, 40],
    });
    expect(s?.jumped).toBe(4);
    expect(s?.energy).toBe(100);
    expect(s?.syncPct).toBe(0);
    expect(s?.fastest).toEqual({ nickname: "Anonim", ms: 15000 });
    expect(s?.top).toHaveLength(3);
    expect(s?.scores).toEqual([100, 95, 40, 10]);
  });
  it("gunoi → null; fastest stricat → null", () => {
    expect(cleanSummary(null)).toBeNull();
    expect(cleanSummary({ ...room, id: "!" })).toBeNull();
    expect(cleanSummary({ ...room, fastest: "x" })?.fastest).toBeNull();
  });
});

describe("mesajul de pe topicul drop (un singur eveniment, cue sau rezultatul sălii)", () => {
  it("cueWire / summaryWire → parseDropMessage le recunoaște și le curăță", () => {
    expect(parseDropMessage(cueWire(cue()))).toEqual({ kind: "cue", cue: cue() });
    const room = summarize("d1aaaaaa", "demo", [res("a", "Ana", 91, 310)]);
    expect(parseDropMessage(summaryWire(room))).toEqual({ kind: "summary", summary: room });
  });
  it("tip necunoscut sau conținut invalid → null", () => {
    expect(parseDropMessage({ kind: "other", ...cue() })).toBeNull();
    expect(parseDropMessage({ kind: "cue", ...cue({ goInMs: 1 }) })).toBeNull();
    expect(parseDropMessage(null)).toBeNull();
  });
});

describe("acceptCue: id-uri idempotente, fără suprapuneri, cue-urile întârziate respinse", () => {
  const wall = 1_000_000; // cue.sentAt
  it("primul cue pornește drop-ul pe ceasul telefonului; același id (retrimiterea) nu schimbă nimic", () => {
    const a = acceptCue(EMPTY_DROP_MEMORY, cue(), 1000, wall + 200, false);
    expect(a.why).toBe("ok");
    expect(a.active).toEqual({ id: "abcd1234", sponsorId: "demo", goAt: 4000, endAt: 14000, qa: false });
    expect(a.mem).toEqual({ seen: ["abcd1234"], activeEndAt: 14000 });
    const b = acceptCue(a.mem, cue({ goInMs: 2400 }), 1600, wall + 800, false);
    expect(b.active).toBeNull();
    expect(b.why).toBe("seen");
    expect(b.mem).toBe(a.mem);
  });
  it("alt id cât rulează unul → respins; după fereastră → acceptat", () => {
    const a = acceptCue(EMPTY_DROP_MEMORY, cue(), 1000, wall, false);
    expect(acceptCue(a.mem, cue({ id: "zzzz9999" }), 5000, wall, false).why).toBe("busy");
    expect(acceptCue(a.mem, cue({ id: "zzzz9999" }), 14001, wall, false).why).toBe("ok");
  });
  it("R pe /drop, apoi D: cue-ul care numește drop-ul în curs (replaces) îl înlocuiește; altul rămâne „busy”", () => {
    const a = acceptCue(EMPTY_DROP_MEMORY, cue(), 1000, wall, false);
    const b = acceptCue(a.mem, cue({ id: "zzzz9999", replaces: "abcd1234" }), 5000, wall + 4000, false);
    expect(b.why).toBe("ok");
    expect(b.active).toMatchObject({ id: "zzzz9999", goAt: 8000, endAt: 18000 });
    expect(b.mem).toEqual({ seen: ["abcd1234", "zzzz9999"], activeEndAt: 18000 });
    // alt id în replaces (ex. un al doilea /drop deschis de altcineva) → drop-ul în curs rămâne
    expect(acceptCue(a.mem, cue({ id: "zzzz9999", replaces: "other000" }), 5000, wall + 4000, false).why).toBe("busy");
    // după fereastră, replaces nu mai contează
    expect(acceptCue(a.mem, cue({ id: "zzzz9999", replaces: "other000" }), 14001, wall + 13001, false).why).toBe("late");
    expect(acceptCue(a.mem, cue({ id: "zzzz9999", replaces: "other000", sentAt: wall + 13000 }), 14001, wall + 13001, false).why).toBe(
      "ok",
    );
  });
  it("cue întârziat (ajunge după GO-ul sălii, plus toleranța pentru ceasuri) → ignorat", () => {
    expect(acceptCue(EMPTY_DROP_MEMORY, cue(), 0, wall + 3000 + LATE_SLACK_MS + 1, false).why).toBe("late");
    expect(acceptCue(EMPTY_DROP_MEMORY, cue(), 0, wall + 3000 + LATE_SLACK_MS, false).why).toBe("ok");
    // ceasul telefonului în urmă: vârsta negativă → acceptat
    expect(acceptCue(EMPTY_DROP_MEMORY, cue(), 0, wall - 60_000, false).why).toBe("ok");
  });
  it("cue de QA: doar telefoanele în modul test îl primesc", () => {
    expect(acceptCue(EMPTY_DROP_MEMORY, cue({ qa: true }), 0, wall, false).why).toBe("qa");
    const ok = acceptCue(EMPTY_DROP_MEMORY, cue({ qa: true }), 0, wall, true);
    expect(ok.active?.qa).toBe(true);
    // un telefon în modul test primește și drop-urile normale
    expect(acceptCue(EMPTY_DROP_MEMORY, cue(), 0, wall, true).why).toBe("ok");
  });
  it("ține minte doar ultimele 20 de id-uri", () => {
    let mem = EMPTY_DROP_MEMORY;
    for (let i = 0; i < 25; i++) mem = acceptCue(mem, cue({ id: `drop${String(i).padStart(4, "0")}` }), i * 100_000, wall, false).mem;
    expect(mem.seen).toHaveLength(20);
    expect(mem.seen[0]).toBe("drop0005");
  });
});

describe("dropStage / dropCount / canJoin", () => {
  const a = { goAt: 10000, endAt: 20000 };
  it("etapele și cifra afișată", () => {
    expect([dropStage(a, 0), dropCount(a, 0)]).toEqual(["announce", 10]);
    expect([dropStage(a, 7001), dropCount(a, 7001)]).toEqual(["count", 3]);
    expect([dropStage(a, 9999), dropCount(a, 9999)]).toEqual(["count", 1]);
    expect(dropStage(a, 10000)).toBe("go");
    expect(dropStage(a, 10699)).toBe("go");
    expect([dropStage(a, 10700), dropCount(a, 10700)]).toEqual(["measure", 10]);
    expect([dropStage(a, 19999), dropCount(a, 19999)]).toEqual(["measure", 1]);
    expect(dropStage(a, 20000)).toBe("wait");
    expect(dropStage(a, 29000)).toBe("over");
  });
  it("intrarea în drop se închide cu 2 s înainte de final", () => {
    expect(canJoin(a, 17999)).toBe(true);
    expect(canJoin(a, 18000)).toBe(false);
  });
});

describe("măsurătoarea unui telefon", () => {
  it("instantScore: același 0–100 ca windowScore, pe un singur eșantion", () => {
    expect(instantScore(0)).toBe(0);
    expect(instantScore(13)).toBe(58);
    expect(instantScore(14)).toBe(63);
    expect(instantScore(40)).toBe(100);
  });
  it("reactionMs = primul eșantion cu scor ≥ 60, de la GO−300 ms până la final", () => {
    expect(reactionMs([{ t: 600, m: 20 }, { t: 800, m: 3 }, { t: 1250, m: 14 }], 1000, 11000)).toBe(250);
    expect(reactionMs([{ t: 800, m: 20 }], 1000, 11000)).toBe(-200); // a sărit înainte de zero
    expect(reactionMs([{ t: 1500, m: 13 }], 1000, 11000)).toBeNull(); // scor 58: sub prag
    expect(reactionMs([{ t: 11001, m: 30 }], 1000, 11000)).toBeNull();
    expect(reactionMs([], 1000, 11000)).toBeNull();
  });
  it("peakInWindow: cel mai mare scor dintre GO și final", () => {
    const ticks = [
      { t: 900, score: 99 },
      { t: 1000, score: 40 },
      { t: 5000, score: 85 },
      { t: 11000, score: 60 },
      { t: 11100, score: 100 },
    ];
    expect(peakInWindow(ticks, 1000, 11000)).toBe(85);
    expect(peakInWindow([], 1000, 11000)).toBe(0);
  });
});

describe("rezultatul sălii", () => {
  it("syncScore: partea reacțiilor la ±400 ms de mediană; sub 2 reacții → null", () => {
    expect(syncScore([300, 320, 350, 900])).toBe(75);
    expect(syncScore([500])).toBeNull();
    expect(syncScore([])).toBeNull();
    expect(syncScore([200, 200, 200])).toBe(100);
    expect(syncScore([-100, 250, 300])).toBe(100);
  });
  it("dedupeByDevice păstrează scorul cel mai mare al fiecărui telefon", () => {
    const d = dedupeByDevice([res("a", "Ana", 60, 100), res("a", "Ana", 91, 310), res("b", "Bob", 10, null)]);
    expect(d.map((r) => [r.deviceId, r.score])).toEqual([
      ["a", 91],
      ["b", 10],
    ]);
  });
  it("rankResults: scor descrescător, la egalitate porecla", () => {
    expect(rankResults([res("e", "Eva", 91, 1), res("b", "Bob", 95, 1), res("a", "Ana", 91, 1)]).map((r) => r.nickname)).toEqual([
      "Bob",
      "Ana",
      "Eva",
    ]);
  });
  const results = [
    res("a", "Ana", 91, 310),
    res("b", "Bob", 95, 420),
    res("c", "Cris", 20, null),
    res("a", "Ana", 60, 100), // al doilea rezultat al aceluiași telefon
    res("z", "Zed", 99, 50, "other000"), // alt drop
    res("e", "Eva", 91, -150),
  ];
  it("summarize: telefoane, câți au sărit, energia, sincronul, cel mai rapid, top 3", () => {
    const s = summarize("d1aaaaaa", "demo", results);
    expect(s).toMatchObject({ id: "d1aaaaaa", sponsorId: "demo", phones: 4, jumped: 3, energy: 74, syncPct: 67 });
    expect(s.fastest).toEqual({ nickname: "Ana", ms: 310 });
    expect(s.top).toEqual([
      { nickname: "Bob", score: 95 },
      { nickname: "Ana", score: 91 },
      { nickname: "Eva", score: 91 },
    ]);
    expect(s.scores).toEqual([95, 91, 91, 20]);
  });
  it("250 de telefoane → 200 de scoruri, dar phones 250; fără rezultate → zero curat", () => {
    const many = Array.from({ length: 250 }, (_, i) => res(`d${i}`, `N${i}`, i % 100, 300));
    const s = summarize("d1aaaaaa", "demo", many);
    expect(s.scores).toHaveLength(200);
    expect(s.phones).toBe(250);
    expect(summarize("d1aaaaaa", "demo", [])).toEqual({
      id: "d1aaaaaa",
      sponsorId: "demo",
      phones: 0,
      jumped: 0,
      energy: 0,
      syncPct: null,
      fastest: null,
      top: [],
      scores: [],
    });
  });
  it("placeOf: locul telefonului după scor; fără telefoane → null", () => {
    const s = summarize("d1aaaaaa", "demo", results);
    expect(placeOf(s, 91)).toEqual({ place: 2, of: 4 });
    expect(placeOf(s, 95)).toEqual({ place: 1, of: 4 });
    expect(placeOf(s, 20)).toEqual({ place: 4, of: 4 });
    const big = summarize("d1aaaaaa", "demo", Array.from({ length: 250 }, (_, i) => res(`d${i}`, `N${i}`, 50, 300)));
    expect(placeOf({ ...big, scores: big.scores.map(() => 60) }, 0)).toEqual({ place: 201, of: 250 });
    expect(placeOf(summarize("d1aaaaaa", "demo", []), 50)).toBeNull();
  });
  it("collectResult: alt drop → aceeași referință; același telefon păstrează scorul mai mare", () => {
    const c0 = emptyCollect("d1aaaaaa");
    expect(collectResult(c0, res("a", "Ana", 50, 1, "other000"))).toBe(c0);
    const c1 = collectResult(c0, res("a", "Ana", 50, 1));
    expect(collectResult(c1, res("a", "Ana", 40, 1))).toBe(c1);
    expect(collectResult(c1, res("a", "Ana", 70, 1)).results.a.score).toBe(70);
  });
});

describe("operatorul", () => {
  it("resendGoInMs: cât mai e până la GO; prea puțin → null (nu mai retrimitem)", () => {
    expect(resendGoInMs(10000, 1000, 150)).toBe(8850);
    expect(resendGoInMs(2000, 600, 150)).toBeNull();
  });
  it("resultJitterMs între 0 și 2999; newDropId; formatReaction", () => {
    expect(resultJitterMs(0)).toBe(0);
    expect(resultJitterMs(0.999)).toBe(2997);
    expect(resultJitterMs(1)).toBe(2999);
    expect(newDropId(() => 0)).toBe("aaaaaaaa");
    expect(newDropId()).toMatch(/^[a-z0-9]{8}$/);
    expect(formatReaction(312)).toBe("0,31 s");
    expect(formatReaction(1000)).toBe("1,00 s");
  });
  it("resumeRun: /drop reîncărcat în mijlocul drop-ului continuă cu rezultatele primite", () => {
    const c = cue({ id: "d1aaaaaa" });
    const saved = savedRun(c, 100_000, [res("a", "Ana", 91, 310), res("b", "Bob", 50, 1, "other000")]);
    expect(saved).toMatchObject({ v: 1, goAtWall: 100_000, endAtWall: 110_000, finalizeAtWall: 114_500 });
    const r = resumeRun(JSON.stringify(saved), 104_000);
    expect(r).toMatchObject({ goInMs: -4000, endInMs: 6000, finalizeInMs: 10_500 });
    expect(r?.cue).toEqual(c);
    expect(r?.results.map((x) => x.deviceId)).toEqual(["a"]);
  });
  it("resumeRun: prea târziu, gunoi sau versiune greșită → null", () => {
    const saved = savedRun(cue({ id: "d1aaaaaa" }), 100_000, []);
    expect(resumeRun(JSON.stringify(saved), 114_500 + 3001)).toBeNull();
    expect(resumeRun(JSON.stringify(saved), 116_000)?.finalizeInMs).toBe(0);
    expect(resumeRun("{", 0)).toBeNull();
    expect(resumeRun(null, 0)).toBeNull();
    expect(resumeRun(JSON.stringify({ ...saved, v: 2 }), 100_000)).toBeNull();
  });
});

describe("sponsorul (doar un placeholder neutru)", () => {
  it("implicit „Sponsor demo”; id necunoscut → demo; linia de pe ecrane", () => {
    expect(sponsorFor(undefined).name).toBe("Sponsor demo");
    expect(sponsorFor("xyz").id).toBe(DEFAULT_SPONSOR_ID);
    expect(sponsorLine(sponsorFor("demo"))).toBe("Drop-ul nopții, adus de Sponsor demo");
    expect(sponsorLine(sponsorFor("demo"))).not.toContain(FESTIVAL_BRAND.name);
  });
});
