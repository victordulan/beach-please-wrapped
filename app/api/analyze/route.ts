// POST /api/analyze: statistici anonime (+ opțional poze micșorate, cu fețele blurate) → tip de festivalier + texte.
// Nu loghează și nu salvează nimic din cerere (Art. 9.5).
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { PERSONA_IDS, PERSONAS } from "@/lib/ai/personas";
import { AnalyzeRequest, PHOTO_TAGS, WrappedAI } from "@/lib/ai/schema";

export const maxDuration = 30;

const MODEL = "claude-opus-5-5";
const TIMEOUT_MS = 25_000;
const MAX_IMAGE_B64 = 400_000; // ~300 KB binar

// Schema trimisă modelului: fără limite de lungime (le aplicăm noi după, tăind textul).
const Loose = z.object({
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
  photoTags: z.array(z.object({ index: z.number().int(), tags: z.array(z.enum(PHOTO_TAGS)) })).optional(),
  highlightIndexes: z.array(z.number().int()).optional(),
});

const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");

const SYSTEM = `Ești scriitorul unui „Wrapped" de festival de muzică: un story de 8 slide-uri pe care omul îl pune pe Instagram.
Ton: română Gen-Z, caldă și amuzantă, fără cringe, fără hashtag-uri.
Scrie OBLIGATORIU cu diacritice corecte (ă, â, î, ș, ț): „Hai să vedem ce-ai făcut”, nu „Hai sa vedem ce-ai facut”.

Primești doar statistici anonime (și uneori poze micșorate, cu fețele blurate).
Alege tipul de festivalier DOAR din lista dată. „suggestedPersona" e calculat din reguli; îl schimbi doar dacă datele arată clar altceva.

Tipurile:
${PERSONA_IDS.map((id) => `- ${id}: ${PERSONAS[id].name}`).join("\n")}

Interdicții stricte:
- nu identifica persoane și nu ghici cine apare în poze;
- nu comenta aspectul fizic al nimănui;
- nu menționa alcool, droguri, fumat sau petreceri „pierdute" (publicul include minori);
- nu inventa cifre care nu sunt în date.

Lungimi: personaLine ≤ 90 de caractere; fiecare caption ≤ 80 de caractere.
Captions: intro (deschiderea), sets (concertele), night (cea mai lungă zi/noapte), mosh (cel mai mare mosh), moments (colajul cu poze), outro (ne vedem la anul).
Dacă primești poze: photoTags pentru fiecare (index de la 0) și highlightIndexes = 4–6 poze cele mai bune pentru colaj.`;

function bad(error: string, status = 200) {
  return Response.json({ error }, { status });
}

export async function POST(req: Request) {
  let body: AnalyzeRequest;
  try {
    const parsed = AnalyzeRequest.safeParse(await req.json());
    if (!parsed.success) return bad("bad_request", 400);
    body = parsed.data;
  } catch {
    return bad("bad_request", 400);
  }

  const images = body.mode === "images" ? (body.images ?? []) : [];
  if (body.mode === "images") {
    if (process.env.AI_IMAGES !== "on" && process.env.NEXT_PUBLIC_AI_IMAGES !== "on") return bad("images_disabled");
    if (!images.length || images.length > 24 || images.some((b) => b.length > MAX_IMAGE_B64)) return bad("bad_request", 400);
  }

  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...images.map(
      (data): Anthropic.Beta.BetaImageBlockParam => ({
        type: "image",
        source: { type: "base64", media_type: "image/jpeg", data: data.replace(/^data:image\/\w+;base64,/, "") },
      }),
    ),
    { type: "text", text: `Statisticile (JSON):\n${JSON.stringify(body.stats)}` },
  ];

  try {
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(Loose) },
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });

    if (res.stop_reason === "refusal") return bad("refusal");
    const out = res.parsed_output;
    if (!out) return bad("upstream");

    const base = {
      persona: out.persona,
      personaLine: cut(out.personaLine, 90),
      captions: Object.fromEntries(Object.entries(out.captions).map(([k, v]) => [k, cut(v, 80)])),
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
    return fallback.success ? Response.json(fallback.data) : bad("upstream");
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionTimeoutError) return bad("timeout");
    if (e instanceof Anthropic.APIError) return bad("upstream");
    return bad("upstream");
  }
}
