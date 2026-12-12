# Festival Wrapped (HackStage 2026, Track 04 „Live & Festivals")

O aplicație web pentru telefon:
- un Wrapped de festival făcut din ora pozelor din galerie, pusă lângă programul pe scene;
- un Moshpit Meter live, cu ecran mare pentru scenă;
- un dashboard pentru organizator.

**Live:** https://beach-please-wrapped.vercel.app

| Pagină | Ce face |
|---|---|
| `/wrapped` | Wrapped-ul din galerie: alegi pozele, le citim ora pe telefon, „Am ghicit bine?”, story de distribuit. `/wrapped?demo` = demo cu date fictive. |
| `/mosh` | Moshpit Meter: accelerometrul telefonului → scor 0–100, trimis live pe `/stage`. |
| `/stage` | Ecranul mare: clasamentul live, melodia care cântă, QR pentru intrare. Tasta O = panoul operatorului. |
| `/dashboard` | Dashboard-ul organizatorului: reach estimat, presale 2027, harta mosh-ului (date simulate + contoare live). |
| `/crew` | Crew: prieteni și grupuri fără cont. Cu cine ai stat cel mai mult, seturile comune, highlights. `/crew/DEMO42` = crew demo, fără rețea. |
| `/probe/*` | Pagini de test pentru telefon: ora din poze/clipuri, fețe, mosh din clipuri. |

## Rulare

```bash
npm install
npm run dev
npx next typegen   # într-un clone curat, înainte de tsc (altfel: „Cannot find name 'LayoutProps'”)
npx tsc --noEmit
npx vitest run
npm run build      # prebuild copiază wasm-ul MediaPipe în public/mediapipe
```

Variabile de mediu (`.env.local`, nu se pun în git): `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_USE_BP_LOGO`, `NEXT_PUBLIC_AI_IMAGES`.
Schema Supabase (tabelul `events` + view-ul `event_counts`, cu RLS): `supabase/schema.sql`.

## Unelte AI folosite

**La construire:**
- **Claude Code** (Anthropic, model Claude Opus 5.5): a scris codul, în sesiuni paralele pe două laptopuri. Echipa a dat direcția, a testat pe telefoane și a verificat fiecare pas.

**În aplicație:**
- **Claude Opus 5.5** prin API (`/api/analyze`, effort `low`, ieșire structurată validată cu zod, fallback pe server la refuz). Alege tipul de festivalier și scrie textele din story. Dacă API-ul nu răspunde în 9 s, aplicația folosește textele locale și persona calculată pe telefon.
  - **Implicit pleacă doar statistici anonime** (număr de poze, ore, seturi, scorul mosh): nicio poză, niciun nume de persoană (Art. 9.5).
  - **Pozele pleacă doar dacă** `NEXT_PUBLIC_AI_IMAGES=on` (după acordul organizatorilor) **și** utilizatorul bifează. Atunci pleacă maxim 24, micșorate la 512 px, cu fețele pixelate pe telefon înainte de trimitere. Dacă o față nu poate fi blurată, nu pleacă nicio poză.
  - **Gărzi pe `/api/analyze`** (endpoint public care plătește apeluri la Claude):
    - rate limit cu fereastră glisantă: ~10 cereri/min per telefon (`deviceId` aleator) + plasă de ~60/min per IP, ca sala și juriul de pe același Wi-Fi să nu se blocheze; în memorie, deci best-effort pe serverless (`lib/ai/rateLimit.ts`);
    - body-ul e citit cu plafon înainte de parsare: 25 KB doar text, 4 MB cu poze → 413;
    - serverul refuză pozele fără `NEXT_PUBLIC_AI_IMAGES=on`, peste 24 sau care nu sunt base64 JPEG sub ~200 KB;
    - orice eroare (400/403/413/429/5xx, timeout) iese ca JSON scurt `{ error, message }`, fără stack, iar clientul cade pe textele locale, fără ecran de eroare.
- **MediaPipe Face Detector** (Google, model BlazeFace short range): rulează **pe telefon**, nu pe server. Numără fețele (selfie / grup) și le blurează înainte de orice trimitere.
- **Conținutul generat cu AI e marcat** (Art. 9.2): fiecare slide cu text scris de AI are eticheta „✦ text generat cu AI”, pe ecran și în imaginea salvată.

## Librării

| Librărie | Versiune | Licență | Folosită pentru |
|---|---|---|---|
| Next.js | 16.5 | MIT | aplicația web |
| React | 19.3 | MIT | UI |
| Tailwind CSS | 4 | MIT | stiluri |
| @anthropic-ai/sdk | 1.20 | Apache-2.0 | apelul către Claude |
| zod | 4.6 | MIT | schema răspunsului AI |
| @supabase/supabase-js | 2.120 | MIT | realtime Mosh → `/stage`, contoare |
| exifr | 7.1 | MIT | ora din EXIF |
| mediabunny | 1.66 | MPL-2.0 | ora și cadrele din clipuri, pe telefon |
| @mediapipe/tasks-vision | 1.4 | Apache-2.0 | detecția fețelor, pe telefon |
| qrcode | 1.5 | MIT | QR pe story și pe `/stage` |
| remotion + @remotion/player | 4.0 | Remotion License | story-ul animat |
| Archivo, Inter, Geist (Google Fonts, `next/font`) | | SIL OFL 1.1 | fonturi |
| Vitest | 5.1 | MIT | teste |

**Remotion** are licență proprie: e gratuit pentru persoane fizice și firme de până la 3 angajați. Peste, e nevoie de „Company License”. Pentru hackathon e ok. Un client ca Beach, Please! ar avea nevoie de licența de companie, sau de player-ul simplu din aplicație (`StoryPlayer`, fără Remotion), care face același story fără animații.

## Seturi de date

| Date | Fișier | Sursă |
|---|---|---|
| Programul pe scene (136 de seturi, 3 scene, 8–12 iulie 2026) | `data/bp2026-timetable.json` | Reconstruit din surse publice: programul oficial preluat de Radio Impuls, Euronews.ro, Infomusic, plus iConcert.ro. Sursa fiecărui rând e în `../research/bp2026-program.csv`. Orele de final sunt estimate (= începutul artistului următor) și marcate în `confidence`. |
| Setlist-uri (18 artiști) | `data/setlists.json` | setlist.fm și surse publice, **uz necomercial**, listate în `../research/bp2026-setlists-si-surse.md`. |
| Wrapped demo | `data/demo-wrapped.json` | **Date fictive.** |
| Brățara demo (`BP26-DEMO`) | `data/wristband-demo.json` | **Date simulate.** |
| Dashboard | `data/dashboard-sim.json` | **Date simulate** (cifrele de context: `../research/pitch-cifre.md`, cu surse). Contoarele live vin din `events` (Supabase), fără date personale. |
| Crew demo (`DEMO42`) | `data/crew-demo.json` | **Date fictive** (porecle inventate, seturi din program). |
| Badge-uri | `data/badges.json` | Ferestre de timp alese de noi. |

Numele festivalului și ale artiștilor stau doar în `data/` (Art. 9.1). Logo-ul Beach, Please! apare doar cu `NEXT_PUBLIC_USE_BP_LOGO=on`.
Testele cu AI s-au făcut pe poze generate sau fără oameni.

## Note din Task 0 (ce dau telefoanele)

**iPhone, Safari 27.2 (UA raportează „iPhone OS 18_7”, înghețat), 12 dec:**
- **Poze (JPEG, Options → Location pornit):** vin `DateTimeOriginal`, `OffsetTimeOriginal` și GPS. `lastModified` = exact ora pozei, deci e un fallback bun la poze.
- **Clip `.mov`:** iOS dă o copie cu nume aleator (`<hash>.mov`).
  - `creationTime` (mvhd) = **momentul selecției**, deci e greșit. `date` (Apple) lipsește.
  - `lastModified` = ora reală a filmării.
  - Regula pentru clipuri: se ignoră `creationTime`/`date` dacă sunt la ±10 min de „acum”; atunci se folosește `lastModified`.
- **Senzor:** `acceleration` (fără gravitație) există, 60 Hz. `interval` vine în **secunde** (0.0167), nu în ms. La scuturat tare: ~48 m/s² (~5 g).
- **Fețe (MediaPipe, short range, CPU):**
  - Modelul se încarcă în 0,1–2 s (2 s la prima încărcare, în Chrome iOS). Detecția durează 20–50 ms pe poză.
  - **Selfie: merge** (1 față, 28% din lățime).
  - **Poza de grup cu 4 oameni: 0–1 fețe.** Modelul ratează fețele mici; testăm împărțirea pozei în 2×2 bucăți.
- **Poze fără EXIF** (ex. o imagine descărcată): fără dată și fără GPS. Se numără ca nedatate.

**Calibrare Mosh (iPhone, 12 dec):** cu FLOOR 1.5 / CEIL 15, mersul dădea ~5, săriturile ~90, săriturile tari 100 (prea ușor). Valori noi: `MOSH_RMS_FLOOR = 0.5`, `MOSH_RMS_CEIL = 22` m/s² RMS. Estimat: mers ~8, sărituri ~60, 100 doar la mosh foarte tare.

**Android:** de testat.

## Crew (prieteni și grupuri, fără cont)

`/crew`: creezi un crew sau intri cu un cod de 6 caractere (fără 0/O/1/I). `/crew/CODE` arată cu cine ai stat cel mai mult (seturi comune + timp împreună), setul la care a fost tot crew-ul, cel mai tare mosher, cine a stat cel mai târziu. `/crew/DEMO42` merge fără rețea, din `data/crew-demo.json`.

**Cum pornești crew-urile (o dată):** Supabase → proiectul „hackstage-wrapped” → SQL Editor → New query → lipești tot `supabase/crew.sql` → Run. Scriptul e idempotent. Până atunci, aplicația afișează „Crew-urile pornesc în curând” (RPC-ul lipsă = `PGRST202`), iar crew-ul demo merge oricum.

**Confidențialitate (Art. 9.5):**
- Crew-ul vede doar porecla ta (filtrată) și statisticile din Wrapped: seturile la care ai fost cu minutele, scorul maxim din Mosh Mode, câte zile ai fost, ora ultimei poze și tipul de festivalier. Nicio poză, niciun nume real.
- Intri doar după ce bifezi acordul pe ecranul de intrare, care spune ce se împarte.
- Fiecare telefon are o cheie de crew aleatorie (`bpw.crewKey`, 24 de caractere din `crypto.getRandomValues`), separată de id-ul din link-urile de invitație și care nu apare în niciun URL. Pe server nu se salvează cheia, doar hash-ul ei (sha256). `crew_join` reconstruiește payload-ul câmp cu câmp, deci altceva nu ajunge în tabel. `crew_get` nu întoarce niciun id.
- Wrapped-ul demo nu intră niciodată într-un crew real (e salvat local cu `demo: true`); doar `/crew/DEMO42` îl folosește. Un Wrapped real îl înlocuiește, un demo nu înlocuiește niciodată unul real.
- Crew-urile expiră după 7 zile și se șterg cu tot cu membri. „Ieși din crew” îți șterge rândul pe loc.
- Tabelele au RLS fără politici: accesul e doar prin funcțiile `crew_create`, `crew_info`, `crew_join`, `crew_get`, `crew_leave`.
