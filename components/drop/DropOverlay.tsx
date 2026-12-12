"use client";

// THE DROP (F1): interfața drop-ului pe telefon. Funcțională, pe piesele comune (ui.tsx); L2 o poate restiliza liber,
// păstrând `data-drop-layer`, handler-ele onJoin / onClose și textele.
// - n-a intrat încă: banner jos, cu „Intră în drop” (pe iPhone, tap-ul cere și permisiunea senzorului);
// - intrat: tot ecranul: anunț, 3-2-1, „SARI!” (un singur flash, niciodată stroboscop, fără flash la reduce motion),
//   scorul live, apoi rezultatul tău și al sălii.
import { useEffect, useRef } from "react";
import { BRAND } from "@/lib/brand";
import { displayFont, Eyebrow, PrimaryButton, SecondaryButton } from "@/components/wrapped/ui";
import { formatReaction } from "@/lib/mosh/drop";
import type { DropOutcome, DropView } from "@/lib/mosh/dropPhone";
import { sponsorFor, sponsorLine } from "@/lib/sponsor";

let flashedId: string | null = null; // un singur flash pe drop, chiar dacă stratul se remontează

function reflexLine(o: DropOutcome): string {
  if (o.late) return "Ai intrat după zero: reflexul nu se măsoară.";
  if (o.reactionMs === null) return "Reflex: n-am prins o săritură clară.";
  if (o.reactionMs < 0) return `Ai sărit cu ${formatReaction(-o.reactionMs)} înainte de zero.`;
  return `Reflex ${formatReaction(o.reactionMs)}`;
}

function Banner({ v, onJoin, onClose }: { v: DropView; onJoin: () => void; onClose: () => void }) {
  const sponsor = sponsorLine(sponsorFor(v.sponsorId));
  const when = v.stage === "announce" || v.stage === "count" ? `În ${v.count} s` : "A început";
  return (
    <div
      data-drop-layer={v.stage ?? ""}
      role="dialog"
      aria-label="Drop-ul nopții"
      className="material fixed inset-x-0 bottom-0 z-[60] border-t border-white/[0.09] px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-white"
    >
      <div className="mx-auto w-full max-w-[400px]">
        <div className="flex items-baseline justify-between gap-3">
          <Eyebrow accent>Drop-ul nopții{v.qa ? " · test" : ""}</Eyebrow>
          <span className="text-[22px] font-black tabular-nums" style={displayFont(62)}>
            {when}
          </span>
        </div>
        <p className="mt-1 text-[15px] text-white/65">{sponsor}</p>
        {v.arm === "need-tap" && (
          <>
            <p className="mt-3 text-[15px]">Toată sala sare la zero. Ține telefonul în mână.</p>
            <PrimaryButton className="mt-3 w-full" onClick={onJoin}>
              Intră în drop
            </PrimaryButton>
            <button type="button" className="mt-2 w-full py-2 text-[15px] text-white/65 underline-offset-4 hover:underline" onClick={onClose}>
              Nu acum
            </button>
          </>
        )}
        {v.arm === "asking" && <p className="mt-3 text-[15px]">Apasă „Permite”, ca să-ți măsurăm săritura.</p>}
        {v.arm === "denied" && (
          <>
            <p className="mt-3 text-[15px]">Fără acces la senzor nu-ți putem măsura săritura. Urmărește proiectorul.</p>
            <SecondaryButton className="mt-3 w-full" onClick={onClose}>
              Închide
            </SecondaryButton>
          </>
        )}
      </div>
    </div>
  );
}

function Result({ v }: { v: DropView }) {
  const o = v.outcome;
  if (v.abandoned) return <p className="text-[20px]">Ai ieșit din drop. N-am trimis nimic.</p>;
  if (!o) return <p className="text-[20px]">N-am prins mișcare în drop.</p>;
  const s = v.summary;
  return (
    <div className="flex flex-col items-center gap-2">
      <Eyebrow>Drop-ul tău</Eyebrow>
      <p className="text-[132px] leading-[0.9] font-black tabular-nums" style={displayFont(62)}>
        {o.score}
      </p>
      <p className="text-[15px] text-white/65">din 100</p>
      {v.place && (
        <p className="mt-2 text-[28px] font-black uppercase" style={displayFont(75)}>
          Locul {v.place.place} din {v.place.of}
        </p>
      )}
      <p className="text-[17px]">{reflexLine(o)}</p>
      {s && (
        <>
          <p className="mt-2 text-[17px] text-white/80">
            {s.jumped} din {s.phones} au sărit{s.syncPct !== null ? ` · sincron ${s.syncPct}%` : ""}
          </p>
          {s.fastest && (
            <p className="text-[17px] text-white/80">
              Cel mai rapid: {s.fastest.nickname}, {formatReaction(s.fastest.ms)}
            </p>
          )}
        </>
      )}
      {!s && !v.noRoom && (
        <p className="mt-2 text-[17px] text-white/80">
          Se numără sala…{" "}
          {v.sent === "sent" ? "Rezultatul tău a ajuns la proiector." : v.sent === "failed" ? "Rezultatul tău n-a plecat (net slab)." : ""}
        </p>
      )}
      {!s && v.noRoom && <p className="mt-2 text-[17px] text-white/80">Rezultatul sălii n-a ajuns. Uită-te pe proiector.</p>}
    </div>
  );
}

function FullScreen({ v, onClose }: { v: DropView; onClose: () => void }) {
  const sponsor = sponsorLine(sponsorFor(v.sponsorId));
  const before = v.stage === "announce" || v.stage === "count";
  const go = v.stage === "go" && !v.finished;
  const measuring = v.stage === "measure" && !v.finished;
  return (
    <div
      data-drop-layer={v.stage ?? ""}
      role="dialog"
      aria-label="Drop-ul nopții"
      className="fixed inset-0 z-[60] flex flex-col items-center justify-between px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-white"
      style={{ background: BRAND.night, fontFamily: "var(--font-text), system-ui, sans-serif" }}
    >
      <div className="flex flex-col items-center gap-1">
        <Eyebrow accent>Drop-ul nopții{v.qa ? " · test" : ""}</Eyebrow>
        <p className="text-[15px] text-white/65">{sponsor}</p>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        {before && (
          <>
            <p
              className={`${v.stage === "count" ? "text-[min(62vw,46vh)]" : "text-[min(40vw,30vh)]"} leading-[0.85] font-black tabular-nums`}
              style={displayFont(62)}
              aria-live="off"
            >
              {v.count}
            </p>
            <p className="text-[22px] font-black uppercase" style={displayFont(75)}>
              Jos toată lumea. La zero sari.
            </p>
          </>
        )}
        {go && (
          <p className="text-[min(34vw,26vh)] leading-[0.85] font-black uppercase" style={{ ...displayFont(62), color: BRAND.lime }}>
            SARI!
          </p>
        )}
        {measuring && (
          <>
            <p className="text-[min(48vw,36vh)] leading-[0.85] font-black tabular-nums" style={displayFont(62)}>
              {v.score}
            </p>
            <p className="text-[22px] font-black uppercase" style={displayFont(75)}>
              Mai ține {v.count} s
            </p>
            {v.late && <p className="text-[15px] text-white/65">Ai intrat după zero: măsurăm doar săritura.</p>}
          </>
        )}
        {v.finished && <Result v={v} />}
      </div>

      <div className="w-full max-w-[400px]">
        {v.finished ? (
          <SecondaryButton className="w-full" onClick={onClose}>
            Înapoi
          </SecondaryButton>
        ) : before ? (
          <SecondaryButton className="w-full" onClick={onClose}>
            Renunț
          </SecondaryButton>
        ) : null}
      </div>
    </div>
  );
}

export default function DropOverlay({ v, onJoin, onClose }: { v: DropView; onJoin: () => void; onClose: () => void }) {
  const flashRef = useRef<HTMLDivElement>(null);
  const armed = v.arm === "armed"; // cine n-a intrat (sau n-a dat voie la senzor) vede doar bannerul, fără flash

  // un singur flash la GO, o dată pe drop; cu „reduce motion” deloc (rămâne doar „SARI!” în lime)
  useEffect(() => {
    if (!v.flash || !armed || v.stage !== "go" || flashedId === v.flash) return;
    flashedId = v.flash;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    flashRef.current?.animate?.([{ opacity: 0 }, { opacity: 0.9, offset: 0.15 }, { opacity: 0 }], {
      duration: 450,
      easing: "ease-out",
    });
  }, [v.flash, v.stage, armed]);

  // primele ≤ 300 ms: încă ascultăm senzorul. Telefoanele din pit trec direct pe tot ecranul, fără banner intermediar.
  if (v.arm === "probing") return null;
  return (
    <>
      {armed ? <FullScreen v={v} onClose={onClose} /> : <Banner v={v} onJoin={onJoin} onClose={onClose} />}
      <div ref={flashRef} aria-hidden className="pointer-events-none fixed inset-0 z-[70] opacity-0" style={{ background: BRAND.white }} />
    </>
  );
}
