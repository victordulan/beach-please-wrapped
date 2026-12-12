import type { Metadata } from "next";
import Link from "next/link";
import { AftrLogo } from "@/components/brand/Logo";
import { DeleteMyData, PrivacyLedgerLink } from "@/components/PrivacyLedger";
import { Eyebrow, Screen, Title } from "@/components/wrapped/ui";
import { AI_IMAGES_ENABLED } from "@/lib/ai/client";
import { DATA_MAP } from "@/lib/privacy";

// F11: harta datelor. Statică (fără params, cookies sau ceas la randare); merge direct pe URL, pentru Q&A.
// Lista «Ce a plecat» și ștergerea sunt insule client.
export const metadata: Metadata = { title: "Datele tale" };

export default function PrivacyPage() {
  return (
    <Screen className="flex flex-col gap-6 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header>
        <Link href="/" aria-label="Înapoi la început" className="press inline-flex">
          <AftrLogo height={30} />
        </Link>
      </header>

      <div>
        <Title>Ce date folosim</Title>
        <p className="mt-4 max-w-[36ch] text-[17px] leading-[1.4] text-pretty text-white/75">
          Pe scurt: pozele nu pleacă de pe telefon. La AI pleacă doar statistici anonime. Nu avem conturi.
        </p>
      </div>

      <ul className="space-y-3">
        {DATA_MAP.map((r) => (
          <li key={r.what} className="edge rounded-[20px] bg-white/[0.04] p-4">
            <p className="text-[16px] leading-snug font-bold">{r.what}</p>
            <dl className="mt-2 divide-y divide-white/[0.08] text-[14px] leading-snug">
              {(
                [
                  ["Unde", r.where],
                  ["Cât stă", r.retention],
                  ["Temei", r.basis],
                  ["Cum ștergi", r.erase],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[88px_1fr] gap-3 py-1.5">
                  <dt className="text-white/55">{k}</dt>
                  <dd className="text-white/85">{v}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      <p className="text-[15px] leading-snug text-white/75">
        Trimiterea de poze la AI pe acest server:{" "}
        <strong className="text-white">{AI_IMAGES_ENABLED ? "pornită (doar cu bifa ta)" : "oprită"}</strong>
      </p>

      <section className="space-y-2">
        <Eyebrow>Ce a plecat de pe telefonul ăsta</Eyebrow>
        <PrivacyLedgerLink
          label="Vezi ce a plecat în sesiunea asta"
          inPrivacyPage
          className="press btn btn-quiet"
        />
      </section>

      <DeleteMyData />

      <p className="text-[13px] leading-snug text-white/48">
        Draft scris de echipă; textul final îl validează juristul organizatorului.
      </p>
    </Screen>
  );
}
