// F11: harta datelor (pagina /privacy) și „Șterge datele mele”. Pur, cu dependențele injectate (teste fără browser).
// Fără nume de festival sau artiști (Art. 9.1). Coloana „Temei” e un draft pentru juristul organizatorului.

export type DataRow = { what: string; where: string; retention: string; basis: string; erase: string };

export const DATA_MAP: DataRow[] = [
  {
    what: "Pozele și clipurile tale",
    where: "Doar pe telefon. Browserul citește ora din fiecare fișier.",
    retention: "Cât e pagina deschisă. Nu le copiem nicăieri.",
    basis: "Nu pleacă de pe telefon, deci nu le prelucrăm noi.",
    erase: "Închizi pagina.",
  },
  {
    what: "Ora pozelor, câte fețe apar, lumina, colajul",
    where: "Calculate pe telefon, în memoria paginii.",
    retention: "Cât e pagina deschisă.",
    basis: "Nu pleacă de pe telefon.",
    erase: "Închizi pagina.",
  },
  {
    what: "Statisticile Wrapped-ului: seturi, ora ultimei poze, zile, scorul de mosh (9 câmpuri)",
    where: "Claude (Anthropic), prin serverul nostru, ca să scrie textele.",
    retention: "Noi nu le salvăm; furnizorul AI le tratează după politica lui pentru API.",
    basis: "Serviciul cerut de tine: textele Wrapped-ului. Fără nume, email sau număr.",
    erase: "Nu rămâne nimic la noi de șters.",
  },
  {
    what: "Poze micșorate, cu fețele blurate (opțional)",
    where: "Claude (Anthropic), prin serverul nostru. Doar dacă e pornit pe server și bifezi tu.",
    retention: "Noi nu le salvăm; furnizorul AI le tratează după politica lui pentru API.",
    basis: "Acordul tău, cu bifa de pe ecran.",
    erase: "Nu bifezi. Fără bifă nu pleacă nicio poză.",
  },
  {
    what: "Scorul live din Mosh: id aleator, porecla, scorul, crew-ul (cod hash-uit și numele)",
    where: "Supabase Realtime, spre ecranul mare. Nu se scrie în nicio bază de date.",
    retention: "Doar pe ecranul mare, cât e deschis.",
    basis: "Participi când intri în pit.",
    erase: "Ieși din pit.",
  },
  {
    what: "Recordul de mosh, porecla, lista crew-urilor, Wrapped-ul salvat pentru crew",
    where: "Doar pe telefon (localStorage).",
    retention: "Până le ștergi.",
    basis: "Le păstrezi pe telefonul tău, pentru tine.",
    erase: "«Șterge datele mele», mai jos.",
  },
  {
    what: "Crew: porecla, seturile, ora ultimei poze, tipul de festivalier",
    where: "Supabase. Cheia telefonului se ține doar ca sha256, niciodată în clar.",
    retention: "7 zile, apoi crew-ul se șterge singur.",
    basis: "Acordul tău, pe ecranul de intrare în crew.",
    erase: "«Ieși din crew» sau «Șterge datele mele».",
  },
  {
    what: "Cifre anonime: tipul de eveniment și un id aleator",
    where: "Supabase, tabelul de evenimente.",
    retention: "Cât durează campania. Le folosim doar ca totaluri.",
    basis: "Interes legitim: câți au făcut un Wrapped, câți au intrat în pit.",
    erase: "«Șterge datele mele» îți dă un id nou. Rândurile vechi rămân doar ca totaluri, fără legătură cu tine.",
  },
  {
    what: "Brățara demo",
    where: "Doar pe telefon. Datele sunt simulate.",
    retention: "Cât e pagina deschisă.",
    basis: "Exemplu, nu date despre tine.",
    erase: "Închizi pagina.",
  },
  {
    what: "Adresa IP și id-ul aleator, pentru limita la AI",
    where: "Doar memoria serverului nostru. Nu le scriem nicăieri.",
    retention: "Câteva minute, cât trăiește instanța serverului.",
    basis: "Protecție împotriva abuzului.",
    erase: "Se șterge singur.",
  },
  {
    what: "Lista «Ce a plecat de pe telefon»",
    where: "Doar pe telefon (sessionStorage). Nu se trimite nicăieri.",
    retention: "Până închizi tab-ul.",
    basis: "Transparență: vezi ce a plecat.",
    erase: "Închizi tab-ul sau «Șterge datele mele».",
  },
  {
    what: "Song Heat: reacția ta pe fiecare piesă, din scorul de mosh (vârf, medie, câte secunde ai stat în pit)",
    where:
      "Supabase, tabelul song_heat, cu piesa pusă pe ecranul mare. Telefonul apare doar ca sha256 (cu prefix propriu), fără poreclă sau crew. /label vede doar totaluri pe piesă.",
    retention: "Cât durează campania, apoi golim tabelul. Limita anti-abuz ține câteva minute doar sha256 al IP-ului.",
    basis: "Interes legitim: artistul și casa de discuri văd ce piese au mișcat sala, doar ca totaluri.",
    erase: "«Șterge datele mele» îți dă un id nou. Rândurile vechi rămân doar ca totaluri pe piesă, fără legătură cu tine.",
  },
  {
    what: "Raportul pentru artist de pe /label (laptopul de la proiector)",
    where:
      "Claude (Anthropic), prin serverul nostru. Pleacă doar cifre pe piesă (telefoane, medie, vârf, secunde), piesele ca #1, #2…: fără titluri, nume sau id-uri.",
    retention: "Noi nu le salvăm pe server; furnizorul AI le tratează după politica lui pentru API. Ultimul raport rămâne doar pe laptop.",
    basis: "Interes legitim: un rezumat pentru artist, din totaluri anonime.",
    erase: "«Șterge datele mele», pe laptop. Pe server nu rămâne nimic de șters.",
  },
];

/** Telefoanele de QA rămân în afara cifrelor de tracțiune. */
export const KEEP_LOCAL_KEYS = ["bpw.qa"] as const;
/** Texte demo fictive, nu despre tine: demo-ul pornește repede și după ștergere. */
export const KEEP_LOCAL_PREFIXES = ["bpw.demoAI."] as const;

type KV = {
  readonly length: number;
  key(i: number): string | null;
  getItem(k: string): string | null;
  removeItem(k: string): void;
};

export type DeleteDeps = {
  codes: string[];
  leave: (code: string) => Promise<{ status: string }>;
  local: KV | null;
  session: KV | null;
  timeoutMs?: number;
};
export type DeleteReport = { crewsLeft: number; crewsFailed: number; keysCleared: number };

const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const DEMO_CODE = "DEMO42";
const LEFT = new Set(["ok", "not_found", "not_ready"]);

export function bpwKeysToClear(keys: string[], scope: "local" | "session"): string[] {
  return keys.filter((k) => {
    if (!k.startsWith("bpw.")) return false;
    if (scope === "session") return true;
    if ((KEEP_LOCAL_KEYS as readonly string[]).includes(k)) return false;
    return !KEEP_LOCAL_PREFIXES.some((p) => k.startsWith(p));
  });
}

function wipe(s: KV | null, scope: "local" | "session"): number {
  if (!s) return 0;
  let keys: string[] = [];
  try {
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k !== null) keys.push(k);
    }
  } catch {
    keys = [];
  }
  let n = 0;
  for (const k of bpwKeysToClear(keys, scope)) {
    try {
      s.removeItem(k);
      n++;
    } catch {
      /* mai departe */
    }
  }
  return n;
}

async function leaveOne(code: string, leave: DeleteDeps["leave"], ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const r = await Promise.race([
      Promise.resolve().then(() => leave(code)),
      new Promise<null>((res) => {
        timer = setTimeout(() => res(null), ms);
      }),
    ]);
    return !!r && LEFT.has(r.status);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Nu aruncă niciodată. 1) iese din crew-uri (cheia crew-ului e încă pe telefon); 2) abia apoi șterge bpw.*
 * din localStorage (fără QA și textele demo) și tot bpw.* din sessionStorage. deviceId și cheia crew-ului
 * se schimbă la următoarea folosire.
 */
export async function deleteMyData(d: DeleteDeps): Promise<DeleteReport> {
  const codes = [...new Set((Array.isArray(d.codes) ? d.codes : []).map((c) => String(c ?? "").trim().toUpperCase()))].filter((c) => CODE_RE.test(c) && c !== DEMO_CODE);
  const results = await Promise.all(codes.map((c) => leaveOne(c, d.leave, d.timeoutMs ?? 8000)));
  const crewsLeft = results.filter(Boolean).length;
  return {
    crewsLeft,
    crewsFailed: results.length - crewsLeft,
    keysCleared: wipe(d.local, "local") + wipe(d.session, "session"),
  };
}
