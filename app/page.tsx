import Link from "next/link";
import { AftrLogo } from "@/components/brand/Logo";
import { Eyebrow, Screen, Title } from "@/components/wrapped/ui";
import { FESTIVAL_BRAND } from "@/lib/festival";

// Hub-ul: două uși, Wrapped-ul (după festival) și Mosh Mode (live, la scenă). Două carduri cu etichetă, titlu și
// chip-săgeată; un singur accent lime (pe Wrapped), Mosh e „quiet”. Tot cardul e ținta de atingere.
// (pagină server: stilul display e local, nu din ui.tsx, care e modul client)
const DISPLAY = { fontFamily: "var(--font-display)", fontStretch: "75%", fontVariationSettings: '"wdth" 75' } as const;
const cardTitle = "mt-1.5 block text-[28px] leading-[0.95] font-black text-balance uppercase";
const arrow = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-black";

export default function Home() {
  return (
    <Screen className="flex flex-col justify-between gap-10 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-4">
        <AftrLogo height={32} />
        <Eyebrow className="text-right">
          {FESTIVAL_BRAND.name} {FESTIVAL_BRAND.edition}
        </Eyebrow>
      </header>

      <div className="space-y-4">
        <Title>
          Ce rămâne
          <br />
          <span className="text-[#73F94C]">după festival.</span>
        </Title>
        <p className="max-w-[34ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
          Wrapped-ul tău din poze și Mosh Mode live, la scenă. Fără aplicație, fără cont.
        </p>
      </div>

      <nav className="space-y-3">
        <Link href="/wrapped" className="press depth flex items-center gap-4 rounded-[20px] bg-[#0B1B45] p-5">
          <span className="min-w-0 flex-1">
            <span className="label block">Wrapped</span>
            <span className={cardTitle} style={DISPLAY}>
              Vezi-ți Wrapped-ul
            </span>
          </span>
          <span aria-hidden className={`btn-primary ${arrow}`}>
            →
          </span>
        </Link>

        <Link href="/mosh" className="press edge flex items-center gap-4 rounded-[20px] bg-[#0B1B45]/60 p-5">
          <span className="min-w-0 flex-1">
            <span className="label block">Live</span>
            <span className={cardTitle} style={DISPLAY}>
              Mosh Mode
            </span>
            <span className="mt-1 block text-[15px] text-white/65">live la scenă</span>
          </span>
          <span aria-hidden className={`btn-quiet ${arrow}`}>
            →
          </span>
        </Link>

        <Link
          href="/wrapped?demo"
          className="press flex min-h-11 items-center justify-center text-[15px] font-bold text-white/65 underline decoration-white/30 underline-offset-4"
        >
          Vezi un Wrapped demo
        </Link>

        <Link
          href="/crew"
          className="press flex min-h-11 items-center justify-center text-[15px] font-bold text-white/65 underline decoration-white/30 underline-offset-4"
        >
          Crew-ul tău
        </Link>
      </nav>
    </Screen>
  );
}
