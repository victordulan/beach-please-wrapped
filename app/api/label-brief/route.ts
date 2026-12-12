// POST /api/label-brief (F4): reacția anonimă a pit-ului, piesă cu piesă (doar cifre) → raport scurt pentru artist
// și casa de discuri, pe /label. Nu loghează și nu salvează nimic din cerere (Art. 9.5). Structura e copiată din
// app/api/analyze/route.ts.
//
// Endpoint public care plătește apeluri la Claude, deci gărzi înainte de orice apel:
//   1. plasă pe IP (6/min: raportul se cere de mână, de pe laptopul de la proiector);
//   2. body citit cu plafon (8 KB) înainte de parsare → 413;
//   3. schemă strictă: piesele sunt #1…#n, doar cifre; orice cheie în plus (titlu, artist, poreclă, id) → 400;
//   4. buget global pe instanță: 10 apeluri AI/min și 60/oră → 429. Limita lunară din Anthropic Console nu e pusă,
//      deci ăsta e plafonul de cost: cel mult 60 de rapoarte pe oră pe fiecare instanță Vercel.
//      Un id de telefon trimis de client nu e o limită, deci nici nu-l cerem.
// Răspunsul trece prin cleanBrief: indici în set, 3 observații, fără #k inventat sau afirmații fără date.
// Orice eroare iese ca JSON scurt { error, message }; /label rămâne pe raportul local, fără AI.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { clientIp, readBodyCapped } from "@/lib/ai/guards";
import { cleanBrief, LabelBriefLoose, LabelBriefRequest, MAX_BRIEF_BODY } from "@/lib/ai/labelBriefSchema";
import { createRateLimiter } from "@/lib/ai/rateLimit";

export const maxDuration = 30;

const MODEL = "claude-opus-5-5";
// Clientul (lib/labelBrief.ts) abandonează la 15 s: răspundem JSON înainte de asta.
const TIMEOUT_MS = 12_000;

// Best-effort: memoria nu e comună între instanțele serverless (vezi lib/ai/rateLimit.ts).
const PER_IP = createRateLimiter({ limit: 6, windowMs: 60_000 });
const GLOBAL_MIN = createRateLimiter({ limit: 10, windowMs: 60_000 });
const GLOBAL_HOUR = createRateLimiter({ limit: 60, windowMs: 3_600_000 });

const ERRORS = {
  bad_request: [400, "Cerere invalidă."],
  too_large: [413, "Cererea e prea mare."],
  refusal: [422, "AI-ul n-a scris raportul. Folosim varianta locală."],
  rate_limited: [429, "Prea multe cereri. Mai încearcă peste un minut."],
  server: [500, "Eroare internă."],
  upstream: [502, "AI-ul nu răspunde acum. Folosim raportul local."],
  timeout: [504, "AI-ul a răspuns prea greu. Folosim raportul local."],
} as const satisfies Record<string, readonly [number, string]>;

function fail(error: keyof typeof ERRORS, headers: Record<string, string> = {}) {
  const [status, message] = ERRORS[error];
  return Response.json({ error, message }, { status, headers: { "cache-control": "no-store", ...headers } });
}

const tooMany = (retryAfterMs: number) =>
  fail("rate_limited", { "retry-after": String(Math.max(1, Math.ceil(retryAfterMs / 1000))) });

// Doar schema JSON: funcția `parse` a helper-ului nu pleacă în cerere (validăm noi, cu cleanBrief).
const { parse: _parse, ...OUTPUT_FORMAT } = betaZodOutputFormat(LabelBriefLoose);

const SYSTEM = `Ești analist A&R pentru o casă de discuri. Primești reacția reală a publicului din pit la un concert, piesă cu piesă: doar cifre anonime, măsurate de telefoanele oamenilor din pit (mișcare, scor 0–100).
Fiecare piesă e #idx, în ordinea în care s-a cântat. phones = câte telefoane au măsurat-o; avg = media scorurilor (0–100); peak = cel mai mare vârf (0–100); seconds = cât a stat în medie un telefon în pit pe piesa aceea.

Scrie un raport scurt pentru artist și pentru label:
- bestSongIdx: piesa care a ridicat cel mai tare pit-ul (o medie pe 1–2 telefoane cântărește puțin);
- insights: exact 3 observații, fiecare de cel mult 160 de caractere, fiecare sprijinită pe cifrele primite;
- setlistMove: o singură mutare concretă în setlist, de cel mult 160 de caractere;
- sponsorMomentIdx: piesa cea mai bună pentru un moment de sponsor (vârf mare, cu multe telefoane).

Reguli stricte:
- numește piesele DOAR ca #1, #2…: nu ai titluri și nu inventezi titluri, artiști sau nume;
- română cu diacritice corecte; zecimalele cu virgulă (72,4);
- sub 10 telefoane pe piesă, spune că eșantionul e mic;
- nu inventa cifre care nu sunt în date (streamuri, vânzări, clasamente, bilete);
- nu menționa alcool, droguri sau fumat (publicul include minori).`;

export async function POST(req: Request): Promise<Response> {
  try {
    return await brief(req);
  } catch {
    return fail("server"); // plasă finală: nimic neprins nu ajunge la client ca stack sau HTML
  }
}

async function brief(req: Request): Promise<Response> {
  const perIp = PER_IP.hit(clientIp(req.headers));
  if (!perIp.ok) return tooMany(perIp.retryAfterMs);

  const raw = await readBodyCapped(req, MAX_BRIEF_BODY);
  if (!raw.ok) return fail(raw.reason === "too_large" ? "too_large" : "bad_request");

  let json: unknown;
  try {
    json = JSON.parse(raw.text);
  } catch {
    return fail("bad_request");
  }
  const parsed = LabelBriefRequest.safeParse(json);
  if (!parsed.success) return fail("bad_request");
  const songs = parsed.data.songs;

  // Doar cererile care chiar ajung la Claude. Întâi minutul: o cerere refuzată de el nu consumă din oră.
  const minute = GLOBAL_MIN.hit("all");
  if (!minute.ok) return tooMany(minute.retryAfterMs);
  const hour = GLOBAL_HOUR.hit("all");
  if (!hour.ok) return tooMany(hour.retryAfterMs);

  try {
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
    // create(), nu parse(): parse() aruncă pe un refuz cu text ne-JSON înainte să vedem stop_reason (AI6).
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: OUTPUT_FORMAT },
      system: SYSTEM,
      messages: [{ role: "user", content: `Piesele, în ordinea din set (JSON):\n${JSON.stringify(songs)}` }],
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
    const out = cleanBrief(rawOut, songs.length);
    return out ? Response.json(out, { headers: { "cache-control": "no-store" } }) : fail("upstream");
  } catch (e) {
    // Doar tipul erorii, nimic din cerere (Art. 9.5).
    console.warn("label-brief:", e instanceof Anthropic.APIError ? `api ${e.status ?? ""}` : (e as Error)?.name);
    return fail(e instanceof Anthropic.APIConnectionTimeoutError ? "timeout" : "upstream");
  }
}
