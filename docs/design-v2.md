# Design v2: „Spotlight Keynote” (redesign-ul de sâmbătă seara)

Decizia: 3 judecători independenți au ales direcția **Spotlight Keynote: one light, one fact** (80,5 / 80,25 / 79,5).
Spec-ul complet, cu tot ce au produs agenții de descoperire, e în `docs/design-v2/`:

| Fișier | Ce e |
|---|---|
| `direction_keynote.json` | **Spec-ul.** tokens (color, type, spacing_radius, motion), story_structure, slide_redesigns, new_slides, animation_vocabulary, chrome, other_screens, perf_guardrails, risks |
| `judge_1/2/3.json` | Scoruri, ce grefăm din celelalte direcții (`graft`), ce respingem (`rejected_ideas`) |
| `direction_night.json`, `direction_kinetic.json` | Direcțiile pierzătoare (doar pentru grefe) |
| `audit_*.json` | Auditul ecranelor actuale (probleme, ce merge, oportunități) |
| `research_*.json` | Spotify Wrapped, Apple HIG, inventarul datelor (ce e disponibil / derivabil / indisponibil) |

## Gramatica unui card

O propoziție calmă singură pe scenă → Magic Move: propoziția devine eyebrow-ul → o dezvăluire cu o mișcare-semnătură pe care n-o mai folosește alt card → kicker → minimum 2 s de liniște (screenshot = PNG).
Energia vine din contrastul de scară (cifre de 600–760 px lângă eyebrow-uri de 40 px), din grila de 15 cadre (120 BPM) și din arcuri fizice cu **o singură depășire pe card**. Fără stickere, umbre decalate, flash-uri, shake, `sin()` sau bucle.

## Ce grefăm (acord între judecători)

1. **Arc de noapte:** intro „Apus” (soarele AFTR coboară în spatele cifrei), outro „Răsărit” (soarele urcă, linie lime de primă lumină, odometru 2026 → 2027, „Ne vedem la {festival}.”).
2. **Eyebrow cu ora reală** pe cardurile legate de timp („Vineri, 01:22”), cifre tabulare.
3. **„La concerte”** = minutele + săptămâna într-un singur card: „692 de minute la concerte.” + 5 coloane pe seri, cea mai plină etichetată.
4. **Top 5 #1:** un singur „flood” magenta pe poveste (disc Ø480 care crește din slotul #1 și acoperă cardul în 12 cadre). Lime nu e niciodată fundal.
5. **Quiz:** după tap, variantele devin bare umplute cu minutele reale; Top 5 #1 aduce a doua plată („Ai ghicit” / „Răspunsul de la quiz”).
6. **Mosh „Măsurat azi”:** când vârful e măsurat azi în Mosh Mode (în afara festivalului), cardul spune „Măsurat azi, la HH:MM, în Mosh Mode.” Jurații își văd propriul scor.
7. **Persona:** evidențierea trece peste 8 insigne estompate și se oprește pe a ta; tap pentru dezvăluire; un singur arc „celebrate” pe poveste.
8. `<AiLabel/>` și `<Tag/>` („Estimat”, „Simulat”, „Demo · date fictive”), minimum 38 px în compoziție, cerneală 100%.
9. `edgeTop` / `edgeBottom` / `chromeInk` în `slideTheme`: ecranul se vopsește în culorile cardului (fără benzi), chrome-ul devine night pe fundaluri deschise.
10. Aura fără lime, culori pre-amestecate în OKLab.
11. Butonul de distribuire are un singur puls (1 → 1,04 → 1, 320 ms) când aterizează Top 5 #1, scorul de mosh, persona și rezumatul.

## Ce respingem

- Cifra de 155.000 de oameni pe cardul nopții (ziua organizatorilor ≠ ziua din cod), playlist-uri sau titluri din setlist-uri (conțin profanități), cardurile de crew în poveste, motorul „relay” între scene, lime ca fundal, eyebrow-uri uppercase cu tracking, „star flood”, „arc drag”.

## Cardurile (ordinea din `lib/quizFlow.ts` → `ORDER`)

`intro → minutes* → quiz → sets → top5* → ontime* → firstlast* → golden* → night → clock* → mosh → wristband → moments → persona → summary → outro` (* = nou; apare doar dacă trece poarta de date).
Nu în seara asta: `stage` (în demo e ascuns oricum), `crowd`, `echo`, `twin`.

## Contractele (fundația)

- `components/story/remotion/scenes/shared.tsx` → `StoryExtras`: câmpurile v2. **Câmpul există ⇔ poarta trece ⇔ cardul apare.**
- `lib/quizFlow.ts` → `ORDER`, `ACT_OF`, `HOLDS`, `expandStory(slides, extras)`.
- `lib/slideTheme.ts` → `edgeTop`, `edgeBottom`, `chromeInk`.
- `lib/motion.ts` + `components/story/remotion/kit.tsx`: arcurile și primitivele comune.

## Reguli care nu se negociază

- Fără nume de festival sau artiști în componente (doar `data/`). Fără cifre inventate. „Text generat cu AI” doar unde a scris AI-ul.
- Sentence case, „…”, ș/ț cu virgulă. Fără „→” în butoane, fără „ · ” în propoziții.
- Reduced motion: același timeline, fiecare beat devine fade de 200 ms, cifrele apar direct la final.
- Perf: o singură scenă montată (Series, tăieturi), ≤ ~150 de noduri pe scenă, doar transform/opacity, nimic în buclă.
