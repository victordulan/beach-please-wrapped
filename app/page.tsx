import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-black px-6 text-center text-white">
      <p className="text-sm uppercase tracking-[0.3em] text-pink-400">Festival Wrapped 2026</p>
      <h1 className="text-5xl font-black leading-tight">Cele mai tari 5 zile ale tale, într-un story.</h1>
      <div className="flex w-full max-w-sm flex-col gap-3">
        <Link href="/wrapped" className="rounded-2xl bg-pink-500 py-5 text-xl font-black uppercase">
          Vezi-ți Wrapped-ul
        </Link>
        <Link href="/mosh" className="rounded-2xl border border-white/30 py-5 text-xl font-black uppercase">
          Mosh Mode
        </Link>
      </div>
    </main>
  );
}
