"use client";

// „Crew-ul tău”: creezi un crew (nume opțional) sau intri cu un cod; lista crew-urilor tale (localStorage bpw.crews);
// link spre crew-ul demo. Acordul se dă abia pe /crew/CODE, pe ecranul de intrare.
// Elementul de ținut minte: exemplul de comparație (tu și un prieten pe aceeași noapte), același desen ca pe crew.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AftrLogo } from "@/components/brand/Logo";
import { Tracks } from "@/components/crew/OverlapNight";
import { type Bar, nightAxis } from "@/components/crew/overlap";
import { BottomBar, ErrorDot, Eyebrow, haptic, PrimaryButton, Screen, SecondaryButton, Title } from "@/components/wrapped/ui";
import { DEMO_CREW_CODE, myCrews, rememberCreatedCrew } from "@/lib/crew";
import { createCrew, pruneCrews } from "@/lib/crewApi";
import { OFFLINE_CODE_MSG, openCrewCode } from "@/lib/crewRoute";

// Exemplu inventat, fără artiști (Art. 9.1): minute de la 12:00 (540 = 21:00, 780 = 01:00).
const bar = (id: string, from: number, to: number, on = false): Bar => ({ id, from, to, on });
const EX_ME = [bar("a", 540, 615), bar("b", 690, 780, true), bar("c", 840, 930, true)];
const EX_FRIEND = [bar("d", 615, 675), bar("b", 690, 780, true), bar("c", 840, 930, true), bar("e", 960, 1020)];
const EX_AXIS = nightAxis({ day: 0, mine: EX_ME, theirs: EX_FRIEND, shared: [], together: 0 });

export default function CrewHome() {
  const router = useRouter();
  const [crews, setCrews] = useState<{ code: string; name: string }[]>([]);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<"" | "format" | "offline">("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"" | "not_ready" | "error">("");

  useEffect(() => {
    setCrews(myCrews()); // eslint-disable-line react-hooks/set-state-in-effect
    // crew-urile expirate/șterse ies din listă (crew_info nu le mai găsește)
    void pruneCrews().then((changed) => changed && setCrews(myCrews()));
  }, []);

  function openCode() {
    // fără net: mesaj aici, nu router.push spre pagina de eroare a browserului (CR8)
    const r = openCrewCode(code, navigator.onLine !== false);
    if ("error" in r) {
      haptic("error");
      setCodeError(r.error);
      return;
    }
    haptic();
    router.push(r.go);
  }

  async function create() {
    if (busy) return;
    haptic();
    setBusy(true);
    setStatus("");
    const r = await createCrew(name);
    if (r.status === "ok") {
      // ținut minte imediat (codul nu se pierde dacă iese); intră în el pe ecranul următor, cu acord
      rememberCreatedCrew(r.data, name);
      router.push(`/crew/${r.data}`);
      return; // rămâne „busy” până se schimbă pagina
    }
    setBusy(false);
    haptic("error");
    setStatus(r.status === "not_ready" ? "not_ready" : "error");
  }

  return (
    <Screen className="flex flex-col gap-10 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" aria-label="Acasă" className="press -m-1 p-1">
          <AftrLogo height={30} />
        </Link>
      </header>

      <div className="space-y-6">
        <Title>Crew-ul tău</Title>
        <figure className="space-y-3">
          {/* #28: „exemplu” vizibil (nu doar pentru cititorul de ecran), ca eticheta „Date demo” de pe crew-ul demo */}
          <figcaption className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-white/48">
            <span className="inline-flex h-6 items-center rounded-full px-2.5 font-semibold text-[#FD7FD2] shadow-[inset_0_0_0_1px_rgb(253_127_210/0.45)]">
              Exemplu<span className="sr-only">:</span>
            </span>
            <span>
              Tu și un prieten, pe aceeași noapte<span className="sr-only">. Seturile la care ați fost amândoi se aprind.</span>
            </span>
          </figcaption>
          <Tracks
            axis={EX_AXIS}
            rows={[
              { label: "Tu", bars: EX_ME },
              { label: "Prietenul", bars: EX_FRIEND },
            ]}
          />
        </figure>
        <p className="max-w-[36ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
          Vezi cu cine ai stat cel mai mult la festival. Fără cont: doar o poreclă și seturile la care ați fost.
        </p>
      </div>

      {crews.length > 0 && (
        <section className="space-y-3">
          <Eyebrow>Crew-urile tale</Eyebrow>
          <nav className="border-t border-white/[0.09]">
            {crews.map((c) => (
              <Link
                key={c.code}
                href={`/crew/${c.code}`}
                className="press flex min-h-14 items-center gap-3 border-b border-white/[0.09]"
              >
                <span className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.01em]">{c.name}</span>
                {c.name !== c.code && <span className="shrink-0 text-[15px] text-white/48 tabular-nums">{c.code}</span>}
              </Link>
            ))}
          </nav>
        </section>
      )}

      <section className="space-y-3">
        <Eyebrow>Crew nou</Eyebrow>
        <input
          className="field"
          value={name}
          maxLength={32}
          placeholder="Numele crew-ului (opțional)"
          aria-label="Numele crew-ului"
          onChange={(e) => setName(e.target.value)}
        />
        {status === "not_ready" && (
          <div role="alert" className="space-y-1 pt-1 text-[15px] leading-snug">
            <p className="font-semibold">Crew-urile pornesc în curând.</p>
            <p className="text-white/65">Până atunci, vezi cum arată unul în crew-ul demo.</p>
          </div>
        )}
        {status === "error" && (
          <p role="alert" className="edge flex gap-3 rounded-[20px] bg-[#0B1B45] p-4 text-[15px] leading-snug">
            <ErrorDot />
            <span>N-am putut crea crew-ul. Verifică netul și mai încearcă.</span>
          </p>
        )}
      </section>

      <section className="space-y-3">
        <Eyebrow>Ai primit un cod?</Eyebrow>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            openCode();
          }}
        >
          <input
            className="field flex-1 font-bold tracking-[0.12em] uppercase tabular-nums"
            value={code}
            maxLength={8}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="ABC234"
            aria-label="Codul crew-ului"
            aria-invalid={codeError === "format"}
            onChange={(e) => {
              setCode(e.target.value);
              setCodeError("");
            }}
          />
          <SecondaryButton type="submit" className="h-14 w-auto shrink-0 px-6">
            Intră
          </SecondaryButton>
        </form>
        {codeError && (
          <p className="text-[15px] text-white/65">
            {codeError === "offline" ? OFFLINE_CODE_MSG : "Codul are 6 caractere, de exemplu ABC234."}
          </p>
        )}
      </section>

      <Link
        href={`/crew/${DEMO_CREW_CODE}`}
        className="press flex min-h-11 items-center justify-center text-[15px] font-semibold text-white/65 underline decoration-white/30 underline-offset-4"
      >
        Vezi un crew demo
      </Link>

      <BottomBar>
        <PrimaryButton disabled={busy} onClick={create}>
          {busy ? "Creez…" : "Creează crew-ul"}
        </PrimaryButton>
      </BottomBar>
    </Screen>
  );
}
