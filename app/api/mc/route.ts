// POST /api/mc (F12): crainicul de pe proiector. Starea anonimă a sălii (doar cifre) → șabloane de replici.
// Nu loghează și nu salvează nimic din cerere (Art. 9.5). Structura e copiată din app/api/analyze/route.ts.
//
// Gărzi, în ordine:
//   1. plasă pe IP (4/min: doar proiectoarele cer replici, ~2/min fiecare);
//   2. body citit cu plafon (4 KB) înainte de parsare → 413;
//   3. schemă strictă: doar cifre, tipuri și venue; cheile în plus (nickname, titlu) sunt aruncate de zod;
//   4. buget global pe instanță (6 apeluri AI/min) → 429.
// După răspuns, fiecare replică trece prin validateTemplate (fără cifre, fără nume de artiști sau festival,
// fără teme interzise, fără majuscule care arată a nume sau marcă). Orice eroare iese ca JSON scurt
// { error, message }; ecranul rămâne pe replicile locale.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { clientIp, readBodyCapped } from "@/lib/ai/guards";
import { MAX_MC_BODY, MCRequest } from "@/lib/ai/mcSchema";
import { createRateLimiter } from "@/lib/ai/rateLimit";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { AI_KINDS, MOODS, OPENERS, PROMPT_EXAMPLES, tidyTemplate, validateTemplate } from "@/lib/stageMC";
import { SLOTS } from "@/lib/timetable";

export const maxDuration = 20;

const MODEL = "claude-opus-5-5";
// Clientul abandonează la 15 s: răspundem JSON înainte de asta.
const TIMEOUT_MS = 10_000;

// Best-effort: memoria nu e comună între instanțele serverless (vezi lib/ai/rateLimit.ts).
const PER_IP = createRateLimiter({ limit: 4, windowMs: 60_000 });
const GLOBAL = createRateLimiter({ limit: 6, windowMs: 60_000 });

const ERRORS = {
  bad_request: [400, "Cerere invalidă."],
  too_large: [413, "Cererea e prea mare."],
  no_lines: [422, "Nicio replică bună. Folosim replicile locale."],
  refusal: [422, "AI-ul n-a scris replicile. Folosim varianta locală."],
  rate_limited: [429, "Prea multe cereri. Mai încearcă peste un minut."],
  server: [500, "Eroare internă."],
  upstream: [502, "AI-ul nu răspunde acum. Folosim replicile locale."],
  timeout: [504, "AI-ul a răspuns prea greu. Folosim replicile locale."],
} as const satisfies Record<string, readonly [number, string]>;

function fail(error: keyof typeof ERRORS, headers: Record<string, string> = {}) {
  const [status, message] = ERRORS[error];
  return Response.json({ error, message }, { status, headers: { "cache-control": "no-store", ...headers } });
}

const tooMany = (retryAfterMs: number) =>
  fail("rate_limited", { "retry-after": String(Math.max(1, Math.ceil(retryAfterMs / 1000))) });

const Loose = z.object({ lines: z.array(z.object({ kind: z.enum(AI_KINDS), tpl: z.string(), mood: z.enum(MOODS) })) });
// Doar schema JSON: funcția `parse` a helper-ului nu pleacă în cerere (validăm noi, cu Loose).
const { parse: _parse, ...OUTPUT_FORMAT } = betaZodOutputFormat(Loose);

// Numele stau doar în data/ (Art. 9.1): aici doar le importăm, ca filtrul să le respingă din replici.
const NAMES = [FESTIVAL_BRAND.name, ...new Set(SLOTS.map((s) => s.artist))];

// Fără „comentator sportiv” (review 17:20): stilul cerea nume de sportivi și de competiții.
const ANGLES = ["știri de ultimă oră", "documentar despre natură", "prognoza meteo", "prezentator de gală", "pilot care anunță turbulențe"];

const SYSTEM = `Ești crainicul de pe ecranul mare al unui festival, la Moshpit Meter: telefoanele din pit măsoară cât de tare sare publicul (scor 0–100).
Scrii ȘABLOANE de replici scurte, în română, cu diacritice corecte. Ton: energic, cald, amuzant, ca un MC bun. Fără cringe, fără hashtag-uri, fără emoji, fără semnul exclamării.
Primești doar starea anonimă a sălii (cifre) și tipurile de replici cerute.
Cifrele și numele NU le scrii tu. Folosești doar aceste locuri libere, pe care ecranul le completează cu datele reale:
{online} = câte telefoane sunt în pit, deja cu substantivul („47 de telefoane”); {avg} = energia medie a sălii; {max} = cel mai mare scor live; {record} = recordul serii; {lider} = liderul (om sau crew); {scor} = scorul liderului; {gap} = diferența dintre primele două crew-uri; {melodia} = titlul melodiei, DOAR la tipul song.
Orice cifră scrisă direct face replica invalidă.
Tipurile: hype = sala tocmai a explodat; record = recordul serii tocmai a căzut; leader = lider nou în clasament; overtake = un crew l-a depășit pe celălalt; close = primele două crew-uri sunt aproape la egalitate; song = a pornit o melodie; cta = invitație să scaneze codul QR și să intre în pit.
Reguli stricte: maximum 60 de caractere fără locurile libere; fără nume de artiști, festivaluri, branduri, sportivi, echipe sau persoane; fără alcool, droguri, fumat, sex, politică, religie; siguranța publicului: nu îndemna niciodată la împins, îmbrâncit, dat din coate, lovit, călcat, urcat pe scenă ori pe umeri, crowd surfing, stage diving, wall of death sau circle pit și nu trimite pe nimeni spre gard (mosh-ul înseamnă sărit, nu bătaie); nu jigni pe nimeni (fără „prost”, „fraier” și altele), nu ironiza pe nimeni și nu comenta aspectul fizic; nu promite premii.
Majuscule: fiecare propoziție începe cu un loc liber sau cu un cuvânt obișnuit din lista de mai jos, niciodată cu un nume, o marcă sau un cuvânt străin. În rest scrii doar cu litere mici; singura excepție e QR. O replică ce încalcă regula e aruncată.
Cuvinte cu care poate începe o propoziție (cu majusculă): ${OPENERS.join(", ")}.
Exemple de formă (nu le copia): ${PROMPT_EXAMPLES.map((e) => `${e.kind}: „${e.tpl}”`).join("; ")}.
Scrie exact 2 replici diferite pentru fiecare tip cerut. Folosește „unghi” ca stil, fără să-l numești.`;

export async function POST(req: Request): Promise<Response> {
  try {
    return await mc(req);
  } catch {
    return fail("server"); // plasă finală: nimic neprins nu ajunge la client ca stack sau HTML
  }
}

async function mc(req: Request): Promise<Response> {
  const perIp = PER_IP.hit(clientIp(req.headers));
  if (!perIp.ok) return tooMany(perIp.retryAfterMs);

  const raw = await readBodyCapped(req, MAX_MC_BODY);
  if (!raw.ok) return fail(raw.reason === "too_large" ? "too_large" : "bad_request");

  let json: unknown;
  try {
    json = JSON.parse(raw.text);
  } catch {
    return fail("bad_request");
  }
  const parsed = MCRequest.safeParse(json);
  if (!parsed.success) return fail("bad_request");
  const { venue, snapshot, kinds, round } = parsed.data;

  const budget = GLOBAL.hit("all");
  if (!budget.ok) return tooMany(budget.retryAfterMs);

  // Doar valorile parsate (cifre, enum-uri): nimic din body-ul brut nu intră în prompt.
  const state = { venue, snapshot, kinds, unghi: ANGLES[round % ANGLES.length] };

  try {
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
    // create(), nu parse(): parse() aruncă pe un refuz cu text ne-JSON înainte să vedem stop_reason.
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: OUTPUT_FORMAT },
      system: SYSTEM,
      messages: [{ role: "user", content: `Starea sălii (JSON, anonim):\n${JSON.stringify(state)}` }],
    });

    if (res.stop_reason === "refusal") return fail("refusal");
    if (res.stop_reason === "max_tokens") return fail("upstream"); // JSON tăiat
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

    const asked = new Set<string>(kinds);
    const lines = loose.data.lines
      .map((l) => ({ ...l, tpl: tidyTemplate(l.tpl) }))
      .filter((l) => asked.has(l.kind) && validateTemplate(l.tpl, l.kind, NAMES).ok)
      .slice(0, 10);
    if (!lines.length) return fail("no_lines");
    const dropped = Math.min(100, loose.data.lines.length - lines.length);
    return Response.json({ lines, dropped }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    // Doar tipul erorii, nimic din cerere (Art. 9.5).
    console.warn("mc:", e instanceof Anthropic.APIError ? `api ${e.status ?? ""}` : (e as Error)?.name);
    return fail(e instanceof Anthropic.APIConnectionTimeoutError ? "timeout" : "upstream");
  }
}
