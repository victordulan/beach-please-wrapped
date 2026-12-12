# Pachetul de poze demo pentru telefonul A (#27)

În pitch (0:30–1:30), Wrapped-ul se face **live, din galerie**, pe telefonul A. Ca rezultatul să fie știut dinainte, pozele noastre (fără oameni) primesc ore pe **sloturi reale din program**, după `data/demo-pack-plan.json`. Cifrele de mai jos sunt verificate de `tests/demo-pack.test.ts`, inclusiv pe fișierele generate (EXIF citit cu `exifr`, ca pe telefon).

## Cum îl faceți

1. Faceți **35–45 de poze fără oameni** (lumini, ecrane, scena de la HALO, tavan, pahare, obiecte) și 3–4 clipuri de 5–10 s (doar voi doi, cu acord). Art. 10.2 și 9.5.
2. Le puneți în `app-wrapped/demo-pack/in/` (folderul e în `.gitignore`, nu intră în repo).
3. `node scripts/make-demo-pack.mjs demo-pack/in` → `demo-pack/out/`:
   - HEIC devine JPEG, cu latura maximă de 2048 px;
   - primește orele din plan, cu +03:00;
   - **GPS-ul se șterge**, ca locația HALO să nu ajungă în poze;
   - clipurile primesc ora în QuickTime și data fișierului.
4. `npx vitest run tests/demo-pack.test.ts` citește EXIF-ul din `demo-pack/out` și verifică cifrele de mai jos. Trebuie să fie verde.
5. **AirDrop** din Finder pe telefonul A (păstrează EXIF-ul). În Photos, pozele trebuie să apară în **iulie 2026** (9–12 iulie).

E nevoie de macOS (`sips`) și `exiftool` (`brew install exiftool`, deja instalat pe laptopul 2).

## Ce spune aplicația pe pachetul ăsta (40 de poze + 4 clipuri)

| Slide | Ce apare |
|---|---|
| Intro | **3 zile. 44 de poze.** (clipurile se numără și ele), **ultima: 04:12** |
| Quiz | „La ce concert ai stat cel mai mult?”: Nemzzz / prettifun / **Yeat** (răspunsul: Yeat) |
| Seturi | **14 seturi**. „Pe Yeat l-ai pozat cel mai mult. **2h 40m la scena principală.**” |
| Cea mai lungă zi | Ziua 2, **7,1 ore** (17:50 → 00:55) |
| Mosh | „Intră în Mosh Mode…”, doar dacă telefonul n-are un vârf salvat (vezi mai jos) |
| Tipul | **🌙 Night Shift**, pentru că ultima poză e la 04:12 |
| Rezumat | tipul, top seturi (Yeat primul), 14 seturi, 2h 40m la concerte pe Main Stage, 3 zile, 04:12 |

Seturile, în ordine (ziua, scena, minute):
- **Ziua 2 (9 iulie):** DJ Oldskull (Essence, 15), prettifun (Main, 20), DZWS & Lucawts (Essence, 15), Nemzzz (Main, 20), DJ Cash (Essence, 15).
- **Ziua 3 (10 iulie):** Rich Amiri (Main, 20), Puya (Main, 20), Remy Lewbel (Essence, 15), **Yeat** (Main, 30).
- **Ziua 4 (11–12 iulie):** Deliric x Silent Strike (Essence, 15), Quavo (Main, 15), Future (Main, 20), IAN (Essence, 15), Sheck Wes (Main, 15, **ultima poză la 04:12**).

Pe Main Stage: 20 + 20 + 20 + 20 + 30 + 15 + 20 + 15 = **160 de minute = 2 h 40**.

Cu mai puține poze (minimum 28 = 2 pe set), seturile, ora 04:12 și cele 2h 40m rămân aceleași. Se schimbă doar numărul de poze din intro.

## Replicile din pitch, aliniate la cifre

„Aleg pozele din iulie… **a ghicit 14 seturi**… ultima mea poză e de la **4 și 12**… **2 ore și 40 la Main Stage**… *Night Shift*.” Toate ies exact din pachet.

## Atenție, pe telefonul A

- **Vârful din Mosh Mode:** dacă telefonul A are salvat un mosh de **85+**, tipul devine **Mosh Pit Menace**, nu Night Shift, iar slide-ul mosh arată scorul. Pentru replica „Night Shift”, nu intrați în Mosh Mode pe telefonul A înainte de demo, sau ștergeți datele site-ului din Safari.
- **Textul AI:** cu AI-ul pornit, tipul poate veni de la model, nu doar din regula locală. Faceți o repetiție completă pe telefonul A, cu aceeași rețea, și notați ce iese.
- Selectați **doar pozele din pachet** (albumul cu 9–12 iulie 2026). Alte poze din iulie ar schimba cifrele.
