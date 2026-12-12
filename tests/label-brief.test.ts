// F4 /label: cererea spre Claude (doar cifre, piesele ca #1…#n), filtrul pe răspuns, șablonul fără AI, clientul
// care nu aruncă, agregatele din view și polling-ul care tace cât tab-ul e ascuns. Date fictive, fără apeluri plătite.
import { afterEach, describe, expect, it, vi } from "vitest";
import { BriefSong as BriefSongSchema, BRIEF_TEXT_MAX, type BriefSong, cleanBrief, type LabelBrief, LabelBriefRequest } from "@/lib/ai/labelBriefSchema";
import {
  aggResult,
  briefFingerprint,
  briefInput,
  confidenceOf,
  createPoller,
  currentSet,
  fillSongRefs,
  labelQaMode,
  loadSongHeat,
  parseAggRows,
  playOrder,
  rankSongs,
  readCachedBrief,
  realEnough,
  requestLabelBrief,
  type SongHeatAgg,
  templateBrief,
} from "@/lib/labelBrief";

const T = Date.UTC(2026, 11, 12, 20, 0, 0);
const agg = (i: number, o: Partial<SongHeatAgg> = {}): SongHeatAgg => ({
  key: `artist test|piesa test ${i}`,
  artist: "Artist Test",
  title: `Piesa Test ${i}`,
  phones: 4,
  avg: 50,
  peak: 80,
  seconds: 120,
  firstAt: T + i * 240_000,
  lastAt: T + i * 240_000 + 200_000,
  ...o,
});
const song = (idx: number, o: Partial<BriefSong> = {}): BriefSong => ({ idx, phones: 4, avg: 50, peak: 80, seconds: 120, ...o });
const SONGS3 = [song(1, { avg: 48.5 }), song(2, { avg: 71.2, peak: 91 }), song(3, { avg: 55 })];
const GOOD: LabelBrief = {
  bestSongIdx: 2,
  insights: ["#2 a ridicat pit-ul: media 71,2 din 100.", "#1 a pornit mai jos (48,5).", "Eșantion mic: 4 telefoane pe piesă."],
  setlistMove: "Mută #2 spre final, ca vârf al setului.",
  sponsorMomentIdx: 2,
};

afterEach(() => {
  vi.useRealTimers();
});

describe("LabelBriefRequest (ce pleacă la Claude)", () => {
  it("doar cifre, piesele ca #1…#n în ordine; orice cheie în plus → invalid", () => {
    expect(LabelBriefRequest.safeParse({ songs: SONGS3 }).success).toBe(true);
    const bad = [
      { songs: Array.from({ length: 31 }, (_, i) => song(i + 1)) },
      { songs: [song(1), song(1)] },
      { songs: [song(1), song(3)] },
      { songs: [song(2), song(1)] },
      { songs: [] },
      { songs: [{ ...song(1), title: "Piesa Test 1" }] },
      { songs: [{ ...song(1), artist: "Artist Test" }] },
      { songs: SONGS3, deviceId: "k3j9x2ab" },
      { songs: SONGS3, nickname: "Ana" },
      { songs: [song(1, { avg: 101 })] },
      { songs: [song(1, { phones: 0 })] },
      { songs: [song(1, { peak: 70.5 })] },
      { songs: [{ ...song(1), seconds: "120" }] },
    ];
    for (const b of bad) expect(LabelBriefRequest.safeParse(b).success).toBe(false);
  });
});

describe("cleanBrief (ce primim de la Claude)", () => {
  it("valid → același raport", () => {
    expect(cleanBrief(GOOD, 3)).toEqual(GOOD);
  });

  it("indici în afara setului, prea puține texte, #k inventat sau afirmații fără date → null", () => {
    expect(cleanBrief({ ...GOOD, bestSongIdx: 9 }, 3)).toBeNull();
    expect(cleanBrief({ ...GOOD, sponsorMomentIdx: 0 }, 3)).toBeNull();
    expect(cleanBrief({ ...GOOD, bestSongIdx: 1.5 }, 3)).toBeNull();
    expect(cleanBrief({ ...GOOD, insights: GOOD.insights.slice(0, 2) }, 3)).toBeNull();
    expect(cleanBrief({ ...GOOD, insights: ["a", " ", "b"] }, 3)).toBeNull();
    expect(cleanBrief({ ...GOOD, setlistMove: "  " }, 3)).toBeNull();
    expect(cleanBrief({ ...GOOD, insights: ["#7 a fost cea mai tare.", "b", "c"] }, 3)).toBeNull();
    for (const claim of ["Merge pe Spotify.", "Are mii de streamuri.", "Vânzările cresc.", "Fără alcool."])
      expect(cleanBrief({ ...GOOD, setlistMove: claim }, 3)).toBeNull();
    for (const junk of [null, "x", 3, {}, { ...GOOD, insights: "a" }]) expect(cleanBrief(junk, 3)).toBeNull();
  });

  it("română obișnuită trece: „având”/„avându-l” nu sunt vânzări; vânzările adevărate tot cad", () => {
    const ok = [
      { ...GOOD, insights: ["#2 a ridicat pit-ul, având cea mai mare medie (71,2).", GOOD.insights[1], GOOD.insights[2]] },
      { ...GOOD, setlistMove: "Mută #2 spre final, avându-l ca vârf al setului." },
      { ...GOOD, setlistMove: "Avand media 71,2, #2 merită mutată spre final." },
    ];
    for (const b of ok) expect(cleanBrief(b, 3)).not.toBeNull();
    for (const claim of ["Biletele s-au vândut repede.", "Vânzările cresc după #2.", "Piesa se vinde bine: vânzări mari.", "Vând merch după #2."])
      expect(cleanBrief({ ...GOOD, setlistMove: claim }, 3)).toBeNull();
  });

  it("4 texte → primele 3; un text lung se taie la 160 cu „…”", () => {
    const long = "a".repeat(300);
    const r = cleanBrief({ ...GOOD, insights: [long, "b", "c", "d"] }, 3)!;
    expect(r.insights).toHaveLength(3);
    expect(r.insights[0].length).toBeLessThanOrEqual(BRIEF_TEXT_MAX);
    expect(r.insights[0].endsWith("…")).toBe(true);
    expect(r.insights.slice(1)).toEqual(["b", "c"]);
  });
});

describe("templateBrief (raportul fără AI, instant)", () => {
  const all = (b: LabelBrief) => [...b.insights, b.setlistMove];

  it("o piesă: comparația și ordinea așteaptă mai multe piese", () => {
    const b = templateBrief([song(1, { avg: 72.4, phones: 3 })]);
    expect(b.bestSongIdx).toBe(1);
    expect(b.sponsorMomentIdx).toBe(1);
    expect(b.insights[0]).toBe("#1 a ridicat pit-ul cel mai tare: media 72,4 din 100, pe 3 telefoane.");
    expect(b.insights[1]).toContain("O singură piesă");
    expect(b.setlistMove).toContain("cel puțin 3 piese");
  });

  it("cea mai bună = media cea mai mare; la egalitate, mai multe telefoane; sponsorul = vârful cel mai mare", () => {
    const b = templateBrief([song(1, { avg: 70, phones: 9 }), song(2, { avg: 70, phones: 4, peak: 97 }), song(3, { avg: 60 })]);
    expect(b.bestSongIdx).toBe(1);
    expect(b.sponsorMomentIdx).toBe(2);
    expect(b.setlistMove).toContain("Mută #1 spre final");
    expect(b.insights[2]).toContain("Eșantion mic");
  });

  it("piesa cea mai bună e deja în ultima treime → „Păstrează”; cu ≥ 10 telefoane, fără „Eșantion mic”", () => {
    const b = templateBrief([song(1, { avg: 40, phones: 12 }), song(2, { avg: 50, phones: 15 }), song(3, { avg: 80, phones: 20, peak: 99 })]);
    expect(b.bestSongIdx).toBe(3);
    expect(b.setlistMove.startsWith("Păstrează #3")).toBe(true);
    expect(all(b).join(" ")).not.toContain("Eșantion mic");
    expect(b.insights[1]).toBe("Față de media setului (56,7), #3 e cu 23,3 puncte peste.");
  });

  it("orice set de date: trece prin cleanBrief, fiecare text ≤ 160, fără titluri", () => {
    const sets = [[song(1)], SONGS3, Array.from({ length: 30 }, (_, i) => song(i + 1, { avg: (i * 37) % 101, phones: 1 + i, peak: (i * 53) % 101 }))];
    for (const s of sets) {
      const b = templateBrief(s);
      expect(cleanBrief(b, s.length)).toEqual(b);
      for (const t of all(b)) expect(t.length).toBeLessThanOrEqual(BRIEF_TEXT_MAX);
    }
  });
});

describe("briefInput / playOrder: titlurile rămân pe laptop", () => {
  it("indici în ordinea în care s-au cântat; în cerere doar cifre", () => {
    const rows = [agg(3, { avg: 61.25 }), agg(1), agg(2, { phones: 7 })]; // amestecate
    const order = playOrder(rows);
    expect(order.map((s) => [s.idx, s.title])).toEqual([
      [1, "Piesa Test 1"],
      [2, "Piesa Test 2"],
      [3, "Piesa Test 3"],
    ]);
    const input = briefInput(order);
    expect(input.songs).toEqual([song(1), song(2, { phones: 7 }), song(3, { avg: 61.3 })]);
    expect(input.titles).toEqual({ 1: "Piesa Test 1", 2: "Piesa Test 2", 3: "Piesa Test 3" });
    const s = JSON.stringify(input.songs);
    for (const bad of ["Piesa", "Artist", "artist test"]) expect(s).not.toContain(bad);
  });

  it("peste 30 de piese: ultimele 30, renumerotate 1…30, cu titlurile aliniate", () => {
    const order = playOrder(Array.from({ length: 35 }, (_, i) => agg(i + 1)));
    expect(order).toHaveLength(30);
    expect(order[0]).toMatchObject({ idx: 1, title: "Piesa Test 6" });
    expect(order[29]).toMatchObject({ idx: 30, title: "Piesa Test 35" });
    const input = briefInput(order);
    expect(input.songs.map((x) => x.idx)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(input.titles[30]).toBe("Piesa Test 35");
    expect(LabelBriefRequest.safeParse({ songs: input.songs }).success).toBe(true);
  });

  it("amprenta se schimbă doar când se schimbă cifrele", () => {
    expect(briefFingerprint(SONGS3)).toBe(briefFingerprint(SONGS3.map((x) => ({ ...x }))));
    expect(briefFingerprint(SONGS3)).not.toBe(briefFingerprint([...SONGS3.slice(0, 2), song(3, { avg: 56 })]));
  });
});

describe("fillSongRefs", () => {
  it("#k → „Titlu” când îl știm; restul rămâne", () => {
    const titles = { 1: "Piesa A", 2: "Piesa B" };
    expect(fillSongRefs("#2 bate #1", titles)).toBe("„Piesa B” bate „Piesa A”");
    expect(fillSongRefs("#12 și #9", titles)).toBe("#12 și #9");
  });
});

describe("requestLabelBrief (clientul, fără să arunce)", () => {
  const json = (status: number, body: unknown) =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("cererea are exact { songs } cu cifre: fără titluri, artiști sau porecle", async () => {
    const order = playOrder([agg(1, { avg: 48.5 }), agg(2, { avg: 71.2, peak: 91 }), agg(3, { avg: 55 })]);
    const input = briefInput(order);
    let sent = "";
    const fetchImpl = vi.fn(async (_u: string, init?: RequestInit) => {
      sent = String(init?.body);
      return json(200, GOOD);
    });
    const r = await requestLabelBrief(input.songs, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(r).toEqual({ source: "ai", brief: GOOD });
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/label-brief");
    expect(JSON.parse(sent)).toEqual({
      songs: [
        { idx: 1, phones: 4, avg: 48.5, peak: 80, seconds: 120 },
        { idx: 2, phones: 4, avg: 71.2, peak: 91, seconds: 120 },
        { idx: 3, phones: 4, avg: 55, peak: 80, seconds: 120 },
      ],
    });
    for (const bad of ["Piesa Test", "Artist Test", "artist test", "Ana", "deviceId", "nickname", "title", "artist"]) expect(sent).not.toContain(bad);
  });

  it("422, 500, HTML, rețea picată, timeout sau un raport invalid → șablonul local", async () => {
    const cases: (() => Promise<Response>)[] = [
      async () => json(422, { error: "refusal", message: "x" }),
      async () => json(500, { error: "server", message: "x" }),
      async () => new Response("<html>eroare</html>", { status: 200, headers: { "content-type": "text/html" } }),
      async () => {
        throw new TypeError("Failed to fetch");
      },
      () => new Promise<Response>(() => {}),
      async () => json(200, { ...GOOD, bestSongIdx: 9 }),
    ];
    for (const c of cases) {
      const r = await requestLabelBrief(SONGS3, { fetchImpl: c as unknown as typeof fetch, timeoutMs: 30 });
      expect(r).toEqual({ source: "template", brief: templateBrief(SONGS3) });
    }
  });
});

describe("agregatele din view (song_heat_agg)", () => {
  it("parseAggRows: cifre și ca text (numeric din Postgres), limitate; rândurile stricate dispar", () => {
    const rows = parseAggRows([
      { song_key: "a|x", artist: "Artist Test", title: "Piesa Test", phones: "3", avg_mean: "72.4", peak: 91, avg_seconds: 140, first_at: "2026-12-12T20:00:00Z", last_at: "2026-12-12T20:04:00Z" },
      { song_key: "a|y", artist: "", title: "Alta", phones: 2, avg_mean: 140, peak: 300, avg_seconds: -5, first_at: null, last_at: "x" },
      { song_key: "a|z", artist: "A", title: "", phones: 5, avg_mean: 50 },
      { song_key: "a|w", artist: "A", title: "Zero", phones: 0, avg_mean: 50 },
      null,
      "x",
      [null],
    ]);
    expect(rows).toEqual([
      { key: "a|x", artist: "Artist Test", title: "Piesa Test", phones: 3, avg: 72.4, peak: 91, seconds: 140, firstAt: Date.UTC(2026, 11, 12, 20, 0), lastAt: Date.UTC(2026, 11, 12, 20, 4) },
      { key: "a|y", artist: "", title: "Alta", phones: 2, avg: 100, peak: 100, seconds: 0, firstAt: 0, lastAt: 0 },
    ]);
    expect(parseAggRows(null)).toEqual([]);
    expect(parseAggRows({ rows: [] })).toEqual([]);
  });

  it("aggResult: view-ul lipsă (SQL nerulat) → not_ready; altă eroare → error", () => {
    expect(aggResult({ data: null, error: { code: "PGRST205", message: "Could not find the table 'public.song_heat_agg'" }, status: 404 })).toEqual({ status: "not_ready" });
    expect(aggResult({ data: null, error: { code: "42P01", message: 'relation "public.song_heat_agg" does not exist' } })).toEqual({ status: "not_ready" });
    expect(aggResult({ data: null, error: { code: "XX000", message: "boom" }, status: 500 })).toEqual({ status: "error" });
    expect(aggResult({ data: [], error: null })).toEqual({ status: "ok", songs: [] });
  });

  it("loadSongHeat: fără Supabase → not_ready; view-ul după comutatorul de teste; agățat → error", async () => {
    expect(await loadSongHeat(null, false)).toEqual({ status: "not_ready" });
    const views: string[] = [];
    const q = (view: string) => {
      views.push(view);
      return Promise.resolve({ data: [], error: null });
    };
    await loadSongHeat(q, false);
    await loadSongHeat(q, true);
    expect(views).toEqual(["song_heat_agg", "song_heat_agg_all"]);
    expect(await loadSongHeat(() => new Promise(() => {}), false, 20)).toEqual({ status: "error" });
    expect(
      await loadSongHeat(() => {
        throw new TypeError("Failed to fetch");
      }, false),
    ).toEqual({ status: "error" });
  });

  it("clasament: media, apoi telefoanele, apoi ordinea; intrarea rămâne neschimbată", () => {
    const order = playOrder([agg(1, { avg: 60, phones: 3 }), agg(2, { avg: 80 }), agg(3, { avg: 60, phones: 9 })]);
    const copy = JSON.stringify(order);
    expect(rankSongs(order).map((s) => s.idx)).toEqual([2, 3, 1]);
    expect(JSON.stringify(order)).toBe(copy);
  });

  it("currentSet: piesele artistului care a început ultima piesă (raportul e pe un singur set)", () => {
    const a = agg(1, { key: "artist unu|p1", artist: "Artist Unu" });
    const b = agg(2, { key: "artist doi|p2", artist: "Artist Doi" });
    const c = agg(3, { key: "artist unu|p3", artist: "Artist Unu" });
    expect(currentSet([c, b, a]).map((s) => s.key)).toEqual(["artist unu|p3", "artist unu|p1"]);
    expect(currentSet([a, b]).map((s) => s.key)).toEqual(["artist doi|p2"]);
    const noArtist = [agg(4, { key: "|p4", artist: "" }), agg(5, { key: "|p5", artist: "" })];
    expect(currentSet(noArtist)).toHaveLength(2);
    expect(currentSet([])).toEqual([]);
  });

  it("confidenceOf și realEnough (cardurile simulate apar sub 3 piese cu ≥ 2 telefoane)", () => {
    expect([0, 2, 3, 9, 10].map(confidenceOf)).toEqual(["slab", "slab", "orientativ", "orientativ", "solid"]);
    expect(realEnough([agg(1, { phones: 2 }), agg(2, { phones: 2 }), agg(3, { phones: 5 })])).toBe(true);
    expect(realEnough([agg(1, { phones: 2 }), agg(2, { phones: 1 }), agg(3, { phones: 5 })])).toBe(false);
    expect(realEnough([agg(1), agg(2)])).toBe(false);
  });
});

describe("readCachedBrief (proiectorul nu rămâne gol)", () => {
  it("raportul salvat se citește înapoi; gunoiul → null", () => {
    const c = { at: T, source: "ai", brief: GOOD, titles: { 1: "A", 2: "B", 3: "C" }, songs: SONGS3, fp: briefFingerprint(SONGS3), qa: false };
    expect(readCachedBrief(JSON.stringify(c))).toEqual(c);
    expect(readCachedBrief(null)).toBeNull();
    expect(readCachedBrief("{")).toBeNull();
    expect(readCachedBrief(JSON.stringify({ ...c, brief: { ...GOOD, bestSongIdx: 7 } }))).toBeNull();
    expect(readCachedBrief(JSON.stringify({ ...c, source: "x" }))).toBeNull();
  });
});

describe("labelQaMode (proiectorul)", () => {
  it("doar ?qa din URL-ul paginii: nu moștenește și nu scrie bpw.qa, deci /label de la demo e pe datele reale", () => {
    const setItem = vi.fn();
    const removeItem = vi.fn();
    vi.stubGlobal("localStorage", { getItem: () => "1", setItem, removeItem }); // laptopul ține minte modul test
    expect(labelQaMode("")).toBe(false);
    expect(labelQaMode("?min=60")).toBe(false);
    expect(labelQaMode("?qa")).toBe(true);
    expect(labelQaMode("?qa=1")).toBe(true);
    expect(labelQaMode("?qa=0")).toBe(false);
    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("createPoller (la 3 s, doar cât tab-ul e vizibil)", () => {
  it("pornește imediat, repetă după fiecare răspuns, tace ascuns, revine la kick, se oprește la false", async () => {
    vi.useFakeTimers();
    let visible = true;
    let answer: boolean | void = undefined;
    const run = vi.fn(async () => answer);
    const p = createPoller({ run, everyMs: 3000, visible: () => visible, setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) });
    p.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(run).toHaveBeenCalledTimes(2);
    visible = false;
    await vi.advanceTimersByTimeAsync(12_000);
    expect(run).toHaveBeenCalledTimes(2); // cel programat deja vede tab-ul ascuns și nu mai cere nimic
    visible = true;
    p.kick();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(3);
    answer = false; // ex. SQL-ul nerulat: ne oprim
    await vi.advanceTimersByTimeAsync(3000);
    await vi.advanceTimersByTimeAsync(9000);
    expect(run).toHaveBeenCalledTimes(4);
    p.kick(); // oprit de run: kick nu-l repornește, doar start
    await vi.advanceTimersByTimeAsync(3000);
    expect(run).toHaveBeenCalledTimes(4);
    p.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(5);
    p.stop();
    await vi.advanceTimersByTimeAsync(9000);
    expect(run).toHaveBeenCalledTimes(5);
  });

  it("două kick-uri sau un kick cât o cerere e în zbor nu dublează cererile; run care aruncă nu oprește nimic", async () => {
    vi.useFakeTimers();
    let release: () => void = () => {};
    const run = vi.fn(() => new Promise<void>((res) => (release = res)));
    const p = createPoller({ run, everyMs: 3000, visible: () => true, setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) });
    p.start();
    p.kick();
    p.kick();
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).toHaveBeenCalledTimes(1);
    release();
    await vi.advanceTimersByTimeAsync(3000);
    expect(run).toHaveBeenCalledTimes(2);
    const boom = vi.fn(async () => {
      throw new Error("x");
    });
    const q = createPoller({ run: boom, everyMs: 3000, visible: () => true, setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) });
    q.start();
    await vi.advanceTimersByTimeAsync(6000);
    expect(boom).toHaveBeenCalledTimes(3);
    q.stop();
  });
});

// /privacy (lib/privacy.ts): rândul raportului descrie fiecare cifră trimisă la Claude (ca rândurile AI de pe main).
describe("/privacy: rândul raportului pentru artist", () => {
  it("fiecare câmp din cerere e descris; fără titluri, nume sau id-uri; nesalvat pe server", async () => {
    const { DATA_MAP } = await import("@/lib/privacy");
    const r = DATA_MAP.find((x) => /^Raportul pentru artist/.test(x.what));
    expect(r).toBeDefined();
    const t = Object.values(r!).join(" ");
    const WORDS: Record<string, string> = { idx: "#1, #2", phones: "telefoane", avg: "medie", peak: "vârf", seconds: "secunde" };
    expect(Object.keys(BriefSongSchema.shape).sort()).toEqual(Object.keys(WORDS).sort()); // câmp nou → descrie-l în DATA_MAP
    expect(Object.keys(LabelBriefRequest.shape)).toEqual(["songs"]);
    for (const w of [...Object.values(WORDS), "Claude", "fără titluri, nume sau id-uri", "nu le salvăm"]) expect(t).toContain(w);
  });
});
