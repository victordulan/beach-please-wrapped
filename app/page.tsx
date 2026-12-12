import Link from "next/link";
import Qr from "@/components/Qr";
import { AftrLogo } from "@/components/brand/Logo";
import { HubHorizon, HubIn, HubShimmer, HubSky, HubTicker, HubWords } from "@/components/brand/HubFx";
import { Screen, Title } from "@/components/wrapped/ui";
import { FESTIVAL_BRAND } from "@/lib/festival";

// Hub-ul, ca un afiș de festival viu: cer aurora care plutește, titlul intră cuvânt cu cuvânt pe un apus care
// respiră, un ticker cu ce dezvăluie Wrapped-ul, o singură acțiune lime (cu reflex) și două liniștite.
// Pe laptop: coloana de telefon + QR spre telefon. Toată mișcarea e în components/brand/HubFx.tsx.
export default function Home() {
  return (
    <Screen className="flex flex-col overflow-x-clip px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <HubSky />

      <HubIn delay={0} className="relative z-10">
        <header className="flex items-center justify-between gap-4">
          <AftrLogo height={30} />
          <p className="text-[13px] font-semibold text-white/48">
            {FESTIVAL_BRAND.name} {FESTIVAL_BRAND.edition}
          </p>
        </header>
      </HubIn>

      <section className="relative z-10 flex flex-1 flex-col justify-end pt-3 pb-4">
        <div className="mb-auto pb-4">
          <HubTicker />
        </div>
        <Title poster className="relative z-10">
          <HubWords text="Ce rămâne după festival" />
        </Title>
        <HubHorizon className="-mx-5 -mt-12 w-[calc(100%+2.5rem)] max-w-none" />
      </section>

      <HubIn delay={650} className="relative z-10">
        <p className="max-w-[36ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/70">
          Concertele la care ai fost, cât ai stat, cel mai tare mosh și cu cine ai fost. Din pozele tale, fără cont.
        </p>
      </HubIn>

      <nav className="relative z-10 mt-6 space-y-3">
        <HubIn delay={800} className="hub-cta-wrap">
          <Link href="/wrapped" className="press btn btn-primary hub-cta">
            <HubShimmer />
            Fă-ți Wrapped-ul
          </Link>
        </HubIn>
        <HubIn delay={920}>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/mosh" className="press btn btn-quiet hub-glass">
              Mosh Mode
            </Link>
            <Link href="/crew" className="press btn btn-quiet hub-glass">
              Crew
            </Link>
          </div>
        </HubIn>
        <HubIn delay={1040}>
          <Link
            href="/wrapped?demo"
            className="press flex min-h-11 items-center justify-center text-[15px] font-semibold text-white/65 underline decoration-white/30 underline-offset-4"
          >
            Vezi un Wrapped demo
          </Link>
        </HubIn>
      </nav>

      {/* pe laptop: aplicația e pentru telefon, deci îi dăm drumul acolo */}
      <aside className="depth fixed right-8 bottom-8 z-10 hidden w-[200px] rounded-[20px] bg-[#0B1B45] p-4 text-center lg:block">
        <Qr path="/" size={168} />
        <p className="mt-3 text-[13px] leading-snug text-white/65">Merge cel mai bine pe telefon. Scanează cu camera.</p>
      </aside>
    </Screen>
  );
}
