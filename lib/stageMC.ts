// F12, crainicul de pe proiector: o replică scurtă când se întâmplă ceva în sală (record, hype, lider nou,
// melodie nouă, depășire, egalitate, invitație, pauză de respirat).
//
// Pur: fără React, fără Date.now, fără fetch (ceasul se injectează), ca să fie testat complet.
//
// Cum nu așteaptă niciodată după Claude: AI-ul scrie ȘABLOANE dinainte (un „deck” local), iar la eveniment ecranul
// ia unul pe loc. Dacă deck-ul e gol, ia o replică scrisă de oameni (FALLBACK_LINES).
// Cum nu inventează nimic: un șablon cu orice cifră e respins; cifrele și numele vin doar din locurile libere
// ({online}, {avg}, {lider}...), completate local din datele reale. Numele nu pleacă niciodată la AI (Art. 9.5).
// Cum nu scapă un nume sau o marcă: o majusculă în mijlocul propoziției respinge replica (QR e excepția), iar la
// început de propoziție trece doar un cuvânt obișnuit din OPENERS (review 17:20: „Ca Messi…”, „Red Bull…”).
// Cum nu anunță ce era deja pe ecran: fiecare instanță își pornește ceasul din starea sălii (startClock), la montare
// și după fiecare pauză; după montare mai ascultă WARMUP_MS, cât sosesc datele.
import { cleanNickname } from "@/lib/nickname";

export type MCVenue = "stage" | "battle";
export type MCKind = "hype" | "record" | "leader" | "overtake" | "close" | "song" | "cta" | "care";
/** „care” (siguranța publicului) nu e aici: îl scriu mereu oameni. */
export const AI_KINDS = ["hype", "record", "leader", "overtake", "close", "song", "cta"] as const;
export type AIKind = (typeof AI_KINDS)[number];
export const MOODS = ["hype", "funny", "calm"] as const;
export type MCMood = (typeof MOODS)[number];
export type MCMode = "auto" | "regie" | "off";
export const PLACEHOLDERS = ["online", "avg", "max", "record", "scor", "gap", "lider", "melodia"] as const;
export const VENUE_KINDS: Record<MCVenue, AIKind[]> = {
  stage: ["hype", "record", "leader", "song", "cta"],
  battle: ["overtake", "close", "record", "leader", "cta"],
};
export const PRIORITY: Record<MCKind, number> = { care: 5, record: 4, hype: 4, overtake: 3, leader: 3, song: 2, close: 2, cta: 1 };
const ORDER: MCKind[] = ["care", "record", "hype", "overtake", "leader", "song", "close", "cta"];

export const MIN_GAP_MS = 6000;
export const COOLDOWN_MS = 25_000;
export const SHOW_MS = 9000;
export const RECORD_MIN = 40;
export const RECORD_STEP = 5;
export const RECORD_SETTLE_MS = 1500;
export const LEADER_MIN = 50;
export const CLOSE_MIN = 30;
export const CLOSE_MAX_GAP = 3;
export const CARE_AVG = 70;
export const CARE_AFTER_MS = 45_000;
export const CARE_EVERY_MS = 120_000;
export const CTA_QUIET_MS = 30_000;
export const CTA_MAX_ONLINE = 3;
/**
 * După montare (bătălia pe B, /stage reîncărcat), crainicul doar ascultă atât: ecranul își reface datele (abonarea
 * la realtime, apoi un ciclu întreg de semne de viață ale telefoanelor, la 5 s), iar recordul, liderul și melodia
 * care apar acum sunt starea sălii, nu o știre. Mai lung decât MIN_GAP_MS: la B, bătălia nu vorbește imediat după
 * /stage. O reluare după pauză nu mai ascultă (datele sunt deja pe ecran), doar preia starea (vezi startClock).
 */
export const WARMUP_MS = 10_000;
export const MAX_LINE = 72;
/** Un apel la /api/mc cel mult o dată la 30 s pe proiector (~2/min), plus butonul din panou. */
export const FETCH_EVERY_MS = 30_000;
export const FETCH_FAIL_MS = 60_000;
export const MAX_FETCHES = 120;
export const DECK_MAX = 40;
export const DECK_LOW = 2;
export const RECENT_N = 3;
const NAME_MAX = 20;
const SONG_MAX = 24;

export type MCPerson = { id: string; name: string; score: number };
export type MCInput = {
  venue: MCVenue;
  online: number;
  avg: number;
  max: number;
  record: number;
  hypeAt: number;
  leader: MCPerson | null;
  runnerUp: MCPerson | null;
  song: { key: number; title: string } | null;
  crews: number;
};

export type MCClock = {
  lastSpokeAt: number;
  lastAnnouncedRecord: number;
  recordSeen: number;
  recordAt: number;
  leaderId: string | null;
  songKey: number | null;
  hypeAt: number;
  hotSince: number | null;
  lastCareAt: number;
  closeArmed: boolean;
  /** Până atunci ceasul doar preia starea sălii, fără replici (vezi startClock). */
  warmUntil: number;
};
export const INITIAL_CLOCK: MCClock = {
  lastSpokeAt: -Infinity,
  lastAnnouncedRecord: 0,
  recordSeen: 0,
  recordAt: 0,
  leaderId: null,
  songKey: null,
  hypeAt: 0,
  hotSince: null,
  lastCareAt: -Infinity,
  closeArmed: true,
  warmUntil: -Infinity,
};

/** Starea de acum a sălii, luată ca deja știută: recordul, liderul, melodia, hype-ul și egalitatea nu se mai anunță. */
function absorb(c: MCClock, i: MCInput, now: number): MCClock {
  const gap = i.leader && i.runnerUp ? Math.abs(i.leader.score - i.runnerUp.score) : null;
  return {
    ...c,
    lastAnnouncedRecord: i.record,
    recordSeen: i.record,
    recordAt: now,
    leaderId: i.leader?.id ?? null,
    songKey: i.song?.key ?? null,
    hypeAt: i.hypeAt,
    hotSince: i.avg >= CARE_AVG ? (c.hotSince ?? now) : null,
    closeArmed: gap === null || gap > CLOSE_MAX_GAP,
  };
}

/**
 * Primul tick activ al unei instanțe (montare, reîncărcare, revenire după o pauză): ceasul pornește din starea de
 * acum, fără replică, și doar ascultă până la `warmUntil`. Din ceasul vechi păstrează doar ritmul (când a vorbit
 * ultima dată, când a dat ultimul mesaj de siguranță).
 *
 * `warmUntil` ține de montare (StageMC: montare + WARMUP_MS), pentru că atunci sosesc datele sălii. O reluare mai
 * târziu (după vitrină, QR mare, bătălie, Oprit) are datele deja pe ecran: doar le preia, fără încă 10 s de tăcere.
 * Altfel, pe /stage, primul salt al juratului de după vitrină (record, „SALA FACE MOSH!”) ar trece neanunțat.
 *
 * Ceasul e al instanței, nu al modulului: /stage și bătălia pun lucruri diferite în aceleași câmpuri (liderul e un
 * telefon, respectiv un crew; recordul e al sălii, respectiv al celui mai bun crew). Un ceas comun ar vedea la
 * fiecare B un „lider nou” și un record mai mic (= reset), deci exact anunțurile false pe care le evităm.
 */
export function startClock(i: MCInput, now: number, prev: MCClock = INITIAL_CLOCK, warmUntil = now + WARMUP_MS): MCClock {
  return { ...absorb({ ...prev, hotSince: null }, i, now), warmUntil };
}

/** Un tick al crainicului. `restart` = primul tick activ după montare sau după o pauză (vezi startClock). */
export function tickClock(c: MCClock, i: MCInput, now: number, restart: boolean, warmUntil = now + WARMUP_MS): { clock: MCClock; event: MCKind | null } {
  return restart ? { clock: startClock(i, now, c, warmUntil), event: null } : detectEvent(c, i, now);
}

/**
 * Replici noi de la AI se cer doar cu telefoane în pit. Un lider rămas în clasament pe un /stage gol nu e un motiv:
 * altfel, cu sala goală toată seara, invitațiile ar consuma replici AI și ar cere altele (~60 de apeluri pe oră).
 */
export const roomActive = (i: Pick<MCInput, "online">): boolean => i.online > 0;

/** Actualizează urmăritorii la fiecare tick și întoarce evenimentul cu prioritatea cea mai mare. */
export function detectEvent(c: MCClock, i: MCInput, now: number): { clock: MCClock; event: MCKind | null } {
  if (now < c.warmUntil) return { clock: absorb(c, i, now), event: null };
  const next: MCClock = { ...c };
  const fired = new Set<MCKind>();

  if (i.hypeAt > c.hypeAt) {
    next.hypeAt = i.hypeAt;
    fired.add("hype");
  }

  // recordul doar crește; dacă scade, operatorul a dat reset (O pe /stage): o luăm de la capăt
  if (i.record < c.recordSeen) {
    next.recordSeen = i.record;
    next.recordAt = now;
    next.lastAnnouncedRecord = 0;
  } else if (i.record > c.recordSeen) {
    next.recordSeen = i.record;
    next.recordAt = now;
  }
  if (next.recordSeen >= RECORD_MIN && next.recordSeen >= c.lastAnnouncedRecord + RECORD_STEP && now - next.recordAt >= RECORD_SETTLE_MS) {
    fired.add("record");
  }

  if (i.leader && i.leader.id !== c.leaderId) {
    next.leaderId = i.leader.id;
    if (i.leader.score >= LEADER_MIN) fired.add(i.runnerUp && c.leaderId !== null ? "overtake" : "leader");
  }

  const songKey = i.song?.key ?? null;
  if (songKey !== c.songKey) {
    next.songKey = songKey;
    if (songKey !== null) fired.add("song");
  }

  if (i.leader && i.runnerUp) {
    const gap = Math.abs(i.leader.score - i.runnerUp.score);
    if (gap > CLOSE_MAX_GAP) next.closeArmed = true;
    else if (next.closeArmed && gap >= 1 && Math.min(i.leader.score, i.runnerUp.score) >= CLOSE_MIN) {
      next.closeArmed = false;
      fired.add("close");
    }
  }

  if (i.avg >= CARE_AVG) next.hotSince = c.hotSince ?? now;
  else next.hotSince = null;
  if (next.hotSince !== null && now - next.hotSince >= CARE_AFTER_MS && now - c.lastCareAt >= CARE_EVERY_MS) fired.add("care");

  if (i.online <= CTA_MAX_ONLINE && now - c.lastSpokeAt >= CTA_QUIET_MS) fired.add("cta");

  return { clock: next, event: ORDER.find((k) => fired.has(k)) ?? null };
}

/** 6 s între replici, mereu; evenimentele mari (record, hype, care) sar peste pauza de 25 s. */
export function shouldSpeak(c: MCClock, kind: MCKind, now: number): boolean {
  const since = now - c.lastSpokeAt;
  if (since < MIN_GAP_MS) return false;
  return PRIORITY[kind] >= 4 || since >= COOLDOWN_MS;
}

export function markSpoke(c: MCClock, kind: MCKind, i: MCInput, now: number): MCClock {
  return {
    ...c,
    lastSpokeAt: now,
    ...(kind === "record" ? { lastAnnouncedRecord: Math.max(i.record, c.recordSeen) } : {}),
    ...(kind === "care" ? { lastCareAt: now } : {}),
  };
}

export type FillValues = {
  online: number;
  avg: number;
  max: number;
  record: number;
  scor: number | null;
  gap: number | null;
  lider: string | null;
  melodia: string | null;
};

export function valuesFrom(i: MCInput): FillValues {
  return {
    online: i.online,
    avg: i.avg,
    max: i.max,
    record: i.record,
    scor: i.leader?.score ?? null,
    gap: i.leader && i.runnerUp ? Math.abs(i.leader.score - i.runnerUp.score) : null,
    lider: i.leader?.name ?? null,
    melodia: i.song?.title ?? null,
  };
}

/** „de” de la 20 în sus, când ultimele două cifre fac 0 sau ≥ 20 (ca pe /stage). */
export function phonesPhrase(n: number): string {
  if (n === 1) return "1 telefon";
  const r = n % 100;
  return `${n} ${n >= 20 && (r === 0 || r >= 20) ? "de " : ""}telefoane`;
}

const PH = /\{([^{}]*)\}/g;

/** Crew-urile fără nume apar pe /battle ca „Crew fără nume · a3f” (3048d0a): crainicul nu le anunță ca lider. */
const isUnnamedCrew = (name: string) => normalizeText(name).startsWith("crew fara nume");

/** Completează locurile libere din datele reale. null dacă unul nu se poate completa cinstit. */
export function fillTemplate(tpl: string, v: FillValues): string | null {
  let failed = false;
  const out = tpl.replace(PH, (_, raw: string) => {
    const k = raw.toLowerCase();
    const num = (n: number | null) => (n !== null && Number.isFinite(n) && Math.round(n) >= 1 ? String(Math.round(n)) : null);
    let s: string | null = null;
    if (k === "online") s = v.online >= 2 ? phonesPhrase(Math.round(v.online)) : null;
    else if (k === "avg" || k === "max" || k === "record" || k === "scor" || k === "gap") s = num(v[k]);
    else if (k === "lider") {
      const name = v.lider?.trim() ?? "";
      const clean = name ? cleanNickname(name, NAME_MAX) : "Anonim";
      s = clean === "Anonim" || isUnnamedCrew(name) ? null : clean;
    } else if (k === "melodia") {
      const t = v.melodia?.trim() ?? "";
      s = t ? (t.length > SONG_MAX ? t.slice(0, SONG_MAX) + "…" : t) : null;
    }
    if (s === null) failed = true;
    return s ?? "";
  });
  return failed ? null : out;
}

/** Regula de ton a echipei: fără „!”. „Hai!!” → „Hai.”, „Record!,” → „Record,”. */
export function tidyTemplate(tpl: string): string {
  return tpl
    .replace(/!+(?=\s*[,.;:?])/g, "")
    .replace(/!+/g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

export type Invalid = "length" | "digits" | "placeholder" | "link" | "topic" | "vulgar" | "name" | "proper";

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9{}]+/g, " ")
    .trim();
}

// În textul normalizat (fără diacritice și majuscule; semnele devin spații), deci „Împingeți” = „impingeti”.
// Rădăcini căutate la început de cuvânt: „bere” prinde „berea”, nu „libere”; „crowd surf” prinde „crowd surfing”.
const TOPIC_BANNED = [
  "alcool", "bere", "vodc", "votc", "tequila", "shot", "beat", "beti", "bautur", "drog", "iarba", "joint", "tigar", "vape",
  "sange", "mort", "moarte", "omor", "sinucid", "imping", "impins", "calca", "lovi", "bataie", "rani",
  "accident", "ambulant", "sex", "nud", "politic", "religi", "umeri",
  // siguranța publicului (review 17:20): mosh = sărit, nu împins; nimeni spre gard, nimeni pe deasupra mulțimii
  "wall of death", "circle pit", "circlepit", "crowd surf", "crowdsurf", "surf", "stage div", "stagediv",
  "imbranc", "imbulz", "inghesu", "strivi", "coate", "gardul", "garduri", "barier", "aruncati va", "va aruncati",
  "sariti in multim", "sari in multim", "plonj",
  // circle pit spus în română („faceți un cerc”, „alergați în cerc”)
  "cerc",
  // insulte (cu formele lor: „proști”, „idioată”, „ratații”, „fraierilor”, „porcilor”, „grașilor”, „leneșilor”)
  "fraier", "prost", "proast", "idiot", "idioat", "ratat", "tampit", "cretin", "dobito", "penibil", "jalnic", "loser",
  "retard", "handicap", "nesimtit", "tigan", "bozgor", "jidan", "porc", "magar", "gras", "pitic", "lenes",
];
// Doar cuvinte sau expresii întregi: „bate l” (bate-l) nu prinde „bate la”, „bou” nu prinde „boutique”.
// „gard” acoperă „la gard”, „spre gard”, „peste gard”, „până la gard”.
const TOPIC_WHOLE = [
  "bate l", "bateti va", "va bateti", "gard",
  "urcati pe scena", "urca pe scena", "urca te pe scena", "urcati va pe scena",
  "sariti de pe scena", "sari de pe scena", "sariti in public", "sari in public", "sariti unii pe altii", "unii peste altii",
  "bou", "boule", "boul", "boi", "boii", "boilor",
  "urat", "urata", "urati", "urate", "uratule", "uratii", "uratilor", "chel", "chelule", "chelii", "chelilor",
];

/**
 * Cu ce cuvânt (cu majusculă) poate începe o propoziție. Un nume sau o marcă singur la început („Messi ar fi
 * mândru”, „Andrei sare primul”) nu e aici, deci replica pică; AI-ul primește lista în prompt (app/api/mc/route.ts).
 * Pe client nu există lista de artiști, deci aici nu intră niciun nume de artist dintr-un cuvânt (testat).
 */
export const OPENERS: readonly string[] = [
  // ce spune un MC cel mai des
  "hai", "haideți", "sala", "pitul", "pit", "mosh", "toată", "toți", "toate", "tot", "totul", "încă", "acum", "cine", "ce", "cât",
  "câtă", "câți", "câte", "mai", "nimeni", "nimic", "recordul", "record", "energia", "energie", "aplauze", "săriți", "sări", "sărim",
  "sare", "dansați", "dansăm", "ridicați", "ridică", "bateți", "strigați", "cântați", "faceți", "facem", "dați", "dă", "veniți",
  "vino", "intrați", "intră", "scanează", "scanați", "arătați", "arată", "mișcați", "mișcă", "țineți", "ține", "respirați",
  "pregătiți", "ascultați", "simțiți", "aduceți", "adu", "fă", "verificați", "rămâneți", "continuăm", "continuați", "urmează",
  "puneți", "lăsați", "priviți", "vedeți", "auziți", "fiți", "începe", "începem", "pornim", "vine", "hidratați", "uite", "iată",
  "atenție", "gata", "bravo", "felicitări", "super", "uau", "bum", "hei", "alo", "da", "nu", "iar", "deja", "aici", "așa", "asta",
  "deci", "doar", "rar",
  "numai", "aproape", "apoi", "dacă", "după", "până", "spre", "la", "în", "pe", "cu", "de", "din", "pentru", "și", "dar", "că",
  "ca", "un", "o", "una", "unu", "doi", "două", "trei", "primul", "prima", "ultimul", "ultima", "următorul", "noul", "nou", "nouă",
  "marele", "alt",
  "altă", "e", "este", "sunt", "suntem", "sunteți", "avem", "aveți", "am", "ai", "au", "vrem", "mergem", "urcăm", "urcă", "se",
  "ne", "vă", "voi", "noi", "fiecare", "oricine", "unde", "când", "cum", "care", "oare", "împreună", "bine", "frumos", "perfect",
  "incredibil", "sus", "jos", "mâinile", "mulțumim", "respect",
  // ce se vede pe ecran
  "publicul", "lumea", "oamenii", "mulțimea", "clasamentul", "liderul", "scorul", "media", "ritmul", "basul", "drop", "refrenul",
  "piesa", "melodia", "muzica", "scena", "ecranul", "telefonul", "telefoanele", "codul", "crew", "gașca", "echipa", "bătălia",
  "diferența", "diferență", "egalitate", "răsturnare", "schimbare", "surpriză", "umăr", "valul", "val", "pământul", "podeaua",
  "nisipul", "aerul", "inima", "seara", "noaptea", "istorie", "pauză", "apă", "loc", "locuri",
  // stilurile din prompt: știri, documentar, meteo, gală, pilot
  "vești", "știre", "știri", "alertă", "natura", "specia", "observați", "prognoza", "vremea", "temperatura", "cod", "doamnelor",
  "domnilor", "centurile", "turbulențe", "pilotul", "comandantul", "altitudine", "decolăm", "aterizăm",
];

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const OPENER_SET = new Set(OPENERS.map(fold));
const SLOT = "\uE000"; // un loc liber ({lider}, {avg}...): nu e cuvânt, nici început de propoziție
const TOKEN = /\uE000|[\p{L}\p{M}]+|[.!?…]/gu;
const UPPER = /[\p{Lu}\p{Lt}]/u;

/**
 * Primul cuvânt care arată a nume propriu sau a marcă, sau null: o majusculă oriunde în cuvânt (Messi, iPhone, eMAG),
 * în afară de QR și de un cuvânt din OPENERS care începe o propoziție, scris cu majusculă doar la prima literă.
 * Cuvânt = literele dintre semne, deci „Fă-ți” are două cuvinte. Propoziția începe la începutul textului sau după
 * . ! ? … (ghilimelele și spațiile nu contează); un loc liber nu începe una.
 */
function properNoun(tpl: string): string | null {
  let start = true;
  for (const [tok] of tpl.replace(PH, SLOT).matchAll(TOKEN)) {
    if (tok === SLOT) start = false;
    else if (tok.length === 1 && ".!?…".includes(tok)) start = true;
    else {
      const opener = start && OPENER_SET.has(fold(tok)) && !UPPER.test(tok.slice(1));
      if (UPPER.test(tok) && tok !== "QR" && !opener) return tok;
      start = false;
    }
  }
  return null;
}

/** Exemplele din prompt (app/api/mc/route.ts). Trec toate de filtru (testat), ca și FALLBACK_LINES. */
export const PROMPT_EXAMPLES: readonly { kind: AIKind; tpl: string }[] = [
  { kind: "hype", tpl: "Sala arde la {avg}. Nu vă opriți acum." },
  { kind: "record", tpl: "Recordul serii a căzut: {record}. Cine urmează?" },
  { kind: "leader", tpl: "{lider} urcă pe primul loc, cu {scor}." },
  { kind: "song", tpl: "La {melodia} nimeni nu stă pe loc." },
  { kind: "cta", tpl: "Mai e loc în pit. Scanează codul QR." },
];

const SAFE_WORDS = new Set(["pornit", "pornim", "pornita", "pornite"]);

const WORST: Record<(typeof PLACEHOLDERS)[number], string> = {
  online: "999 de telefoane",
  avg: "100",
  max: "100",
  record: "100",
  scor: "100",
  gap: "100",
  lider: "x".repeat(NAME_MAX),
  melodia: "x".repeat(SONG_MAX + 1),
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Filtrul comun server + client. În ordine: locuri libere, lungime, cifre, link-uri, teme, vulgar, nume, majuscule. */
export function validateTemplate(tpl: string, kind: MCKind, bannedNames: string[] = []): { ok: true } | { ok: false; reason: Invalid } {
  const bad = (reason: Invalid) => ({ ok: false as const, reason });
  const t = tpl.trim();

  for (const [, k] of t.matchAll(PH)) {
    if (!(PLACEHOLDERS as readonly string[]).includes(k)) return bad("placeholder");
    if (k === "melodia" && kind !== "song") return bad("placeholder");
  }
  const bare = t.replace(PH, " ");
  if (/[{}]/.test(bare)) return bad("placeholder");

  const worst = t.replace(PH, (_, k: (typeof PLACEHOLDERS)[number]) => WORST[k]);
  if (t.length < 8 || worst.length > MAX_LINE) return bad("length");

  if (/[0-9]/.test(bare)) return bad("digits");

  const low = bare.toLowerCase();
  if (low.includes("@") || low.includes("#") || low.includes("http") || low.includes("www.")) return bad("link");

  const norm = ` ${normalizeText(bare)} `;
  if (TOPIC_BANNED.some((r) => norm.includes(` ${r}`)) || TOPIC_WHOLE.some((w) => norm.includes(` ${w} `))) return bad("topic");

  // filtrul de nickname-uri e făcut pentru nume scurte: „pornit” (porn + 2 litere) ar ieși vulgar
  const forVulgar = bare.split(/\s+/).filter((w) => !SAFE_WORDS.has(normalizeText(w))).join(" ");
  if (cleanNickname(forVulgar, 200) === "Anonim") return bad("vulgar");

  for (const n of bannedNames) {
    const nn = normalizeText(n);
    if (nn.length >= 3 && new RegExp(`(^| )${escapeRe(nn)}( |$)`).test(norm.trim())) return bad("name");
  }

  // ultima: nume proprii și mărci pe care nu le avem pe listă (sportivi, oameni de pe internet, branduri)
  if (properNoun(t) !== null) return bad("proper");
  return { ok: true };
}

/** Scrise de oameni. Acoperă orice moment: fără cheie API, la timeout sau refuz, crainicul tot vorbește. */
export const FALLBACK_LINES: Record<MCKind, string[]> = {
  hype: ["Toată sala sare. Media e {avg}.", "Asta da energie: {online} în pit.", "Pământul se mișcă. Media sălii: {avg}.", "Nu vă opriți acum. {avg} și urcă."],
  record: ["Record nou al serii: {record}.", "Recordul a căzut. Acum e {record}.", "{record}. Cine îl mai bate în seara asta?", "Istorie: sala a urcat la {record}."],
  leader: ["{lider} e pe primul loc, cu {scor}.", "Avem un nou lider: {lider}, {scor}.", "{lider} conduce pit-ul. Cine vine după?"],
  overtake: ["{lider} trece în față.", "Răsturnare: {lider} preia conducerea.", "Schimbare la vârf: {lider} conduce."],
  close: ["Diferență de {gap}. Totul se joacă acum.", "Doar {gap} puncte între primele două crew-uri.", "Umăr la umăr. Diferența e {gap}."],
  song: ["{melodia} a pornit. Arătați-ne ce puteți.", "La {melodia} se sare, nu se stă.", "{melodia}: test de energie pentru toată sala."],
  cta: ["Scanează codul QR și intră în pit.", "{online} în pit. Mai e loc. Scanează codul QR.", "Telefonul în buzunar, codul QR pe ecran. Hai.", "Fă-ți crew-ul și adu-ți gașca în pit."],
  care: ["Pauză de respirat. Verificați-vă vecinii.", "Apă, aer, un pas înapoi. Apoi continuăm.", "Dacă cineva cade, îl ridicăm. Așa e în pit."],
};

export type DeckStatus = "pending" | "ok" | "used" | "rejected";
export type DeckLine = { id: string; kind: AIKind; tpl: string; mood: MCMood; status: DeckStatus; at: number; approved?: boolean };

export function addAILines(deck: DeckLine[], lines: { kind: AIKind; tpl: string; mood: MCMood }[], mode: MCMode, now: number): DeckLine[] {
  const seen = new Set(deck.map((d) => normalizeText(d.tpl)));
  const added: DeckLine[] = [];
  lines.forEach((l, k) => {
    const key = normalizeText(l.tpl);
    if (seen.has(key)) return;
    seen.add(key);
    added.push({ id: `${now}-${k}`, kind: l.kind, tpl: l.tpl.trim(), mood: l.mood, status: mode === "regie" ? "pending" : "ok", at: now });
  });
  let out = [...deck, ...added];
  while (out.length > DECK_MAX) {
    const spent = out.findIndex((d) => d.status === "used" || d.status === "rejected");
    out = out.filter((_, j) => j !== (spent >= 0 ? spent : 0));
  }
  return out;
}

export function setStatus(deck: DeckLine[], id: string, s: "ok" | "rejected"): DeckLine[] {
  return deck.map((d) => (d.id === id ? { ...d, status: s, approved: s === "ok" } : d));
}

/**
 * Tipurile scenei cu mai puțin de DECK_LOW replici gata. În regie contează și cele care așteaptă aprobarea: altfel,
 * cât operatorul nu apucă să aprobe, am cere alte replici la fiecare 30 s. Cele primite în auto și neaprobate nu ies
 * pe ecran în regie, deci acolo nu contează (operatorul primește altele de aprobat).
 */
export function needKinds(deck: DeckLine[], venue: MCVenue, mode: MCMode): AIKind[] {
  const ready = (d: DeckLine) => (mode === "regie" ? d.status === "pending" || (d.status === "ok" && d.approved === true) : d.status === "ok");
  return VENUE_KINDS[venue].filter((k) => deck.filter((d) => d.kind === k && ready(d)).length < DECK_LOW);
}

export type Spoken = { text: string; tpl: string; kind: MCKind; source: "ai" | "local"; approved: boolean; at: number };

/** Prima replică locală care nu s-a spus de curând; dacă toate s-au spus, cea spusă cel mai demult. */
export function pickLocal(kind: MCKind, v: FillValues, recentTpls: string[]): { text: string; tpl: string } | null {
  const fillable = FALLBACK_LINES[kind].map((tpl) => ({ tpl, text: fillTemplate(tpl, v) })).filter((x): x is { tpl: string; text: string } => x.text !== null);
  if (!fillable.length) return null;
  const fresh = fillable.find((x) => !recentTpls.includes(x.tpl));
  if (fresh) return fresh;
  return [...fillable].sort((a, b) => recentTpls.lastIndexOf(a.tpl) - recentTpls.lastIndexOf(b.tpl))[0];
}

export function pickLine(
  deck: DeckLine[],
  kind: MCKind,
  v: FillValues,
  recentTpls: string[],
  mode: MCMode,
  now: number,
): { deck: DeckLine[]; spoken: Spoken } | null {
  if (kind !== "care") {
    for (const d of [...deck].sort((a, b) => a.at - b.at)) {
      if (d.kind !== kind || d.status !== "ok" || recentTpls.includes(d.tpl)) continue;
      if (mode === "regie" && !d.approved) continue; // în regie, pe ecran ajung doar replicile aprobate de om
      const text = fillTemplate(d.tpl, v);
      if (text === null) continue;
      return {
        deck: deck.map((x) => (x.id === d.id ? { ...x, status: "used" } : x)),
        spoken: { text, tpl: d.tpl, kind, source: "ai", approved: mode === "regie", at: now },
      };
    }
  }
  const local = pickLocal(kind, v, recentTpls);
  return local ? { deck, spoken: { ...local, kind, source: "local", approved: false, at: now } } : null;
}

/** Ce pleacă la AI: doar cifre întregi, plafonate. Fără nume, id-uri sau titluri (Art. 9.5 / 9.1). */
export type MCSnapshot = { online: number; avg: number; max: number; record: number; trend: number; leaderScore: number | null; hasSong: boolean; crews: number; gap: number | null };

const clampInt = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo);

export function toSnapshot(i: MCInput, trend: number): MCSnapshot {
  return {
    online: clampInt(i.online, 0, 10_000),
    avg: clampInt(i.avg, 0, 100),
    max: clampInt(i.max, 0, 100),
    record: clampInt(i.record, 0, 100),
    trend: clampInt(trend, -100, 100),
    leaderScore: i.leader ? clampInt(i.leader.score, 0, 100) : null,
    hasSong: i.song !== null,
    crews: clampInt(i.crews, 0, 100),
    gap: i.leader && i.runnerUp ? clampInt(Math.abs(i.leader.score - i.runnerUp.score), 0, 100) : null,
  };
}

/** Corpul exact al cererii către /api/mc: venue, cifre, tipuri, runda. Nimic altceva. */
export function buildRequest(i: MCInput, trend: number, kinds: AIKind[], round: number) {
  return { venue: i.venue, snapshot: toSnapshot(i, trend), kinds: kinds.slice(0, 5), round: clampInt(round, 0, 100_000) };
}

export type Sample = { t: number; v: number };
export function pushSample(buf: Sample[], t: number, v: number, keepMs = 12_000): Sample[] {
  return [...buf.filter((s) => s.t >= t - keepMs), { t, v }];
}

export function trendOf(buf: Sample[], now: number, windowMs = 10_000): number {
  if (buf.length < 2) return 0;
  const first = buf.find((s) => s.t >= now - windowMs);
  const last = buf[buf.length - 1];
  return first ? Math.round(last.v - first.v) : 0;
}

export type FetchState = { lastAt: number; blockedUntil: number; count: number; inFlight: boolean; round: number };
export const INITIAL_FETCH: FetchState = { lastAt: -Infinity, blockedUntil: 0, count: 0, inFlight: false, round: 0 };

export function shouldFetch(
  s: FetchState,
  ctx: { mode: MCMode; active: boolean; visible: boolean; need: AIKind[]; force?: boolean },
  now: number,
): boolean {
  if (ctx.mode === "off" || !ctx.visible || s.inFlight || s.count >= MAX_FETCHES || now < s.blockedUntil) return false;
  if (ctx.force) return true;
  return ctx.active && ctx.need.length > 0 && now - s.lastAt >= FETCH_EVERY_MS;
}

export function afterFetch(s: FetchState, r: { ok: true } | { ok: false; retryAfterMs?: number }, now: number): FetchState {
  return {
    lastAt: now,
    blockedUntil: r.ok ? s.blockedUntil : now + Math.max(r.retryAfterMs ?? 0, FETCH_FAIL_MS),
    count: s.count + 1,
    inFlight: false,
    round: s.round + 1,
  };
}

const MODES: MCMode[] = ["auto", "regie", "off"];
export function readMode(search: string, stored: string | null): MCMode {
  const q = new URLSearchParams(search).get("mc");
  if (q && (MODES as string[]).includes(q)) return q as MCMode;
  return stored && (MODES as string[]).includes(stored) ? (stored as MCMode) : "auto";
}
