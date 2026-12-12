"use client";

// Eroarea de senzor din Mosh Mode: ce s-a întâmplat, ce faci acum, și QR-ul spre /mosh pentru telefon.
import Qr from "@/components/Qr";
import { ErrorDot, SecondaryButton } from "@/components/wrapped/ui";

export type SensorErrorKind = "denied" | "no-sensor";

export function SensorError({ kind }: { kind: SensorErrorKind }) {
  return (
    <div role="alert" className="rise edge rounded-[20px] bg-[#0B1B45] p-4">
      <div className="flex gap-3">
        <ErrorDot />
        <div className="min-w-0">
          {kind === "denied" ? (
            <>
              <p className="text-[17px] font-semibold tracking-[-0.01em]">N-avem acces la senzorul de mișcare.</p>
              {/* #31 M2/M7: comutatorul din Setări → Safari a dispărut din iOS 13; iOS întreabă din nou după reîncărcare */}
              <p className="mt-1 text-[15px] leading-snug text-pretty text-white/65">
                Ai apăsat „Nu permite”. Reîncarcă pagina, apasă din nou „Intru în pit” și alege „Permite”. Dacă întrebarea
                nu mai apare, închide tab-ul din Safari și redeschide linkul.
              </p>
              <SecondaryButton type="button" onClick={() => location.reload()} className="mt-3 h-11 w-auto px-5">
                Reîncarcă pagina
              </SecondaryButton>
            </>
          ) : (
            <p className="text-[17px] font-semibold tracking-[-0.01em]">Dispozitivul ăsta nu are senzor de mișcare.</p>
          )}
        </div>
      </div>
      {/* Safari pe desktop ajunge tot la „denied” (are requestPermission, dar nu are senzor) */}
      <div className="mt-4 flex items-center gap-4 border-t border-white/[0.09] pt-4">
        <Qr path="/mosh" size={128} className="shrink-0 bg-white p-1" />
        <p className="text-[15px] leading-snug text-white/65">Deschide pe telefon: scanează codul cu camera.</p>
      </div>
    </div>
  );
}
