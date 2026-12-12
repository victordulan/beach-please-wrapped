import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col justify-center gap-5 bg-black p-6 text-white">
      <h1 className="mb-6 text-6xl font-black leading-none">
        Festival
        <br />
        Wrapped
      </h1>
      <Link
        href="/wrapped"
        className="rounded-2xl bg-gradient-to-r from-fuchsia-600 to-orange-500 p-6 text-center text-2xl font-black"
      >
        Vezi-ți Wrapped-ul
      </Link>
      <Link href="/mosh" className="rounded-2xl bg-zinc-900 p-6 text-center text-2xl font-black">
        Mosh Mode
      </Link>
    </main>
  );
}
