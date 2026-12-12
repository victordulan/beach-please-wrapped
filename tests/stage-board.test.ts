// #29: clasamentul și recordul serii de pe /stage supraviețuiesc unui reload (localStorage, cheia nopții curente).
import { describe, expect, it } from "vitest";
import {
  boardKey,
  type BoardStorage,
  emptyBoard,
  loadBoard,
  NIGHT_ENDS_AT_HOUR,
  nightKey,
  resetBoard,
  saveBoard,
  STAGE_BOARD_KEEP,
  STAGE_BOARD_PREFIX,
  type StageBoard,
  type StageLeader,
  topLeaders,
} from "@/lib/stageBoard";

/** localStorage în memorie (testele rulează în node). */
class MemStorage implements BoardStorage {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.has(k) ? (this.m.get(k) as string) : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

/** Storage care aruncă peste tot (Safari privat, cotă plină, localStorage blocat). */
const broken: BoardStorage = {
  get length(): number {
    throw new Error("blocked");
  },
  key() {
    throw new Error("blocked");
  },
  getItem() {
    throw new Error("blocked");
  },
  setItem() {
    throw new Error("QuotaExceededError");
  },
  removeItem() {
    throw new Error("blocked");
  },
};

// ora locală (testele rulează cu TZ=UTC, dar constructorul local și citirea locală se potrivesc oricum)
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const L = (deviceId: string, best: number, nickname = `Porecla ${deviceId}`): StageLeader => ({
  deviceId,
  nickname,
  best,
  song: null,
});
const SONG = { artist: "Artist demo", title: "Melodie demo", startedAt: at(12, 22) };

function fullBoard(): StageBoard {
  return {
    leaders: [L("d1", 88, "Mihaela Ionescu1"), L("d2", 97, "Alexandra-Ionela"), { ...L("d3", 91), song: SONG }, L("d4", 64), L("d5", 75), L("d6", 52)],
    record: 77,
    hidden: ["rau"],
  };
}

describe("nightKey: noaptea locală, ca ziua de festival (se termină la 08:00)", () => {
  it("seara și după miezul nopții, până la 07:59, e aceeași noapte", () => {
    expect(NIGHT_ENDS_AT_HOUR).toBe(8);
    expect(nightKey(at(12, 23))).toBe("2026-12-12");
    expect(nightKey(at(13, 3))).toBe("2026-12-12");
    expect(nightKey(at(13, 7, 59))).toBe("2026-12-12");
  });
  it("de la 08:00 începe noaptea următoare; ziua cu o cifră are zero în față", () => {
    expect(nightKey(at(13, 8))).toBe("2026-12-13");
    expect(nightKey(new Date(2026, 0, 2, 12))).toBe("2026-01-02");
    expect(nightKey(new Date(2026, 0, 1, 2))).toBe("2025-12-31");
  });
  it("cheia din localStorage conține noaptea", () => {
    expect(boardKey("2026-12-12")).toBe(`${STAGE_BOARD_PREFIX}2026-12-12`);
  });
});

describe("salvare → reload → același top", () => {
  it("topul, recordul și ascunșii revin identic după reload", () => {
    const s = new MemStorage();
    const b = fullBoard();
    expect(saveBoard(s, b, at(12, 23))).toBe(true);
    const back = loadBoard(s, at(12, 23, 1));
    expect(topLeaders(back.leaders)).toEqual(topLeaders(b.leaders));
    expect(topLeaders(back.leaders).map((l) => l.best)).toEqual([97, 91, 88, 75, 64]);
    expect(back.leaders.find((l) => l.deviceId === "d3")?.song).toEqual(SONG);
    expect(back.record).toBe(77);
    expect(back.hidden).toEqual(["rau"]);
  });
  it("după miezul nopții e tot aceeași noapte: topul rămâne", () => {
    const s = new MemStorage();
    saveBoard(s, fullBoard(), at(12, 23));
    expect(topLeaders(loadBoard(s, at(13, 4)).leaders).map((l) => l.deviceId)).toEqual(["d2", "d3", "d1", "d5", "d4"]);
  });
  it("topLeaders: cei mai buni 5, descrescător; la egalitate rămâne ordinea în care au venit", () => {
    const t = topLeaders([L("a", 50), L("b", 90), L("c", 50), L("d", 70), L("e", 10), L("f", 95)]);
    expect(t.map((l) => l.deviceId)).toEqual(["f", "b", "d", "a", "c"]);
    expect(topLeaders([L("a", 1), L("b", 2)], 1).map((l) => l.deviceId)).toEqual(["b"]);
  });
  it(`păstrează doar cei mai buni ${STAGE_BOARD_KEEP} (localStorage mic, fără istoria tuturor telefoanelor)`, () => {
    const s = new MemStorage();
    const many = Array.from({ length: 30 }, (_, i) => L(`d${i}`, i));
    saveBoard(s, { leaders: many, record: 0, hidden: [] }, at(12, 22));
    const back = loadBoard(s, at(12, 22));
    expect(back.leaders).toHaveLength(STAGE_BOARD_KEEP);
    expect(Math.min(...back.leaders.map((l) => l.best))).toBe(30 - STAGE_BOARD_KEEP);
  });
});

describe("Reset top → gol", () => {
  it("după reset, reload-ul dă topul gol și recordul 0, iar cheia dispare", () => {
    const s = new MemStorage();
    const b = { ...fullBoard(), hidden: [] };
    saveBoard(s, b, at(12, 23));
    saveBoard(s, resetBoard(b), at(12, 23, 5));
    expect(s.getItem(boardKey("2026-12-12"))).toBeNull();
    expect(loadBoard(s, at(12, 23, 6))).toEqual(emptyBoard());
  });
  it("resetul păstrează ascunșii: o poreclă scoasă de operator nu revine pe proiector", () => {
    const s = new MemStorage();
    saveBoard(s, resetBoard(fullBoard()), at(12, 23));
    const back = loadBoard(s, at(12, 23, 1));
    expect(back.leaders).toEqual([]);
    expect(back.record).toBe(0);
    expect(back.hidden).toEqual(["rau"]);
  });
});

describe("o zi nouă → gol", () => {
  it("topul de aseară nu apare a doua zi după 08:00", () => {
    const s = new MemStorage();
    saveBoard(s, fullBoard(), at(12, 22));
    expect(loadBoard(s, at(13, 12))).toEqual(emptyBoard());
  });
  it("prima salvare din noaptea nouă șterge cheile nopților vechi", () => {
    const s = new MemStorage();
    s.setItem("bpw.deviceId", "altceva"); // cheile altor funcții rămân neatinse
    saveBoard(s, fullBoard(), at(12, 22));
    saveBoard(s, { leaders: [L("n1", 40)], record: 12, hidden: [] }, at(13, 21));
    expect(s.getItem(boardKey("2026-12-12"))).toBeNull();
    expect(s.getItem(boardKey("2026-12-13"))).not.toBeNull();
    expect(s.getItem("bpw.deviceId")).toBe("altceva");
    expect(loadBoard(s, at(13, 22)).leaders.map((l) => l.deviceId)).toEqual(["n1"]);
  });
  it("un JSON cu altă noapte sub cheia de azi (copiat de mână) nu se încarcă", () => {
    const s = new MemStorage();
    saveBoard(s, fullBoard(), at(12, 22));
    s.setItem(boardKey("2026-12-13"), s.getItem(boardKey("2026-12-12")) as string);
    expect(loadBoard(s, at(13, 22))).toEqual(emptyBoard());
  });
});

describe("robust: nu aruncă niciodată, validează ce citește", () => {
  it("fără localStorage, blocat sau plin: tabla goală, salvarea întoarce false", () => {
    expect(loadBoard(null, at(12, 22))).toEqual(emptyBoard());
    expect(loadBoard(broken, at(12, 22))).toEqual(emptyBoard());
    expect(saveBoard(broken, fullBoard(), at(12, 22))).toBe(false);
    expect(saveBoard(null, fullBoard(), at(12, 22))).toBe(false);
  });
  it("JSON stricat sau altă formă → tabla goală", () => {
    const s = new MemStorage();
    const k = boardKey("2026-12-12");
    for (const raw of ["{nu e json", "null", "42", '"text"', "[]", '{"v":99,"night":"2026-12-12","leaders":[]}', '{"v":1,"night":"2026-12-12","leaders":"x"}']) {
      s.setItem(k, raw);
      expect(loadBoard(s, at(12, 22))).toEqual(emptyBoard());
    }
  });
  it("scoruri limitate la 0–100, porecle trecute din nou prin filtru, id-uri scurtate, ascunșii scoși", () => {
    const s = new MemStorage();
    s.setItem(
      boardKey("2026-12-12"),
      JSON.stringify({
        v: 1,
        night: "2026-12-12",
        record: 250,
        hidden: ["h1", 7, "h1"],
        leaders: [
          { deviceId: "a", nickname: "Porecla foarte foarte lungă", best: 250, song: null },
          { deviceId: "b", nickname: "fuck", best: -5, song: { title: 3 } },
          { deviceId: "x".repeat(100), nickname: "Lung", best: 41.6, song: SONG },
          { deviceId: "c", nickname: "NaN", best: "mult", song: null },
          { deviceId: "", nickname: "Gol", best: 50, song: null },
          { deviceId: "h1", nickname: "Ascuns", best: 99, song: null },
          { deviceId: "a", nickname: "Dublura", best: 30, song: null },
          "nu e obiect",
        ],
      }),
    );
    const back = loadBoard(s, at(12, 22));
    expect(back.record).toBe(100);
    expect(back.hidden).toEqual(["h1"]);
    expect(back.leaders.map((l) => [l.deviceId.length, l.nickname, l.best])).toEqual([
      [1, "Porecla foarte f", 100],
      [64, "Lung", 42],
      [1, "Anonim", 0],
    ]);
    expect(back.leaders.find((l) => l.deviceId === "b")?.song).toBeNull();
    expect(back.leaders.find((l) => l.deviceId.length === 64)?.song).toEqual(SONG);
  });
  it("tabla goală nu lasă cheie în urmă", () => {
    const s = new MemStorage();
    expect(saveBoard(s, emptyBoard(), at(12, 22))).toBe(true);
    expect(s.length).toBe(0);
  });
});
