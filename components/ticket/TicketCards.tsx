"use client";

// Cartonașele de pe /print-tickets: 8 pe o pagină A4 (2 × 4), fiecare cu QR spre linkul semnat, codul scurt
// (de scris de mână pe /bilet) și eticheta de date simulate. QR-ul folosește originea paginii (components/Qr.tsx):
// printează de pe URL-ul de producție, nu de pe localhost.
import { useSyncExternalStore } from "react";
import Qr from "@/components/Qr";
import { displayFont } from "@/components/wrapped/ui";
import { SIMULATED_LABEL } from "@/lib/ticketWrapped";

export type TicketCard = { code: string; shortCode: string; path: string };

const noSubscribe = () => () => {};
const PRINT_CSS = "@page { size: A4; margin: 10mm; } @media print { html, body { background: #fff !important; } }";

export default function TicketCards({ cards, dev, big }: { cards: TicketCard[]; dev: boolean; big: boolean }) {
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const host = origin.replace(/^https?:\/\//, "");
  return (
    <main className="min-h-dvh w-full bg-white p-6 text-black print:p-0">
      <style>{PRINT_CSS}</style>
      <header className="mx-auto mb-6 max-w-[900px] space-y-2 print:hidden">
        <h1 className="text-2xl font-black">Cartonașe pentru juriu și evaluatori</h1>
        <p>J1–J3: juriu. T1–T10: evaluatori, la masă. Fiecare cartonaș dă alt tip de festivalier.</p>
        {dev ? (
          <p className="flex items-start gap-2 font-semibold">
            <span aria-hidden className="mt-[0.45em] h-2 w-2 shrink-0 rounded-full bg-[#ff453a]" />
            Linkurile sunt semnate cu cheia de test (mod demo). Pune TICKET_LINK_SECRET în Vercel, fă redeploy, apoi
            printează.
          </p>
        ) : (
          <p>Linkuri semnate, valabile până la 31 decembrie.</p>
        )}
        <p className="text-black/60">QR-urile duc la {origin || "…"}</p>
        <button onClick={() => window.print()} className="rounded-full bg-black px-5 py-2 font-semibold text-white">
          Printează
        </button>
      </header>

      <div
        className={
          big
            ? "mx-auto max-w-[560px]"
            : "mx-auto grid max-w-[900px] grid-cols-1 gap-4 sm:grid-cols-2 print:max-w-none print:grid-cols-2 print:gap-[4mm]"
        }
      >
        {cards.map((c) => (
          <article
            key={c.code}
            data-code={c.code}
            data-path={c.path}
            className={`break-inside-avoid rounded-2xl border-2 border-dashed border-black/30 p-4 ${
              big ? "flex flex-col items-center gap-4 text-center" : "flex items-center gap-4 print:h-[64mm] print:overflow-hidden"
            }`}
          >
            <Qr path={c.path} size={big ? 320 : 150} className="shrink-0" />
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-bold tracking-wider text-black/60 uppercase">Bilet simulat · {c.code}</p>
              <p className={`${big ? "text-[120px]" : "text-[64px]"} leading-[0.9] font-black`} style={displayFont(62)}>
                {c.shortCode}
              </p>
              <p className="text-[14px] leading-snug font-semibold">Scanează cu camera: Wrapped-ul tău, din brățară.</p>
              <p className="text-[12px] leading-snug text-black/70">
                Sau scrie codul pe {host ? `${host}/bilet` : "/bilet"}
              </p>
              <p className="text-[11px] leading-snug text-black/60">{SIMULATED_LABEL} · fără poze, fără aplicație</p>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
