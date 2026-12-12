// Cartonașele printabile pentru juriu (J1–J3) și evaluatori (T1–T10): QR spre linkul semnat + codul scurt.
// Next 16 + cacheComponents: searchParams, process.env și crypto sunt date de rulare → în Suspense, după connection().
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import TicketCards, { type TicketCard } from "@/components/ticket/TicketCards";
import { signTicket, ticketSecret } from "@/lib/ticketLink";
import { lookupTicket, shortCodeOf, TICKET_CODES, TICKET_LINK_EXP_SEC } from "@/lib/ticketWrapped";

export const metadata: Metadata = { title: "Cartonașe demo", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function PrintTicketsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-white p-6 text-black">Se pregătesc linkurile…</main>}>
      <Cards searchParams={searchParams} />
    </Suspense>
  );
}

async function Cards({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const raw = (await searchParams).code;
  const only = lookupTicket(typeof raw === "string" ? raw : null)?.code ?? null;
  const { secret, dev } = ticketSecret(process.env);
  const cards: TicketCard[] = await Promise.all(
    (only ? [only] : TICKET_CODES).map(async (code) => ({
      code,
      shortCode: shortCodeOf(code),
      path: `/t/${await signTicket(code, secret, TICKET_LINK_EXP_SEC)}`,
    })),
  );
  return <TicketCards cards={cards} dev={dev} big={!!only} />;
}
