# Handoff L2 (sâmbătă seara, oprit din lipsă de credite)

## Ce e live (main = 4e73308, deploy Vercel reușit)
- Patch-urile L1 aplicate: „Salvat.” onest în StoryScreen (#31 §3), „prima intrare” pe noapte (#32 A), „pe final cânta” la mosh (#32 A).
- Fundația redesign-ului: o scenă pe fișier, ruta `/qa/story` + `scripts/shot-story.mjs`, contractele v2 (`StoryExtras` v2 în `scenes/shared.tsx`, `ORDER/ACT_OF/HOLDS/expandStory` în `lib/quizFlow.ts`, `edgeTop/edgeBottom/chromeInk` în `lib/slideTheme.ts`).
- Spec-ul: `docs/design-v2.md` (deciziile) + `docs/design-v2/*.json` (descoperirea).

## Ce e LOCAL, NECOMIS și NEVERIFICAT (laptopul 2, `git status`)
9 agenți au lucrat în paralel și s-au oprit înainte de final. Nimic din ce urmează nu a trecut prin tsc/teste/build:
- **#28/#29/#30/#31 §1, `/stage`:** fit 1280×720, „Oprește” fără `if`, REBROADCAST 5000, topul în localStorage → `app/stage/page.tsx` (lipsește probabil `lib/stageBoard.ts` + test).
- **#31 §2, `/mosh`:** buton în BottomBar, landscape, avertisment, text SensorError, HeatGauge → `app/mosh/page.tsx`, `components/mosh/*`, `InAppNote.tsx`.
- **#28/#30, dashboard:** „simulat” vizibil, n − n_demo → `app/dashboard/page.tsx`, `components/dashboard/*`, `lib/dashboardCounts.ts` (fără test).
- **#29/#30, date și iconițe:** program fără suprapuneri, iconițe, Inter preload → `data/bp2026-timetable.json`, `app/icon.svg`, `app/apple-icon.png`, `app/favicon.ico`, `app/layout.tsx`.
- **#31 §4–6, flux și crew:** banner in-app, `preparing`, plural, copy crew → `app/wrapped/page.tsx`, `ConfirmScreen`, `ProcessingScreen`, `app/crew/*`.
- **Fundația v2:**
  - `lib/motion.ts`, `lib/ro.ts`, `components/story/remotion/kit.tsx`, `app/qa/kit/`;
  - stub-urile scenelor noi (Minutes, Top5, Ontime, FirstLast, Golden, Clock);
  - `WrappedComposition` (Series);
  - `RemotionStory` și `StoryScreen` (chrome-ul nou);
  - `lib/storyExtras.ts` (câmpurile v2).
- **Spec-ul complet:** `docs/design-v2/spec.md` (72 KB, text final, coordonate și cadre pentru fiecare card) și `docs/design-v2/synthesis.json` (planul de implementare, cererile către L1, întrebările deschise).

## Cum continui (în ordinea asta)
1. `cd app-wrapped && npx next typegen && npx tsc --noEmit && npx vitest run && npm run build`.
2. Verifici pe zone, cu dev server-ul (port 3123):
   - `/stage` la 1280×720 cu topul plin;
   - `/mosh` la 390×664;
   - `/dashboard` la 1280×720;
   - `/wrapped?demo`;
   - `/qa/kit`;
   - `/qa/story?sheet`.
3. Ce merge: commit separat pe fiecare issue, apoi push (deploy automat), comentariu cu hash-ul pe issue și închizi issue-ul.
4. Ce e stricat sau pe jumătate: `git restore <fișier>` doar pe zona respectivă, ca să rămână ce e live (nu e nevoie de reset pe tot).
5. Abia apoi redesign-ul scenelor după `docs/design-v2/spec.md` §6, în ordinea P0: intro, quiz, top5, mosh, persona, summary, outro.

## Rămase deschise
- #24 (perf): așteaptă confirmarea lui Victor pe iPhone real.
- #27 (pachet poze demo): codul e gata; poze în `demo-pack/in/`, apoi `node scripts/make-demo-pack.mjs`.
- #32 B/C: B abia după ce L1 confirmă fz1; C (StageMC) abia după OK-ul coordonatorului.
- Întrebări pentru echipă (din spec): cardul cu 155.000 (e sâmbătă, ziua 4 în app; rămâne oprit), dacă juratul sare întâi pe `/mosh` („Măsurat azi”), 14 sau 12 carduri, cuvântul „Wrapped”.
