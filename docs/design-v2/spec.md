# Beach, Please! Wrapped · Redesign spec v2: "Spotlight Keynote", one night long

**Base direction:** Spotlight Keynote, the consensus pick of all three judges. Grafts and drops are listed in §0.
**Code freeze:** 06:30.
**Units:** composition px on the 1080×1920 canvas, unless marked CSS px or vh.
**Copy:** Romanian strings in „…” are final. `{…}` marks a data slot. Every artist, stage or festival name shown here is a demo value read from `data/` or `WrappedStats`; none is typed into a component (Art. 9.1).
**Already done:** one file per scene (commit 7a78202) and the `/qa/story` route plus `scripts/shot-story.mjs` (commit 4a822dc).

---

## 0. Decisions

**Kept from the base:**
- The grammar: one fact per card, one light, one accent.
- The measured wash/ink table and Apple springs converted to Remotion values.
- The 42-LED meter, shared by phone, projector and story.
- The follow-spot persona reveal, the receipt, the constellation, the time scrub and the year odometer.
- Data gates on every card.
- `Series` instead of `TransitionSeries`.
- Overlay chrome, hold-to-hide and act-grouped progress bars.

**Grafted, with source and the judges who backed it:**
- **Night arc** (D3; J1, J3). The intro is a sunset: the sun sinks behind your photo count. The outro is a sunrise with a 2 px lime first-light line and „S-a făcut dimineață.”, then the 2026→2027 odometer.
- **Sun cue on every auto-advance** (D3 light cue merged with D1's act cue; J2). A Ø480 disc in the next card's colour covers the screen in 9 frames. Taps cut hard.
- **One magenta flood per story, at the Top 5 #1** (D3; all judges).
- **„Măsurat azi”** (D2; all judges). A juror's own Mosh Mode peak appears on the demo mosh card with its real date, and is never mapped to a festival set.
- **Last-photo guess inside the night card** (D3; J1, J2). It offers three real photo times. J3's concern is handled by reusing the quiz plumbing, auto-continuing after 8 s, and putting it first in the night card's cut order.
- **Minutes and week merged into „La concerte”** (D3; J3, and J1 as an option).
- **Persona badge flies into the summary as a shared element** (D2; J1).
- **Per-persona OKLab auras with lime removed** (D3; J1, J3).
- **Persona fact chips built only from rule checks that are true** (D2/D3; all judges).
- **„Minute estimate din orele pozelor.” wherever minutes appear** (all judges).
- **Nickname on the intro and the summary** (D2; J1, J2).
- **Sentence-case timecode eyebrows built from real data** (D3; J3).
- **`<AiLabel/>`, `<Tag/>`, chrome edge/ink tokens, and a hard card budget with a drop order** (D2; J3).
- **Brand line at y 1770 for clean screenshots** (D3; all judges).
- **A lime path through the constellation, a one-shot share-button emphasis at peaks, and the Top 5 PNG drawer pulled forward** (J2).
- **Crowd card re-dated** (J1, J2, J3). The 155.000 figure belongs to the organizers' „ziua 3”, which is Saturday 11 July, app day 4. The card stays gated off until that is confirmed in `data/`.

**Dropped:**
- The lock-in quiz with a deferred verdict (J2 rejected it). We keep the immediate poll fill plus the Top 5 chip.
- The slot-reel roulette (J1 rejected it). We keep the follow-spot.
- The relay flood and exit-point coupling.
- Lime as a full field.
- Uppercase tracked eyebrows and timecodes.
- The ticket tear and the arc-drag guess.
- The live playlist and „peste 100 de piese”.
- Full setlist scrolls.
- The card pack.
- Crew awards and the twin card (tonight).
- The star flood.
- Laser wipes, beams, and camera push or parallax.
- The summary flip to a QR on the back.
- WebAudio.
- Automatic haptics.
- „Poze la apus”.
- Any use of 155.000 on Friday.

## 1. Principles

### 1.0 Direction update from Victor (2026-12-12, 18:50). It overrides every rule below that contradicts it.

Victor, in his words: „mi se pare mult prea basic și l-aș vrea mai interactiv. Motion graphics, gradiente, să arate cât mai bine, pentru că acum este doar un solid color cu un text și atât. Vrem să fie cât mai wow și să îți facă o experiență bună, astfel încât lumea să fie nerăbdătoare să-și vadă Wrapped-ul.”

1. **No flat single-colour backgrounds.** Every card sits on a living gradient. `<Field css={c.css}/>` (kit.tsx) now renders the wash plus three slowly drifting colour blooms in neighbouring palette colours and a moving motif: soft stage-light beams on dark washes, sound-wave ripples on light washes and plum (`motif="beams" | "ripples" | "none"`). Never replace it with a flat div. Cards that draw their own sky (intro, outro, golden, night) must also move: the sun, glints, light, drifting colour.
2. **Motion graphics.** Each card gets at least one content-related moving layer behind the type that keeps gently moving through the hold, for example orbiting rings around a number, sun stripes that drift, flowing light ribbons, tiny pills drifting like a starfield, a slow light sweep. The old „no loops” and „stillness” rules now apply only to the foreground: type and data land and stay put, while background layers keep breathing (slow, at most one cycle every 3–4 s, low contrast so text stays readable, transform and opacity only). Still banned: shake, strobe or flash, glow halos around type, stickers, offset shadows.
3. **Transitions between cards, also on tap.** A tap no longer hard-cuts. It plays a short transition: the next card's colour grows as a disc from the tap point, over about 9–12 frames, then the next card starts. Auto-advance plays the same cue from the bottom. Back taps may stay a hard cut. The chrome owns this (RemotionStory and WrappedComposition).
4. **More interactive.** Keep the three interactive holds (quiz, night guess, persona reveal) and make every pick feel physical: a press, then an immediate visual answer. Where it is cheap, let the scene answer the tap point (a bloom or ripple from where the finger landed).
5. **Discreet AI label.** The Art. 9.2 marking stays, but small: `<AiLabel/>` now renders a small spark plus „AI” at 72 % ink, directly under the AI text. Screen readers still hear „Text generat cu AI”. Never use the long text on screen.
6. **Quiz ties.** When several artists tie for the most minutes, all of them are correct. `slide.quiz.answers?: number[]` (lib/types.ts) lists every correct index; scenes use `answers ?? [answer]`; the verdict names every tied artist („Egalitate: {A} și {B}, câte 1h 10m.”); the Top 5 chip counts a pick of any tied artist as right. `expandWithQuiz` in lib/quizFlow.ts fills `answers` from `x.minutesByArtist`, and builds the quiz from `x.minutesByArtist` when L1's slide has none because of a tie.


1. **One fact per card.** One hero (a number or a name), at most one supporting line and one proof element, and one accent colour.
2. **Every number is real, derived by a stated formula, or labelled.** A missing field means the row or card does not appear. Estimates say „estimat/estimate”. Simulated data says „Simulat”. Demo data carries the chrome chip „Demo · date fictive”.
3. **Quiet frame, loud show.** The chrome is near-monochrome. Saturated fields, giant type and the signature moves belong to the cards.
4. **Energy comes from scale contrast, colour fields and timing,** never from ornaments: no shadows on type, outlines, glows, rays, stickers or flashes.
5. **Constant grammar, varied content.** Every card follows Open → Signature → Kicker → Hold → Sun cue. Each card's signature move is used once in the story.
6. **Bounce is earned.** At most one overshooting element per card. The story gets one celebration, one flood, one sheen and one shock ring.
7. **Beats, then stillness.** A silent 120 BPM grid (15 frames). All motion ends by about 60% of the card, then at least 45 frames hold still, so a screenshot equals the poster.
8. **Interactions are physical and interruptible.** A tap acts immediately. Holding pauses and hides the chrome. Every hold auto-continues except the summary.
9. **Size for the rendered pixel.** Nothing below 38 comp px (≈13.7 CSS px at scale 0.36).
10. **Provenance sits next to the claim.** The AI label goes directly under the AI text, and a tag directly under the number it qualifies.

## 2. Tokens

### 2.1 Colour

**Base tokens** (`lib/brand.ts`, unchanged):

| Token | Value |
|---|---|
| night | `#001030` |
| night800 | `#0B1B45` |
| plum | `#3A1260` |
| magenta | `#EE43DF` |
| pink | `#FD7FD2` |
| deep | `#D12696` |
| lime | `#73F94C` |
| mist | `#F3EEF6` |
| white | `#FFFFFF` |
| stage | `#000820` (projector only) |
| HEAT | mosh data only |
| error | `#FF453A` (error dot only) |

**OKLab intermediates** (add `MIX` to `lib/brand.ts`):
- `mp #F664D9`: magenta↔pink
- `pm #FCB9E4`: pink↔mist
- `np #1E1347`: night↔plum
- `pd #82237B`: plum↔deep
- `dm #DF36BA`: deep↔magenta

A pink↔lime mix lands on khaki `#CDC4A0`, so lime never appears in a gradient.

**Washes and inks.** Ratios are WCAG contrast of each ink over the flat wash, measured.

| Wash | ink | ink2 (secondary) | ink3 (meta / floor) | Accent (one per card) | Static spot behind hero | chromeInk |
|---|---|---|---|---|---|---|
| night | white 18.8 | white/72 9.9 | white/64 8.0 | lime 13.8 | pink 22% | white |
| plum | white 14.6 | white/75 8.7 | white/64 6.7 | pink 6.4 (lime 10.7 when it means achieved) | pink 18% | white |
| magenta | night 5.8 | night/85 5.0 | night/80 4.65 | white, non-text only (3.2) | pink 45% | night |
| deep | white 4.7 | white (no alpha: /85 = 3.8 fails) | white | lime, non-text only (3.5) | pink 30% | white |
| pink | night 8.2 | night/72 5.0 | night/72 | plum 6.4 | white 35% | night |
| mist | night 16.5 | night/64 5.5 | night/60 4.8 | plum 12.8 | none | night |
| night800 (summary card) | white 16.7 | white/60 6.7 | white/60 | the badge | none | — |
| stage (projector) | white 19.9 | white/72 10.2 | white/64 8.2 | lime | none | — |

These pairings are banned:
- lime text on mist (1.19) or on pink (1.68);
- magenta text on mist (2.82);
- white text on pink (2.30);
- white text on magenta below 84 px (3.23);
- night text on deep (3.97).

**Skies.** Each sky is a static `linear-gradient(180deg, …)`. A sky only changes through opacity crossfades between pre-built layers.

- **SUNSET** (intro, y 0–1560): night 0%, np 25%, plum 55%, pd 80%, deep 100%.
  - Sea: flat night from y 1560 to 1920.
  - Reflections: 3 static pink capsules at opacity .35/.22/.12, widths 470/310/170, height 14, radius 7, centred on x 540, at y 1590/1622/1650.
- **DUSK** (night card, layer 1): plum 0%, plum 50%, pd 78%, deep 100%.
- **NIGHT** (layer 2): night 0%, night 70%, np 100%.
- **DAWN** (layer 3): night 0%, np 35%, plum 60%, pd 80%, mp 92%, pink 100%.
- **SUNRISE** (outro, y 0–1560): night 0%, np 30%, plum 55%, pd 75%, deep 88%, pink 100%.
  - Sea and reflections as in SUNSET.
  - A 2 px lime first-light line at y 1559.
- **SUN disc:** pink 0%, mp 50%, magenta 100%.
  - Three horizontal stripes are SVG-mask cut-outs at 52/68/84% of the disc height, with thicknesses of 3.6/5.2/6.8% of the diameter.
  - The cut-outs show whatever is behind the disc. The stripes never wiggle.

**Auras** (`lib/aura.ts`, static, replacing the random blobs). Each aura is a 180deg linear gradient plus one radial bloom disc.

| persona | stops, top → bottom | bloom disc | name/line ink |
|---|---|---|---|
| mosh_pit_menace | magenta, mp, pink | pink | night (≥5.8) |
| front_row_warrior | magenta, pink, mist | mist | night |
| squad_captain | pink, mp, magenta | magenta | night |
| sunset_chaser | pink, pm, mist, plus a static radial deep at 50% 108% r 40% | pm | night |
| beach_bum | mist, pm, pink | pm | night |
| night_shift | night, np, plum, pd | plum | white (≥8.5) |
| headliner_hunter | deep, pd, plum | pd | white |
| main_character | magenta, deep, pd | deep | white (text only below y 860) |

**What each colour means:**
- **Lime** = achieved or act: the correct answer, lit sets, the playhead fill, a record, a mosh score of 86+, the shock ring, the dark-wash primary CTA.
- **Magenta** = the story's one flood.
- **Plum** = the accent on light washes.
- **White** = the accent on magenta, non-text only.
- **HEAT** = the mosh LEDs only.

### 2.2 Type

**Story (comp px):**

| Role | Spec | Use |
|---|---|---|
| D-NUM | Archivo 900, `wdth 62`, line-height .80, tracking −0.04em. Lining and tabular figures in fixed `1ch` slots. Size by length: 1 digit 760, 2 digits 680, 3 digits 600, 4–5 characters 400–440, 7 characters 270. | One hero numeral per beat |
| D-NAME | Archivo 900, `wdth 75`, UPPERCASE, line-height .90, tracking −0.01em, `text-wrap: balance`, at most 2 lines. Steps down 170 → 150 → 128 → 112 before falling back to an ellipsis. | Artist, persona, stage and song names |
| T-STATEMENT | Inter 600 64/1.12, −0.015em | A setup line alone on stage |
| T-LEAD | Inter 600 56/1.18, −0.012em | Unit lines |
| T-BODY | Inter 600 48–52/1.25, −0.01em, ink2 | Sentences and AI text |
| T-EYEBROW | Inter 700 40/1.2, ink2, sentence case, 20 px cue dot with a 16 px gap | y 260 |
| T-META | Inter 600 40/1.25, tabular, ink3 | Times and labels |
| T-FLOOR | Inter 600 38/1.2, ink (tags) or ink2 (meta lines) | AiLabel, „Simulat”, sources, estimates |

**Type rules:**
- Nothing below 38 px.
- Weights: Archivo 900; Inter 600 and 700 only.
- No tracked uppercase micro-labels and no all-caps sentences.
- Display type is reserved for the hero of a beat.
- Static numerals get a manual −0.08em kern after „1”.
- Every mask has `padding-top: .12em` so Ă Â Î Ș Ț are not clipped.
- The cue dot uses the accent when its contrast with the wash is 3:1 or more; otherwise it uses the ink.

**App screens (CSS px):**
- Large title: Archivo 900 wdth 75, 44/.92; hub 64–84.
- Title 2: Inter 700 22/26. Headline: Inter 600 17/22. Body: Inter 500 17/24.
- Callout: 15/20 white/72. Footnote: 13/18 white/60. Floor: Inter 600 12/16.
- Buttons: Inter 600 17, sentence case; 15 in 44 px compact capsules.
- Counters are tabular.

**Projector (vh):**
- Hero 32–40. Title 8.
- Now playing: eyebrow 3, title 6, artist 3.6.
- Rows 9 tall: name 4.4, score 6.
- Floor 3. Weights 600 and up. Secondary text white/72 or brighter.

**Romanian.** These helpers live in `lib/storyExtras.ts` and are tested:
- `deRo(n)` returns „de ” when `n % 100 === 0 || n % 100 >= 20`, except for n = 0. Examples: „287 de poze”, „14 seturi”, „128 de seturi”, „155.000 de oameni”.
- `countRo(n, one, many)` handles the singular („1 poză”).
- `fmtInt` → „155.000”; `fmtDec` → „11,5”.
- `hm` → „1h 10m” or „55 min” (L1's format).
- `longHm` → „11 ore și 32 de minute”.
- Weekdays from `FESTIVAL.windowStart`: day 1 = miercuri, 8 iulie … day 5 = duminică, 12 iulie.
- `whenRo(at)` gives „Vineri noaptea, 01:22” when the local hour is before 08:00, otherwise „Miercuri, 22:25”.
- Quotes are „…” (U+201E/U+201D). ș and ț use the comma below. Times are HH:MM.
- A festival name that ends in punctuation takes no extra full stop.

### 2.3 Space, safe zones, radii

**Story canvas:**
- 1080×1920. Side margin `PAD` 72.
- Content zone y 250–1600. Chrome overlays y 0–220 and 1680–1920.
- The L1 PNG footer line sits at y 1612.
- A static brand line „Wrapped · {festival} {ediție}” (Inter 600 36, ink2) sits at y 1770 on every card. It is visible under the bottom chrome on tall phones, and on short phones only when hold-to-hide clears the chrome.

**Anchors:**
- Eyebrow at y 260.
- Statement and hero between y 330 and 1240.
- Charts and proof between y 680 and 1460.
- Kicker between y 1400 and 1560.
- A tag sits 16 px under the text it qualifies and ends by y 1600.

**Spacing:**
- Scale: 16 / 24 / 32 / 48 / 72 / 96 / 144 / 192.
- Eyebrow → hero 48–72; hero → unit 0–32; unit → kicker 72–120.
- Left-aligned by default. Only radial cards are centred (mosh gauge, clock dial, persona badge). Never mix alignments on one card.

**Radii:**
- Capsule (h/2) for chips, options, buttons and pills.
- 24 for column caps; 28 for photos; 56 for the summary card.
- The receipt is square with a zigzag bottom edge.

**App screens:**
- Margins 20; 8-pt rhythm.
- Concentric radii 12 / 24 / 28 / 36 plus capsule.
- Rows at least 56 tall; buttons 52–56 tall.

### 2.4 Depth

- **Layers, back to front:** the flat wash or sky, one static radial spot behind the hero (only its opacity animates), the type and charts, then physical objects.
- **Physical objects only** (summary card, receipt, photo cells, persona badge) get one static shadow: `0 4px 8px rgb(0 16 48/.18), 0 48px 96px -32px rgb(0 16 48/.40)`.
- **On night,** use an inset top highlight plus an inset 1 px white/9 hairline instead of a shadow.
- **One specular sheen** in the whole story, on the summary card.
- **The AFTR sun is the only illustration.**

## 3. Motion system

**Springs.** Remotion `spring({frame, fps, delay, config})` with mass 1. Overshoot and settle times were simulated.

| Preset | Apple d / bounce | stiffness | damping | ζ | overshoot | settle (1%) | Use |
|---|---|---|---|---|---|---|---|
| snappy | .35 / .12 | 322 | 31.6 | .88 | 0.3% | 8 f | dots, chips, pins, presses, badge flight |
| smooth | .5 / 0 | 158 | 25.1 | 1.0 | 0 | 16 f | default: rises, Magic Move, bars, columns |
| hero | .6 / .18 | 110 | 17.2 | .82 | 1.1% | 17 f | one element per card |
| flip | .7 / .2 | 81 | 14.4 | .80 | 1.5% | 21 f | persona badge rotateY only |
| celebrate | .7 / .32 | 81 | 12.2 | .68 | 5.4% | 22 f | persona badge settle, once per story |
| slow | .9 / 0 | 49 | 14 | 1.0 | 0 | 29 f | line draws, pull-back |

Set `overshootClamping: true` on opacity and fills.

**Easings** (`lib/kinetic.ts` → `MOTION.ease`):

| Name | Easing | Use |
|---|---|---|
| EXIT | `Easing.in(Easing.cubic)` | 6 f, translateY −24 plus fade |
| TIME | `Easing.inOut(Easing.cubic)` | anything that represents time: playheads, sweeps, the sun, the cue |
| TICK | `Easing.out(Easing.exp)` | counts of 30 f or less |
| LINEAR | linear | progress bars and push-ins |

**Grid and transitions:**
- 30 fps. A beat is 15 f (120 BPM). The cue is 9 f. Stagger 2–3 f for lists and 4–5 f for columns and options, at most 8 items per group (the constellation's tiny pills are the one exception).
- A tap is a hard cut to the next card's frame 0. Auto-advance plays the sun cue in the outgoing card's last 9 f. Persona → summary uses the shared badge instead of a cue. Summary → outro happens only on a tap.

**Card grammar:** Open (f0–24) → Signature (≈f24–100) → Kicker (≈f72–130) → Hold (45 f or more with nothing moving) → Sun cue (9 f, auto-advance only).

**Openings.** Never two STATEMENT cards in a row.
- **TITLE:** intro, persona, outro, stage.
- **STATEMENT + Magic Move:** concerte and mosh only.
- **QUESTION:** quiz, and night when it has a guess.
- **COLD:** the eyebrow and hero arrive together. Used on sets, top5, ontime, firstlast, golden, night without a guess, clock, crowd, wristband and moments.
- **OBJECT:** summary.

**Budgets:**
- Per card: 1 overshoot (the hero spring), 1 stroke-dashoffset path, 3 will-change layers and 150 DOM nodes at most.
- Per story: 1 flood (top5), 1 celebrate spring (persona), 1 sheen (summary), 1 shock ring (mosh), 2 odometer rolls (the mosh score and the outro year).

**Durations:**
- Press: 100 ms.
- State changes: 200–300 ms.
- Hero reveals: 600–900 ms.
- Counts: 1 s or less.
- Sweeps and scrubs: 2.2 s or less.

**CSS tokens** for the app and the chrome (L1 adds them to `globals.css`). Each comes with a `cubic-bezier(.23,1,.32,1)` fallback inside `@supports not (transition-timing-function: linear(0, 1))`.
- `--ease-snappy` (430 ms): `linear(0, 0.072, 0.223, 0.393, 0.55, 0.681, 0.784, 0.859, 0.913, 0.949, 0.972, 0.987, 0.995, 1, 1.002, 1.003, 1.003, 1.003, 1)`
- `--ease-smooth` (670 ms): `linear(0, 0.099, 0.285, 0.47, 0.624, 0.741, 0.825, 0.884, 0.924, 0.951, 0.968, 0.98, 0.987, 0.992, 0.995, 0.997, 1)`
- `--ease-hero` (770 ms): `linear(0, 0.055, 0.18, 0.33, 0.48, 0.614, 0.726, 0.814, 0.882, 0.93, 0.964, 0.986, 0.999, 1.007, 1.01, 1.011, 1.01, 1.009, 1.007, 1.006, 1.004, 1.003, 1)`

**Reduced motion:** §12.

## 4. Animation vocabulary

### Primitives

These live in `components/story/remotion/primitives.tsx` and `layout.ts`, built on transform and opacity only.

| Primitive | API | Behaviour |
|---|---|---|
| Field | `<Field css={c.css} motif?/>` | Living wash (§1.0): the wash or sky plus drifting colour blooms and a moving motif (beams on dark, ripples on light). Not static any more. |
| Line / Lines | `<Lines lines={[…]} delay step={3}/>` | Each line sits in `overflow:hidden` with `.12em` top padding and moves translateY 100% → 0 on the smooth spring. Replaces Letters, Rise and Pop. |
| Handoff (Magic Move) | `<Handoff from={{x,y}} to={{x,y}} scale={.625} start dur={12}/>` | Rendered at its final position, it starts translated and unscaled (origin 0 0, smooth spring, no reflow). Text that would drop below 38 px translates only. |
| Exit | `<Exit at={f}/>` | EXIT easing |
| Spot | `<Spot color alpha size cx cy on={f}/>` | Static radial gradient; opacity 0 → 1 over 12 f |
| Eyebrow | `<Eyebrow c text/>` | Cue dot plus T-EYEBROW |
| Tag | `<Tag c>Simulat</Tag>` | Capsule h 56, padding 0 22, fill ink/10, inset 1 px ink/14, Inter 600 38 at 100% ink |
| AiLabel | `<AiLabel color/>` | Discreet (§1.0): a 24 px spark plus „AI”, Inter 600 34 at 72 % ink, 16 px under the AI text; aria-label „Text generat cu AI” |
| Count | `<Count to from={0} start dur={30} fmt/>` | TICK easing; right-aligned fixed `1ch` tabular slots; changes text only |
| Odometer | `<Odometer text start/>` | KineticNumber retuned: columns 2 f apart right-to-left, 320 ms each, the rightmost spins 2 extra rows. Only for the mosh score and the outro year. |
| SunDisc | `<SunDisc size/>` | Memoized disc with mask cut-outs; the parent moves it with translateY |
| SunCue | rendered by WrappedComposition | Ø480 div in `next.cue`. Its centre goes from (540, 2160) to (540, 960) while scale goes .25 → 4.8 (r 1152 covers the frame) over 9 f with TIME easing. will-change only while it moves. Reduced motion: a 6 f crossfade. |
| BrandLine | rendered by WrappedComposition | Static, y 1770 |

### Signature moves

Each move is used on one card only.

| Move | Card | Perf note |
|---|---|---|
| Sunset count | intro | Disc translateY inside a horizon clip; static reflections |
| Count + night columns | concerte | scaleY from the bottom; two-layer crossfade for the fullest column |
| Poll fill | quiz | scaleX fills; one 40 px check drawn with stroke-dashoffset |
| Constellation light-up + path | sets | One memoized SVG for 128 pills; up to 30 lime divs; one polyline (dashoffset) |
| Countdown + magenta flood | top5 | One Ø480 disc scaled 0 → 6.5; rows crossfade white → night copies |
| Snap to line | ontime | Up to 13 dots translateX; crossfade to plum |
| Split meter | stage | scaleX segments; one lift |
| Bookend draw | firstlast | One scaleX bar; 2 node pops |
| Tally pop | golden | Up to 10 mini suns, scale 0 → 1 |
| Time scrub | night | Playhead translateX, fill scaleX, 3 sky layers by opacity |
| Clock sweep | clock | One rotating hand; petals use scaleY |
| Pull-back | crowd | Scale 3.4 → 1 on the final-size numeral, will-change only while moving |
| LED ignite + shock ring | mosh | Memoized unlit SVG; per-LED opacity on a lit layer; ring is a fixed 1000 px div (scale + opacity) |
| Receipt print + stamp | wristband | Stepped translateY; stamp scale + opacity |
| Cut & collapse | moments | One visible photo at a time, push-in at 1.04 or less, then FLIP into a grid |
| Follow-spot & flip | persona | Static radial spot moved by translate; two-face rotateY; aura by opacity + scale |
| Badge flight + assemble & sheen | summary | One transform flight; the sheen band is translateX inside `overflow:hidden` |
| Sunrise + year odometer | outro | Disc translateY; first-light line scaleX |

## 5. Story structure

The canonical `ORDER` lives in `lib/quizFlow.ts`. `expandStory(slides, x)` applies the gates and then the budget. Frame counts include the 9 f cue.

| # | key | Act | Frames | Hold | Wash (start → end) | Opening | Signature | Tier | Gate | Demo value |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | intro | I | 150 | — | SUNSET sky | TITLE | Sunset count | P0 | L1 `intro` slide | 287 · 178 |
| 2 | concerte | I | 165 | — | magenta | STATEMENT | Count + columns | P1 | total ≥ 30 min | 692 · 40/92/216/178/166 |
| 3 | quiz | I | 135 | f40, auto 8 s | mist | QUESTION | Poll fill | P0 | valid L1 quiz | Don Toliver / Future / Yeat |
| 4 | sets | I | 165 | — | night | COLD | Constellation | P1 | L1 `sets` slide | 14 din 128 |
| 5 | top5 | I | 210 | — | plum → magenta | COLD | Countdown + flood | P0 | ≥ 3 artists | Yeat 1h 10m |
| 6 | ontime | I | 135 | — | pink | COLD | Snap to line | P3 | ≥ 4 eligible and ≥ 50% hits | 11 din 13 |
| 7 | stage | I | 135 | — | mist | TITLE | Split meter | P2 | ≥ 2 stages, favourite ≤ 90% | off (94%); phone-A pack 64% |
| 8 | firstlast | II | 135 | — | plum | COLD | Bookend draw | P2 | n ≥ 2, first.day ≠ last.day | Killa Fonic → Don Toliver |
| 9 | golden | II | 120 | — | pink | COLD | Tally pop | P1 | goldenHourCount ≥ 3 | 7 |
| 10 | night | II | 195 | f40, auto 8 s, only with a guess | plum → DUSK → NIGHT → DAWN | QUESTION or COLD | Time scrub (+ guess) | P1 | L1 `night` slide | 11,5 · 02:12 / 04:12 / 00:30 |
| 11 | clock | II | 150 | — | magenta | COLD | Clock sweep | P3 | Σ ≥ 60 min, ≥ 3 hours | 23:00 · 42% |
| 12 | crowd | III | 120 | — | deep | COLD | Pull-back | P2 | attendance in `data/festival.json` and that day present | 155.000 |
| 13 | mosh | III | 195 | — | night | STATEMENT | LED ignite + ring | P0 | always (empty state) | 94, or „Măsurat azi” |
| 14 | wristband | III | 150 | — | plum | COLD | Receipt print | P1 | L1 `wristband` slide | 4 · 4 · mâncare |
| 15 | moments | III | 165 | — | deep | COLD | Cut & collapse | P2 | collage photos | off |
| 16 | persona | IV | 225 | f84, auto 4 s | night (plum if the previous card ends on night) → aura | TITLE | Follow-spot & flip | P0 | always | Mosh Pit Menace |
| 17 | summary | IV | 150 | f149, until tap | aura | OBJECT | Badge flight + sheen | P0 | `outro.summary` not empty | — |
| 18 | outro | IV | 150 | — | SUNRISE sky | TITLE | Sunrise + odometer | P0 | always | 2026 → 2027 |

**Budget:** `MAX_CARDS = 14`. When a deck is longer, drop cards in this order: clock → ontime → firstlast → crowd → golden → stage. These are never dropped: intro, concerte, quiz, sets, top5, night, mosh, wristband, moments, persona, summary, outro.

**Expected decks (Vitest fixtures):**
- **`/wrapped?demo`:** intro, concerte, quiz, sets, top5, firstlast, golden, night, crowd, mosh, wristband, persona, summary, outro. That is 14 cards (clock and ontime dropped by the budget) and 2265 f, about 75.5 s of autoplay.
  - Milestones: first number at about 1.5 s; quiz hold at 11.8 s; Top 5 #1 at 23.8 s; mosh score at 49.7 s; persona hold at 60.8 s; summary at 65.5 s.
  - Plus about 8–10 s of taps.
  - With only P0 and P1 built: 12 cards, 2010 f, about 67 s.
- **Phone-A demo pack, no wristband:** intro, concerte, quiz, sets, top5, stage, golden, night, crowd, mosh, moments, persona, summary, outro.
- **Lineup-only (0 photos):** concerte, quiz, sets, top5, firstlast, mosh, persona (plum alt), summary, outro.

**Adjacency rule:** the end wash of one card never equals the cue colour of the next. Tests cover the three decks. The only automatic fix is `persona.alt = plum` when the previous card ends on night. In rare sparse decks a dark-to-dark cut is tolerated, and the cue becomes a hard cut.

## 6. Cards

Coordinates give the left x and top y of a box. Default frames are those in §5.

### 6.1 intro — „Apus” (P0)

**Data:** `x.photos`, `x.atConcerts`, `x.nickname`, `x.festival`, `x.edition`. When `slide.aiNote` is set, use the AI intro caption.

**Layout:**
- SUNSET sky and sea; horizon at y 1560.
- SunDisc Ø760, centre x 540, clipped at y 1560.
  - Start: centre y 1180, sitting on the sea. This is exactly the processing screen's pose at 100%.
  - End: centre y 1800, so a 140 px crown remains.
- **Beat 1:**
  - Brand line „{festival} {ediție}”, Inter 700 44 white/72, at (72, 440).
  - Title „Wrapped-ul tău, {poreclă}.”, D-NAME 150 white, at (72, 500), at most 2 lines.
- **Beat 2:**
  - Eyebrow: the brand line after its Magic Move, at y 260.
  - Hero „287”: D-NUM 600, 3 slots, at (56, 330).
  - Unit „de poze și clipuri.”: T-LEAD white, y 840.
  - Lead „178 dintre ele, la concerte.”: T-BODY 52 white/80, y 920. If there is an AI caption, show it here instead (T-BODY 48 white/85) with the AiLabel 16 px below.

**Motion:**
- f0–20: brand line and title mask-rise (smooth, stagger 3).
- f22–34: the brand line Magic-Moves to the eyebrow (translate plus scale .91). f24–30: the title exits.
- f30–110: the sun sinks from y 1180 to 1800 (TIME easing).
- f36–52: the hero mask-rises on the hero spring (the card's overshoot). f36–64: it counts 0 → 287.
- f66: unit. f78: lead. f86: AiLabel.
- Hold, then the cue (magenta) at f141.

**Copy:** „Wrapped-ul tău, {poreclă}.” (without a nickname: „Wrapped-ul tău.”) · „287” · „de poze și clipuri.” (for 1: „poză sau clip.”) · „178 dintre ele, la concerte.” (when every photo is at a concert: „Toate, la concerte.”; when none is, hide the line).

**Never on this card:** the time of the last photo. The night card asks for it.

### 6.2 concerte — „La concerte” (P1)

**Data:** `x.minutes {total, byDay[5], fullestDay}`. The fullest day is the one with the most sets, with ties broken by minutes.

**Layout:**
- Spot: pink 45%, Ø1200, centred at (300, 560).
- Setup „Ai stat cu ochii pe scenă”: T-STATEMENT night at (72, 760). It becomes the eyebrow at y 260.
- Hero „692”: D-NUM 560 at (56, 330).
- Unit „de minute la concerte.”: T-LEAD, y 800.
- Lead „Adică 11 ore și 32 de minute.”: T-BODY night/85, y 880. Only when the total is 60 minutes or more.
- Columns:
  - Days 1–5 are always drawn: width 148, gap 49, starting at x 72, baseline y 1350, maximum height 340, height proportional to minutes. A day with 0 minutes gets an 8 px stub.
  - Top radius 24. Fill night/22; the fullest column is white.
  - Value above the fullest column: „3h 36m”, Inter 700 40 night.
- Day labels „Mi Jo Vi Sâ Du”: Inter 600 38 night/85, y 1368.
- Kicker „Vineri a fost seara ta: 4 seturi.”: T-BODY 52 night, y 1450. Only when at least 2 days have sets.
- Tag „Estimat din orele pozelor, set cu set.”: T-FLOOR night/85, y 1540.

**Motion:**
- f2–18: setup rises. f20–32: Magic Move (scale .625).
- f30–46: hero rises on the hero spring. f30–60: count.
- f62: unit. f72: lead.
- f78–106: columns rise (scaleY from the bottom, smooth, stagger 5).
- f108: the fullest column crossfades to white and its value rises.
- f116: kicker. f122: tag.
- Cue at f156 (mist).

### 6.3 quiz — „Întrebare rapidă” (P0)

**Data:** L1 `slide.quiz` (question, options, answer); `x.quizMinutes` (artist → minutes, from `stats.sets`); `x.picks.quiz`.

**Layout:**
- Eyebrow „Întrebare rapidă” at y 260, with a plum dot.
- Question: Inter 700 76/1.08, −0.02em, night, y 330–560, balanced, at most 3 lines.
- Options: `QUIZ_OPT = {x 72, y 700, w 936, h 168, gap 28}`.
  - True capsules (radius 84), white fill, inset 2 px night/14.
  - Label: D-NAME 80 night, padding-left 56. Shrinks to 64, then ellipsis.
  - No letter circles, no hard shadows.
- Hint „Atinge varianta ta.”: Inter 600 44 night/64, y 1330.
- **After the answer,** each capsule becomes a result bar:
  - The fill layer scales X to minutes/max.
  - Minutes sit right-aligned inside the bar (Inter 700 44, tabular).
  - Wrong options fill night/14.
  - A wrong pick fills night, with a white label and a 38 px „Tu” micro-capsule.
  - The correct option fills lime, with a night label and a 40 px SVG check.
- Verdict at y 1300:
  - Line 1: Inter 700 72.
  - Line 2: T-BODY 48 night/72.
  - Tag at y 1470.

**Motion:**
- f0–10: eyebrow and question.
- f14–30: capsules rise 48 px (smooth, stagger 4).
- f40: HOLD.
- On a pick:
  - f40–44: the picked capsule presses to .97 (snappy).
  - f44–62: wrong bars fill, with their minutes counting.
  - f56–74: the correct bar fills, lime last.
  - f74–82: the check draws.
  - f84–100: the verdict rises.
- Cue at f126 (night). No shake, no magenta.

**Copy:** „Atinge varianta ta.” → „Ai ghicit.” / „Aproape.” / when no answer was given, „Uite răspunsul.” · „Ai stat cel mai mult la {artist}: 1h 10m.” · tag „Minute estimate din orele pozelor.”

### 6.4 sets — „Constelația” (P1)

**Data:** `x.mine` (slotId, day, lane = stage priority − 1, startH, endH; in firstAt order) and `SLOTS` (128). The 128 pills are computed once at module scope.

**Layout:**
- Eyebrow „Din tot programul” at y 260, lime dot.
- Hero „14”: D-NUM 320 (2 slots) at (72, 330), in a flex row (gap 32, aligned to the bottom).
- Unit, 2 lines, T-BODY 52 white/80: „din 128 de seturi” / „au fost ale tale.” For n = 1: „din 128 de seturi” / „a fost al tău.”
- Timetable, x 72–1008, y 690–1366:
  - 5 day columns, width 168, gap 24.
  - Within each column, 3 stage lanes 48 wide with a 12 px gap: lane x = column x + lane × 60.
  - Pill y = 690 + 52 × (festival hour of start − 17). Pill height = max(18, 52 × duration in hours). Capsules.
  - The dim pills are white/12 in one memoized SVG. Mine are lime divs.
- Path: one SVG polyline through my pills' centres in firstAt order; lime at 55% opacity, 3 px, round joins.
- Day labels „Mi Jo Vi Sâ Du”: Inter 600 38 white/64, y 1384.
- Kicker „Cam unul din nouă.”: T-LEAD white, y 1460.
  - N = round(128 / n). Use the number word for 2–10 („două”, „trei”, „patru”, „cinci”, „șase”, „șapte”, „opt”, „nouă”, „zece”) and digits above 10.
  - Hidden when n / 128 > .5.

**Motion:**
- f0–10: eyebrow.
- f4–20: the dim timetable fades in.
- f24: the unit and the hero „1” appear together.
- f24–66: my pills light up (scaleY from the top, snappy, stagger 3) while the hero ticks to 14 (no roll).
- f66–80: the last pill pops on the hero spring.
- f80–104: the path draws (TIME easing).
- f106: kicker.
- Cue at f156 (plum).

**Rule:** L1's `sets.sub` („Pe {artist} l-ai pozat cel mai mult…”) is never shown on this card, because it gives away the quiz. The AI sets caption is not used anywhere in the story.

### 6.5 top5 — „Seturile tale de top” (P0, PEAK 1)

**Data:** `x.top5` (minutes per artist, multi-slot artists merged; ties broken by Σ mediaIds, then name in Romanian collation), `x.top1Meta`, `x.picks.quiz` compared with `quiz.answer`.

**Layout before the flood** (plum, white ink):
- Eyebrow „Seturile tale de top” at y 260, pink dot.
- Rows #2–#5 at y 860 / 1000 / 1140 / 1280 (each 120 tall):
  - Rank: Archivo 900 wdth 62, 96, white/64, at x 72.
  - Name: D-NAME 80 white at x 200, maximum width 600, shrinks to 64.
  - Minutes: Inter 700 44, tabular, white/80, right-aligned at x 1008.
  - Bar: 6 px white/24 at row y + 108, from x 200 to 1008, scaleX = minutes / max.

**Layout after the flood** (magenta, night ink):
- #1 block:
  - Rank „1”: D-NUM 220 at (72, 330).
  - Name: D-NAME 140 at (250, 336), at most 2 lines, shrinks to 112.
  - Minutes „1h 10m”: Inter 700 56 at (250, 612).
  - Bar: 12 px night at y 700, x 250–1008.
  - Quiz chip at (250, 730): night capsule, h 72, Inter 700 40, white text.
- Rows #2–#5 come back as night/80 copies (4.65:1).
- Meta „Vineri noaptea · Main Stage · 01:02–02:12”: Inter 600 44 night/85, y 1440.
- Tag: T-FLOOR night/85, y 1520.

**Motion:**
- f0–10: eyebrow.
- f18, 26, 34, 42: rows #5 → #2 slide in (translateX 120 → 0 plus opacity, smooth). Each bar fills 4 f later; minutes count.
- f56–70: a dark breath. Rows dim to .4.
- f70–82: FLOOD. A Ø480 magenta disc centred at (540, 520) scales 0 → 6.5 (TIME easing). The white row copies fade out over f70–76.
- f84–100: the rank scales 1.25 → 1 on the hero spring. The name mask-rises, the bar draws (slow spring) and the minutes count (to f110).
- f106: chip (snappy). f112: the rows return in night/80. f120: meta. f126: tag.
- The share button gets its emphasis at f100.
- Cue at f201.
- Edge colours switch to magenta at f82.

**Copy:** „Ai ghicit la quiz.” / „La quiz ai zis {ales}.” (no chip when there was no quiz) · meta: `whenRo(firstAt)` + stage name + photo span. For a set added from the lineup, use the slot times plus „ora din program” · „Minute estimate din orele pozelor.”

### 6.6 ontime — „De la primul minut” (P3)

**Data:** sets with at least one photo whose slot has `confidence === 'high'`. Δ = (firstAt − slot.start) / 60 000. A hit is −10 ≤ Δ ≤ 10. The best set is the one with the smallest |Δ|.

**Layout** (pink, night ink):
- Eyebrow at y 260.
- Hero row on one baseline: „11” (D-NUM 360 night), „din” (Inter 600 56 night/72), „13” (D-NUM 360 night/72).
- Unit: T-LEAD, y 660.
- Chart, y 800–1424:
  - Start line: x 380, 2 px night/40, labelled „ora din program” (T-FLOOR night/72).
  - Zone: x 380–740 (36 px per minute), night/8, labelled „10 min”.
  - 13 rows 48 px apart, each with a 28 px dot.
- Kicker: y 1480. Meta: y 1556.

**Motion:**
- Dots start at x 1000, opacity .3.
- f44–80: they spring to x = 380 + 36 × Δ, clamped to 96–1000 (smooth, stagger 2, chronological). Dots inside the zone crossfade to plum.
- f84: best label. f96: kicker and meta.

**Copy:** „De la primul minut” · „11 din 13” · „seturi: prima poză, în primele 10 minute.” · „La {artist}, prima poză e fix de la ora din program.” (for a negative Δ: „…cu {n} minute înainte de ora din program.”) · „Doar seturile cu oră confirmată în program.”

### 6.7 stage — „Scena ta” (P2)

**Data:** Σ minutes per stageId; names from `FESTIVAL.stages`.

**Layout** (mist, night ink):
- Label „Casa ta a fost”: T-STATEMENT at (72, 330).
- Stage name: D-NAME 150 at (72, 420), at most 2 lines.
- Lead: T-BODY 52, y 720.
- Split meter at y 860: capsule track x 72–1008, h 120, r 60, night/6. Segments in stage-priority order: the favourite is plum, the others night/24 and night/12. Labels under them at y 1004 (Inter 600 40 night/64).
- Meta: T-FLOOR night/64, y 1460.

**Motion:**
- f2–16: label.
- f20–60: segments grow (scaleX, smooth, 10 f apart).
- f62–80: the favourite lifts (−16 px, scale 1.02, hero spring) while the name mask-rises.
- f90: lead. f100: labels. f108: meta.

**Copy:** „Casa ta a fost” · „{Scena}” · „2h 40m acolo, 64% din timpul tău la concerte.” · „Main Stage 64%” · „Minute estimate; unde două scene cântau deodată, am ales scena principală.”

### 6.8 firstlast — „De la primul la ultimul set” (P2)

**Data:** sets sorted by firstAt; `whenRo` for each end; between = n − 2.

**Layout** (plum, white ink, pink accent):
- Eyebrow at y 260.
- Start block from y 420:
  - Label „Primul set”: T-META white/75.
  - Artist: D-NAME 120 at y 484, at most 2 lines.
  - Time „Miercuri, 22:25”: Inter 600 48 white/80, y 716.
- Axis at y 860: white/24 hairline, x 72–1008. Day labels at y 884.
- End block from y 960, right-aligned to x 1008: label, artist, then „Duminică noaptea, 01:09” at y 1256.
- Nodes: 28 px pink, x = 72 + 936 × (t − windowStart) / (windowEnd − windowStart).
- Kicker: T-BODY 52 white, y 1420.

**Motion:**
- f10: start node pops (snappy) and the start block rises.
- f30–72: an 8 px pink line draws from start node to end node (scaleX from the left, slow spring).
- f68: end node pops and the end block rises.
- f96: kicker.

**Copy:** „Între ele, încă 12 seturi.” (1: „încă un set.”; 0: hidden). For a set added from the lineup, add the meta „ora din program”.

### 6.9 golden — „Ora de aur” (P1)

**Data:** `x.golden` = `stats.goldenHourCount` (photos taken 20:00–21:15). The window is asserted by a test against `buildWrappedStats`.

**Layout** (pink, night ink, plum accent):
- Eyebrow „Între 20:00 și 21:15” at y 260, plum dot.
- Hero „7”: D-NUM 760 at (56, 330).
- Unit „poze la ora de aur.”: T-LEAD, y 960.
- Tally at y 1060: plum mini suns, 72 px each, gap 16, at most 10, with pink stripe cut-outs.
- Kicker „Ai prins ora de aur.”: Inter 700 56 night, y 1160.
- Plum half-sun: disc r 460 centred at (540, 1700), clipped at y 1600, with cut-out stripes.
- Night sea band below y 1600.

**Motion:**
- f0–10: eyebrow.
- f6–30: hero mask-rises on the hero spring.
- f20–41: one sun pops every 3 f (scale 0 → 1, snappy).
- f40: unit. f56: kicker.
- Cue at f111 (plum).

**Copy:** never „apus”. Always print the window.

### 6.10 night — „Cea mai lungă zi” (P1, guess included)

**Data:** `x.night`:
- `dateLabel`, `hours`.
- `from` / `to` / `fromMs` / `toMs`. Use `longestDay.firstAt` / `lastAt` when present; otherwise use `earliestShot` / `latestShot`, but only when `festivalDay(at)` equals `longestDay.day` for both; otherwise there is no timeline.
- `blocks` (that day's sets as fractions of the range).
- `guess`:
  - The answer is the `to` time.
  - The distractors are the `lastAt` of the two latest earlier sets that day that have photos, each at least 20 minutes from the others and from the answer.
  - Options are sorted by festival time, then rotated left by (sum of the answer's digits) mod 3.
  - Only offered when there are 2 or more distractors.

**Layers:** a flat plum base; DUSK (opacity 0 → 1 over f0–12); NIGHT; DAWN.
- NIGHT opacity = clamp((t − 20:30) / 90 min).
- DAWN opacity = clamp((t − 03:00) / 60 min).
- t is the playhead's clock time.

**Layout:**
- Eyebrow „Vineri, 10 iulie · cea mai lungă zi” at y 260.
- Hero row at y 330 (flex, gap 24, aligned to the bottom): „11,5” (D-NUM 440 white) followed by a stacked unit „ore” / „în picioare.” (T-LEAD white/80).
- **Phase A** (only with a guess):
  - Question „La ce oră ai făcut ultima poză în ziua asta?”: Inter 700 64 white, y 760.
  - Options: `GUESS_OPT = {x 72, y 920, w 936, h 140, gap 24}`. Fill white/10, inset white/14; the time is D-NUM 96 white, tabular.
  - Hint: y 1420.
- **Phase B:**
  - Track: 8 px white/16 at y 1100, x 72–1008.
  - That day's sets: 24 px capsules, white/30, at y 1060.
  - Playhead: a 32 px white dot with a 2 px hairline up to a readout chip at y 980 (Inter 700 56 tabular, night800 capsule h 88).
  - Lime fill behind the playhead.
  - End labels at y 1140: the start time from the beginning; the end time appears only when the playhead arrives.
  - Verdict at y 1260 (Inter 700 64), line at y 1340 (T-BODY 48 white/80), data badge chip at y 1440 (white capsule h 72, night Inter 700 40).

**Motion with a guess:**
- f0–12: sky and eyebrow. f6–24: hero. f18–30: question. f24–36: options rise (stagger 4).
- f40: HOLD.
- After the pick:
  - f44–52: options collapse (scaleY .2 plus fade, EXIT).
  - f50–58: track and blocks appear.
  - f56–116: the playhead travels (TIME easing). The readout ticks HH:MM. Blocks light up as they are passed. The sky crossfades by clock time.
  - f116–124: the playhead settles on the hero spring and the end label appears.
  - f120: verdict. f126: line. f132: badge chip (snappy).
  - Android haptic at f116 (user-triggered): [12,40,18] when right, 8 ms when wrong.
- Cue at f186 (deep).

**Motion without a guess:** the scrub runs f30–90, the line appears at f96, the badge at f108.

**Copy:**
- Verdict: „Ai ghicit: 04:12.” / „Ai zis 02:12. Ultima a fost la 04:12.” / when no answer was given, „Ultima poză: 04:12.”
- Without a guess: „De la 16:42 la 04:12, în picioare.” If L1's validated AI night caption exists, it replaces this line and carries the AiLabel.
- Badge: from `slide.badge` (data).

### 6.11 clock — „Ora ta de vârf” (P3)

**Data:** for each set with photos, every minute of [firstAt, lastAt) is added to its local hour. Peak = argmax (ties go to the earlier festival hour). After-midnight share = hours 00–07 over all hours.

**Layout** (magenta, night ink):
- Hero „23:00”: D-NUM 280 at y 330.
- Dial centred at (540, 1000), r 340: ring night/24, 24 ticks, labels „00 06 12 18” at r 380.
- Petals: 40 px capsules, 15° per hour, starting at r 150, length 40 + 200 × minutes / max, night/72.
- Lead: T-BODY 52, y 1410. Meta: T-FLOOR night/85, y 1551.

**Motion:**
- f30–100: a 4 px hand sweeps through the concert hours (TIME easing). Each petal grows as the hand passes it (scaleY, snappy).
- f104: the hand fades and the peak petal turns white (non-text).

**Copy:** „42% din timpul la concerte a fost după miezul nopții.” · „Din orele seturilor tale, adunate pe toate zilele.”

### 6.12 crowd — „Și tu ai fost acolo” (P2)

**Data:** `data/festival.json → attendance {date "2026-07-11", people 155000, source}`. The day comes from `festivalDay` (→ 4). The gate passes when that day is in daysPresent ∪ sets[].day. No per-user numbers.

**Layout** (deep, white at 100% only):
- Eyebrow „Sâmbătă, 11 iulie” at y 260, lime dot.
- Hero „155.000”: D-NUM 270 at y 560.
- Unit „de oameni, după cifra organizatorilor.”: T-BODY 52, y 800.
- A 36 px lime dot at (72, 1062), with „Și tu ai fost acolo.” (Inter 700 64) at x 132, y 1030.
- Source „Sursa: organizatorii, prin zilesinopti.ro (12.07.2026).”: T-FLOOR, y 1540. The text comes from data.

**Motion:**
- f6–60: the hero pulls back from scale 3.4 to 1 (origin 30% 50%, slow spring).
- f60: unit. f72: dot pops and the line appears. f90: source.

### 6.13 mosh — „Cel mai tare ai sărit la” (P0, PEAK 2)

**Data:** `x.mosh`:
- `variant`:
  - `festival`: a live peak within the festival window.
  - `clip`: `source === 'video'`.
  - `today`: a live peak outside the window, on today's local date in Europe/Bucharest.
  - `other`: any other date.
  - `empty`.
- `eyebrow`.
- `score`.
- `song`: shown only if `isTitleAllowed`. For `today` and `other`, only an exact operator song is shown.
- `peakG`.
- `simulated`: `x.demo && variant === 'festival'`.

Rows come from `moshMoreRows(slide.moshMore)`.

**Layout:**
- Eyebrow at y 260 (a timecode).
- **Beat 1:**
  - Setup „Cel mai tare ai sărit la”: T-STATEMENT 60 white/80, y 400.
  - Song „„Breathe””: D-NAME 160 white, y 480–800, at most 2 lines.
  - Meta: Inter 600 44 white/72, y 830.
- **Beat 2:**
  - Magic Move: the song shrinks to .5 (80 px) and moves to y 300. The meta only translates (to y 396). The setup line exits.
  - Gauge from `lib/heatGauge.ts`: centre (540, 1010), rOut 430, rIn 340, 42 LEDs over 240°. Unlit LEDs are white/10 in a memoized SVG; lit LEDs are coloured by heatStep.
  - Number: D-NUM 380, `scoreInk` colour, centred at y 1010.
  - „din 100”: Inter 600 40 white/72, y 1180.
- **Beat 3:**
  - Stats row at y 1300: up to 3 columns; value Archivo 900 wdth 62 96 white; label Inter 600 38 white/72.
  - `<Tag>Simulat</Tag>` at y 1470 when the session is simulated.
  - Meta „Vârf 4,8 g” at y 1530, live only. Or the AI mosh caption with the AiLabel.
- **Empty state:**
  - Dashed unlit ring with a „?” (D-NUM 300 white/25).
  - „Încă n-ai un vârf măsurat.” (Inter 700 60, y 1300).
  - „Intră în Mosh Mode la următorul concert și aflăm la ce piesă ai sărit cel mai tare.” (T-BODY 48 white/80, y 1390).
  - Nothing loops.

**Motion:**
- f0–36: setup and song mask-rise.
- f40–54: Magic Move.
- f56–96: LED i (of `lit = round(score / 100 × 42)`) lights at f56 + round(40 × (i / lit)^0.65), an accelerating sequence.
- f96–112: the number rolls (Odometer) and lands with scale 1.15 → 1 (hero spring). The ONE shock ring plays: 1000 px circle, 6 px lime border, scale .6 → 1.4, opacity .5 → 0, over 18 f.
- f102: „din 100”.
- f118–136: stats rise (stagger 3).
- f146: meta.
- No shake, no white flash, no glow.
- Share emphasis at f110.
- Cue at f186 (plum).

**Eyebrows and variants:**
- `festival`: „Vineri noaptea · 01:22”
- `clip`: „Din clipul tău · vineri noaptea, 01:22”
- `today`: „Măsurat azi, la 14:32, în Mosh Mode”
- `other`: „Măsurat pe 12 decembrie, la 14:32, în Mosh Mode”
- Song meta: „{artist} · piesă estimată după program” or „{artist} · melodia de pe ecranul mare”.
- Artist known, no title: setup „Cel mai tare ai sărit în timpul setului”, artist as D-NAME, meta „după programul scenelor”.
- No song at all: statement „Cel mai mare mosh al tău.”
- Live and today's times use `Intl` with Europe/Bucharest (December is UTC+2), never `localHHMM`.

### 6.14 wristband — „Brățara ta” (P1)

**Data:** parsed from the L1 slide as today (entries, top-ups, top spend category). There is no currency.

**Layout** (plum, white ink):
- Eyebrow at y 260.
- Printer slot: a 2 px white/24 hairline at y 376, x 140–940.
- Receipt: white, x 160–920, y 380–1240, static zigzag bottom (24 px teeth), static shadow, clipped above y 378.
- Inside the receipt (padding 56, night ink):
  - Header „{festival} {ediție}” (Inter 700 40) and „Bon de festival” (T-FLOOR night/64).
  - A dashed separator.
  - Rows 130 apart, each with a label (Inter 600 44), a dotted leader and a right-aligned value. Numbers use Archivo 900 wdth 62 96; text values use Inter 700 44.
  - „Mulțumim!” (Inter 700 44, centred).
- Stamp: an upright capsule at centre (620, 1110), 400×140, 6 px deep outline (4.74:1 on white), „Simulat” in D-NAME 88 deep.
- Meta „Date simulate, din brățara demo.”: T-META white/75, y 1320.

**Motion:**
- f10–42: the receipt prints in 5 steps of 172 px, each 3 f out-cubic and then a 3 f pause.
- f48–66: the stamp lands (scale 1.4 → 1 plus opacity, hero spring).
- f72: meta.

### 6.15 moments — „Momentele tale” (P2; Art. 10.2)

**Data:** `slide.photos`, at most 6 JPEGs of 720 px or less, decoded through `premountFor={15}`. The AI caption carries the AiLabel. Time codes appear only if L1 adds `photoTimes`.

**Motion and layout:**
- f0–90: hard cuts every 18 f between full-bleed photos, each with a linear push-in from 1 to 1.04.
- f90–114: FLIP into a 2×3 grid: x 72, y 330, cells 456×340, gap 24, radius 28.
- With 5 photos, the 6th cell is a night800 tile: „Ultima poză” (T-META) plus the real latestShot (D-NUM 120).
- f118: eyebrow and caption (T-BODY 48 white, y 1430), then the AiLabel.

**Default copy:** „Câteva cadre din festivalul tău.”

**Share:** this card's PNG is never included in „Salvează tot”.

### 6.16 persona — „Există 8 tipuri de festivalieri.” (P0, PEAK 3)

**Layout:**
- Statement: T-STATEMENT white, y 360.
- Grid: `PERSONA_GRID` 4×2, 180 px badges, gap 72, y 560–992, opacity .16, memoized, in `PERSONA_IDS` order.
- „Tu ești…”: Inter 700 72, y 1120.
- Hint „Atinge ca să afli.”: Inter 600 44 white/72, y 1220.
- Spot: a Ø300 static radial (white 26% → 0).
- **Reveal:**
  - Badge: 400 px, centred at (540, 620) (`PERSONA_BADGE`).
  - Below it, a column anchored to the bottom at y 1600:
    - Name: D-NAME 150 (130 above 12 characters), aura ink, centred, at most 2 lines.
    - Line: T-BODY 48 ink/80, at most 3 lines. If it is AI text, the AiLabel goes 16 px below.
    - Fact chips: capsules h 72, fill ink/10, inset 1 px ink/14, Inter 700 40, at most 3, wrapping.
  - If the column would pass y 1600, drop the third chip, then clamp the line to 2 lines.

**Motion:**
- f0–24: statement. f12–40: grid fades in. f40–52: „Tu ești…”.
- f44–84: the spot hops between 3 decoys and then yours: f44→52, 52→62, 62→73, 73→84, each with TIME easing.
  - Decoys are seeded by the persona id.
  - The badge under the spot lifts to opacity .55.
- f84: HOLD. A tap on the full-card button reveals; otherwise it auto-continues after 4 s.
- **Reveal:**
  - +0–6: decoys fade out and the grid unmounts, so badge gradient ids never collide.
  - The hero badge travels from its grid cell (scale .45) to the centre on the celebrate spring (its only use in the story), while flipping rotateY 180° → 0° on the flip spring. It has two faces with `backface-visibility: hidden`; the back is the AFTR mark on night800.
  - +2–26: the aura layer goes from opacity 0 to 1, and a 1200 px aura disc scales .6 → 1.2 (smooth).
  - +26: name. +42: line. +50: AiLabel. +52–60: chips (snappy, stagger 3).
  - Android haptic: 18 ms on the tap.
  - Share emphasis at +66.
- If rotateY flickers on iPhone in QA, set `PERSONA_FLIP = false` and use a scale-in instead.

**Fact chips:** only rules that are true, with the persona's own rule first.
- Mosh ≥ 85: „Mosh 94”.
- Last photo between 03:00 and 08:00: „Ultima poză la 04:12”.
- Golden hour ≥ 5: „7 poze la ora de aur”.
- Sets ≥ 10: „14 seturi”.
- For squad_captain, main_character and beach_bum there is no rule we can check, so no chips are shown.

**Copy:** „Există 8 tipuri de festivalieri.” · „Tu ești…” · „Atinge ca să afli.” · the name from `PERSONAS` (never an emoji) · the default line or the AI line.

### 6.17 summary — „Cardul tău” (P0)

**Layout:**
- Wash: the aura.
- Card (`SUMMARY_CARD`): x 48, y 230, 984×1410, radius 56, night800 fill, inset white/9 hairline, static shadow, padding 64, `overflow: hidden`.
- Inside the card:
  - Eyebrow at y 294: „Wrapped · {festival} {ediție}”, or „{poreclă} · Wrapped · {festival} {ediție}”. T-FLOOR white/60.
  - Badge: 112 px at (112, 300) (`SUMMARY_BADGE`).
  - Name: D-NAME 96 white at (248, 336), at most 2 lines.
  - „Seturile tale de top”: T-FLOOR white/60, y 620.
  - 5 rows from y 660, 80 apart: rank Inter 700 44 white/60, tabular, width 56; name D-NAME 72 white, ellipsis at 760.
  - Stats in a 2×2 grid at y 1110 and 1270: label T-FLOOR white/60; number Archivo 900 wdth 62 at 104, or 88 above 5 characters. The order is Seturi, La concerte, Ultima poză, Mosh, using only the ones present.
  - Meta „5 zile · 287 de poze și clipuri”: y 1450.
  - Tag: y 1500.

**Motion:**
- f0–14: the badge flies from (540, 620, 400 px) to its card slot (snappy).
- f0–20: the card rises 120 px with an opacity fade (smooth).
- f12–70: the contents mask-rise (stagger 2). f40–64: the stats count up (no roll).
- f80–92: the card settles from scale 1 to .965 (smooth).
- f92–116: one sheen: a 220 px band (transparent → white/16 → transparent) rotated 20°, translateX −1300 → 1300, TIME easing.
- f149: HOLD until a tap. After 3 s, the chrome hint reads „Atinge ca să continui”.

### 6.18 outro — „S-a făcut dimineață.” (P0)

**Layout:**
- SUNRISE sky and sea.
- SunDisc Ø640, centre x 540, rising from centre y 1900 (hidden) to centre y 1560 (half risen).
- Lime first-light line at y 1559.
- Statement: T-STATEMENT white, centred, y 760.
- Year „{edition}”: D-NUM 400 at (72, 420), in fixed slots inside a mask.
- „Ne vedem la {festival}.”: T-LEAD white, y 800.
- „Fii primul la presale.”: T-BODY 48 white/80, y 884. If there is an AI outro caption, it goes here instead, with the AiLabel.

**Motion:**
- f0–24: statement. f28–34: it exits.
- f30–110: the sun rises (TIME easing).
- f36–60: the year mask-rises.
- f66–90: each digit that differs between edition and nextEdition rolls up one row (hero spring, right-to-left, stagger 3) → „2027”. If either value is not numeric, crossfade instead.
- f84–102: the lime line scales X from the centre.
- f96 and f108: the two lines.
- The story ends here; nothing loops.
- L1's „Presale-ul e deschis.” is never shown.

## 7. Chrome

Lives in `RemotionStory.tsx` and `StoryScreen.tsx` (L2).

**Fit:**
- `fitStory(vw, vh)` (pure, tested): s = min(vw/1080, vh/1720); w = 1080s; h = 1920s; left = (vw − w)/2; top = (vh − h)/2. The top value can be negative, which crops up to 100 comp px at the top and bottom.
- Use `visualViewport.height` on iOS.
- The container is `fixed inset-0 overflow-hidden`, painted with the card's `edgeTop` / `edgeBottom`. Two divs crossfade over 200 ms on a card change. `edgesOf(key, x)` also switches the edges mid-card (top5 at f82, night to dawn, persona at the reveal) through a ref.
- Overlay buttons use the same box and percentages of comp px.

**Before fonts load:** paint the first card's cue colour with the AFTR mark at 50%. Never a blank screen.

**Top overlay:**
- Scrim on dark washes: `linear-gradient(rgb(0 8 32/.32), transparent)` over 96 CSS px. No scrim on light washes.
- Progress bars: one segment per card, 3 px tall, rounded. Gaps are 4 px within an act and 10 px between acts. Track is chromeInk/30, fill is chromeInk.
  - Fills are written as `transform: scaleX(p)` to refs inside the Player's `frameupdate` listener.
  - React state changes only when the card index changes, which removes today's `setFrame` 30 times a second.
- Each segment has a 44 px hit area and jumps to its card.
- A 44 px row below the bars:
  - Left: AftrMark (22 px), then the „Demo · date fictive” capsule when `x.demo` (Inter 600 12, h 24, chromeInk/10 fill, chromeInk/72 text).
  - Right: a 44×44 SVG close button with a 2 px stroke and aria-label „Închide”.

**Gestures:**
- (§1.0) Tap the right 70% for next: play the cue transition from the tap point (about 9–12 frames), then the next card's frame 0. Tap the left 30% for back: a hard cut to the previous card's frame 0. Back on the first card gives a 16 px rubber band (snappy).
- Hold for more than 200 ms: pause, and the chrome fades to 0 over 160 ms. Release brings it back over 200 ms and resumes (unless a hold is active).
- Swipe down past 120 px: close. The box follows the finger at 0.5×; below the threshold it springs back.
- Pause on `visibilitychange`.
- Keys: ←/→, Space pauses, Esc closes, 1–3 pick an option.

**Holds (`HOLDS` in `lib/quizFlow.ts`):**

| Card | Hold frame | Auto-continue |
|---|---|---|
| quiz | 40 | 8 s |
| night | 40 (only with a guess) | 8 s |
| persona | 84 | 4 s |
| summary | 149 | none (until tap) |

- While a hold is open: the bottom row fades out; taps do nothing except a left-30% back.
- Choice overlays are real `<button>`s in a `role=radiogroup`, laid out with `QUIZ_OPT` / `GUESS_OPT`, with `border-radius: 9999px` and no autoFocus.
  - Focus ring for keyboard only: 3 px white with a 6 px night offset. Never magenta.
  - Pressed state: night/8.
- Persona: one full-card `<button aria-label="Atinge ca să afli">`.
- A pick sets `x.picks[key]` (an index, or −1 on auto-continue), seeks to `start + hold` and resumes playback.

**Bottom overlay:**
- Scrim on dark washes: `linear-gradient(transparent, rgb(0 8 32/.40))` over 112 CSS px.
- One fixed row: 52 CSS px plus `max(12px, safe-area)`, 12 px side padding, at most 480 px wide. It never changes height.
- Primary button: flex-1 capsule, Inter 600 17, sentence case. On dark washes it is lime with night text; on light washes it is night with white text. Press: scale .97 over 100 ms; release on the snappy curve.
- Secondaries: 52×52 circular icon buttons (white/12 fill and white/14 hairline on dark; night/8 and night/14 on light), with SVG icons.

| Card | Primary | Secondaries |
|---|---|---|
| Cards with a PNG | „Distribuie” | Save icon („Salvează”) |
| summary | „Distribuie cardul” (only `wrapped-rezumat.png`) | Save, paper plane („Trimite-l gașcii”) |
| outro | lime „Presale {nextEdition}” with an arrow (link; tracks `presale_click`) | Save-all icon („Salvează tot”, excludes moments), paper plane |
| Cards without a PNG | primary and Save hidden; centred hint „Ține apăsat pentru o captură curată” (Inter 600 13, chromeInk/72) | — |

**Peak emphasis:** a WAAPI scale 1 → 1.04 → 1 over 320 ms on the primary, once per card view: top5 f100, mosh f110, persona reveal +66, summary f120.

**Toasts:**
- Shown 76 px above the row: capsule h 40, `rgb(0 8 32/.92)` with a white/9 hairline, Inter 600 15 white, 160 ms fade, auto-hide after 2.5 s.
- Notes and the in-app-browser warning are toasts shown once, never in the layout flow.

**First run:** on card 1, the capsule „Atinge ca să continui · ține apăsat ca să pui pauză” shows for 2.4 s, once per device (`localStorage bpw.storyHint`).

**Haptics** (Android only, user-triggered, none with reduced motion):
- Quiz pick: [12,40,18] when correct, 8 ms when wrong.
- Guess reveal: the same patterns.
- Persona tap: 18 ms.
- Nothing else.

**Accessibility:**
- A visually hidden `aria-live="polite"` region announces each card using the scene's exported `aria(slide, x)` sentence, e.g. „Cardul 5 din 14. Seturile tale de top. Numărul 1: {artist}, 1 oră și 10 minute.”
- Counters expose their final text.

**Nickname:** read client-side with `loadNickname()`. „” and „Anonim” count as no nickname. Merge it into `extras` inside RemotionStory.

## 8. Share PNGs

- **L1 `lib/share.ts`** keeps the PNGs for its own slides and the summary. Requested fixes are in the L1 requests: safe zones 250/250, a 38 px floor, the loaded fonts, „Simulat”, the AI label placement, QR only on the summary, the closing quote, and the blocklist.
- **L2 `lib/storyCards.ts`** (new, P2) draws `wrapped-{key}.png` for top5 and concerte first, then golden, firstlast, crowd and stage.
  - Drawers reuse the scenes' `LAYOUT` exports and the final-frame copy, with content between y 250 and 1580 and a footer line at y 1612.
  - Labels travel with the image: „Estimat”, „Simulat”, „Text generat cu AI”.
  - **Condensed Archivo on canvas:** read the `@font-face` rules for family `Archivo` from `document.styleSheets` (their src URLs and unicode ranges). Register `new FontFace('ArchivoXC62', src, {weight:'900', stretch:'62%', unicodeRange})` and the same with 75%. Because the descriptor range is clamped, the canvas then renders wdth 62/75.
  - Verify the trick: `measureText('0000')` in ArchivoXC62 must be less than 0.8× the normal Archivo width. If it is not, skip that drawer and the card shows the screenshot hint instead.
  - StoryScreen merges these files and maps them by key, not by index.

## 9. Other screens

### L2, tonight

**/stage** (P1), `app/stage/page.tsx` plus the new `components/stage/LedMeter.tsx`:
- Flat `#000820`, with no lime haze or magenta glow.
- The same 42-LED meter (`lib/heatGauge.ts`) at about 60vh, the number at 34vh in `scoreInk`, and the caption „Cel mai tare telefon acum” (3vh, white/72).
- Type sized in vh per §2.2.
- Empty room → the attract layout immediately (no 20 s wait):
  - QR at least 50vh on a white plate (radius 3vh, padding 2vh).
  - „Scanează și intră în pit” at 6vh, Archivo 900 wdth 75.
  - „Sari cu telefonul în mână. Scorul tău apare aici.” at 3vh, white/72.
  - The meter idles with its LEDs at 16%.
- Leaderboard:
  - Re-sorts once a second with FLIP translateY (320 ms, smooth).
  - A new #1 gets one lime scaleX wipe and a 1.6 s banner „Record nou: {poreclă} · 94”.
- Now playing: the block „Acum cântă” / title / artist, crossfading over 240 ms. It is hidden when there is no song (never „—”). Titles pass `isTitleAllowed`; a blocked title shows „În timpul setului {artist}”.
- Join ticker: „{poreclă} a intrat în pit”, sliding in from the right, showing the last 3.
- Tier stamps over the meter fire on upward crossings only, with 5 points of hysteresis: Încălzire 0–49, Mosh 50–69, Val 70–89, Cutremur 90+.
- Hype moment: „Sala face val! · 74”, a 1.2 s lime wipe (scaleY from the bottom over 180 ms). Reduced motion: a 300 ms fade.
- Sala mode (S): the meter shows the room average; below it, „Telefoane în pit” and „Recordul sălii” at 12vh.
- Delete `animate-pulse`, the QR pulse, `transition-all` and the semicircle Gauge.
- The operator panel (O) is restyled with the design tokens, and its song chips are filtered by the blocklist. `/stage?op` on a phone is P3.

**/dashboard** (P2), `app/dashboard/page.tsx` and `components/dashboard/ArtistsPanel.tsx`:
- Delete the 4-column live row. Fold live data in as delta chips: „64.700” [Simulat] „+27 din sală” [Live].
- One status strip: „● Live · actualizat acum 3 s”, with a static dot (no `animate-ping`).
- Wrap every `animate-*` in `motion-safe:`.
- Show a static skeleton, then run the intro count once after the first successful poll, so there is no false growth flash.
- Unknown values show „—” plus „Fără conexiune · reîncerc la 5 s”.
- K-factor stays hidden until there are 5 or more shares („apare după 5 share-uri”).
- Rename the pit counter to „Au intrat în pit”.
- Fluid hero: `clamp(96px, 9vw, 176px)`. A 2×2 hairline KPI grid in pitch order (story-uri → afișări → € → presale).
- Remove the offset text shadows. Use the same Simulat and Live chip everywhere.
- The „Prezintă” mode is P3 and optional.

**/email** (P3):
- One night canvas and one night800 card.
- Headline „Wrapped-ul tău / e gata.” with lime on „e gata.”.
- One lime primary: „Vezi-ți Wrapped-ul”.
- One real stat („Ai prins 14 seturi.”) plus two locked tiles („Ultima ta poză: ??:??”, „Tipul tău de festivalier: ???”) and the „Exemplu” chip.
- Presale as a quiet row.
- 375 px fixes: stats stack under 400 px, pills `nowrap`, a no-break space inside the festival name.

**OG image** (P3), `lib/ogImage.tsx`:
- No offset shadows.
- AftrLogo as SVG paths instead of typed „AFTR”.
- Horizon geometry: stripes clipped to the disc, a 1 px pink horizon, 3 reflection bars. No flat band at the bottom.
- „WRAPPED-UL TĂU / E GATA.” with lime on line 2, inside a centred 630 px safe square.
- Keep Archivo Black until a static condensed instance exists.

### L1, by request (full Romanian text in `l1_requests`)

- **Hub:** a keynote title slide, a single lime CTA, an inset grouped list of three rows, no halo or offset shadow, and it fits a 360×640 screen.
- **/wrapped landing:** TimeMatch becomes the animated hero, and ConsentAI becomes a switch.
- **Processing:** the sun descends as progress grows and touches the sea at 100%. The horizon uses the story's `fitStory` geometry, the counter is real, the steps are truthful, there is no carousel, and the screen keeps a wake lock. This makes the cut into the intro's sunset one continuous shot.
- **Confirm:** a count-up title, a 45 ms row stagger, the wristband block above the lineup with a demo-code chip, a per-day segmented control, and a scroll reset.
- **/mosh:** a pinned CTA, hold-to-exit, a static heat layer, tier stamps, a done screen built as a mini-Wrapped, and no vibration while sampling.
- **/crew and /battle:** described in the requests.
- **`globals.css` tokens:** described in the requests.

## 10. Data plumbing

All derived values are computed once, in `buildStoryExtras`. The signature stays `(stats, persona, festival, now = new Date())`, and L1's call sites do not change.

```ts
// components/story/remotion/scenes/shared.tsx — existing fields kept; L1 only passes the object through
export type Bookend = { artist: string; when: string; fromProgram: boolean; at: number };
export type StoryExtras = {
  festival: string; persona: PersonaId;                      // existing (lastShot, setTimes, day, moshMeta, recap, photoTimes stay, unused by v2)
  edition: string; nextEdition: string;                      // FESTIVAL_BRAND
  demo: boolean;                                             // isDemoStats(stats): stats.sets === DEMO.stats.sets
  nickname?: string;                                         // merged in RemotionStory
  picks?: Partial<Record<"quiz" | "night" | "persona", number>>; // -1 = auto-continued
  photos: number; atConcerts: number; days: number[];        // inWindowCount, Σ mediaIds, sorted daysPresent ∪ sets[].day
  minutes?: { total: number; byDay: { day: number; minutes: number; sets: number }[]; fullestDay: number | null };
  top5?: { artist: string; minutes: number }[]; top1Meta?: string; quizMinutes?: Record<string, number>;
  mine?: { slotId: string; day: number; lane: number; startH: number; endH: number }[];
  firstLast?: { first: Bookend; last: Bookend; between: number };
  golden?: number;
  night?: { dateLabel: string; hours: string; from?: string; to?: string; fromMs?: number; toMs?: number;
            blocks: { a: number; b: number }[]; guess?: { options: string[]; answer: number } };
  crowd?: { people: number; dateLabel: string; source: string };
  mosh: { variant: "festival" | "clip" | "today" | "other" | "empty"; eyebrow: string; score?: number;
          song?: { title?: string; artist: string; exact: boolean }; peakG?: string; simulated: boolean };
  personaFacts: { label: string; own: boolean }[];
  stage?: { name: string; minutes: number; pct: number; split: { stageId: string; name: string; pct: number }[] };
  ontime?: { hits: number; eligible: number; rows: { delta: number }[]; best: { artist: string; delta: number } };
  clock?: { peak: string; afterMidnightPct: number; byHour: { hour: number; minutes: number }[] };
};
```

**Exported helpers** (`lib/storyExtras.ts`): `deRo`, `countRo`, `fmtInt`, `fmtDec`, `hm`, `longHm`, `weekdayOf`, `dateLabelOf`, `whenRo`, `isTitleAllowed(title, terms?)`, `isDemoStats`, `minutesByArtist`, `personaFacts`, `nightOf`, `moshOf`, `crowdOf`, plus the existing `setTimesOf` and `moshMoreRows`.

**New data files:**
- `data/title-blocklist.json`: normalized terms. Seed it from a 5-minute human review of `data/setlists.json`, which includes profanity and a slur at Future #3. Tests inject fake terms.
- `data/festival.json → attendance`: add it only after the team confirms.

**Demo values asserted by tests:**
- minutes 692; by day 40 / 92 / 216 / 178 / 166; fullest day 3.
- top5: Yeat 70, Future 67, Don Toliver 61, Tyla 60, Puya 55.
- quizMinutes: Don Toliver 61, Future 67, Yeat 70.
- atConcerts 178.
- firstLast: „Miercuri, 22:25” → „Duminică noaptea, 01:09”, between 12.
- golden 7.
- night: „Vineri, 10 iulie”, „11,5”, 16:42 → 04:12, options [02:12, 04:12, 00:30] with answer index 1.
- mosh eyebrow „Vineri noaptea · 01:22”, simulated true. A live peak at now − 2 h gives the `today` variant with Bucharest time and simulated false.
- personaFacts: Mosh 94 (own), Ultima poză la 04:12, 7 poze la ora de aur.
- crowd: day 4, „Sâmbătă, 11 iulie”.

## 11. Performance guardrails

1. **Transform and opacity only.** Never animate width, height, top, left, box-shadow, text-shadow, filter, backdrop-filter, clip-path, gradient stops or background-position. At most one stroke-dashoffset path per scene: the quiz check, the constellation path or the night fill line.
2. **No loops.** Delete every `sin()` and infinite animation: the sun wobble, reflections, BobDot, Bob, the band glow, PresaleLine, the persona throb, the halftone, the rays and the mosh shake (`random()` per frame). On /stage, delete `animate-pulse` and the QR pulse.
3. **One mounted scene per frame.** `Series` replaces `TransitionSeries`; there is no overlap math, and taps seek to the true start of a scene. `premountFor` is used only for moments.
4. **Static layers go in `React.memo`** with props that don't depend on the frame: the 128-pill SVG, the unlit LEDs, the badge grid, the receipt, the dial ticks, SunDisc. Read `useCurrentFrame` once at the scene root. Never call `random()` per frame.
5. **Budgets:** 150 nodes or fewer per scene, and no more than 40 changing per frame. At most 3 will-change layers per scene (sun, aura, flood or cue), set only while they move. The flood and cue are a single Ø480 element scaled 6.5× or less, never a pre-sized layer of about 4400 px.
6. **Scaled objects** render at their final size and animate up from a scale below 1. The badge flight scales down, which is fine.
7. **Chrome stays off React's render loop:** write to refs from `frameupdate`, and change state only on a card change. No backdrop-filter over the Player; scrims are static gradients.
8. **Fixed digit slots** for every counter. Keep the fonts-ready gate. Photos are 720 px or smaller, at most 6, and their object URLs are revoked on unmount.
9. **Share PNGs** build in `requestIdleCallback` after card 1, and the L2 drawers are lazy-loaded.
10. **Gate:**
    - `scripts/perf-story.mjs` at 6× CPU over the full demo with taps: median 55 fps or better, no long task over 100 ms after load, and no frame over 50 ms during the flood, the LED ignite or the constellation.
    - Then a real mid-range Android over USB and an iPhone in Safari with toolbars, at 320×568, 360×640, 390×844 and 430×932, plus 1280×720 for the jury laptop.
    - If a scene fails: switch per-element staggers to group-level animation, then drop the constellation path, then the night sky crossfade.
11. **Live screens:** the heat layer repaints only on a tier change. The leaderboard FLIPs at most once a second.

## 12. Reduced motion

`prefers-reduced-motion: reduce` keeps the same timeline, but:
- Every beat becomes a 6 f (200 ms) opacity fade at its start frame.
- Numbers show their final values.
- The sun is static in its final pose.
- There is no flip, flood, sweep, spot travel, sheen, shock ring, odometer roll or push-in. The scrub and the constellation show their final state.
- The sun cue becomes a 6 f crossfade.
- The progress bars still advance.
- Chrome: fades only. No rubber band, swipe-follow or emphasis. The press state becomes opacity .7.
- No haptics.

## 13. Do not

(§1.0 relaxes the loop rules for background layers only: living fields and content-related moving shapes behind the type may loop slowly. Foreground type and data never loop.)


- **Names:** no festival, artist or stage names in components (they live in `data/`). No artist images, audio, voices or logos. No BP logo without its flag.
- **Numbers:** no invented numbers, percentiles, „top X%” or rarity claims. No simulated value without „Simulat”, and no demo without the „Demo · date fictive” chip.
- **AI labels:** no AI text without „Text generat cu AI” directly under it. No AI sets caption anywhere.
- **Spoilers:** no L1 sets sub on the sets card. No last-photo time before the night card. No song title without the blocklist, and never „ai auzit”.
- **Motion:** no loops, shake, white flash, or more than 3 luminance flips a second. No second overshoot, flood, sheen or celebration. No per-letter animation. No roulette except the mosh score and the outro year.
- **Decoration:** no hard offset shadows, outlined pills (the rubber stamp is the one exception), glows, rays, halftone, grain, tilted stickers or neon. No lime field, and no lime text on light washes. No white text on pink, or on magenta below 84 px.
- **Type:** no tracked uppercase micro-labels and no all-caps sentences. No emoji or glyph icons (✓ ✕ ♪ →); use SVG.
- **Haptics:** nothing automatic, and no vibration while Mosh Mode is sampling.
- **Borrowing:** no Spotify marks, fonts or copy, and no fake system UI.
- **Engineering:** no `TransitionSeries` or overlapping scenes, and no `setState` per frame.

## 14. Build order (≈17:00 → 06:30) and QA

**Contract for parallel agents:**
- Steps 1–4 own the shared files: `kinetic`, `slideTheme`, `primitives`, `layout`, `heatGauge`, `storyExtras`, `shared.tsx`, `quizFlow`, `WrappedComposition`, `scenes/index.ts`.
- Scene agents edit only their own scene file (plus the extra files listed for their step), and import everything else.
- Old primitives stay exported until the cleanup step, so scenes that haven't been rebuilt still compile.

**Schedule:**

| Time | Work |
|---|---|
| 17:00–19:30 | Foundation: steps 1–3 in parallel, then step 4 |
| 19:30–22:00 | Chrome (step 5) in parallel with the P0 scenes |
| 22:00–23:00 | Rehearsal on phones; decide MAX_CARDS |
| 23:00–01:30 | P1 scenes and /stage |
| 01:30–04:00 | P2 |
| 04:00–05:30 | P3 only if everything is green, then cleanup and QA |
| 05:30–06:30 | Buffer and final deploy |

**Cut order if late:** clock → ontime → crowd → firstlast → stage → night guess → golden → storyCards PNGs → dashboard pass → concerte columns (keep the count).

**Never cut:** the chrome, intro, quiz, sets, top5, the night scrub, mosh, persona, summary, outro, and the /stage LED meter with its attract layout.

**Before every push:** `npx vitest run`, `npx tsc --noEmit` and `npm run build`.

**QA:**
- `/qa/story` contact sheets at f0, f30, f60, f90, the hold frame and the last frame. `?persona=` mosh_pit_menace / night_shift / sunset_chaser / headliner_hunter / main_character, and `?answer=0/1/2`, in normal and reduced motion.
- `node scripts/shot-story.mjs`.
- Check that diacritics aren't clipped („ÎNTREBARE”, „SÂMBĂTĂ”, „ȚI”), and that long names („Ski Mask the Slump God”) and 16-character nicknames auto-shrink.