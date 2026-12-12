# Festival Wrapped (HackStage 2026, Track 04 „Live & Festivals")

O aplicație web pentru telefon:
- un Wrapped de festival făcut din ora pozelor din galerie, pusă lângă programul pe scene;
- un Moshpit Meter live, cu ecran mare pentru scenă;
- un dashboard pentru organizator.

## Rulare

```bash
npm install
npm run dev
npx vitest run
```

Variabile de mediu (`.env.local`, nu se pun în git): `ANTHROPIC_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_USE_BP_LOGO`, `NEXT_PUBLIC_AI_IMAGES`.

## Unelte AI folosite

- **Claude Code** (Anthropic): scrierea codului, în două sesiuni paralele.

## Librării

(se completează în Task 11)

## Seturi de date

(se completează în Task 11)

## Note din Task 0 (ce dau telefoanele)

**iPhone, Safari 27.2 (UA raportează „iPhone OS 18_7”, înghețat), 12 dec:**
- **Poze (JPEG, Options → Location pornit):** vin `DateTimeOriginal`, `OffsetTimeOriginal` și GPS. `lastModified` = exact ora pozei, deci e un fallback bun la poze.
- **Clip `.mov`:** iOS dă o copie cu nume aleator (`<hash>.mov`).
  - `creationTime` (mvhd) = **momentul selecției**, deci e greșit. `date` (Apple) lipsește.
  - `lastModified` = ora reală a filmării.
  - Regula pentru clipuri: se ignoră `creationTime`/`date` dacă sunt la ±10 min de „acum”; atunci se folosește `lastModified`.
- **Senzor:** `acceleration` (fără gravitație) există, 60 Hz. `interval` vine în **secunde** (0.0167), nu în ms. La scuturat tare: ~48 m/s² (~5 g).
- **Fețe (MediaPipe, short range, CPU):** modelul se încarcă în ~100 ms, detecția durează ~160 ms. Pe prima poză: 0 fețe (de verificat pe selfie și pe poză de grup).

**Android:** de testat.
