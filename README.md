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
| `/bilet` | Wrapped din bilet (date simulate): scrii codul de pe cartonaș (`J1`) sau scanezi QR-ul → „Brățara știe deja” → story-ul, fără poze și fără aplicație. |
| `/print-tickets` | Cartonașele de printat (A4, 8 pe pagină) cu QR semnat, pentru juriu și evaluatori. `?code=J1` = un singur cartonaș mare. |
| `/t/[token]` | Linkul semnat din QR / email: verifică semnătura și expirarea, apoi trimite la `/bilet`. |
| `/privacy` | Harta datelor: ce date folosim, unde stau, cât timp, cum le ștergi. |
| `/crainic` | Repetiția crainicului AI pe o sală simulată (pe `/stage` apare după montare). Tasta M = panoul crainicului. |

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
Opțional: `TICKET_LINK_SECRET` (minimum 16 caractere) semnează linkurile din cartonașe. Fără ea, linkurile se semnează cu o cheie publică de test care deschide doar codurile simulate. Dacă o setezi, printează cartonașele din nou.
Securitatea tabelelor (limite pe IP și pe telefon, `track_event`): `supabase/hardening.sql`, vezi mai jos „Securitate Supabase”.

## Unelte AI folosite

**La construire:**
- **Claude Code** (Anthropic, model Claude Opus 5.5): a scris codul, în sesiuni paralele pe două laptopuri. Echipa a dat direcția, a testat pe telefoane și a verificat fiecare pas.

**În aplicație:**
- **Claude Opus 5.5** prin API (`/api/analyze`, effort `low`, ieșire structurată validată cu zod, fallback pe server la refuz). Alege tipul de festivalier și scrie textele din story. Dacă API-ul nu răspunde în 9 s, aplicația folosește textele locale și persona calculată pe telefon.
  - **Implicit pleacă doar statistici anonime** (număr de poze, ore, seturi, scorul mosh): nicio poză, niciun nume de persoană (Art. 9.5).
  - **Pozele pleacă doar dacă** `NEXT_PUBLIC_AI_IMAGES=on` (după acordul organizatorilor) **și** utilizatorul bifează. Atunci pleacă maxim 24, micșorate la 512 px, cu fețele pixelate pe telefon înainte de trimitere. Dacă o față nu poate fi blurată, nu pleacă nicio poză.
  - **Gărzi pe `/api/analyze`** (endpoint public care plătește apeluri la Claude):
    - rate limit cu fereastră glisantă: ~10 cereri/min per telefon (`deviceId` aleator) + plasă de ~60/min per IP, ca sala și juriul de pe același Wi-Fi să nu se blocheze; în memorie, deci best-effort pe serverless (`lib/ai/rateLimit.ts`);
    - buget global pe instanță: 100 de apeluri la Claude pe minut și 300 pe oră (fereastră glisantă). În Anthropic Console nu e pusă o limită lunară, deci plafoanele din cod sunt plafonul de cost;
    - body-ul e citit cu plafon înainte de parsare: 25 KB doar text, 4 MB cu poze → 413;
    - serverul refuză pozele fără `NEXT_PUBLIC_AI_IMAGES=on`, peste 24 sau care nu sunt base64 JPEG sub ~200 KB;
    - orice eroare (400/403/413/429/5xx, timeout) iese ca JSON scurt `{ error, message }`, fără stack, iar clientul cade pe textele locale, fără ecran de eroare.
- **Claude Opus 5.5, crainicul de pe proiector** (`/api/mc`, effort `low`, ieșire structurată, fallback la refuz): scrie dinainte șabloane de replici cu locuri libere (`{lider}`, `{scor}`…), completate pe ecran din datele reale. La Claude pleacă doar cifre despre sală. Replicile poartă eticheta „AI · live”. Detalii mai jos, la „Crainicul AI”.
- **Claude Opus 5.5, premiile găștii** (`/api/crew-awards`, același tipar): membrii pleacă redenumiți M1…Mn, doar cu cifre, fără porecle, coduri sau artiști. Fiecare premiu e verificat pe telefon contra datelor; textul e marcat „✦ text generat cu AI”.
- **Claude Opus 5.5, raportul pentru artist de pe `/label`** (`/api/label-brief`, același tipar, F4): pleacă doar cifre pe piesă (telefoane, medie, vârf, secunde), cu piesele numite #1, #2…; titlurile le pune înapoi laptopul. Orice eșec duce la un rezumat local, fără AI. Textul AI e marcat „✦ Generat cu AI din date anonime”. Detalii mai jos, la „Song Heat”.
- **THE DROP** (`/drop`, F1) nu face niciun apel la AI.
- **Claude Opus 5.5, cardul „Festivalul tău, povestit de AI”** (același apel `/api/analyze`, fără cerere în plus): Claude scrie 2–3 momente concrete, câte o propoziție, din cifrele anonime trimise (zi și oră, artist din program, minutele de la un set, scorul de mosh și piesa). **Serverul verifică fiecare moment** (`lib/ai/moments.ts`, `checkLine`): un moment trece doar dacă fiecare cifră, oră, zi, artist și titlu din el apare în datele utilizatorului. Momentele inventate dispar, iar sub 2 momente adevărate cardul nu mai apare (nu scriem local text „de AI”). Aceeași verificare se aplică replicii tipului de festivalier. Cardul poartă marcajul „✦ AI” și subtitlul „Scris de AI din cifrele tale, fără poze.”
- **Wrapped din bilet** (`/bilet`) nu face niciun apel la AI: textele lui au fost generate dinainte cu Claude din statisticile anonime ale profilurilor simulate și sunt marcate „text generat cu AI”.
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
| @remotion/transitions | 4.0 | Remotion License | tranzițiile dintre slide-uri în story |
| playwright-core (dev) | 1.66 | Apache-2.0 | scripturile de captură pentru demo (`scripts/capture-demo.mjs`), cu Chrome-ul instalat |

**Remotion** are licență proprie: e gratuit pentru persoane fizice și firme de până la 3 angajați. Peste, e nevoie de „Company License”. Pentru hackathon e ok. Un client ca Beach, Please! ar avea nevoie de licența de companie, sau de player-ul simplu din aplicație (`StoryPlayer`, fără Remotion), care face același story fără animații.

**Muzica de fundal din story** (cardurile cu artiști și seturi: quiz, seturi, top 5, punctual, primul/ultimul set, mosh, rezumat) e **originală și generată în browser** cu Web Audio API (oscilatoare + zgomot alb, 120 BPM, 4 variații scrise de noi): fără sample-uri, fără fișiere descărcate, fără melodiile artiștilor (Art. 9.1), fără AI. Codul: `lib/storyAudio.ts` (ce se cântă, testat) și `components/story/StoryMusic.tsx` (sinteza, butonul de sunet din rândul de sus, ținut minte în `localStorage`). Volum -14 dB, fade de 500 ms la schimbarea cardului; tace cât ții apăsat, la share, cu tab-ul ascuns; pe iPhone respectă butonul de silențios.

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
| Bilete demo (13 coduri, 6 profiluri) | `data/tickets-demo.json` | **Date simulate**: scanări la intrarea în scene inventate pe programul real. Textele `ai` sunt generate cu Claude din statisticile anonime și marcate. |
| Simulare GPS (`/bilet` → „Simulare GPS (exemplu)”) | `data/aftr-simulare-gps.json` | **Date simulate**: un traseu inventat de noi, în formatul sesiunii AFTR v1 (`source: "replay"`), cu 3 vizite într-o seară din program: Main Stage 22:40–23:00, Essence Stage 23:10–23:30, Main Stage 23:40–00:10. Orele sunt alese de noi ca să cadă peste seturi reale din `data/bp2026-timetable.json`; nu vin de la nicio persoană sau telefon. Fără coordonate. |
| Sesiuni AFTR de test | `tests/fixtures/aftr/*.json` | **Date de test**: exporturi ale aplicației iOS din Simulator (poziții simulate, fără coordonate în fișier) și cazuri invalide pentru parser. Doar pentru Vitest. |
| Artiști (tab-ul din dashboard) | `data/artists-sim.json` | **Date simulate** (`scripts/gen-artists.mjs`, seed fix). |
| Pachetul de poze demo | `data/demo-pack-plan.json` | Planul pozelor de test pentru telefonul de demo: ore puse pe seturi reale din program. |
| Numele festivalului | `data/festival.json` | Singurul loc cu numele festivalului și link-ul de presale (Art. 9.1). |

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

## Integrare: bilet → link semnat → Wrapped (F3)

Fluxul: cartonaș sau email după festival → `GET /t/{token}` → `307 /bilet?cod={cod}` → „Brățara știe deja” → story-ul Wrapped. Fără poze, fără aplicație.

- **Token:** `base64url(JSON {c: cod, e: expirare_în_secunde}) + "." + base64url(HMAC-SHA256(TICKET_LINK_SECRET, payload))`, implementat în `lib/ticketLink.ts` (Web Crypto). Nu conține nume, email, telefon sau număr real de bilet, și expiră.
- **Verificare:** se verifică întâi semnătura, apoi expirarea. Un token modificat, expirat sau necunoscut duce la `/bilet?eroare=invalid|expired|unknown`, cu un mesaj calm și câmpul pentru cod. Ruta răspunde cu 307, nu cu eroare (excepție: un URL cu un `%` stricat, oprit de Next înainte de rută).
- **Fără TICKET_LINK_SECRET (mod demo):** linkurile se semnează cu o cheie publică de test. Rezolvă doar codurile simulate din `data/tickets-demo.json`, deci un token falsificat nu ajunge la nimic altceva. `/print-tickets` arată un avertisment.
- **Coduri de mână:** pe `/bilet` se poate scrie codul scurt de pe cartonaș (`J1`, `T4`) sau codul întreg (`BP26-J1`).
- **Ce trebuie să conțină exportul de cashless/ticketing, per cod de bilet:**
  - `scans[{ stageId, in, out }]` (ISO, ora locală);
  - `topUps`;
  - `spendByCategory`.
- **Calcul:** `lib/ticketWrapped.ts` suprapune scanările peste program. Un set intră dacă stai cel puțin min(15 min, jumătate din set). Statisticile ies din același `buildWrappedStats` ca fluxul din poze. Persona e verificată prin test că iese din date.
- **În producție:** serverul rezolvă codul în scanări după verificarea tokenului. În demo, cele 6 profiluri fictive (~6 KB) sunt în bundle.
- **Rute noi:** `/t/[token]` (redirect), `/bilet` (cod sau QR → story), `/print-tickets` (cartonașe A4 cu QR; `?code=J1` = un singur cartonaș mare).
- **Variabilă de mediu:** `TICKET_LINK_SECRET` (opțională, minimum 16 caractere). După ce o schimbi, printează din nou cartonașele.
- **Set de date:** `data/tickets-demo.json`, fictiv (Art. 9.5). Conține 13 coduri (J1–J3 juriu, T1–T10 evaluatori) pe 6 profiluri. Textele din `ai` sunt generate cu Claude din statisticile anonime ale profilului și apar marcate „text generat cu AI” (Art. 9.2). Fișierul nu conține nume de festival sau de artiști.
- **Etichetare:** fiecare slide și fiecare PNG distribuit poartă „exemplu · date simulate” în footer.
- **AI:** fluxul din bilet nu face niciun apel la `/api/analyze`.

## Scena ta: timpul pe scene din aplicația iOS sau din Simularea GPS (AFTR B)

- **Ce arată:** „Timp pe scene” în `/bilet` (minute în zona fiecărei scene, total, intrări și ieșiri) și cardul **„Scena ta”** în Wrapped (scena dominantă, cu un profil scurt: „Fidel scenei”, „Bumerang”…). Logica e în `lib/stageTime.ts`, `lib/stageView.ts`, `lib/stageStory.ts` și `lib/gpsStory.ts`, fără DOM și fără rețea.
- **De unde vin datele**, pe două drumuri, ambele locale:
  - **„Importă sesiunea AFTR”:** fișierul JSON v1 exportat de aplicația iOS „Mod festival” (`{ version: 1, source, festivalId, visits: [{ stageId, in, out }] }`). `lib/aftrSession.ts` îl validează strict: maxim 100 KB și 2000 de vizite, ore ISO cu fus orar explicit, doar scenele din `data/`, fără câmpuri în plus. Fișierul e citit în browser și ținut doar în memoria paginii; nu se salvează și nu se urcă.
  - **„Simulare GPS (exemplu)”:** `data/aftr-simulare-gps.json` (rândul din „Seturi de date”). E marcată pe ecran și în imaginile salvate ca „Simulare GPS” / „exemplu”. Venit din pit (`/bilet?sesiune=…`), e butonul principal, ca un jurat fără cartonaș să ajungă la Wrapped cu scorul lui.
- **Ce pleacă de pe telefon:** nicio vizită, oră, coordonată sau scenă. Nimic din sesiunea AFTR nu ajunge la server, la AI sau în link. Pleacă doar evenimentele anonime obișnuite (`wrapped_generated`, `story_shared`, `presale_click`), iar cele din simulare și din biletele simulate au ref-ul `"demo"` (`storyTrackRef` în `lib/simulated.ts`), deci dashboard-ul le scade (`event_counts.n_demo`). „Scena ta” și „Timp pe scene” nu fac niciun apel la AI.
- **De ce minutele sunt estimări:** o vizită spune doar că telefonul a fost în zona unei scene între două ore, nu că omul a stat cu fața la scenă. „La concerte” numără doar minutele din vizite care se suprapun cu seturile din program; restul rămâne „în zona scenei”. Pe ecran și în PNG scrie sursa: „Minute estimate din GPS.” / „din simularea GPS.” / „din scanări simulate.”. Fișierul importat nu e o dovadă de prezență sau de bilet, și asta scrie sub butonul de import.
- **Scorul din Mosh în Wrapped:** după o sesiune, „Vezi scorul în Wrapped” duce la `/bilet?sesiune=<ref aleator>`. Scorul nu e în URL: ref-ul cheamă vârful salvat local (`bpw.moshRefs`, `lib/moshRef.ts`) și îl pune pe cardul Mosh.
- Teste: `tests/aftr-session.test.ts`, `tests/stage-time.test.ts`, `tests/gps-story.test.ts`, `tests/simulated-ref.test.ts`, `tests/share-estimate.test.ts`, `tests/ticket-from-pit.test.ts`.

## Aplicația iOS „Mod festival” (prototip, ramura `aftr/ios`, folderul `ios/`)

- **Ce e:** un prototip SwiftUI care, cu acordul utilizatorului, estimează timpul petrecut în zona fiecărei scene și exportă doar intervalele (JSON v1, de mai sus), pe care le importi în `/bilet`. Detalii, pași de rulare și proba pe telefon: `ios/README.md`.
- **Framework-uri Apple, fără dependențe externe:** SwiftUI, CoreLocation (`CLLocationUpdate.liveUpdates`, `CLServiceSession`, `CLBackgroundActivitySession`, `CLMonitor` pentru regiuni), Foundation, UIKit, XCTest (teste unitare). Motorul de vizite (`StageEngine`) e cel testat în `gps-demo/`.
- **Fără AI și fără rețea:** aplicația nu face nicio cerere; are doar două linkuri care deschid site-ul în Safari (`/wrapped`, `/bilet`).
- **Ce rămâne pe telefon:** starea minimă și vizitele, în `Library/Application Support/AFTR/` (protejate, excluse din backup). Traseul (pozițiile) nu se salvează. La Stop, la expirare sau la retragerea accesului se șterg centrul zonei și starea motorului; rămân doar intervalele, până le ștergi din aplicație.
- **Stare:** verificat doar în Simulatorul iOS cu poziții simulate (37 de teste XCTest trec). **Fundal pe iPhone real neverificat.** Coordonatele oficiale ale scenelor lipsesc, așa că modul festival real e dezactivat; merge zona de test.

## Premiile găștii (F14): `/api/crew-awards`

- **Ce face:** pe `/crew/CODE`, un tap dă gășcii 4–6 premii („Închide festivalul”, „Cel mai tare mosh”…), scrise de **Claude (`claude-opus-5-5`, effort `low`, ieșire structurată, fallback pe server)**.
- **Art. 9.5 (pseudonimizare):**
  - Telefonul redenumește membrii M1…Mn și trimite doar cifre: seturi, minute, zile, ora ultimei poze, scorul de mosh, id-ul de persona și cu cine a stat cel mai mult.
  - Nu pleacă porecle, slotId-uri, artiști, date calendaristice, codul sau numele crew-ului.
  - Schema strictă respinge orice câmp în plus (400).
  - Poreclele le pune la loc telefonul (`lib/crewAwards.ts`).
- **Anti-halucinație:**
  - Fiecare premiu e validat separat: e aruncat dacă membrul n-a fost trimis, dacă nu e lider la cifra lui, dacă textul are o cifră care nu e în date, un M-id necunoscut sau un cuvânt interzis.
  - Cifra afișată lângă premiu o scrie telefonul, nu AI-ul.
- **Fallback:** premiile calculate pe telefon apar imediat (fără rețea / fără Claude). Cele de la AI le înlocuiesc când vin.
- **Art. 9.2:**
  - textul AI e marcat „✦ text generat cu AI” pe ecran și pe card;
  - crew-ul demo e marcat „exemplu · date simulate”.
- **Gărzi:** aceleași ca `/api/analyze`: body ≤ 25 KB, 60/min pe IP, 6/min pe telefon, 60/min pe instanță, erori JSON scurte.
- **Fișiere:**
  - `lib/crewAwards.ts`, `lib/ai/crewAwardsSchema.ts`, `lib/ai/crewAwardsClient.ts`, `app/api/crew-awards/route.ts`;
  - `components/awards/CrewAwards.tsx`;
  - cardul PNG în `lib/share.ts` (`drawCrewAwards`);
  - testele `tests/crew-awards*.test.ts`.
- **Date:** doar date fictive (`data/crew-demo.json` și nominalizatul fictiv „Radu” din `lib/crewDemo.ts`).

## Crainicul AI de pe proiector (F12)

O bandă sub ecranul mare scrie o replică scurtă când se întâmplă ceva în sală: record nou, sala explodează, lider nou, melodie nouă, depășire sau egalitate între crew-uri, invitație să intri în pit, pauză de respirat.

- **Nu așteaptă după AI.** Claude scrie dinainte ȘABLOANE (`/api/mc`, cel mult o dată la 30 s, doar când e cineva în pit), care stau într-un deck local. La eveniment, ecranul ia unul pe loc. Fără cheie, la timeout sau refuz, folosește replicile scrise de oameni.
- **Nu inventează nimic.** Un șablon cu orice cifră e respins. Numerele și numele vin doar din locurile libere (`{online}`, `{avg}`, `{record}`, `{lider}`, `{scor}`, `{gap}`, `{melodia}`), completate local din datele reale.
- **Art. 9.5:** la Claude pleacă doar cifre (telefoane, medie, maxim, record, trend, scorul liderului, diferența). Nickname-urile, numele crew-urilor, id-urile telefoanelor și titlurile melodiilor nu pleacă niciodată. Testele verifică exact corpul cererii.
- **Art. 9.1 / 9.2:** filtrul (pe server și pe client) respinge numele festivalului și ale artiștilor (citite din `data/`), linkurile, vulgarul și temele interzise (alcool, droguri, împins sau urcat pe scenă, politică). Replicile AI poartă eticheta „AI · live”.
- **Regie:** tasta M deschide panoul (Auto / Regie / Oprit). În Regie, AI-ul doar propune, iar operatorul aprobă sau respinge. Esc scoate replica de pe ecran. Jurnalul replicilor se poate copia. Replicile de siguranță sunt scrise de oameni. `?mc=off|auto|regie` fixează modul.
- **Cost:** cel mult ~2 apeluri/min pe proiector și 120 pe încărcare de pagină. Serverul permite 4/min pe IP și 6/min global (best-effort, pe instanță).
- **Unde apare:** pe `/crainic` (repetiție pe o sală simulată, marcată „exemplu · date simulate”) și, după montarea de către L2, pe `/stage` și în bătălia de crew (`/battle`, `/stage` + B).
- **AI:** Claude `claude-opus-5-5`, effort `low`, ieșire structurată (zod). Fișiere: `lib/stageMC.ts`, `lib/ai/mcSchema.ts`, `lib/ai/mcClient.ts`, `app/api/mc/route.ts`, `components/StageMC.tsx`, `app/crainic/page.tsx`.

## Confidențialitate: ce pleacă de pe telefon (F11)

- **Ce a plecat de pe telefon**: fiecare trimitere în rețea se notează local, printr-o linie din cei 4 expeditori:
  - `lib/ai/client.ts`: statisticile spre `/api/analyze` / Claude;
  - `lib/events.ts`: cifrele anonime;
  - `lib/crewApi.ts`: RPC-urile crew;
  - `lib/realtime.ts`: scorul de mosh și melodia.
- Lista (`lib/ledger.ts`, fără niciun import) stă doar în `sessionStorage` (`bpw.ledger`), are cel mult 30 de rânduri și nu se urcă nicăieri.
  - Scorurile și citirile repetate de crew se strâng într-un rând ×N.
  - Înainte de scriere, totul e mascat:
    - id-uri și chei → `‹id aleator›`;
    - coduri de crew → `‹cod crew›` (grupul hash-uit apare ca `sha256:XXXXXXXX`);
    - porecle și nume de crew → `‹porecla ta›` / `‹numele crew-ului›`;
    - poze → doar numărul lor.
- **Foaia** `components/PrivacyLedger.tsx` arată «Poze trimise: N», numărul de trimiteri, destinațiile și JSON-ul exact al fiecărui rând.
- **Șterge datele mele** (`lib/privacy.ts` + `lib/privacyDelete.ts`) cere o confirmare.
  - Întâi iese din fiecare crew (`crew_leave`, cât timp cheia crew-ului e încă pe telefon), cu limită de 8 s.
  - Apoi șterge toate cheile `bpw.*`. Rămân doar `bpw.qa` și textele demo `bpw.demoAI.*`.
  - Telefonul primește un id nou la următoarea folosire.
  - Rândurile vechi din `events` nu se pot șterge (RLS permite doar insert). Id-ul nou le desparte de telefon, iar ele rămân doar ca totaluri.
- **/privacy** este o pagină statică cu harta datelor, în 18 rânduri: ce, unde, cât stă, temei, cum ștergi.
  - Arată și dacă pe acest server e pornită trimiterea de poze la AI (`NEXT_PUBLIC_AI_IMAGES`).
  - Coloana «Temei» e un draft pentru juristul organizatorului.
- Fără dependențe noi, fără SQL, fără CSS nou. Teste: `tests/ledger.test.ts`, `tests/ledger-senders.test.ts`, `tests/privacy.test.ts`, `tests/privacy-delete.test.ts`, `tests/privacy-page.test.ts`.

## Securitate Supabase (`supabase/hardening.sql`)

Cheia Supabase din aplicație e publică (așa funcționează Supabase în browser), deci tabelele se apără pe server:
- **`track_event(p_type, p_ref)`**: cifrele anonime intră doar prin funcția asta. Verifică tipul și ref-ul și pune limite: 20 de evenimente/min per telefon, un singur `wrapped_generated` per telefon la 10 min, 600/min per IP. Peste limite ignoră în tăcere. `lib/events.ts` o folosește, cu insert direct doar cât timp funcția lipsește.
- **Crew:** `crew_create` are o limită de 30 la 10 min per IP, iar `crew_info` 300/min per IP. Un crew rămas fără membri se șterge la ieșirea ultimului membru.
- **`event_counts.n_demo`:** câte evenimente vin din demo (`ref = 'demo'`), ca dashboard-ul să le poată scădea.
- **Ordinea (o dată, în SQL Editor, proiectul „hackstage-wrapped”):** (1) deploy cu clientul nou; (2) `hardening.sql` până la bannerul „PASUL 2”; (3) un eveniment real de pe telefon, apoi `select count(*) from public.rate_hits where bucket like 'ev:ip:%'` > 0; (4) `hardening-verify.sql` → „QA-RESULT OK”; (5) blocul „PASUL 2” (închide insert-ul direct). Scripturile sunt idempotente; verificarea face rollback.
- **Topicul realtime e public:** tot ce vine pe el e tratat ca text străin. Melodia e curățată doar pe primele 1000 de caractere (un text uriaș nu mai poate bloca telefoanele), poreclele sunt tăiate la 16 caractere înainte de orice filtru.

## THE DROP: drop-ul nopții (F1)

**Ce face.** Operatorul apasă DROP pe `/drop`, laptopul legat la proiector. Pe toate telefoanele cu `/mosh` deschis (în pit sau pe ecranul de intrare) pornește numărătoarea: anunțul, apoi 3, 2, 1, SARI!. Sala sare 10 secunde. Fiecare telefon își măsoară săritura cu senzorul propriu, pe aceeași scară 0–100 ca în pit. Măsoară și reflexul: cât a trecut de la zero până la prima săritură de cel puțin 60.

La final, proiectorul arată rezultatul sălii:
- câte telefoane au sărit și energia sălii;
- cât de sincron a sărit sala (procentul de reflexe aflate la ±400 ms de mediană);
- cel mai rapid reflex și top 3 porecle;
- linia sponsorului: „Drop-ul nopții, adus de …”.

Fiecare telefon primește înapoi scorul lui, locul („Locul 2 din 27”) și rezultatul sălii.

**Pe telefon.**
- Telefonul din pit și Android-ul de pe ecranul de intrare intră singure în drop, dacă senzorul trimite date în primele 300 ms.
- iPhone-ul care n-a intrat în pit vede un banner „Intră în drop”. Tap-ul cere permisiunea senzorului.
- „Renunț” sau ieșirea din pagină înainte de final: nu se trimite nimic.
- La zero apare un singur flash, niciodată stroboscop. Cu „Reduce motion” activat nu apare deloc.
- Android vibrează la 3, 2, 1 și la SARI.

**Operatorul.**
- Pe `/drop`: D = drop în 10 s, 3 = drop în 3 s, R = înapoi.
- R în mijlocul drop-ului oprește doar proiectorul: telefoanele termină numărătoarea și scriu „Rezultatul sălii n-a ajuns”. Un D apăsat după R pornește un drop nou, care îl înlocuiește pe cel oprit și pe telefoane (câmpul `replaces` din cue). Fiecare R urmat de D mai adaugă 2N livrări la calculul de mai jos.
- `/drop?qa` trimite un drop de test, pe care îl primesc doar telefoanele cu `?qa`.
- Pagina se poate reîncărca în timpul drop-ului: își reia numărătoarea din sessionStorage.
- Contorul „N telefoane în pit acum” numără telefoanele care au trimis scor în ultimele 7 s.

**Fluxul de date** (Supabase Realtime, broadcast):
1. `/drop` trimite cue-ul pe topicul `drop`: un id aleator, în cât timp vine zero, lungimea ferestrei, sponsorul și ora trimiterii. Îl retrimite o singură dată, după ~1 s, cu același id, dar doar dacă mai sunt cel puțin 1,5 s până la zero. Un telefon care l-a primit deja ignoră retrimiterea.
2. Fiecare telefon intrat în drop trimite un singur rezultat pe topicul `drop_res`, după 0–3 s de jitter. Rezultatul conține id-ul drop-ului, un id aleator al telefonului, porecla, scorul și reflexul. Topicul îl ascultă doar `/drop`.
3. La 4,5 s după finalul ferestrei, `/drop` trimite un singur rezultat al sălii pe topicul `drop`: top 3 porecle, cel mai rapid și scorurile fără nume, ca fiecare telefon să-și afle locul.

Drop-ul nu scrie nimic în baza de date și nu adaugă evenimente noi. Toate trimiterile trec prin `lib/realtime.ts`, așa că apar în „Ce a plecat de pe telefon” (F11). `/privacy` are un rând nou pentru drop.

Fișiere: logica, testată, e în `lib/mosh/drop.ts`, `lib/mosh/dropPhone.ts` și `lib/mosh/dropOperator.ts`. Interfața e în `components/drop/*`, `app/mosh/layout.tsx` și `app/drop/*`. Sponsorul vine din `lib/sponsor.ts`.

**AI.** Niciunul. Drop-ul nu trimite nimic la Claude.

**Limite.**
- Fiecare telefon își calculează ora de zero din momentul în care a primit cue-ul. Diferențele de rețea (de obicei 50–300 ms) se văd ca mică împrăștiere a zero-ului. Reflexul se măsoară față de zero-ul propriu al fiecărui telefon.
- Un cue ajuns la peste 2,5 s după zero e ignorat. Verificarea folosește ceasul telefonului, deci un telefon cu ora dată greșit cu câteva secunde poate pierde drop-ul.
- iPhone nu are vibrație din browser, are doar numărătoarea și flash-ul. Android vibrează doar după ce omul a atins pagina măcar o dată.
- Rezultatele trimise exact în secunda în care se reîncarcă `/drop` se pierd. Drop-ul în sine continuă.
- Tab-ul `/drop` trebuie să stea în față. În fundal, browserul încetinește timerele.
- Fără Supabase, drop-ul merge doar între taburile aceluiași browser.
- `/drop` și topicurile `drop` / `drop_res` sunt publice, ca `now_playing` de pe `/stage`. Oricine deschide `/drop` poate porni un drop pe toate telefoanele cu `/mosh` deschis, iar cine ascultă topicul poate trimite un rezultat fals. E acceptabil pentru demo; în producție ar trebui un secret de operator sau canale private. Ca un script să nu poată ține `/mosh` acoperit, un telefon acceptă cel mult 6 drop-uri noi în 2 minute.
- Un telefon sau un laptop cu ceasul dat greșit cu peste ~5 s vede drop-urile de 3 s ca „întârziate” și nu intră în ele. Repetiția se face pe laptopul și telefoanele de la demo, cu ora automată.
- iPhone-urile rămase pe ecranul de intrare din `/mosh` au nevoie de un tap și de permisiunea senzorului, deci la drop-ul de 3 s intră aproape mereu târziu. Cu jurații pe ecranul de intrare, folosește D (10 s).

**Calculul mesajelor.** Supabase Free permite 100 de mesaje/s pe proiect, iar fiecare broadcast se numără o dată pentru fiecare abonat. Pentru N telefoane cu `/mosh` deschis:
- cue-ul: N livrări;
- retrimiterea: N livrări;
- rezultatele: N livrări, doar spre `/drop`;
- rezultatul sălii: N livrări.

Total: 4N livrări pe drop, plus N + 3 trimiteri, dacă se numără și ele. Pentru 30 de telefoane: 120 de livrări (cel mult 153 cu trimiterile), întinse pe ~25 s.

Vârfurile, cu 30 de telefoane în pit și `/stage` deschis:
- Supabase numără 1 mesaj trimis + 1 pe abonat, ca medie pe un minut. Scorurile spre `/stage`: 30 trimise + 30 livrate, plus „ce cântă acum” (30 livrări la 5 s): ~66/s.
- Cât timp `/drop` e în față pe ecranul de start, scorurile ajung și la el: ~96/s, adică la limită. În fundal nu mai ascultă.
- De la apăsarea DROP, `/drop` se dezabonează de la scoruri și se reabonează abia la 3 s după rezultatul sălii.
- Cea mai grea secundă (cue-ul, retrimiterea sau rezultatul sălii) ajunge la ~96, dar limita e media pe ultimul minut, deci o secundă nu contează. Rezultatele vin cu jitter (~10/s timp de 3 s).
- Drop-ul în sine nu ridică traficul; `/drop` ținut în față pe start îl ridică cu 50%.

Plafonul (telefoane care sar continuu): ~45 cu `/stage` singur, ~31 cu `/drop` în față, ~23 dacă și `/battle` e deschis. Peste atât: `/drop` în față doar când dai drop-ul, fără `/battle` în paralel, sau planul Pro.

## Song Heat și /label (F4)

**Ce face.** Cât timp ești în pit (Mosh Mode), telefonul ține minte cât de tare te-ai mișcat la fiecare piesă pusă pe ecranul mare: vârful, media și câte secunde ai stat în pit. La schimbarea piesei trimite un singur rând anonim. Pe `/label` (proiectorul pentru artiști și case de discuri), piesele apar în clasament după reacția reală a sălii, cu `n` = câte telefoane au măsurat piesa. Butonul „Raport pentru artist” scrie un rezumat: piesa care a ridicat sala, 3 observații, o mutare în setlist și momentul bun pentru un sponsor.

**Fluxul datelor.**
1. `/mosh` → `publishScore()` (`lib/realtime.ts`) → `observeScore(scor)` (`lib/songHeat.ts`): o singură linie, sincronă, care nu întârzie scorul.
2. Piesa curentă vine din abonarea comună la `now_playing` (fără canal nou). Piesele auzite sub 5 s nu se trimit.
3. Rândul pleacă la schimbarea piesei, la „Oprește”, după 15 s fără scoruri și când se ascunde pagina, după 0–2 s de așteptare aleatoare, prin RPC-ul `song_heat_add` (`supabase/song_heat.sql`).
4. Telefonul apare doar ca `sha256('song_heat:' + id)`, fără poreclă, crew sau IP. În modul test (`?qa`), rândurile au `qa = true` și nu intră în `song_heat_agg`.
5. `/label` citește view-ul `song_heat_agg` la fiecare 3 s, doar cât tab-ul e vizibil. View-ul are doar totaluri pe piesă, fără hash-uri.

**AI.** `/api/label-brief` → Claude (`claude-opus-5-5`, effort `low`, ieșire structurată, fallback pe server la refuz). Pleacă doar cifre: piesele ca `#1, #2…`, cu telefoane, medie, vârf și secunde. Titlurile rămân pe laptop și se pun înapoi în text. Răspunsul e validat: indici din set, 3 observații, fără streamuri, vânzări sau clasamente inventate. Orice eșec duce la rezumatul local, fără AI, în același format. Textul AI e marcat „Generat cu AI din date anonime”.

**Limite.** 6 rapoarte/min pe IP, 10/min și 60/oră pe instanță; plafonul de cost e cel din cod, pe fiecare instanță Vercel (în Anthropic Console nu e pusă o limită lunară). În baza de date: 12 rânduri/min pe telefon și 600/min pe IP. Sub 3 piese cu cel puțin 2 telefoane, `/label` arată și carduri simulate (`data/artists-sim.json`), marcate „Simulat pentru demo”. Fără `supabase/song_heat.sql` rulat, telefonul face cel mult un RPC eșuat pe sesiune, apoi tace. Ștergere după campanie: `truncate public.song_heat;`.

**Modul test.** `/label` fără `?qa` arată mereu doar datele reale; `/label?qa` arată și rândurile de test, fără să țină minte modul. Telefoanele care au scanat QR-ul de pe `/label?qa` rămân însă în modul test (`bpw.qa`): înainte de demo, pe fiecare telefon al echipei apeși pastila „Mod test” → Ieși (sau deschizi `/mosh?qa=0`), altfel rândurile lor lipsesc din clasamentul real.

**Ce poate strica un străin.** Cheia Supabase din browser e publică, deci oricine o are poate adăuga piese inventate în clasament (doar text scurt, afișat ca text) și poate umfla numărul de telefoane, până la limitele de mai sus. Titlul și artistul unei piese vin din primul rând raportat, ca un apel anonim să nu poată redenumi o piesă reală. Înainte de demo: `truncate public.song_heat;`. Fișiere: `lib/songHeat.ts`, `lib/labelBrief.ts`, `lib/ai/labelBriefSchema.ts`, `app/api/label-brief/route.ts`, `app/label/*`, `supabase/song_heat.sql`.
