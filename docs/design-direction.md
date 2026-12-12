# Direcție de design: Wrapped în limbajul site-ului, cu disciplină Apple

> **Propunere — de aprobat de Victor și colegul de marketing.**
> Punctul de plecare este AFTR (`lib/brand.ts`), deja aplicat peste tot. Documentul **nu înlocuiește AFTR**: păstrează paleta (noapte, magenta, roz NIBIRU, lime), fonturile (Archivo condensat + Inter) și scala `HEAT`. Propune doar rafinări mici, cu impact mare, într-o singură rundă.
>
> **Cele mai importante 5 rafinări, în ordinea impactului** (restul documentului le detaliază):
> 1. Un singur buton primar lime pe ecran, 52px înălțime, uppercase 800 cu tracking .05em (ca `.bp-btn`).
> 2. Hairline-uri `inset 0 0 0 1px white/9%` în loc de umplere/bordere pe carduri, rază 20px.
> 3. Etichete 11px / 800 / tracking .1em / uppercase peste titluri, text secundar `white/65`, meta `white/48`.
> 4. O singură cifră mare per ecran (stat), restul aerisit; halou lime foarte discret sus, static.
> 5. Aceleași durate și un singur easing (`cubic-bezier(.23,1,.32,1)`) peste tot.

Sursa faptelor: CSS-ul servit de beach-please.ro (4 fișiere `/_next/static/chunks/*.css`, citite ca text, nu inferate) plus HTML-ul paginii `/`. `/lineup` și `/info` dau 404; `/tickets` redirecționează la `tickets.beach-please.ro` (neanalizat). Deci „lineup list" și „tickets" nu sunt documentate aici.

## Ce am văzut pe beach-please.ro

Toate faptele vin din CSS-ul paginii `/` (clase `.bp-*` și variabile `--bp-*`), dacă nu scrie altfel.

- **Fundal:** aproape negru, `--bp-bg: #050505`, cu un halou verde sus: `radial-gradient(70% 420px at 50% -60px, #00ff001a, transparent), #050505`. Suprafețe: `#0c0d0c`, `#161816`, `#232523` (neutre cu tentă verzuie, aproape negre).
- **Accent primar:** verde neon pur `--bp-green: #0f0`. Mai apar `--bp-magenta: #e24cf8` (și `#df0bf6` în grafice), `--bp-gold: #ffc94d`, `--bp-red: #ff453a`. Verdele e singurul accent pe butonul principal, bara de anunț (`.bp-info`) și focus ring (`0 0 0 2px #000, 0 0 0 4px #0f0`).
- **Text:** alb `#fff` și două trepte transparente: `--bp-label-2: #ffffffa8` (66%), `--bp-label-3: #ffffff7a` (48%).
- **Margini:** hairline `--bp-edge: #ffffff17` (9%) și `--bp-edge-2: #ffffff24` (14%), făcute ca `inset 0 0 0 1px`, nu `border`.
- **Fonturi:** display = `gravity` (self-hosted woff2, o singură grosime 400, fallback Impact / Arial Narrow); text = `Geist`; Montserrat e încărcat pe lângă. Titlurile display sunt `text-transform: uppercase`, `font-weight: 400`, `line-height: .86–.88`, `text-wrap: balance` (`.bp-drop__title` 56px, `.bp-drop__name` 30px, `.bp-ck__t` 26px).
- **Etichete mici:** 10–12px, `font-weight: 800`, `letter-spacing: .08–.1em`, uppercase, culoare `label-3` sau verde (`.bp-drop__eye`, `.bp-drop__k`, `.bp-drop__b`).
- **Butoane (`.bp-btn`):** pastilă (`border-radius: 999px`), înălțimi 34 / 40 / 52px, `font: 800 13px/1`, uppercase, `letter-spacing: .05em`. Primar: verde cu text negru + `inset 0 1px #ffffff80, inset 0 -1px #0000002e, 0 10px 24px -12px #00ff008c`. Variante: `--glass` (blur 20px, fundal `#14161499`, edge-2) și `--quiet` (gradient `#ffffff1a → #ffffff08` peste `#191b19`, muchii sus/jos). Apăsare: `transform` 160ms.
- **Link-uri:** 14px, 700, culoare `label` sau `label-2` (`.bp-link--muted`).
- **Navigație:** bară plutitoare pastilă, 56px, blur 22px saturate 160%, fundal `#0c0e0cb8`, edge 1px; meniu mobil full-screen `#070807`.
- **Carduri / panouri:** rază 20px (dropdown, cookie) și 22px (`.bp-drop`); opțiuni interne rază 12px, fundal `#ffffff0d`. Umbra „depth" (`--bp-depth`): `inset 0 1px #ffffff21, inset 0 -1px #00000080, inset 0 0 0 1px #ffffff14, 0 1px 2px #0000008c, 0 18px 40px -22px #000000e6`.
- **Material:** `--bp-material: #0e100ec7` + `backdrop-filter: blur(20px) saturate(140%)`.
- **Ritm:** gutter 16px (mobil) / 32px (desktop), container 1200 / 1560 / 1880px; ticker 36–38px; padding dropdown/cookie 18px; goluri 6 / 8 / 14 / 18px.
- **Mișcare:** un singur easing, `--bp-ease: cubic-bezier(.23, 1, .32, 1)`; durate 160ms (apăsare), 180–220ms (dropdown, cookie), 320ms (meniu), 450ms (intrare nav, `cubic-bezier(.16,1,.3,1)`). Keyframes: `bp-dd-in`, `bp-fade`, `bp-rise`, `bp-nav-in`, `bp-line`. Există un singur bloc `prefers-reduced-motion` în tot CSS-ul.
- **Grain:** `--bp-grain: url(/images/home/grain.webp)` (textură de zgomot).
- **Ton (HTML `/`):** direct, la persoana a II-a, scurt: „Pick your pass", „Good to know", CTA cu preț („Get tickets · from € 189"). Titlurile de secțiune sunt scurte; un cuvânt din headline e italic.
- **Imagini:** fotografie de eveniment (scene noaptea, corturi, artificii). Noi nu folosim fotografii (vezi „Ce NU facem").

## Direcția în 5 rânduri

1. Păstrăm baza AFTR (noapte `#001030`, magenta, roz NIBIRU, lime) și luăm de la BP **structura**: titluri display uppercase foarte strânse, etichete mici 800 cu tracking larg, pastile, hairline-uri de 1px, o singură culoare de accent pe ecran.
2. Verdele neon BP corespunde limei noastre: lime rămâne **singurul** accent de acțiune; magenta/roz doar pe cifre mari și gradient.
3. De la Apple luăm disciplina: o singură acțiune primară pe ecran, material translucid doar pe bare, feedback la apăsare, raze concentrice, tipografie cu tracking pe mărime, reduce-motion.
4. Straturile se fac din margini (`inset 0 0 0 1px`) și umbre de adâncime, nu din culori noi sau bordere groase.
5. Renunțăm la: fotografii, logo, fundaluri animate în buclă, grain ca imagine, culoarea aurie/roșie, a doua familie de display, bara de anunț verde.

## Tokens

```ts
// lib/design.ts (propunere). Culorile de bază rămân în lib/brand.ts (BRAND).
export const DS = {
  color: {
    bg: "#001030",            // BRAND.night
    surface: "#0B1B45",       // BRAND.night800 (carduri)
    surfaceHi: "rgb(255 255 255 / 0.06)", // opțiuni în card, ca #ffffff0d la BP
    action: "#73F94C",        // BRAND.lime: singurul buton primar
    onAction: "#001030",
    hero: "#EE43DF",          // BRAND.magenta: cifre mari
    hi: "#FD7FD2",            // BRAND.pink
    // ADAUGĂRI (max 2):
    edge: "rgb(255 255 255 / 0.09)",   // 1) hairline, ca --bp-edge
    edge2: "rgb(255 255 255 / 0.14)",  // 2) hairline pe element interactiv, ca --bp-edge-2
    label: "#FFFFFF",
    label2: "rgb(255 255 255 / 0.66)", // text secundar
    label3: "rgb(255 255 255 / 0.48)", // etichete, meta
  },
  type: {
    // display = Archivo 900, wdth 75, uppercase; text = Inter
    hero:  { size: 88, lh: 0.86, ls: "-0.02em" }, // cifră stat (wdth 62)
    title: { size: 44, lh: 0.9,  ls: "-0.01em" }, // titlu de ecran
    h2:    { size: 28, lh: 0.95, ls: "0" },       // titlu de card
    body:  { size: 17, lh: 1.4,  ls: "-0.01em" },
    sub:   { size: 15, lh: 1.4,  ls: "-0.005em" },
    label: { size: 11, lh: 1.2,  ls: "0.1em" },   // 800, uppercase
    btn:   { size: 14, lh: 1,    ls: "0.05em" },  // 800, uppercase
  },
  radius: { chip: 999, btn: 999, inner: 12, card: 20, sheet: 22, story: 0 },
  space: [4, 8, 12, 16, 20, 24, 32, 48],  // gutter ecran = 20 (mobil)
  shadow: {
    edge: "inset 0 0 0 1px rgb(255 255 255 / 0.09)",
    depth:
      "inset 0 1px rgb(255 255 255 / 0.13), inset 0 -1px rgb(0 0 0 / 0.5), inset 0 0 0 1px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.55), 0 18px 40px -22px rgb(0 0 0 / 0.9)",
    glowAction: "0 10px 24px -12px rgb(115 249 76 / 0.55)",
  },
  material: { bg: "rgb(0 16 48 / 0.72)", blur: "blur(20px) saturate(160%)" },
  motion: {
    ease: "cubic-bezier(0.23, 1, 0.32, 1)",   // ca --bp-ease
    press: 120, enter: 320, exit: 200, rise: 420, // ms
  },
} as const;
```

Echivalențe Tailwind 4 (clase arbitrare):

| Token | Clasă |
|---|---|
| bg / surface | `bg-[#001030]` / `bg-[#0B1B45]` |
| text secundar / meta | `text-white/65` / `text-white/45` |
| edge | `shadow-[inset_0_0_0_1px_rgb(255_255_255/0.09)]` |
| depth | `shadow-[inset_0_1px_rgb(255_255_255/.13),inset_0_-1px_rgb(0_0_0/.5),inset_0_0_0_1px_rgb(255_255_255/.08),0_1px_2px_rgb(0_0_0/.55),0_18px_40px_-22px_rgb(0_0_0/.9)]` |
| raze | `rounded-full` / `rounded-xl` (12) / `rounded-[20px]` / `rounded-[22px]` |
| ease | `ease-[cubic-bezier(0.23,1,0.32,1)]`, durate `duration-[120ms]`, `duration-[320ms]` |
| titlu | `text-[44px] leading-[0.9] tracking-[-0.01em] font-black uppercase` + stilul `display()` din `lib/brand.ts` pentru wdth |
| etichetă | `text-[11px] leading-[1.2] font-extrabold tracking-[0.1em] uppercase text-white/48` |

Note: Gravity e font proprietar BP, nu îl folosim; Archivo condensat 900 e substitutul (același efect: uppercase, strâns, `leading` < 1). `text-wrap: balance` pe toate titlurile.

## Rețete de componente

- **Shell de pagină (`Screen`):** `relative min-h-dvh bg-[#001030] text-white px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(7rem+env(safe-area-inset-bottom))]`. Fundalul: gradientul actual de apus jos (static) **plus** un halou sus ca la BP: `radial-gradient(70% 320px at 50% -40px, rgb(115 249 76 / 0.10), transparent)`. Un singur halou pe ecran, fără animație.
- **Titlu de ecran (`Title`):** `text-[44px] leading-[0.9] tracking-[-0.01em] font-black uppercase text-balance` + display font 75%. Maximum 3 rânduri; un cuvânt cheie poate fi `text-[#73F94C]` (echivalentul cuvântului italic BP).
- **Etichetă de secțiune (`Eyebrow`):** `text-[11px] leading-[1.2] font-extrabold tracking-[0.1em] uppercase text-white/48`. Variantă accent: `text-[#73F94C]` doar pe prima etichetă din ecran.
- **Buton primar:** `press h-[52px] w-full rounded-full bg-[#73F94C] px-6 text-[14px] font-extrabold tracking-[0.05em] uppercase text-[#001030] shadow-[inset_0_1px_rgb(255_255_255/.5),inset_0_-1px_rgb(0_0_0/.18),0_10px_24px_-12px_rgb(115_249_76/.55)] disabled:bg-white/15 disabled:text-white/45 disabled:shadow-none`. Înălțime 52 (nu 64): ținta de atingere rămâne > 44.
- **Buton secundar (quiet):** `press h-[52px] w-full rounded-full text-[14px] font-extrabold tracking-[0.05em] uppercase text-white bg-gradient-to-b from-white/10 to-white/[0.03] shadow-[inset_0_0_0_1px_rgb(255_255_255/.14)]`. Terțiar: text `text-[15px] font-bold text-white/65 underline underline-offset-4`.
- **Rând / card de listă:** `rounded-[20px] bg-[#0B1B45] p-4 shadow-[inset_0_0_0_1px_rgb(255_255_255/.09)]`. Rând în card: `min-h-14 flex items-center gap-3 px-1 [&+&]:border-t [&+&]:border-white/[0.09]`. Titlu rând `text-[17px] font-semibold tracking-[-0.01em]`, meta `text-[15px] text-white/65`, timp/cifre `tabular-nums`. Card elevat (story, stat principal): adaugă `shadow` depth.
- **Chip:** `inline-flex h-8 items-center rounded-full px-3 text-[11px] font-extrabold tracking-[0.08em] uppercase bg-white/[0.08] text-white/80 shadow-[inset_0_0_0_1px_rgb(255_255_255/.09)]`. Activ: `bg-[#73F94C] text-[#001030] shadow-none`.
- **Input:** `h-14 w-full rounded-xl bg-white/[0.06] px-4 text-[17px] text-white placeholder:text-white/40 shadow-[inset_0_0_0_1px_rgb(255_255_255/.14)] focus:outline-none focus-visible:shadow-[0_0_0_2px_#001030,0_0_0_4px_#73F94C]`. Font 17px: sub 16px iOS face zoom la focus.
- **Bară de jos (`BottomBar`):** păstrăm `material` + `border-t border-white/[0.09]`; padding `px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]`; o singură acțiune primară, opțional un link terțiar dedesubt. Conținutul din pagină primește `pb-32` ca să curgă pe sub bară.
- **Stare goală / eroare:** card `rounded-[20px] bg-[#0B1B45] p-6 text-center shadow-edge`; titlu `h2` 28px uppercase; o frază `text-[15px] text-white/65` care spune ce s-a întâmplat și ce face utilizatorul acum; un buton quiet „Încearcă din nou". Eroarea nu folosește roșu pe tot cardul: doar un punct `bg-[#ff453a]` de 8px în fața etichetei.
- **Încărcare:** bară de progres `h-1.5 rounded-full bg-white/10` cu umplere `bg-[#73F94C]` (`.bar-fill`, 450ms ease), plus text de pas `text-[15px] text-white/65` („Citesc orele pozelor"). Fără spinner în buclă; la reduce-motion, umplerea e liniară 200ms.
- **Stat (cifra mare):** cifra în display `wdth 62`, `text-[88px] leading-[0.86] tracking-[-0.02em] text-[#EE43DF] tabular-nums`; unitatea/eticheta dedesubt în `Eyebrow`; sub ea o frază de 15px `text-white/65`. O singură cifră mare per ecran; gradient roz doar pe cifra principală, `bg-gradient-to-b from-[#FD7FD2] to-[#EE43DF] bg-clip-text text-transparent`.

## Pagini

- **`/` (hub):** două carduri verticale (`/wrapped`, `/mosh`), fiecare 20px rază, eticheta de sus („Wrapped", „Live"), titlu `h2` uppercase, o frază, și un chip-săgeată. Fără ilustrații. Un singur buton lime: cel de pe Wrapped; Mosh e quiet, ca să nu avem două primare. Numele festivalului vine din `FESTIVAL_BRAND.name`, afișat ca `Eyebrow` sus.
- **`/wrapped` landing, confirmare, procesare:** landing: `Title` pe 3 rânduri, o frază de 17px, trei puncte de promisiune ca rânduri de listă (nu bullet-uri), buton primar în `BottomBar`, linie de confidențialitate 13px `text-white/48` („Pozele rămân pe telefon"). Confirmare: lista de zile ca carduri cu `Check` (lime), numărul de poze ca stat 88px, bara de jos arată „Continuă · N poze". Procesare: o singură bară de progres + pasul curent; fără carusel de fraze animat; la final, tranziție `rise` către primul slide.
- **`/mosh`:** scorul 0–100 ca stat uriaș (display wdth 62, ~120px, `tabular-nums`) centrat, culoarea urmează scala `HEAT` (singurul loc cu mai multe culori); sub el, melodia curentă într-un rând de listă. Butonul Start/Stop e singurul primar. Fără valuri sau pulsații în buclă: scorul se actualizează cu tranziție 120ms, nimic altceva nu se mișcă.
- **Imaginea PNG de story (1080×1920):** margini sigure 96px sus/jos și 80px lateral (UI-ul Instagram acoperă sus și jos). Structură: etichetă 28px (`tracking .1em`, `white/66`), cifra/titlul display la 220–300px, o frază de 44px, jos un rând mic cu `FESTIVAL_BRAND.name` + `edition` în 26px `white/66`. Fundal `#001030` + un singur gradient de apus; margine hairline 2px `white/14` pe cardurile interne, rază 44px. Fără logo (decât cu flag), fără poze ale oamenilor, marcaj mic „generat cu AI" când textul vine din model (Art. 9.2). Contrast: text alb pe noapte, fără text roz pe roz.
- **`/stage` (proiector, alt laptop), recomandări:** fundal `#000820` mai închis (proiectoarele spală negrul), clasament în rânduri de 72px cu edge hairline, nume 40px, scor display uppercase; melodia curentă ca `Eyebrow` verde + titlu 64px. Text minim 28px, contrast ridicat (`white` pe rânduri, nu `white/48`). Fără animații continue; la schimbare de loc, tranziție unică 320ms. Lime doar pentru locul 1.
- **`/dashboard` (alt laptop), recomandări:** aceleași carduri `rounded-[20px]` cu edge hairline; KPI-uri ca stat (cifră display + etichetă 11px); lime doar pentru presale 2027; magenta pentru cifra de reach; harta mosh-ului cu scara `HEAT`. Maxim 4 KPI pe rând, `tabular-nums`, container 1200px. Titluri de secțiune uppercase ca la BP, fără bordere groase.

## Ce NU facem

- **Fără logo BP** decât cu `NEXT_PUBLIC_USE_BP_LOGO=on` (după acordul organizatorilor). Nici fontul Gravity, nici imaginile lor (grain, fotografii).
- **Fără fotografii cu artiști** (Art. 9.1). Nici imagini stock cu oameni.
- **Fără numele festivalului în componente sau CSS:** vine din `data/festival.json` prin `FESTIVAL_BRAND`. Trecerea pe „Demo Fest" = un fișier.
- **Fără animații de fundal în buclă** (gradient care se mută, pulsații, confetti continuu). Doar tranziții la acțiune.
- **`prefers-reduced-motion` rămâne:** `.rise` devine fade 200ms, `.press:active` doar opacitate, `.bar-fill` liniar. Păstrăm și `prefers-reduced-transparency` și `prefers-contrast` pentru `.material`.
- **Fără mai mult de un accent de acțiune per ecran** (lime), fără auriu `#ffc94d` și fără roșu decât punctul de eroare.
- **Fără copiat textele BP** (copy-ul nostru vine din `pitch/PITCH.md`).
