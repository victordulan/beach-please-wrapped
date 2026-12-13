// POST /api/analyze: statistici anonime (+ opțional poze micșorate, cu fețele blurate) → tip de festivalier + texte.
// Nu loghează și nu salvează nimic din cerere (Art. 9.5).
//
// Endpoint public care plătește apeluri la Claude, deci gărzi înainte de orice apel:
//   1. plasă pe IP (~60/min: toată sala și juriul pot sta pe același IP de Wi-Fi);
//   2. body citit cu plafon, înainte de parsare (25 KB doar text, 4 MB cu poze) → 413;
//   3. schemă + poze (doar cu NEXT_PUBLIC_AI_IMAGES=on, max 24, base64 JPEG < 200 KB);
//   4. la Claude pleacă doar valori cunoscute: artiști din program, ora HH:MM (fără text liber, fără injecție);
//   5. limita pe telefon (~10/min pe IP + deviceId; fără deviceId, pe IP) → 429;
//   6. buget global pe instanță (~100 apeluri AI/min și 300/oră) → 429. Limita lunară din Anthropic Console nu e pusă,
//      deci plafonul orar e plafonul de cost: câteva sute de apeluri pe oră pe fiecare instanță Vercel, nu mii.
// Orice eroare iese ca JSON scurt { error, message }, fără stack. Clientul (lib/ai/client.ts) cade atunci pe
// textele locale, deci omul nu vede niciun ecran de eroare.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MAX_IMAGES_BODY, MAX_TEXT_BODY, clientIp, imagesProblem, readBodyCapped, sanitizeStats, stripJpegPrefix } from "@/lib/ai/guards";
import { checkLine, factsOf } from "@/lib/ai/moments";
import { PERSONA_IDS, PERSONAS } from "@/lib/ai/personas";
import { createRateLimiter } from "@/lib/ai/rateLimit";
import { AnalyzeRequest, MAX_MOMENT_CHARS, PHOTO_TAGS, WrappedAI } from "@/lib/ai/schema";
import { isTitleAllowed } from "@/lib/storyExtras";
import { SETLISTS, SLOTS } from "@/lib/timetable";

export const maxDuration = 30;

const MODEL = "claude-opus-5-5";
// Clientul abandonează la 20 s (și așteaptă doar 9 s textul / 15 s pozele): răspundem JSON înainte de asta.
const TIMEOUT_TEXT_MS = 12_000;
const TIMEOUT_IMAGES_MS = 18_000;

// Best-effort: memoria nu e comună între instanțele serverless (vezi lib/ai/rateLimit.ts).
const PER_IP = createRateLimiter({ limit: 60, windowMs: 60_000 });
const PER_DEVICE = createRateLimiter({ limit: 10, windowMs: 60_000 });
// Toate apelurile la Claude de pe instanța asta: oprește un flood cu IP-uri rotite să ardă creditul peste noapte.
const GLOBAL = createRateLimiter({ limit: 100, windowMs: 60_000 });
// Plafonul de cost pe oră (glisantă): un script care ține fiecare minut sub 100 tot se oprește la 300 pe oră.
// Verificat după cel pe minut, ca o cerere refuzată pe minut să nu consume din ora, care se reface greu.
const GLOBAL_HOUR = createRateLimiter({ limit: 300, windowMs: 60 * 60_000 });

const KNOWN_ARTISTS: ReadonlySet<string> = new Set(SLOTS.map((s) => s.artist));
const KNOWN_ARTIST_LIST: readonly string[] = [...KNOWN_ARTISTS];
// Titlurile de piese care pot pleca la Claude (stats.moments.mosh.song): doar din setlist-uri și doar cele permise pe card.
const KNOWN_SONGS: ReadonlySet<string> = new Set(Object.values(SETLISTS).flat().filter((t) => typeof t === "string" && isTitleAllowed(t)));

const ERRORS = {
  bad_request: [400, "Cerere invalidă."],
  bad_image: [400, "Pozele trebuie să fie JPEG micșorate."],
  images_disabled: [403, "Analiza pozelor e oprită."],
  too_large: [413, "Cererea e prea mare."],
  refusal: [422, "AI-ul n-a scris textele. Folosim varianta locală."],
  rate_limited: [429, "Prea multe cereri. Mai încearcă peste un minut."],
  server: [500, "Eroare internă."],
  upstream: [502, "AI-ul nu răspunde acum. Folosim textele locale."],
  timeout: [504, "AI-ul a răspuns prea greu. Folosim textele locale."],
} as const satisfies Record<string, readonly [number, string]>;

function fail(error: keyof typeof ERRORS, headers: Record<string, string> = {}) {
  const [status, message] = ERRORS[error];
  return Response.json({ error, message }, { status, headers: { "cache-control": "no-store", ...headers } });
}

const tooMany = (retryAfterMs: number) =>
  fail("rate_limited", { "retry-after": String(Math.max(1, Math.ceil(retryAfterMs / 1000))) });

// Schema trimisă modelului: fără limite de lungime (le aplicăm noi după, tăind textul). `moments` e obligatoriu
// pentru model; la citire (Loose) e opțional, ca un răspuns fără el să păstreze restul textelor.
const Model = z.object({
  persona: z.enum(PERSONA_IDS),
  personaLine: z.string(),
  captions: z.object({
    intro: z.string(),
    sets: z.string(),
    night: z.string(),
    mosh: z.string(),
    moments: z.string(),
    outro: z.string(),
  }),
  moments: z.array(z.string()),
  photoTags: z.array(z.object({ index: z.number().int(), tags: z.array(z.enum(PHOTO_TAGS)) })).optional(),
  highlightIndexes: z.array(z.number().int()).optional(),
});
const Loose = Model.extend({ moments: z.array(z.string()).optional() });

// Doar schema JSON: funcția `parse` a helper-ului nu pleacă în cerere (validăm noi, cu Loose).
const { parse: _parse, ...OUTPUT_FORMAT } = betaZodOutputFormat(Model);

const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");

const SYSTEM = `Ești scriitorul unui „Wrapped" de festival de muzică: un story de 8 slide-uri pe care omul îl pune pe Instagram.
Ton: română Gen-Z, caldă și amuzantă, fără cringe, fără hashtag-uri.
Scrie OBLIGATORIU cu diacritice corecte (ă, â, î, ș, ț): „Hai să vedem ce-ai făcut”, nu „Hai sa vedem ce-ai facut”.

Primești doar statistici anonime (și uneori poze micșorate, cu fețele blurate).
„topArtist" = artistul la care omul a stat cel mai mult (minute estimate din orele pozelor), nu cel mai pozat.
Seturile și minutele sunt estimate din ora pozelor, pusă lângă programul scenelor: vorbește despre ele ca despre estimări („cam 1h 10m”, „aproape o oră”), nu ca despre măsurători exacte.
Alege tipul de festivalier DOAR din lista dată. „suggestedPersona" e calculat din reguli; îl schimbi doar dacă datele arată clar altceva.

Tipurile:
${PERSONA_IDS.map((id) => `- ${id}: ${PERSONAS[id].name}`).join("\n")}

Interdicții stricte:
- nu identifica persoane și nu ghici cine apare în poze;
- nu comenta aspectul fizic al nimănui;
- nu menționa alcool, droguri, fumat sau petreceri „pierdute" (publicul include minori);
- nu inventa cifre care nu sunt în date.

moments: 2–3 propoziții (fiecare ≤ 90 de caractere), la persoana a II-a, despre festivalul lui. Fiecare folosește
un moment concret din „moments": o zi și o oră, un artist, minutele de la un set, scorul de mosh și piesa, ultima poză
și cine cânta atunci, cea mai lungă zi. Momente diferite între ele, fără să repeți aceeași cifră. Exemple de formă:
„Vineri noaptea, la 01:22, pe „Titlu”, ai dat 94 în pit.” / „Ai stat cam 1h 10m la Artist, cel mai lung set al tău.”
Reguli pentru moments și personaLine:
- nu inventa nimic: fiecare cifră, oră, zi, artist și piesă vine EXACT din JSON (orele scrise HH:MM, ca în date);
- titlurile pieselor stau între ghilimele „…”; numele artiștilor fără ghilimele;
- „day" e deja ziua de festival: „vineri noaptea" + „01:22" = noaptea de vineri spre sâmbătă; „azi" = măsurat azi, în Mosh Mode;
- dacă „songEstimated" e true, piesa e estimată din program: spune „cam pe „Titlu”” sau doar artistul;
- fără ani, date calendaristice, prețuri sau nume de persoane.
personaLine: o replică pentru tipul ales care citează un moment concret din date (o oră, un artist, minute sau un scor).

Lungimi: personaLine ≤ 90 de caractere; fiecare caption ≤ 80 de caractere; fiecare moment ≤ 90 de caractere.
Captions: intro (deschiderea), sets (concertele), night (cea mai lungă zi/noapte), mosh (cel mai mare mosh), moments (colajul cu poze), outro (ne vedem la anul).
outro: un rămas-bun scurt (≤ 50 de caractere). Aplicația pune singură după el „Presale-ul pentru ediția următoare e deschis.”: nu pomeni tu presale-ul, biletele, prețuri, ani sau date.
Dacă primești poze: photoTags pentru fiecare (index de la 0) și highlightIndexes = 4–6 poze cele mai bune pentru colaj.`;

export async function POST(req: Request): Promise<Response> {
  try {
    return await analyze(req);
  } catch {
    return fail("server"); // plasă finală: nimic neprins nu ajunge la client ca stack sau HTML
  }
}

async function analyze(req: Request): Promise<Response> {
  const ip = clientIp(req.headers);
  const perIp = PER_IP.hit(ip);
  if (!perIp.ok) return tooMany(perIp.retryAfterMs);

  const imagesOn = process.env.NEXT_PUBLIC_AI_IMAGES === "on";
  const raw = await readBodyCapped(req, imagesOn ? MAX_IMAGES_BODY : MAX_TEXT_BODY);
  if (!raw.ok) return fail(raw.reason === "too_large" ? "too_large" : "bad_request");

  let json: unknown;
  try {
    json = JSON.parse(raw.text);
  } catch {
    return fail("bad_request");
  }
  const parsed = AnalyzeRequest.safeParse(json);
  if (!parsed.success) return fail("bad_request");
  const body = parsed.data;

  const images = body.mode === "images" ? (body.images ?? []) : [];
  if (!images.length && raw.bytes > MAX_TEXT_BODY) return fail("too_large");
  if (body.mode === "images") {
    if (!imagesOn) return fail("images_disabled");
    const problem = imagesProblem(images);
    if (problem) return fail(problem === "bad_image" ? "bad_image" : "bad_request");
  }

  // Numărăm pe telefon doar cererile care chiar ajung la Claude. Cheia ține și IP-ul: un deviceId luat de
  // altcineva, de pe altă rețea, nu consumă limita telefonului adevărat.
  const perDevice = PER_DEVICE.hit(body.deviceId ? `ip:${ip}|d:${body.deviceId}` : `ip:${ip}`);
  if (!perDevice.ok) return tooMany(perDevice.retryAfterMs);
  const budget = GLOBAL.hit("all");
  if (!budget.ok) return tooMany(budget.retryAfterMs);
  const hourly = GLOBAL_HOUR.hit("all");
  if (!hourly.ok) return tooMany(hourly.retryAfterMs);

  const stats = sanitizeStats(body.stats, KNOWN_ARTISTS, KNOWN_SONGS);

  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...images.map(
      (data): Anthropic.Beta.BetaImageBlockParam => ({
        type: "image",
        source: { type: "base64", media_type: "image/jpeg", data: stripJpegPrefix(data) },
      }),
    ),
    { type: "text", text: `Statisticile (JSON):\n${JSON.stringify(stats)}` },
  ];

  try {
    const client = new Anthropic({ timeout: images.length ? TIMEOUT_IMAGES_MS : TIMEOUT_TEXT_MS, maxRetries: 0 });
    // create(), nu parse(): parse() aruncă pe un refuz cu text ne-JSON înainte să vedem stop_reason (AI6).
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: OUTPUT_FORMAT },
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });

    if (res.stop_reason === "refusal") return fail("refusal");
    if (res.stop_reason === "max_tokens") return fail("upstream"); // JSON tăiat
    // Ultimul bloc text: după un bloc „fallback", textul e al modelului care a preluat.
    const textBlock = res.content.findLast((b) => b.type === "text");
    if (!textBlock) return fail("upstream");
    let rawOut: unknown;
    try {
      rawOut = JSON.parse(textBlock.text);
    } catch {
      return fail("upstream");
    }
    const loose = Loose.safeParse(rawOut);
    if (!loose.success) return fail("upstream");
    const out = loose.data;

    // Juriu, 13 dec: momentele și replica tipului trec doar dacă fiecare fapt din ele e în datele trimise.
    // O replică cu o cifră inventată devine „” (clientul pune textul local, fără eticheta AI); momentele inventate
    // dispar, iar sub 2 momente adevărate nu mai e card AI.
    const facts = factsOf(stats);
    const real = (t: string) => checkLine(t, facts, KNOWN_ARTIST_LIST);
    const moments = [...new Set((out.moments ?? []).map((m) => m.trim()))].filter((m) => m.length <= MAX_MOMENT_CHARS && real(m)).slice(0, 3);
    const base = {
      persona: out.persona,
      personaLine: real(out.personaLine) ? cut(out.personaLine.trim(), 90) : "",
      captions: Object.fromEntries(Object.entries(out.captions).map(([k, v]) => [k, cut(v, 80)])),
      ...(moments.length >= 2 ? { moments } : {}),
    };
    const withImages = images.length
      ? {
          ...base,
          photoTags: out.photoTags,
          highlightIndexes: out.highlightIndexes?.filter((i) => i >= 0 && i < images.length).slice(0, 6),
        }
      : base;
    // Dacă extra-urile din treapta 2 nu trec validarea (ex. < 4 highlight-uri), păstrăm textele.
    const result = WrappedAI.safeParse(withImages);
    const fallback = result.success ? result : WrappedAI.safeParse(base);
    return fallback.success ? Response.json(fallback.data, { headers: { "cache-control": "no-store" } }) : fail("upstream");
  } catch (e) {
    // Doar tipul erorii, nimic din cerere (Art. 9.5).
    console.warn("analyze:", e instanceof Anthropic.APIError ? `api ${e.status ?? ""}` : (e as Error)?.name);
    return fail(e instanceof Anthropic.APIConnectionTimeoutError ? "timeout" : "upstream");
  }
}
