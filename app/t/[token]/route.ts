// Linkul de pe cartonaș / din emailul de după festival: verifică tokenul semnat pe server și trimite la /bilet.
// Fără date personale în URL. Orice token stricat, expirat sau necunoscut → /bilet cu o notă calmă, niciodată 5xx.
// Fără export runtime/dynamic (Next 16 + cacheComponents): citirea request.url face ruta dinamică.
import { lookupTicket } from "@/lib/ticketWrapped";
import { ticketSecret, verifyTicket } from "@/lib/ticketLink";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  const to = new URL("/bilet", request.url);
  try {
    const { token } = await params;
    const r = await verifyTicket(token, ticketSecret(process.env).secret);
    if (r.ok && lookupTicket(r.code)?.code === r.code) to.searchParams.set("cod", r.code);
    else to.searchParams.set("eroare", r.ok ? "unknown" : r.reason === "expired" ? "expired" : "invalid");
  } catch {
    to.searchParams.set("eroare", "invalid");
  }
  return new Response(null, {
    status: 307,
    headers: { location: to.toString(), "cache-control": "no-store", "x-robots-tag": "noindex" },
  });
}
