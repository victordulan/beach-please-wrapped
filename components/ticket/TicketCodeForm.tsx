"use client";

// Codul scris de mână (J1, T4…), pentru cine nu poate scana QR-ul de pe cartonaș sau a ajuns pe un link stricat.
// Aceleași primitive și clase ca ecranul de alegere din /wrapped (L2 îl poate restiliza odată cu restul).
import Link from "next/link";
import { useState } from "react";
import { AftrLogo } from "@/components/brand/Logo";
import { ErrorDot, Eyebrow, haptic, PrimaryButton, Screen, SecondaryButton, Title } from "@/components/wrapped/ui";
import { SIMULATED_LABEL } from "@/lib/ticketWrapped";

export default function TicketCodeForm({
  festivalName,
  error,
  importError = "",
  onSubmit,
  onImport,
  onSimulation,
  fromPit = false,
}: {
  festivalName: string;
  error: string;
  /** B: eroarea importului (fișier invalid), afișată lângă import, nu pe câmpul de cod */
  importError?: string;
  onSubmit: (code: string) => void;
  /** B: textul fișierului JSON ales (sesiunea exportată de aplicația iOS AFTR). Se citește local, nu pleacă nicăieri. */
  onImport?: (text: string, size: number) => void;
  /** B: exemplul local „Simulare GPS” (traseu fictiv), fără fișier și fără localizare. */
  onSimulation?: () => void;
  /**
   * B (coordonator, 04:00): venit din pit cu „Vezi scorul în Wrapped” (/bilet?sesiune=…, fără cod). Juratul n-are
   * cartonaș și n-a folosit Mod festival: simularea GPS devine butonul principal, cu scorul lui pe cardul Mosh.
   */
  fromPit?: boolean;
}) {
  const [code, setCode] = useState("");
  const pit = fromPit && !!onSimulation;
  const simButton = (primary: boolean) =>
    onSimulation && (
      <button
        type="button"
        className={`press btn ${primary ? "btn-primary" : "btn-quiet"}`}
        onClick={() => {
          haptic();
          onSimulation();
        }}
      >
        Simulare GPS (exemplu)
      </button>
    );
  return (
    <Screen className="flex flex-col justify-between gap-8 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" aria-label="Înapoi la început" className="press -m-2 rounded-xl p-2">
          <AftrLogo height={30} />
        </Link>
        <p className="text-[13px] font-semibold text-white/48">{festivalName}</p>
      </header>

      {pit ? (
        <div className="space-y-6">
          <div className="space-y-3">
            <Eyebrow accent>Scorul din pit e gata</Eyebrow>
            <Title poster>Vezi-l în Wrapped</Title>
          </div>
          <p className="max-w-[36ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
            N-ai cartonaș și n-ai folosit Mod festival? Pornește simularea GPS: o seară de exemplu, marcată ca simulare,
            cu <b className="font-semibold text-white">scorul tău din pit</b> pe cardul Mosh.
          </p>
          {simButton(true)}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            <Eyebrow accent>Wrapped din bilet · {SIMULATED_LABEL}</Eyebrow>
            <Title poster>Ai un cartonaș?</Title>
          </div>
          <p className="max-w-[36ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
            Scrie codul de pe el, de exemplu J1. Îți arătăm Wrapped-ul făcut din scanările brățării.{" "}
            <b className="font-semibold text-white">Fără poze, fără aplicație.</b>
          </p>
        </div>
      )}

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          haptic();
          onSubmit(code);
        }}
      >
        {error && (
          <p role="alert" className="rise edge flex gap-3 rounded-[20px] bg-[#0B1B45] p-4 text-[15px] leading-snug">
            <ErrorDot />
            <span>{error}</span>
          </p>
        )}
        <label className="block space-y-2">
          <span className="label">{pit ? "Ai un cartonaș? Codul de pe el" : "Codul de pe cartonaș"}</span>
          <input
            className="field uppercase tabular-nums"
            value={code}
            onChange={(e) => setCode(e.target.value.slice(0, 16))}
            placeholder="J1"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            maxLength={16}
            aria-invalid={error ? true : undefined}
          />
        </label>
        {pit ? (
          <SecondaryButton type="submit" disabled={!code.trim()}>
            Vezi Wrapped-ul
          </SecondaryButton>
        ) : (
          <PrimaryButton type="submit" disabled={!code.trim()}>
            Vezi Wrapped-ul
          </PrimaryButton>
        )}
        <Link href="/wrapped" className="press btn btn-quiet">
          Fă-l din pozele mele
        </Link>
        <p className="pt-1 text-[13px] leading-snug text-white/48">
          Cartonașele sunt bilete simulate pentru demo: datele nu sunt ale nimănui.
        </p>
        {(onImport || onSimulation) && (
          <div className="space-y-3 border-t border-white/[0.09] pt-4">
            <p className="label">Ai folosit „Mod festival” pe iPhone?</p>
            {onImport && (
              <label className="press btn btn-quiet cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white">
                Importă sesiunea AFTR
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return; // import anulat
                    haptic();
                    if (f.size > 1024 * 1024) return onImport("", f.size); // prea mare: nici nu-l citim
                    f.text().then(
                      (t) => onImport(t, f.size),
                      () => onImport("", f.size),
                    );
                  }}
                />
              </label>
            )}
            {!pit && simButton(false)}
            {importError && (
              <p role="alert" className="flex items-start gap-2 text-[15px] leading-snug text-white">
                <ErrorDot />
                <span>{importError}</span>
              </p>
            )}
            <p className="text-[13px] leading-snug text-white/48">
              Fișierul se citește doar pe telefonul ăsta: nu se trimite nicăieri și nu e o dovadă de prezență.
            </p>
          </div>
        )}
      </form>
    </Screen>
  );
}
