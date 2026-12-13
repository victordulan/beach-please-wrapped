// Juriul: „36 din 40 de poze cad pe ore în care cântau mai multe scene”. Concertul e o estimare:
// pe ecranul de confirmare arătăm, la fiecare set, ce mai cânta atunci pe altă scenă, iar un tap mută pozele acolo.
import { describe, expect, it } from "vitest";
import { ambiguousMediaCount, makeTimetable, matchFromTimes, MIN_SET_MINUTES, setAlternatives, SLOTS } from "@/lib/timetable";
import { applyEdits, applySwaps } from "@/lib/wrapped/flow";
import type { SetSlot } from "@/lib/types";

const at = (s: string) => new Date(s);
// Sloturi de test (nu programul real): A pe main 22:00–23:30, B pe essence 22:30–23:30, D pe a treia scenă 23:00–00:00.
const A: SetSlot = { id: "A", artist: "Artist A", stageId: "main", day: 2, start: "2026-07-09T22:00:00+03:00", end: "2026-07-09T23:30:00+03:00", confidence: "high" };
const B: SetSlot = { id: "B", artist: "Artist B", stageId: "essence", day: 2, start: "2026-07-09T22:30:00+03:00", end: "2026-07-09T23:30:00+03:00", confidence: "high" };
const D: SetSlot = { id: "D", artist: "Artist D", stageId: "third", day: 2, start: "2026-07-09T23:00:00+03:00", end: "2026-07-10T00:00:00+03:00", confidence: "high" };
// E: tot pe main, după A (aceeași scenă nu e „altă scenă”)
const E: SetSlot = { id: "E", artist: "Artist E", stageId: "main", day: 2, start: "2026-07-09T23:30:00+03:00", end: "2026-07-10T00:30:00+03:00", confidence: "high" };
const tt = makeTimetable([A, B, D, E]);

const m = (id: string, iso: string) => ({ id, capturedAt: at(iso) });
const gallery = [
  m("p1", "2026-07-09T22:10:00+03:00"), // doar A
  m("p2", "2026-07-09T22:40:00+03:00"), // A sau B
  m("p3", "2026-07-09T22:50:00+03:00"), // A sau B
  m("p4", "2026-07-09T23:10:00+03:00"), // A, B sau D
];

describe("matchFromTimes", () => {
  it("prima și ultima poză + minutele, cu plafonul de jos MIN_SET_MINUTES (ca matchMedia)", () => {
    const x = matchFromTimes(A, [
      { id: "b", t: at("2026-07-09T22:50:00+03:00").getTime() },
      { id: "a", t: at("2026-07-09T22:10:00+03:00").getTime() },
    ]);
    expect(x.slotId).toBe("A");
    expect(x.mediaIds).toEqual(["a", "b"]);
    expect(x.firstAt.toISOString()).toBe(at("2026-07-09T22:10:00+03:00").toISOString());
    expect(x.minutes).toBe(40);
    expect(matchFromTimes(A, [{ id: "a", t: 0 }]).minutes).toBe(MIN_SET_MINUTES);
  });
  it("dă același rezultat ca matchMedia pe aceleași poze", () => {
    const [fromMatch] = tt.matchMedia(gallery.slice(0, 1));
    expect(matchFromTimes(A, [{ id: "p1", t: gallery[0].capturedAt.getTime() }])).toEqual(fromMatch);
  });
});

describe("setAlternatives", () => {
  const [matchA] = tt.matchMedia(gallery);
  it("toate pozele merg pe scena principală (A), dar B și D cântau și ele", () => {
    expect(tt.matchMedia(gallery).map((x) => x.slotId)).toEqual(["A"]);
    const alts = setAlternatives(matchA, gallery, tt.slotsAt);
    expect(alts.map((a) => a.slot.id)).toEqual(["B", "D"]); // B are mai multe poze în comun
    expect(alts[0].mediaIds).toEqual(["p2", "p3", "p4"]);
    expect(alts[1].mediaIds).toEqual(["p4"]);
  });
  it("doar alte scene și doar seturi care chiar cântau (fără toleranță)", () => {
    // 23:35: A s-a terminat la 23:30 (doar toleranță), E cântă pe aceeași scenă, D cântă pe altă scenă
    const late = [m("q1", "2026-07-09T23:35:00+03:00")];
    const [x] = tt.matchMedia(late);
    expect(x.slotId).toBe("E");
    expect(setAlternatives(x, late, tt.slotsAt).map((a) => a.slot.id)).toEqual(["D"]);
  });
  it("un set ales din lineup (fără poze) n-are alternative", () => {
    expect(setAlternatives({ ...matchA, mediaIds: [] }, gallery, tt.slotsAt)).toEqual([]);
  });
  it("poze fără oră sau lipsă din galerie sunt ignorate", () => {
    expect(setAlternatives({ ...matchA, mediaIds: ["nu-exista"] }, gallery, tt.slotsAt)).toEqual([]);
    expect(setAlternatives(matchA, [{ id: "p2", capturedAt: null }], tt.slotsAt)).toEqual([]);
  });
});

describe("ambiguousMediaCount", () => {
  it("numără pozele de la ore în care cântau cel puțin două scene", () => {
    expect(ambiguousMediaCount(gallery, tt.slotsAt)).toBe(3);
    expect(ambiguousMediaCount([...gallery, { id: "x", capturedAt: null }], tt.slotsAt)).toBe(3);
  });
  it("programul real: o oră de vârf are mai multe scene", () => {
    // orice slot de pe o scenă secundară se suprapune cu ceva de pe alta (festival cu 3 scene)
    const second = SLOTS.find((s) => s.stageId !== SLOTS[0].stageId && SLOTS.some((o) => o.stageId !== s.stageId && o.start < s.end && s.start < o.end))!;
    const mid = new Date((new Date(second.start).getTime() + new Date(second.end).getTime()) / 2);
    const overlapping = SLOTS.some((o) => o.stageId !== second.stageId && new Date(o.start) <= mid && mid <= new Date(o.end));
    expect(ambiguousMediaCount([{ id: "r", capturedAt: mid }])).toBe(overlapping ? 1 : 0);
  });
});

describe("applySwaps", () => {
  const matches = tt.matchMedia(gallery);
  it("fără schimbări, seturile rămân identice", () => {
    expect(applySwaps(matches, {}, gallery)).toEqual(matches);
  });
  it("A → B: pozele din timpul lui B trec la B, restul rămân la A; minutele se recalculează", () => {
    const out = applySwaps(matches, { A: B }, gallery);
    expect(out.map((x) => x.slotId)).toEqual(["A", "B"]);
    const a = out.find((x) => x.slotId === "A")!;
    const b = out.find((x) => x.slotId === "B")!;
    expect(a.mediaIds).toEqual(["p1"]);
    expect(a.minutes).toBe(MIN_SET_MINUTES);
    expect(b.mediaIds).toEqual(["p2", "p3", "p4"]);
    expect(b.stageId).toBe("essence");
    expect(b.artist).toBe("Artist B");
    expect(b.firstAt.toISOString()).toBe(at("2026-07-09T22:40:00+03:00").toISOString());
    expect(b.minutes).toBe(30);
  });
  it("toate pozele mutate → setul vechi dispare", () => {
    const only = gallery.slice(1, 3);
    const out = applySwaps(tt.matchMedia(only), { A: B }, only);
    expect(out.map((x) => x.slotId)).toEqual(["B"]);
  });
  it("se unește cu un set găsit deja la ținta schimbării", () => {
    const g = [...gallery, m("p5", "2026-07-09T23:40:00+03:00")]; // D (E e pe main... dar E cântă 23:30–00:30)
    const base = tt.matchMedia(g);
    const target = base.find((x) => x.slotId === "E")!;
    expect(target.mediaIds).toEqual(["p5"]);
    const out = applySwaps(base, { A: D }, g);
    // în timpul lui D (23:00–00:00) e doar p4 din A
    expect(out.find((x) => x.slotId === "D")!.mediaIds).toEqual(["p4"]);
    const out2 = applySwaps(base, { E: D }, g);
    expect(out2.find((x) => x.slotId === "D")!.mediaIds).toEqual(["p5"]);
    const out3 = applySwaps(applySwaps(base, { E: D }, g), { A: D }, g);
    expect(out3.find((x) => x.slotId === "D")!.mediaIds).toEqual(["p4", "p5"]);
    expect(out3.find((x) => x.slotId === "D")!.minutes).toBe(30);
  });
  it("o țintă fără nicio poză în timpul ei nu schimbă nimic; setul la el însuși la fel", () => {
    expect(applySwaps(matches, { A: E }, gallery)).toEqual(matches);
    expect(applySwaps(matches, { A }, gallery)).toEqual(matches);
    expect(applySwaps(matches, { Z: B }, gallery)).toEqual(matches);
  });
  it("rezultatul rămâne în ordine cronologică", () => {
    const out = applySwaps(matches, { A: B }, gallery);
    const ts = out.map((x) => x.firstAt.getTime());
    expect([...ts].sort((p, q) => p - q)).toEqual(ts);
  });
});

describe("applyEdits cu schimbări de scenă", () => {
  const matches = tt.matchMedia(gallery);
  it("ordinea: scoate ce a debifat, apoi mută, apoi adaugă din lineup fără dubluri", () => {
    const out = applyEdits(matches, new Set(), [B, D], { A: B }, gallery);
    expect(out.map((x) => x.slotId)).toEqual(["A", "B", "D"]);
    // B vine din pozele mutate, nu din lineup (ar fi avut 60 de minute, fără poze)
    expect(out.find((x) => x.slotId === "B")!.mediaIds).toEqual(["p2", "p3", "p4"]);
    expect(out.find((x) => x.slotId === "D")!.mediaIds).toEqual([]);
  });
  it("un set debifat nu se mai mută", () => {
    expect(applyEdits(matches, new Set(["A"]), [], { A: B }, gallery)).toEqual([]);
  });
  it("fără schimbări, semnătura veche merge la fel", () => {
    expect(applyEdits(matches, new Set(), [])).toEqual(matches);
  });
});
