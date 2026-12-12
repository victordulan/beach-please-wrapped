"use client";

// design-v2 §6.1 intro „Apus” (P0, 150 f): deschiderea arcului de noapte. Cardul pornește exact din poza ecranului de
// procesare (soarele Ø760 așezat pe mare, centrul la (540, 1180)), deci procesarea → intro e un singur cadru continuu.
// Beat 1: linia de brand și titlul „Wrapped-ul tău, {poreclă}.” urcă din mască. Beat 2: linia de brand alunecă în
// eyebrow (Magic Move), titlul iese, iar soarele apune în timp ce cifra-erou (singura depășire a cardului) numără pozele.
// Tipul și cifrele se opresc la f96; f96–141 stă pe loc (posterul), apoi cue-ul magenta din WrappedComposition.
// Fundalul e viu (spec §1.0): bloom-urile cerului plutesc, lumina de la orizont scade odată cu soarele, iar reflexiile
// de pe apă respiră încet, și în hold (cicluri de 4–11 s, contrast mic, doar transform și opacitate).
// Numele festivalului și porecla vin din StoryExtras (data/), niciodată din componentă (Art. 9.1).
// Ora ultimei poze nu apare aici: o întreabă cardul nopții.
import { memo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { alpha, BRAND as B, dName, MIX, TYPE } from "@/lib/brand";
import { EASE, fadeAt, springAt } from "@/lib/motion";
import { fmtInt, unitRo } from "@/lib/ro";
import { AiText, Beat, Count, Exit, fitName, Handoff, Hero, heroNumSize, Line, SunDisc } from "../kit";
import { clamp, PAD, useReducedMotion } from "../primitives";
import { festivalOnly, type SceneProps } from "./shared";

const W = 1080;
const CONTENT_W = W - 2 * PAD; // 936
const HORIZON = 1560;

/** Cadrele cardului (spec §6.1). Soarele apune în 66 de cadre (2,2 s), ca după f96 să rămână 45 de cadre nemișcate. */
const F = {
  brand: 0, // linia de brand urcă din mască (smooth)
  title: 3, // titlul, rând cu rând, la 3 cadre
  move: 22, // linia de brand → eyebrow (Magic Move, smooth): f22–34
  dot: 30, // punctul eyebrow-ului se aprinde când textul ajunge (f30–38)
  exit: 24, // titlul iese: f24–30
  sun: 30, // soarele apune (TIME): f30–96
  sunDur: 66,
  hero: 36, // cifra urcă pe arcul hero (singura depășire) și numără: f36–64
  count: 28,
  unit: 66,
  lead: 78,
  ai: 82,
  wake: 24, // fundalul viu se aprinde în f0–24 (la f0, exact poza de pe ecranul de procesare)
} as const;

const BRAND_FROM = { x: PAD, y: 440 }; // Inter 700 44, white/72
const EYEBROW_SIZE = 40;
const DOT = 20;
const DOT_GAP = 16;
const EYEBROW_TO = { x: PAD + DOT + DOT_GAP, y: 260 }; // exact unde ar sta textul unui <Eyebrow/> din kit
const BRAND_FONT = { ...TYPE.eyebrow, fontSize: 44 } as const; // line-height 1.2: după scara 40/44, linia de bază = a eyebrow-ului
const TITLE_Y = 500;
const HERO = { x: 56, y: 330 }; // x 56: cifrele Archivo au spațiu în stânga, cerneala cade pe marginea de 72

// Unitatea stă lipită de cifră exact ca pe cardul următor („La concerte”, Minutes.tsx), ca cele două postere vecine
// să fie din același sistem: 36 px de la cerneala cifrei la majuscula unității (spec §2.3, erou → unitate 0–32, optic).
// Spec §6.1 dă y 840 / 920, adică ~77 px de aer sub cifră: unitatea s-ar fi citit ca un bloc separat.
// D-NUM (lh .80): linia de bază la .735 em, coada rotundă .012 sub ea; T-LEAD: majuscula la .227 em sub vârful rândului.
const NUM_BASE = 0.735;
const NUM_DROP = 0.012;
const LEAD_CAP = 0.227;
const UNIT_GAP = 36;

// SUNSET (spec §2.1): cer static până la orizont; marea (night) o pune SunDisc, reflexiile le pune <Glints/>.
const SUNSET = `linear-gradient(180deg, ${B.night} 0%, ${MIX.np} 25%, ${B.plum} 55%, ${MIX.pd} 80%, ${B.deep} 100%)`;

const Sky = memo(function Sky() {
  return <div aria-hidden style={{ position: "absolute", left: 0, top: 0, width: W, height: HORIZON, background: SUNSET }} />;
});

// ── Cerul viu (spec §1.0): fundalul respiră și în hold; tipul și cifrele stau pe loc ───────────────────────
const TAU = Math.PI * 2;

/** Un bloom de culoare (gradient radial static, ca în Field-ul din kit); îl mișcă doar containerul. */
const Bloom = memo(function Bloom({ color, a, r }: { color: string; a: number; r: number }) {
  return (
    <div
      style={{
        width: 2 * r,
        height: 2 * r,
        borderRadius: "50%",
        background: `radial-gradient(closest-side, ${alpha(color, a)} 0%, ${alpha(color, a * 0.55)} 42%, ${alpha(color, a * 0.16)} 74%, ${alpha(color, 0)} 100%)`,
      }}
    />
  );
});

// Două bloom-uri care plutesc încet (perioade de 10–11 s, ca în Field): unul rece sus și lumina apusului la orizont,
// care se stinge odată cu soarele (lumina scade, cerul se adâncește). Sub mare nu se văd: marea e desenată peste ele.
const BLOOMS = [
  { color: B.plum, a: 0.8, x: 170, y: 420, r: 760, ax: 120, ay: 90, period: 300, phase: 0, warm: false },
  { color: MIX.dm, a: 0.42, x: 640, y: 1480, r: 880, ax: 140, ay: 40, period: 330, phase: 2.1, warm: true },
] as const;
const AFTERGLOW = 0.4; // cât din lumina de la orizont rămâne după apus

/** `wake` 0 → 1 în primele cadre: la f0 cerul e exact cel de pe ecranul de procesare, apoi prinde viață. */
function SkyLight({ t, sunset, wake }: { t: number; sunset: number; wake: number }) {
  return (
    <>
      {BLOOMS.map((p) => {
        const w = (TAU * t) / p.period + p.phase;
        const dx = p.ax * Math.sin(w);
        const dy = p.ay * Math.cos(w * 0.8);
        const s = 1 + 0.06 * Math.sin(w * 0.6 + 1);
        return (
          <div
            key={p.x}
            aria-hidden
            style={{
              position: "absolute",
              left: p.x - p.r,
              top: p.y - p.r,
              transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(4)})`,
              opacity: wake * (p.warm ? 1 - (1 - AFTERGLOW) * sunset : 1),
              willChange: t ? "transform" : undefined,
            }}
          >
            <Bloom color={p.color} a={p.a} r={p.r} />
          </div>
        );
      })}
    </>
  );
}

// Reflexiile soarelui pe apă (spec §2.1: 470/310/170 × 14, la .35/.22/.12): vii, fiecare se lățește și respiră încet,
// decalat (cicluri de 4–5 s), ca lumina pe valuri. Ecranul de procesare se oprește pe cer, mare și soare, fără reflexii:
// la f0 (`wake` = 0) nu se văd, apoi apar odată cu fundalul viu. Pe măsură ce soarele apune, se sting puțin (lumina scade).
const GLINTS = [
  { w: 470, a: 0.35, dy: 30, period: 120, phase: 0 },
  { w: 310, a: 0.22, dy: 62, period: 138, phase: 2.2 },
  { w: 170, a: 0.12, dy: 90, period: 156, phase: 4.1 },
] as const;
const GLINT_DIM = 0.3; // cât pierd reflexiile după apus

function Glints({ t, wake, sunset }: { t: number; wake: number; sunset: number }) {
  const lit = wake * (1 - GLINT_DIM * sunset);
  return (
    <>
      {GLINTS.map((g) => {
        const w = (TAU * t) / g.period + g.phase;
        return (
          <div
            key={g.w}
            aria-hidden
            style={{
              position: "absolute",
              left: W / 2 - g.w / 2,
              top: HORIZON + g.dy,
              width: g.w,
              height: 14,
              borderRadius: 7,
              background: B.pink,
              opacity: lit * g.a * (1 - 0.1 * (1 - Math.sin(w * 0.8 + 1.2))),
              scale: `${(1 + 0.08 * wake * Math.sin(w)).toFixed(4)} 1`,
            }}
          />
        );
      })}
    </>
  );
}

const ENDS_IN_PUNCT = /[.!?…]$/;

/** Porecla afișabilă: „” și „Anonim” înseamnă fără poreclă. */
function nicknameOf(raw?: string): string {
  const t = (raw ?? "").replace(/\s+/g, " ").trim();
  return t && t.toLocaleLowerCase("ro-RO") !== "anonim" ? t : "";
}

/** Pozele și clipurile: x.photos, altfel cifra dinaintea lui „poz” din slide.big („5 zile. 287 poze.”). */
function photosOf(big: string | undefined, photos?: number): number {
  if (typeof photos === "number" && Number.isFinite(photos) && photos > 0) return Math.round(photos);
  const m = (big ?? "").match(/(\d+)\s+(?:de\s+)?poz/i);
  return m ? Number(m[1]) : 0;
}

/** „178 dintre ele, la concerte.”; toate → „Toate, la concerte.”; 0 sau necunoscut → fără rând. */
function leadOf(photos: number, atConcerts?: number): string | null {
  if (!(photos > 0) || typeof atConcerts !== "number" || !(atConcerts > 0)) return null;
  if (atConcerts >= photos) return photos === 1 ? "La un concert." : "Toate, la concerte.";
  return `${fmtInt(atConcerts)} dintre ele, la concerte.`;
}

// D-NAME (spec §2.2): treptele 150 → 128 → 112, apoi cele mici, ca o poreclă de 16 caractere să încapă fără elipsă.
const TITLE_STEPS = [150, 128, 112, 96, 88, 80, 72] as const;
const fitsLine = (t: string, size: number) => fitName(t, { size, minSize: size, lines: 1 }).fits;

/**
 * Titlul pe cel mult 2 rânduri, rupt doar la spații (nu la cratima din „Wrapped-ul” sau „Ana-Maria”): cea mai mare
 * treaptă la care încape, cu primul rând cât mai lung („WRAPPED-UL TĂU,” / „ANA-MARIA P.”). Rândurile explicite
 * urcă fiecare din masca lui (pas 3).
 */
function titleLines(text: string): { size: number; lines: string[] } {
  const words = text.trim().split(/\s+/);
  for (const size of TITLE_STEPS) {
    if (fitsLine(text, size)) return { size, lines: [text] };
    for (let k = words.length - 1; k >= 1; k--) {
      const a = words.slice(0, k).join(" ");
      const b = words.slice(k).join(" ");
      if (fitsLine(a, size) && fitsLine(b, size)) return { size, lines: [a, b] };
    }
  }
  const size = TITLE_STEPS[TITLE_STEPS.length - 1];
  return { size, lines: words.length > 1 ? [words[0], words.slice(1).join(" ")] : [text] };
}

export function IntroScene({ slide, c, x }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const reduced = useReducedMotion();
  const ink = c.ink;

  const photos = photosOf(slide.big, x.photos);
  const hasHero = photos > 0; // fără cifră (date lipsă), titlul rămâne pe scenă: fără Magic Move și fără ieșire
  // „{festival} {ediție}”, fără ediția dublată când numele se termină deja în ea („Demo Fest 2026”), ca linia de brand
  const fest = festivalOnly(x.festival); // fără „· exemplu · date simulate”: demo-ul e marcat de chrome
  const edition = (x.edition ?? "").trim();
  const brand = fest && edition && fest.endsWith(edition) ? fest : [fest, edition].filter(Boolean).join(" ");
  const nick = nicknameOf(x.nickname);
  const title = titleLines(nick ? `Wrapped-ul tău, ${nick}${ENDS_IN_PUNCT.test(nick) ? "" : "."}` : "Wrapped-ul tău.");
  // Textul AI al intro-ului ia locul rândului cu concertele; fără AI, slide.sub (ora ultimei poze) nu apare niciodată.
  const ai = slide.aiNote && slide.sub?.trim() ? slide.sub.trim() : null;
  const lead = ai ? null : leadOf(photos, x.atConcerts);

  const final = fmtInt(photos);
  const heroSize = heroNumSize(final); // 3 cifre → 600 (spec), 1 → 760, 2 → 680, „1.234” → 400
  const heroBox = Math.round(0.8 * heroSize); // rândul D-NUM (line-height .80)
  const heroPad = Math.round(0.12 * heroSize); // loc deasupra, ca în masca din kit
  // 600 → 801 (ca pe „La concerte”); 760 → 921, „1.234” (400) → 652: unitatea rămâne lipită de cifră la orice mărime
  const unitTop = Math.round(HERO.y + (NUM_BASE + NUM_DROP) * heroSize + UNIT_GAP - LEAD_CAP * TYPE.lead.fontSize);
  const unit = `${unitRo(photos, "poză sau clip", "poze și clipuri")}.`;

  // Punctul eyebrow-ului: se aprinde (snappy, fără depășire) când linia de brand ajunge în eyebrow.
  const dot = reduced ? fadeAt(frame, fps, F.dot) : Math.min(1, springAt(frame, fps, "snappy", F.dot, true));
  // Fundalul viu: timpul bloom-urilor și al reflexiilor (0 sub reduced motion) și cât a apus soarele (TIME, ca SunDisc).
  const t = reduced ? 0 : frame;
  const sunset = reduced ? 1 : interpolate(frame, [F.sun, F.sun + F.sunDur], [0, 1], { ...clamp, easing: EASE.time });
  const wake = reduced ? 1 : interpolate(frame, [0, F.wake], [0, 1], { ...clamp, easing: EASE.time });

  const titleBlock = (
    <Line at={F.title} step={3} pad="name" style={{ ...dName(title.size), color: ink, whiteSpace: "nowrap" }}>
      {title.lines.join("\n")}
    </Line>
  );
  // Un rând; un nume foarte lung se termină în elipsă în loc să iasă din canvas (Inter 1.2: Ă și ș încap în rând).
  const brandLine = (
    <Line at={F.brand} style={{ ...BRAND_FONT, color: alpha(ink, 0.72), whiteSpace: "nowrap", maxWidth: CONTENT_W }}>
      <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>{brand}</span>
    </Line>
  );

  return (
    <AbsoluteFill style={{ overflow: "hidden", background: B.night }}>
      <Sky />
      <SkyLight t={t} sunset={sunset} wake={wake} />
      <SunDisc direction="sink" at={F.sun} duration={F.sunDur} glints={false} />
      <Glints t={t} wake={wake} sunset={sunset} />

      {/* ── Beat 1 → 2: linia de brand devine eyebrow; titlul iese ── */}
      {brand &&
        (hasHero ? (
          <>
            <div
              aria-hidden
              style={{
                position: "absolute",
                left: PAD,
                top: EYEBROW_TO.y + (TYPE.eyebrow.lineHeight * EYEBROW_SIZE - DOT) / 2,
                width: DOT,
                height: DOT,
                borderRadius: DOT / 2,
                background: B.pink, // soarele în miniatură (pink pe night: 8,2)
                opacity: dot,
                scale: reduced ? undefined : (0.5 + 0.5 * dot).toFixed(4),
              }}
            />
            <Handoff at={F.move} from={BRAND_FROM} to={EYEBROW_TO} scale={EYEBROW_SIZE / BRAND_FONT.fontSize}>
              {brandLine}
            </Handoff>
          </>
        ) : (
          <div style={{ position: "absolute", left: BRAND_FROM.x, top: BRAND_FROM.y }}>{brandLine}</div>
        ))}

      {hasHero ? (
        <Exit at={F.exit} style={{ position: "absolute", left: PAD, top: TITLE_Y, width: CONTENT_W }}>
          {titleBlock}
        </Exit>
      ) : (
        <div style={{ position: "absolute", left: PAD, top: TITLE_Y, width: CONTENT_W }}>{titleBlock}</div>
      )}

      {/* ── Semnătura: cifra urcă și numără în timp ce soarele apune ── */}
      {hasHero && (
        <>
          {/* Tăietura de jos a măștii cade pe linia rândului (cifrele n-au coadă), nu cu .08em mai jos: așa cifra
              iese din cer chiar deasupra soarelui, fără o cusătură prin disc. Sus rămâne loc pentru depășire. */}
          <div
            style={{
              position: "absolute",
              left: HERO.x,
              top: HERO.y - heroPad,
              width: W - HERO.x,
              height: heroPad + heroBox,
              paddingTop: heroPad,
              boxSizing: "border-box",
              overflow: "hidden",
            }}
          >
            <Hero text={final} template={final} at={F.hero} size={heroSize} color={ink}>
              <Count to={photos} at={F.hero} duration={F.count} />
            </Hero>
          </div>

          <div style={{ position: "absolute", left: PAD, top: unitTop, width: CONTENT_W, display: "flex", flexDirection: "column", gap: 14 }}>
            <Line at={F.unit} style={{ ...TYPE.lead, color: ink }}>
              {unit}
            </Line>
            {ai ? (
              <>
                <Beat at={F.lead}>
                  <p style={{ ...TYPE.body, fontSize: 48, color: alpha(ink, 0.85) }}>
                    <AiText text={ai} color={ink} />
                  </p>
                </Beat>
              </>
            ) : (
              lead && (
                <Line at={F.lead} style={{ ...TYPE.body, color: alpha(ink, 0.8) }}>
                  {lead}
                </Line>
              )
            )}
          </div>
        </>
      )}
    </AbsoluteFill>
  );
}
