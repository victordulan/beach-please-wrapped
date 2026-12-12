import Link from "next/link";
import Qr from "@/components/Qr";
import { AftrLogo } from "@/components/brand/Logo";
import { Horizon } from "@/components/brand/Horizon";
import { Screen, Title } from "@/components/wrapped/ui";
import { FESTIVAL_BRAND } from "@/lib/festival";

// Hub-ul, ca un afiș de festival: titlul mare stă pe apusul din story (același desen), sub el o singură acțiune
// lime (Wrapped-ul) și două liniștite (Mosh Mode, Crew). Pe laptop: coloana de telefon + QR spre telefon.
export default function Home() {
  return (
    <Screen className="flex flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-4">
        <AftrLogo height={30} />
        <p className="text-[13px] font-semibold text-white/48">
          {FESTIVAL_BRAND.name} {FESTIVAL_BRAND.edition}
        </p>
      </header>

      <section className="flex flex-1 flex-col justify-end pt-10 pb-4">
        <Title poster className="relative z-10">
          Ce rămâne după festival
        </Title>
        <Horizon id="hub" className="-mx-5 -mt-12 w-[calc(100%+2.5rem)] max-w-none" />
      </section>

      <p className="max-w-[36ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
        Concertele la care ai fost, cât ai stat, cel mai tare mosh și cu cine ai fost. Din pozele tale, fără cont.
      </p>

      <nav className="mt-6 space-y-3">
        <Link href="/wrapped" className="press btn btn-primary">
          Fă-ți Wrapped-ul
        </Link>
        <div className="grid grid-cols-2 gap-3">
          <Link href="/mosh" className="press btn btn-quiet">
            Mosh Mode
          </Link>
          <Link href="/crew" className="press btn btn-quiet">
            Crew
          </Link>
        </div>
        <Link
          href="/wrapped?demo"
          className="press flex min-h-11 items-center justify-center text-[15px] font-semibold text-white/65 underline decoration-white/30 underline-offset-4"
        >
          Vezi un Wrapped demo
        </Link>
      </nav>

      {/* pe laptop: aplicația e pentru telefon, deci îi dăm drumul acolo */}
      <aside className="depth fixed right-8 bottom-8 hidden w-[200px] rounded-[20px] bg-[#0B1B45] p-4 text-center lg:block">
        <Qr path="/" size={168} />
        <p className="mt-3 text-[13px] leading-snug text-white/65">Merge cel mai bine pe telefon. Scanează cu camera.</p>
      </aside>
    </Screen>
  );
}
