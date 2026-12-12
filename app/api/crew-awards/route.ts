// POST /api/crew-awards (F14 „Premiile găștii”): cifre anonime ale unui crew (M1…Mn) → 4–6 premii scrise de AI.
// Nu loghează și nu salvează nimic din cerere (Art. 9.5). Aceeași structură și aceleași gărzi ca /api/analyze:
//   1. plasă pe IP (20/min), înaintea body-ului: numără orice cerere, și pe cele stricate → 429;
//   2. body citit cu plafon (25 KB), înainte de parsare → 413;
//   3. schemă strictă: doar M-id-uri, numere, HH:MM, persona din listă; orice câmp în plus (o poreclă) → 400;
//   4. toate sau nimic (hitAll): telefonul (6/min pe IP + deviceId), bugetul instanței (15/min) și plafonul ei pe
//      oră (120) → 429. Se numără doar cererile care chiar ajung la Claude: un refuz al unei limite nu le consumă
//      pe celelalte. deviceId-ul îl alege clientul, deci un script îl rotește: costul îl țin cele două bugete.
// Fiecare premiu întors de model e validat separat (lib/crewAwards validateAwards): cele greșite se aruncă.
// Orice eroare iese ca JSON scurt { error, message }; clientul arată oricum premiile calculate pe telefon.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { MAX_TEXT_BODY, clientIp, readBodyCapped } from "@/lib/ai/guards";
import { CrewAwardsRequest, crewAwardsOutput } from "@/lib/ai/crewAwardsSchema";
import { createRateLimiter, hitAll } from "@/lib/ai/rateLimit";
import { validateAwards } from "@/lib/crewAwards";

export const maxDuration = 30;

const MODEL = "claude-opus-5-5";
// Clientul abandonează la 12 s: răspundem JSON înainte de asta.
const TIMEOUT_MS = 10_000;

// Best-effort: memoria nu e comună între instanțele serverless (vezi lib/ai/rateLimit.ts).
// Premiile = un tap pe crew, deci bugetele sunt strânse. Un apel costă de obicei ~0,02–0,03 $ și cel mult ~0,06 $
// (30 de membri, max_tokens 2000 cu tot cu gândirea): cu plafonul pe oră, o instanță caldă ajunge la cel mult
// 120 de apeluri/oră (≤ ~7 $), oricâte IP-uri rotește un script. Mai multe instanțe = mai multe bugete: plafonul
// real rămâne limita lunară din Anthropic Console.
const PER_IP = createRateLimiter({ limit: 20, windowMs: 60_000 });
const PER_DEVICE = createRateLimiter({ limit: 6, windowMs: 60_000 });
const GLOBAL = createRateLimiter({ limit: 15, windowMs: 60_000 });
const HOURLY = createRateLimiter({ limit: 120, windowMs: 3_600_000 });

const ERRORS = {
  bad_request: [400, "Cerere invalidă."],
  too_large: [413, "Cererea e prea mare."],
  refusal: [422, "AI-ul n-a scris premiile. Folosim varianta locală."],
  rate_limited: [429, "Prea multe cereri. Mai încearcă peste un minut."],
  server: [500, "Eroare internă."],
  upstream: [502, "AI-ul nu răspunde acum. Folosim premiile locale."],
  timeout: [504, "AI-ul a răspuns prea greu. Folosim premiile locale."],
} as const satisfies Record<string, readonly [number, string]>;

function fail(error: keyof typeof ERRORS, headers: Record<string, string> = {}) {
  const [status, message] = ERRORS[error];
  return Response.json({ error, message }, { status, headers: { "cache-control": "no-store", ...headers } });
}

const tooMany = (retryAfterMs: number) =>
  fail("rate_limited", { "retry-after": String(Math.max(1, Math.ceil(retryAfterMs / 1000))) });

// Fără numele festivalului sau ale artiștilor (Art. 9.1): modelul vede doar cifre.
const SYSTEM = `Ești juriul unei gale de premii între prieteni, după un festival de muzică. Scrie OBLIGATORIU în română cu diacritice corecte (ă, â, î, ș, ț). Ton: cald, amuzant, de gașcă; fără cringe, fără hashtag-uri, fără emoji.
Primești DOAR cifre anonime. Membrii se numesc M1…Mn; nu știi cum îi cheamă și nu încerci să ghicești.
Dai între 4 și 6 premii. Fiecare: title (max 40 de caractere, ca la o gală, NEUTRU ca gen: „Închide festivalul”, nu „Ultimul la plecare”), member (id-ul câștigătorului), statKey (cifra pe care se sprijină premiul; o afișăm noi lângă premiu), reason (max 80 de caractere, o glumă caldă despre cifra aceea).
Reguli: câștigătorul are cea mai mare valoare la statKey din gașcă (la latestShot, ora cea mai târzie din noapte: 05:20 e după 23:00); la companion, perechea lui e companion.id. Un singur premiu companion. Cel mult 2 premii pe același membru; premiază cât mai mulți. Pe alt membru îl pomenești doar dacă e companion.id al câștigătorului, și doar prin id („cu M2”); porecla o punem noi. Nu scrie cifre în title sau reason; dacă totuși scrii, doar exact cum apar în date. Premiile sunt laude: nu ironiza pe nimeni. Interzis: alcool, droguri, fumat, aspect fizic, greutate, vârstă, sănătate, orice despre minori.
Cifrele: latestShot = ora ultimei poze; topMosh = scorul maxim în Mosh Mode (0–100); companion = cu cine a stat cel mai mult (minute și seturi împreună); sets = câte concerte; lateSets = concerte începute după miezul nopții; days = zile la festival (max 5); crewSet = minute la setul la care a fost cea mai mare parte din gașcă; minutes = minute totale la concerte; persona = tipul de festivalier (doar ca inspirație).`;

export async function POST(req: Request): Promise<Response> {
  try {
    return await awards(req);
  } catch {
    return fail("server"); // plasă finală: nimic neprins nu ajunge la client ca stack sau HTML
  }
}

async function awards(req: Request): Promise<Response> {
  const ip = clientIp(req.headers);
  const perIp = PER_IP.hit(ip);
  if (!perIp.ok) return tooMany(perIp.retryAfterMs);

  const raw = await readBodyCapped(req, MAX_TEXT_BODY);
  if (!raw.ok) return fail(raw.reason === "too_large" ? "too_large" : "bad_request");

  let json: unknown;
  try {
    json = JSON.parse(raw.text);
  } catch {
    return fail("bad_request");
  }
  const parsed = CrewAwardsRequest.safeParse(json);
  if (!parsed.success) return fail("bad_request");
  const { stats, deviceId } = parsed.data;

  // Toate sau nimic: o cerere refuzată de bugetul instanței nu consumă limita telefonului, iar una refuzată pe oră
  // nu consumă bugetul pe minut. Cheia telefonului ține și IP-ul (un deviceId luat de altcineva nu-l blochează).
  const limits = hitAll([
    [PER_DEVICE, deviceId ? `ip:${ip}|d:${deviceId}` : `ip:${ip}`],
    [GLOBAL, "all"],
    [HOURLY, "all"],
  ]);
  if (!limits.ok) return tooMany(limits.retryAfterMs);

  const ids = stats.members.map((m) => m.id) as [string, ...string[]];
  // Doar schema JSON: funcția `parse` a helper-ului nu pleacă în cerere (validăm noi, cu validateAwards).
  const { parse: _parse, ...format } = betaZodOutputFormat(crewAwardsOutput(ids));

  try {
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
    // create(), nu parse(): parse() aruncă pe un refuz cu text ne-JSON înainte să vedem stop_reason (ca în analyze).
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format },
      system: SYSTEM,
      messages: [
        { role: "user", content: [{ type: "text", text: `Gașca (doar cifre; membrii sunt M1…M${ids.length}):\n${JSON.stringify(stats)}` }] },
      ],
    });

    if (res.stop_reason === "refusal") return fail("refusal");
    if (res.stop_reason === "max_tokens") return fail("upstream"); // JSON tăiat
    const textBlock = res.content.findLast((b) => b.type === "text");
    if (!textBlock) return fail("upstream");
    let out: unknown;
    try {
      out = JSON.parse(textBlock.text);
    } catch {
      return fail("upstream");
    }
    if (!out || typeof out !== "object" || !Array.isArray((out as { awards?: unknown }).awards)) return fail("upstream");
    const { awards, dropped } = validateAwards(out, stats);
    return Response.json({ awards, dropped }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    // Doar tipul erorii, nimic din cerere (Art. 9.5).
    console.warn("crew-awards:", e instanceof Anthropic.APIError ? `api ${e.status ?? ""}` : (e as Error)?.name);
    return fail(e instanceof Anthropic.APIConnectionTimeoutError ? "timeout" : "upstream");
  }
}
