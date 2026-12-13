// F11: harta datelor și „Șterge datele mele” (lib/privacy.ts). Ordinea contează: întâi crew_leave
// (cheia crew-ului e încă în localStorage), abia apoi ștergerea locală.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AI_IMAGES_ENABLED } from "@/lib/ai/client";
import { AwardMemberSchema, CrewAwardsRequest } from "@/lib/ai/crewAwardsSchema";
import { AI_IMAGE_SIDE, MAX_IMAGES } from "@/lib/ai/guards";
import { MCRequest } from "@/lib/ai/mcSchema";
import { AnalyzeRequest } from "@/lib/ai/schema";
import { plural } from "@/lib/crew";
import { bpwKeysToClear, DATA_MAP, type DataRow, dataMap, deleteMyData, KEEP_LOCAL_KEYS, privacySummary } from "@/lib/privacy";
import { FESTIVAL_BRAND } from "@/lib/festival";

function kv(init: Record<string, string> = {}) {
  const map = new Map(Object.entries(init));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const LOCAL = {
  "bpw.deviceId": "qa123456",
  "bpw.crewKey": "abcdefghijkmnpqrstuvwx23",
  "bpw.crews": "[]",
  "bpw.nickname": "Ana",
  "bpw.moshPeaks": "[]",
  "bpw.moshCrew": "ABC234",
  "bpw.crewPayload": "{}",
  "bpw.pendingCrew": "XYZ789",
  "bpw.qa": "1",
  "bpw.demoAI.87": "{}",
  "other.app": "x",
};

afterEach(() => vi.unstubAllGlobals());

describe("deleteMyData", () => {
  it("iese din fiecare crew o dată, cât timp cheia crew-ului încă există", async () => {
    const local = kv(LOCAL);
    const seen: string[] = [];
    const leave = vi.fn(async (code: string) => {
      expect(local.getItem("bpw.crewKey")).not.toBeNull();
      seen.push(code);
      return { status: "ok" };
    });
    const r = await deleteMyData({ codes: ["ABC234", "abc234 ", "XYZ789", "DEMO42", "bad", "ABC234"], leave, local, session: null });
    expect(seen.sort()).toEqual(["ABC234", "XYZ789"]);
    expect(r.crewsLeft).toBe(2);
    expect(r.crewsFailed).toBe(0);
  });

  it("localStorage: rămân doar bpw.qa, bpw.demoAI.* și cheile altor aplicații", async () => {
    const local = kv(LOCAL);
    const r = await deleteMyData({ codes: [], leave: async () => ({ status: "ok" }), local, session: null });
    expect([...local.map.keys()].sort()).toEqual(["bpw.demoAI.87", "bpw.qa", "other.app"]);
    expect(r.keysCleared).toBe(8);
  });

  it("sessionStorage: pleacă toate bpw.*", async () => {
    const session = kv({ "bpw.ledger": "[]", "bpw.invited": "1", x: "1" });
    const r = await deleteMyData({ codes: [], leave: async () => ({ status: "ok" }), local: null, session });
    expect([...session.map.keys()]).toEqual(["x"]);
    expect(r.keysCleared).toBe(2);
  });

  it("crew-uri care nu răspund: numărate, iar ștergerea locală se face oricum", async () => {
    const cases: [(c: string) => Promise<{ status: string }>, "left" | "failed"][] = [
      [async () => ({ status: "error" }), "failed"],
      [async () => Promise.reject(new Error("x")), "failed"],
      [() => new Promise(() => {}), "failed"],
      [async () => ({ status: "ok" }), "left"],
      [async () => ({ status: "not_found" }), "left"],
      [async () => ({ status: "not_ready" }), "left"],
    ];
    for (const [leave, want] of cases) {
      const local = kv(LOCAL);
      const t = Date.now();
      const r = await deleteMyData({ codes: ["ABC234"], leave, local, session: null, timeoutMs: 20 });
      expect(Date.now() - t).toBeLessThan(500);
      expect(want === "left" ? r.crewsLeft : r.crewsFailed).toBe(1);
      expect(local.getItem("bpw.deviceId")).toBeNull();
    }
  });

  it("leave care aruncă sincron nu oprește nimic", async () => {
    const local = kv(LOCAL);
    const r = await deleteMyData({
      codes: ["ABC234"],
      leave: () => {
        throw new Error("sync");
      },
      local,
      session: null,
    });
    expect(r.crewsFailed).toBe(1);
    expect(local.getItem("bpw.crewKey")).toBeNull();
  });

  it("fără stocare → zero, fără excepții", async () => {
    await expect(deleteMyData({ codes: [], leave: async () => ({ status: "ok" }), local: null, session: null })).resolves.toEqual({
      crewsLeft: 0,
      crewsFailed: 0,
      keysCleared: 0,
    });
  });

  it("stocare care aruncă → nu aruncă", async () => {
    const bad = {
      get length(): number {
        throw new Error("x");
      },
      key: () => null,
      getItem: () => null,
      removeItem: () => {
        throw new Error("x");
      },
    };
    await expect(deleteMyData({ codes: ["ABC234"], leave: async () => ({ status: "ok" }), local: bad, session: bad })).resolves.toMatchObject({
      crewsLeft: 1,
      keysCleared: 0,
    });
  });

  it("după ștergere, telefonul primește alt deviceId", async () => {
    const local = kv({ "bpw.deviceId": "qa123456" });
    vi.stubGlobal("localStorage", local);
    await deleteMyData({ codes: [], leave: async () => ({ status: "ok" }), local, session: null });
    const { deviceId } = await import("@/lib/events");
    expect(deviceId()).not.toBe("qa123456");
  });
});

describe("bpwKeysToClear", () => {
  it("local păstrează QA și textele demo; session șterge tot bpw.*", () => {
    expect(bpwKeysToClear(["bpw.qa", "bpw.demoAI.1", "bpw.x", "y"], "local")).toEqual(["bpw.x"]);
    expect(bpwKeysToClear(["bpw.qa", "bpw.demoAI.1", "bpw.x", "y"], "session")).toEqual(["bpw.qa", "bpw.demoAI.1", "bpw.x"]);
    expect(KEEP_LOCAL_KEYS).toContain("bpw.qa");
  });
});

const find = (rows: DataRow[], what: RegExp): DataRow => {
  const r = rows.find((x) => what.test(x.what));
  expect(r, String(what)).toBeDefined();
  return r!;
};
const text = (r: DataRow) => Object.values(r).join(" ");
const src = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
/** deviceId-ul din body e doar cheia limitei pe serverul nostru: rândurile Claude nu pot lăsa să pară că pleacă la AI. */
const DEVICE_NOT_TO_CLAUDE = "La Claude nu ajunge id-ul aleator al telefonului";

describe("DATA_MAP / dataMap", () => {
  it("18 rânduri complete în ambele stări, `what` unic (cheia din /privacy), fără numele festivalului (Art. 9.1)", () => {
    for (const on of [false, true]) {
      const rows = dataMap(on);
      expect(rows).toHaveLength(18);
      for (const r of rows) for (const v of Object.values(r)) expect(typeof v === "string" && v.trim().length > 0).toBe(true);
      expect(new Set(rows.map((r) => r.what)).size).toBe(rows.length);
      expect(JSON.stringify(rows)).not.toContain(FESTIVAL_BRAND.name);
    }
    expect(DATA_MAP).toEqual(dataMap(AI_IMAGES_ENABLED));
  });

  it("THE DROP (F1): rândul drop-ului spune cinstit ce pleacă, cine vede porecla și că telefonul poate intra singur", () => {
    // căutat după conținut, nu după poziție: alte ramuri adaugă rânduri tot la final
    for (const on of [false, true]) {
      const r = find(dataMap(on), /^Rezultatul tău din drop/);
      expect(r.what).toContain("porecla");
      expect(r.where).toContain("Supabase Realtime");
      expect(r.where).toContain("proiector");
      expect(r.where).toContain("toate telefoanele");
      expect(r.basis).toContain("intri singur");
      expect(r.erase).toContain("Renunț");
      expect(r.erase).toContain("înainte de zero");
    }
  });

  it("acoperă Claude, Supabase și cele 7 zile ale crew-ului", () => {
    const s = JSON.stringify(DATA_MAP);
    expect(s).toContain("Claude");
    expect(s).toContain("Supabase");
    expect(s).toContain("7 zile");
  });

  it("pozele, cu trimiterea la AI oprită: nu pleacă de pe telefon", () => {
    const rows = dataMap(false);
    expect(text(rows[0])).toContain("Nu pleacă de pe telefon");
    expect(text(find(rows, /^Poze micșorate/))).toContain("oprită");
    expect(privacySummary(false)).toContain("pozele nu pleacă de pe telefon");
  });

  it("pozele, cu trimiterea pornită: exact ce pleacă (cifrele din cod), doar cu bifa, fețele blurate pe telefon, nesalvate", () => {
    const rows = dataMap(true);
    expect(text(rows[0])).not.toContain("Nu pleacă de pe telefon");
    expect(text(rows[0])).toContain("bifezi");
    const n = plural(MAX_IMAGES, "poză", "poze");
    const ai = text(find(rows, /^Poze micșorate/));
    for (const t of [n, `${AI_IMAGE_SIDE} px`, "fără clipuri", "blurate pe telefon", "bifezi", "Claude", "nu le salvăm"]) expect(ai).toContain(t);
    const sum = privacySummary(true);
    expect(sum).not.toContain("pozele nu pleacă de pe telefon");
    for (const t of [n, "bifezi", "blurate"]) expect(sum).toContain(t);
  });

  it("cifrele din text sunt cele din cod: telefonul folosește aceleași constante (fără 24 sau 512 scrise de mână)", () => {
    expect([MAX_IMAGES, AI_IMAGE_SIDE]).toEqual([24, 512]);
    expect(src("lib/media/downscale.ts")).toContain("maxSide = AI_IMAGE_SIDE");
    expect(src("lib/ai/client.ts")).toContain("images.slice(0, MAX_IMAGES)");
    expect(src("lib/wrapped/story.ts")).toContain("MAX_AI_IMAGES = MAX_IMAGES");
  });

  it("statisticile Wrapped-ului: fiecare câmp trimis la Claude e descris, plus id-ul aleator", () => {
    const r = text(find(dataMap(false), /^Statisticile Wrapped-ului/));
    const WORDS: Record<string, string> = {
      sets: "artiștii din program la care ai fost",
      topArtist: "artistul la care ai stat cel mai mult",
      latestShot: "ora ultimei poze",
      goldenHourCount: "câte poze la apus",
      topMoshScore: "scorul maxim de mosh",
      daysPresent: "câte zile ai venit",
      selfieShare: "ce parte din poze sunt selfie-uri",
      groupShare: "ce parte sunt poze de grup",
      suggestedPersona: "tipul de festivalier propus",
      moments: "momente din festivalul tău",
    };
    expect(Object.keys(AnalyzeRequest.shape.stats.shape).sort()).toEqual(Object.keys(WORDS).sort());
    expect(r).toContain(`(${Object.keys(WORDS).length} câmpuri)`);
    for (const w of [...Object.values(WORDS), "Claude", "id-ul aleator", "nu le salvăm"]) expect(r).toContain(w);
    // app/api/analyze: deviceId e doar cheia limitei; în prompt intră doar stats (și pozele, cu bifa)
    expect(r).toContain(DEVICE_NOT_TO_CLAUDE);
  });

  it("semnalele pozelor și clipurilor: rămân pe telefon; rândul spune toate cifrele trase din ele care ajung la AI", () => {
    const r = text(find(dataMap(false), /^Ora pozelor/));
    expect(r).not.toMatch(/doar trei/); // din ora pozelor ies și seturile, zilele, ora ultimei poze (lib/stats.ts)
    for (const t of ["Nu pleacă de pe telefon", "artiștii la care ai fost", "zilele", "ora ultimei poze", "pozele la apus", "selfie-uri", "de grup", "clipuri", "scorul de mosh"])
      expect(r).toContain(t);
  });

  it("limita la AI din memoria serverului: nu promite «câteva minute» (cheile stau cât trăiește instanța)", () => {
    const r = find(dataMap(false), /^Adresa IP/);
    expect(r.retention).not.toMatch(/^Câteva minute/);
    expect(r.retention).toContain("instanța");
    expect(r.retention).toContain("ore");
  });

  it("premiile găștii (F14): fiecare cifră trimisă e descrisă, și cele ale celorlalți; nesalvate; text AI marcat", () => {
    const r = text(find(dataMap(false), /^Premiile găștii/));
    const WORDS: Record<string, string> = {
      id: "M1",
      sets: "câte concerte",
      minutes: "minute",
      days: "zile",
      latestShot: "HH:MM",
      topMosh: "scorul de mosh",
      persona: "tipul de festivalier",
      lateSets: "după miezul nopții",
      crewSet: "setul cu cei mai mulți din crew",
      companion: "cu cine din crew",
    };
    expect(Object.keys(AwardMemberSchema.shape).sort()).toEqual(Object.keys(WORDS).sort()); // câmp nou → descrie-l și în DATA_MAP
    for (const w of Object.values(WORDS)) expect(r).toContain(w);
    for (const t of ["Claude", "celorlalți", "Fără porecle", "nu le salvăm", "✦ text generat cu AI"]) expect(r).toContain(t);
    // și nivelul de sus al cererii: câmp nou în body sau în stats → descrie-l aici
    const TOP: Record<string, string> = {
      crewSize: "câți sunteți",
      distinctSets: "câte seturi diferite",
      crewSet: "câți ați fost la setul cel mai comun",
      members: "M1, M2",
    };
    expect(Object.keys(CrewAwardsRequest.shape).sort()).toEqual(["deviceId", "stats"]);
    expect(Object.keys(CrewAwardsRequest.shape.stats.shape).sort()).toEqual(Object.keys(TOP).sort());
    for (const w of Object.values(TOP)) expect(r).toContain(w);
    expect(r).toContain(DEVICE_NOT_TO_CLAUDE); // app/api/crew-awards: la Claude pleacă doar JSON.stringify(stats)
  });

  it("crainicul (F12): pleacă de pe ecranul mare, nu de pe telefon; fiecare cifră trimisă e descrisă", () => {
    const r = text(find(dataMap(false), /^Crainicul/));
    const WORDS: Record<string, string> = {
      online: "câte telefoane sunt în pit",
      avg: "energia medie",
      max: "scorul maxim",
      record: "recordul serii",
      trend: "tendința",
      leaderScore: "scorul liderului",
      hasSong: "dacă se cântă o melodie (da/nu)",
      crews: "câte crew-uri",
      gap: "diferența dintre primele două",
    };
    expect(Object.keys(MCRequest.shape.snapshot.shape).sort()).toEqual(Object.keys(WORDS).sort());
    for (const w of Object.values(WORDS)) expect(r).toContain(w);
    const TOP: Record<string, string> = { venue: "ecranul (scena sau bătălia)", snapshot: "energia medie", kinds: "ce fel de replici cere", round: "numărul rundei" };
    expect(Object.keys(MCRequest.shape).sort()).toEqual(Object.keys(TOP).sort());
    for (const w of Object.values(TOP)) expect(r).toContain(w);
    for (const t of ["Claude", "ecranul mare", "nu de pe telefoane", "30 de secunde", "nu le salvăm", "porecla liderului", "titlul melodiei"]) expect(r).toContain(t);
  });

  it("contoarele anti-abuz din Supabase (hardening.sql): ce, unde, cât, de ce; la fel ca SQL-ul", () => {
    const r = text(find(dataMap(false), /^Contoare anti-abuz/));
    for (const t of ["rate_hits", "sha256", "id-ul aleator", "20 de minute", "Interes legitim"]) expect(r).toContain(t);
    const sql = src("supabase/hardening.sql");
    expect(sql).toContain("window_start < now() - interval '20 minutes'");
    expect(sql).toContain("encode(sha256(convert_to(v_raw, 'utf8')), 'hex')");
    expect(sql).toContain("'ev:ref:' || coalesce(v_ref, '')"); // id-ul aleator, în clar, ca în tabelul de evenimente
  });

  it("crew-ul: tot ce se salvează, cine vede, și ștergerea la plecarea ultimului membru (hardening.sql)", () => {
    const r = text(find(dataMap(false), /^Crew:/));
    for (const t of ["numele crew-ului", "porecla", "minutele", "scorul de mosh", "doar membrii", "ultimul membru"]) expect(r).toContain(t);
  });

  it("descărcarea modelului de fețe de la Google e pe listă", () => {
    expect(text(find(dataMap(false), /^Modelul/))).toContain("storage.googleapis.com");
    expect(src("lib/media/signals.ts")).toContain("https://storage.googleapis.com/");
  });
});
