// Previzualizarea emailului „Wrapped-ul tău e gata” (issue #19): cum ajunge Wrapped-ul la toți cei cu bilet nominal.
// Doar pentru pitch (link pe un slide), nu apare în meniul aplicației. Numele și link-urile vin din data/festival.json.

import type { Metadata } from "next";
import Link from "next/link";
import demo from "@/data/demo-wrapped.json";
import { AftrLogo } from "@/components/brand/Logo";
import { BRAND as B } from "@/lib/brand";
import { emailFigures, emailSubject } from "@/lib/emailPreview";
import { FESTIVAL_BRAND } from "@/lib/festival";

export const metadata: Metadata = { title: "Emailul Wrapped", robots: { index: false, follow: false } };

const DISPLAY = { fontFamily: "var(--font-display)", fontStretch: "62%" } as const;

export default function EmailPreviewPage() {
  const subject = emailSubject(FESTIVAL_BRAND);
  const figures = emailFigures(demo.stats);
  return (
    <main className="min-h-dvh bg-[#1C1C1E] px-3 py-6 text-[#1C1C1E] sm:px-6 sm:py-10" style={{ fontFamily: "var(--font-text)" }}>
      <div className="mx-auto w-full max-w-[600px]">
        {/* antetul din clientul de mail */}
        <div className="rounded-t-2xl bg-[#2C2C2E] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#001030]">
              <AftrLogo height={14} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{FESTIVAL_BRAND.name}</p>
              <p className="truncate text-[13px] text-white/50">către tine · azi, 10:00</p>
            </div>
          </div>
          <p className="mt-3 text-[19px] leading-snug font-bold">{subject}</p>
          <p className="mt-1 truncate text-[14px] text-white/55">Concertele tale, cea mai târzie poză și ce fel de festivalier ești. Plus presale-ul {FESTIVAL_BRAND.nextEdition}.</p>
        </div>

        {/* corpul emailului, 600 px */}
        <article className="overflow-hidden rounded-b-2xl bg-white">
          <header
            className="px-7 pt-8 pb-10 text-white sm:px-10"
            style={{ background: `radial-gradient(circle at 90% 0%, rgba(238,67,223,0.55) 0%, rgba(238,67,223,0) 55%), linear-gradient(180deg, ${B.night} 0%, ${B.plum} 100%)` }}
          >
            <AftrLogo height={30} />
            <p className="mt-8 text-[17px] text-white/80">Salut 👋</p>
            <h1 className="mt-1 text-[56px] leading-[0.92] font-black uppercase sm:text-[68px]" style={DISPLAY}>
              Wrapped-ul tău
              <br />
              <span style={{ color: B.lime }}>e gata.</span>
            </h1>
            <p className="mt-4 max-w-[440px] text-[16px] leading-relaxed text-white/80">
              Concertele la care ai fost la {FESTIVAL_BRAND.name} {FESTIVAL_BRAND.edition}, cât ai stat, cea mai târzie poză și ce fel de festivalier ești. Totul din galeria ta.
            </p>
          </header>

          <div className="px-7 py-8 sm:px-10">
            <div className="rounded-2xl bg-[#F3EEF6] p-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[13px] font-bold tracking-widest text-[#6B6584] uppercase">Vara ta, în cifre</p>
                <span className="rounded-full border border-[#D12696]/40 px-3 py-0.5 text-[12px] font-bold text-[#D12696] uppercase">exemplu</span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {figures.map((f) => (
                  <div key={f.label} className="rounded-xl bg-white px-3 py-4 text-center">
                    <p className="text-[40px] leading-none font-black text-[#001030] tabular-nums sm:text-[48px]" style={DISPLAY}>
                      {f.value}
                    </p>
                    <p className="mt-1 text-[13px] font-semibold text-[#6B6584]">{f.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <Link
              href="/wrapped?demo"
              className="mt-7 block rounded-full py-4 text-center text-[18px] font-bold text-white shadow-[0_8px_20px_rgba(209,38,150,0.35)] transition active:scale-[0.98]"
              style={{ background: B.deep }}
            >
              Vezi-ți Wrapped-ul
            </Link>
            <p className="mt-3 text-center text-[13px] text-[#6B6584]">Durează 30 de secunde, fără aplicație și fără cont.</p>

            <a
              href={FESTIVAL_BRAND.presaleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-7 flex items-center justify-between rounded-2xl bg-[#001030] px-5 py-4 text-white"
            >
              <span className="text-[16px] font-bold">
                Presale {FESTIVAL_BRAND.nextEdition} e deschis
              </span>
              <span className="rounded-full px-3 py-1 text-[13px] font-bold text-[#001030]" style={{ background: B.lime }}>
                Vezi biletele →
              </span>
            </a>
          </div>

          <footer className="border-t border-[#E5E1EA] px-7 py-6 text-center text-[12px] leading-relaxed text-[#6B6584] sm:px-10">
            Ai primit emailul pentru că ai bilet nominal la {FESTIVAL_BRAND.name} {FESTIVAL_BRAND.edition}.{" "}
            <span className="underline">Dezabonare</span>.
          </footer>
        </article>

        <p className="mt-4 text-center text-[12px] text-white/40">Previzualizare pentru demo · cifrele din card sunt un exemplu</p>
      </div>
    </main>
  );
}
