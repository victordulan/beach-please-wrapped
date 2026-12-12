import Link from "next/link";
import { AftrLogo } from "@/components/brand/Logo";
import { FESTIVAL_BRAND } from "@/lib/festival";

// Hub-ul: două uși, Wrapped-ul (după festival) și Mosh Mode (live, la scenă). AFTR, ca landing-ul din /wrapped.
export default function Home() {
  return (
    <main
      className="flex min-h-dvh flex-col justify-between gap-8 px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white"
      style={{
        background: "linear-gradient(180deg, #001030 0%, #3A1260 55%, #D12696 90%, #EE43DF 100%)",
        fontFamily: "var(--font-text)",
      }}
    >
      <div className="flex items-center justify-between">
        <AftrLogo height={40} />
        <span className="rounded-full border-2 border-white/70 px-3 py-1 text-xs font-bold text-white/85">
          {FESTIVAL_BRAND.name} {FESTIVAL_BRAND.edition}
        </span>
      </div>

      <div className="space-y-4">
        <h1
          className="text-7xl leading-[0.85] font-black uppercase"
          style={{ fontFamily: "var(--font-display)", fontStretch: "62%", fontVariationSettings: '"wdth" 62' }}
        >
          Ce rămâne
          <br />
          <span className="text-[#73F94C]">după festival.</span>
        </h1>
        <p className="text-lg text-white/85">
          Wrapped-ul tău din poze și Mosh Mode live, la scenă. Fără aplicație, fără cont.
        </p>
      </div>

      <nav className="space-y-3">
        <Link
          href="/wrapped"
          className="press flex items-center justify-between rounded-full bg-[#73F94C] py-5 pr-5 pl-7 text-xl font-extrabold text-[#001030]"
        >
          Vezi-ți Wrapped-ul <span aria-hidden>→</span>
        </Link>
        <Link
          href="/mosh"
          className="press flex items-center justify-between rounded-full bg-white/15 py-5 pr-5 pl-7 text-xl font-extrabold"
        >
          Mosh Mode <span className="text-sm font-semibold text-white/70">live la scenă →</span>
        </Link>
        <Link href="/wrapped?demo" className="press block py-2 text-center text-[15px] text-white/80 underline-offset-4 hover:underline">
          Vezi un Wrapped demo
        </Link>
      </nav>
    </main>
  );
}
