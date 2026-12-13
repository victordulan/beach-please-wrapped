// F11: harta datelor (pagina /privacy) și „Șterge datele mele”. Pur, cu dependențele injectate (teste fără browser).
// Fără nume de festival sau artiști (Art. 9.1). Coloana „Temei” e un draft pentru juristul organizatorului.
// Rândurile despre AI descriu TOT ce pleacă: tests/privacy.test.ts leagă textul de schemele trimise (un câmp nou
// în schemă pică testul până îl descrii aici). Cifrele pozelor vin din lib/ai/guards.ts, ca și în cod.
import { AI_IMAGES_ENABLED } from "@/lib/ai/client";
import { AI_IMAGE_SIDE, MAX_IMAGES } from "@/lib/ai/guards";
import { plural } from "@/lib/crew";

export type DataRow = { what: string; where: string; retention: string; basis: string; erase: string };

const NOT_KEPT = "Noi nu le salvăm; furnizorul AI le tratează după politica lui pentru API.";
const PHOTOS_TO_AI = `cel mult ${plural(MAX_IMAGES, "poză", "poze")}`;

/** Harta datelor. `imagesOn` = trimiterea de poze la AI pe acest server (NEXT_PUBLIC_AI_IMAGES, constantă în build). */
export function dataMap(imagesOn: boolean): DataRow[] {
  return [
    imagesOn
      ? {
          what: "Pozele și clipurile tale",
          where: "Pe telefon. Browserul citește ora din fiecare fișier. La AI pleacă poze doar dacă bifezi (rândul «Poze micșorate»).",
          retention: "Cât e pagina deschisă. Originalele nu le copiem nicăieri.",
          basis: "Le prelucrezi pe telefonul tău. Pentru AI: acordul tău, cu bifa.",
          erase: "Închizi pagina.",
        }
      : {
          what: "Pozele și clipurile tale",
          where: "Doar pe telefon. Browserul citește ora din fiecare fișier.",
          retention: "Cât e pagina deschisă. Nu le copiem nicăieri.",
          basis: "Nu pleacă de pe telefon, deci nu le prelucrăm noi.",
          erase: "Închizi pagina.",
        },
    {
      what: "Ora pozelor, câte fețe apar, lumina, mișcarea din clipuri, colajul",
      where: "Calculate pe telefon, în memoria paginii.",
      retention: "Cât e pagina deschisă.",
      basis:
        "Nu pleacă de pe telefon. La AI (rândul următor) ajung doar cifre calculate din ele, nu pozele sau clipurile: din ora pozelor, artiștii la care ai fost, minutele estimate pe set, zilele, ora ultimei poze și a altor momente și pozele la apus; din fețe, ce parte sunt selfie-uri și ce parte sunt de grup; din clipuri, scorul de mosh.",
      erase: "Închizi pagina.",
    },
    {
      what: "Statisticile Wrapped-ului, pentru textele AI (10 câmpuri)",
      where:
        "Claude (Anthropic), prin serverul nostru, ca să scrie textele: artiștii din program la care ai fost, artistul la care ai stat cel mai mult, ora ultimei poze, câte poze la apus, scorul maxim de mosh, câte zile ai venit, ce parte din poze sunt selfie-uri și ce parte sunt poze de grup, tipul de festivalier propus de telefon și momente din festivalul tău: ziua și ora primului set, a celor mai lungi 3 seturi (cu minutele estimate), a ultimei poze și a celei mai lungi zile, scorul maxim de mosh cu ora, artistul și piesa din program; câte poze la apus și câte seturi și zile. La Claude nu ajunge id-ul aleator al telefonului: îl folosește doar serverul nostru, pentru limită.",
      retention: NOT_KEPT,
      basis: "Serviciul cerut de tine: textele Wrapped-ului. Fără nume, email sau număr.",
      erase: "Nu rămâne nimic la noi de șters.",
    },
    imagesOn
      ? {
          what: "Poze micșorate, cu fețele blurate (opțional)",
          where: `Claude (Anthropic), prin serverul nostru, doar pentru textele Wrapped-ului și doar dacă bifezi: ${PHOTOS_TO_AI} din zilele festivalului, fără clipuri, micșorate la ${AI_IMAGE_SIDE} px pe latura mare (JPEG). Fețele găsite de detector sunt blurate pe telefon, înainte să plece; dacă detectorul nu merge, nu pleacă nicio poză.`,
          retention: NOT_KEPT,
          basis: "Acordul tău, cu bifa de pe ecran.",
          erase: "Nu bifezi. Fără bifă nu pleacă nicio poză.",
        }
      : {
          what: "Poze micșorate, cu fețele blurate (opțional)",
          where: "Nicăieri: pe acest server, trimiterea de poze la AI e oprită.",
          retention: "Nu pleacă nicio poză, deci nu stă nicăieri.",
          basis: "Ar porni doar cu acordul tău, cu bifa de pe ecran.",
          erase: "Nimic de șters.",
        },
    {
      what: "Modelul care găsește fețele, descărcat de la Google",
      where:
        "Telefonul îl descarcă de la Google (storage.googleapis.com) când deschizi alegerea pozelor. Nu pleacă nimic de-al tău: Google vede doar cererea de fișier (IP-ul, browserul și site-ul de unde vine).",
      retention: "La Google, după politica lui. La noi nu ajunge nimic.",
      basis: "Ca fețele să fie numărate (și, cu bifa, blurate) chiar pe telefon.",
      erase: "Nu rămâne nimic la noi de șters.",
    },
    {
      what: "Premiile găștii: cifrele anonime ale crew-ului",
      where:
        "Claude (Anthropic), prin serverul nostru, când cineva din crew apasă «Dă premiile găștii». Pleacă cifrele tuturor membrilor, deci și ale celorlalți, cu id-uri M1, M2… în loc de porecle: câte concerte, minutele, zilele, ora ultimei poze (HH:MM), scorul de mosh, tipul de festivalier, câte seturi după miezul nopții, minutele la setul cu cei mai mulți din crew și cu cine din crew a stat fiecare cel mai mult (id, minute, seturi). Plus câți sunteți, câte seturi diferite și câți ați fost la setul cel mai comun. La Claude nu ajunge id-ul aleator al telefonului: îl folosește doar serverul nostru, pentru limită.",
      retention: `${NOT_KEPT} Premiile rămân doar pe telefon.`,
      basis:
        "Serviciul cerut de cine apasă butonul. Fără porecle, fără numele sau codul crew-ului: poreclele le pune telefonul. Textul e marcat «✦ text generat cu AI».",
      erase: "Nu rămâne nimic la noi de șters. Premiile salvate pe telefon pleacă la «Șterge datele mele».",
    },
    {
      what: "Crainicul de pe ecranul mare: cifrele sălii",
      where:
        "Claude (Anthropic), prin serverul nostru. Pleacă de pe ecranul mare, nu de pe telefoane, cel mult o dată la 30 de secunde cât e lume în pit (sau când cere operatorul): câte telefoane sunt în pit (sau în bătălie), energia medie, scorul maxim, recordul serii, tendința din ultimele 10 secunde, scorul liderului, dacă se cântă o melodie (da/nu), câte crew-uri sunt, diferența dintre primele două scoruri; plus ecranul (scena sau bătălia), ce fel de replici cere și numărul rundei.",
      retention: NOT_KEPT,
      basis:
        "Interes legitim: replicile crainicului de pe ecran. Fără porecle sau titluri: porecla liderului și titlul melodiei le pune ecranul în replică, după răspuns.",
      erase: "Nu rămâne nimic la noi de șters. Operatorul poate opri crainicul din panoul lui.",
    },
    {
      what: "Scorul live din Mosh: id aleator, porecla, scorul, crew-ul (cod hash-uit și numele)",
      where: "Supabase Realtime, spre ecranul mare. Nu se scrie în nicio bază de date.",
      retention: "Doar pe ecranul mare, cât e deschis.",
      basis: "Participi când intri în pit.",
      erase: "Ieși din pit.",
    },
    {
      what: "Recordul de mosh, porecla, lista crew-urilor, Wrapped-ul salvat pentru crew, premiile găștii",
      where: "Doar pe telefon (localStorage).",
      retention: "Până le ștergi.",
      basis: "Le păstrezi pe telefonul tău, pentru tine.",
      erase: "«Șterge datele mele», mai jos.",
    },
    {
      what: "Crew: numele crew-ului, porecla, seturile (cu minutele), zilele, ora ultimei poze, scorul de mosh, tipul de festivalier",
      where:
        "Supabase. Datele membrilor le văd doar membrii; numele crew-ului și câți sunteți le vede oricine are codul. Cheia telefonului se ține doar ca sha256, niciodată în clar.",
      retention:
        "7 zile; apoi nu le mai vede nimeni și se șterg la următorul crew creat sau la următoarea intrare într-un crew. Crew-ul se șterge și când pleacă ultimul membru.",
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
      what: "Contoare anti-abuz: câte cereri au venit, pe id aleator sau pe IP",
      where:
        "Supabase, tabelul rate_hits, închis pentru telefoane. La evenimente: id-ul aleator al telefonului, în clar, ca în tabelul de evenimente. La evenimente și la crew: IP-ul, doar ca amprentă sha256 (nu în clar, dar tot dată personală; la IPv6, rețeaua /64).",
      retention: "Ferestre de 1 sau 10 minute. Rândurile mai vechi de 20 de minute se șterg din când în când, la cererile care vin după.",
      basis: "Interes legitim: oprim scripturile care umflă cifrele sau fac crew-uri pe bandă.",
      erase: "Se șterge singur.",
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
      where: "Doar memoria serverului nostru; fiecare instanță are lista ei. Codul nostru nu le scrie nicăieri.",
      retention: "Cât trăiește instanța serverului: de obicei minute, la trafic continuu și ore.",
      basis: "Protecție împotriva abuzului și a costurilor AI.",
      erase: "Se șterge singur, când se oprește instanța.",
    },
    {
      what: "Lista «Ce a plecat de pe telefon»",
      where: "Doar pe telefon (sessionStorage). Nu se trimite nicăieri.",
      retention: "Până închizi tab-ul.",
      basis: "Transparență: vezi ce a plecat.",
      erase: "Închizi tab-ul sau «Șterge datele mele».",
    },
    {
      what: "Rezultatul tău din drop: id aleator, porecla, scorul și reflexul",
      where:
        "Supabase Realtime, o singură dată pe drop, spre proiector (/drop), unde top 3 și cel mai rapid apar cu porecla. Rezultatul sălii (aceste porecle și scorurile fără nume) ajunge apoi pe toate telefoanele cu /mosh deschis. Nu se scrie în nicio bază de date.",
      retention: "Doar pe ecranele deschise. Laptopul operatorului îl ține în tab (sessionStorage) până apare rezultatul sălii.",
      basis:
        "Participi când drop-ul apare pe ecranul tău: dacă senzorul merge deja (în pit sau pe Android) intri singur, altfel cu «Intră în drop». Măsoară doar cât ține drop-ul.",
      erase:
        "«Renunț» (înainte de zero), «Nu acum» sau ieșirea din pagină înainte de final: nu pleacă nimic. După final nu rămâne nimic de șters.",
    },
    {
      what: "Song Heat: reacția ta pe fiecare piesă, din scorul de mosh (vârf, medie, câte secunde ai stat în pit)",
      where:
        "Supabase, tabelul song_heat: un rând pe piesă, cu vârful, media, câte scoruri și câte secunde ai stat în pit, piesa pusă pe ecranul mare (artist și titlu) și dacă telefonul e în modul test. Telefonul apare doar ca sha256 (cu prefix propriu), fără poreclă sau crew. Totalurile pe piesă, fără hash-uri, le poate citi oricine, ca pe /label.",
      retention:
        "Cât durează campania, apoi golim tabelul. Contoarele anti-abuz din rate_hits țin hash-ul telefonului și amprenta sha256 a IP-ului; rândurile mai vechi de 20 de minute se șterg din când în când.",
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
}

/** Harta pentru serverul ăsta (trimiterea de poze la AI e fixată în build). */
export const DATA_MAP: DataRow[] = dataMap(AI_IMAGES_ENABLED);

/** Prima frază din /privacy. Cu trimiterea de poze pornită, nu mai pretinde că pozele nu pleacă. */
export function privacySummary(imagesOn: boolean): string {
  return imagesOn
    ? `Pe scurt: o poză pleacă de pe telefon doar dacă bifezi. Atunci, ${PHOTOS_TO_AI} ajung la AI, micșorate și cu fețele blurate pe telefon. În rest, la AI pleacă doar statistici anonime. Nu avem conturi.`
    : "Pe scurt: pozele nu pleacă de pe telefon. La AI pleacă doar statistici anonime. Nu avem conturi.";
}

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
