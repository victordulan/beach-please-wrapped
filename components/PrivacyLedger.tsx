"use client";

// F11 «Ce a plecat de pe telefon»: foaia cu lista locală (lib/ledger.ts), link-ul care o deschide și blocul
// «Șterge datele mele». Lista se citește doar în efecte (fără SSR → fără nepotriviri la hidratare).
// Ștergerea aduce lib/privacyDelete (cu supabase-js) abia la confirmare, deci foaia rămâne ușoară.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Eyebrow, SecondaryButton } from "@/components/wrapped/ui";
import { DEST_LABELS, fieldCount, type LedgerEntry, ledgerSummary, onLedger, readLedger } from "@/lib/ledger";

const DEST_SHORT = { claude: "Claude (AI)", supabase: "Supabase", local: "nicăieri" } as const;
const crews = (n: number) => `${n} ${n === 1 ? "crew" : "crew-uri"}`;

function time(at: number): string {
  try {
    return new Date(at).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "";
  }
}

function Row({ e, open }: { e: LedgerEntry; open: boolean }) {
  const n = fieldCount(e);
  const ai = e.kind === "ai_text" || e.kind === "ai_images";
  return (
    <details open={open} className="edge rounded-[16px] bg-white/[0.04] px-4 py-3">
      <summary className="cursor-pointer list-none">
        <p className="text-[15px] leading-snug font-semibold text-white">
          {e.label}
          {e.count > 1 && <span className="text-white/65"> ×{e.count}</span>}
        </p>
        <p className="mt-0.5 text-[13px] leading-snug text-white/55">
          {DEST_LABELS[e.dest]} · {time(e.at)} · {n} {n === 1 ? "câmp" : "câmpuri"}
          {ai && ` · ${e.photos} ${e.photos === 1 ? "poză" : "poze"}`}
        </p>
        {e.note && <p className="mt-1 text-[13px] leading-snug text-white/75">{e.note}</p>}
      </summary>
      <pre className="mt-3 max-h-[40dvh] overflow-auto rounded-[10px] bg-black/30 p-3 font-mono text-[12px] leading-[1.45] break-words whitespace-pre-wrap text-white/85">
        {JSON.stringify(e.fields, null, 2)}
      </pre>
    </details>
  );
}

/** Foaia de jos. Esc, ✕ sau o atingere pe fundal o închid. */
export function PrivacyLedgerSheet({ open, onClose, inPrivacyPage = false }: { open: boolean; onClose: () => void; inPrivacyPage?: boolean }) {
  const [rows, setRows] = useState<LedgerEntry[]>([]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    setRows(readLedger()); // eslint-disable-line react-hooks/set-state-in-effect
    const off = onLedger(() => setRows(readLedger()));
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
      // săgețile nu mută story-ul de dedesubt cât e foaia deschisă (story-ul ascultă pe window)
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") ev.stopPropagation();
    };
    document.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      off();
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  const sum = ledgerSummary(rows);
  const list = [...rows].reverse(); // cele mai noi primele
  const firstAI = list.findIndex((e) => e.dest === "claude" || e.kind === "ai_text");

  // portal: foaia stă peste tot, chiar dacă link-ul e într-un footer cu transform sau z-index propriu
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(ev) => ev.stopPropagation()}
        className="rise edge mx-auto max-h-[88dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[28px] bg-[#0B1B45] px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white"
        style={{ fontFamily: "var(--font-text), system-ui, sans-serif" }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-[22px] leading-tight font-extrabold tracking-[-0.01em]">
            Ce a plecat de pe telefon
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Închide"
            className="press btn btn-quiet h-11 w-11 shrink-0 px-0 text-[16px]"
          >
            ✕
          </button>
        </div>

        <dl className="mt-4 space-y-1 text-[15px] leading-snug">
          <div className="flex gap-2">
            <dt className="text-white/65">Poze trimise:</dt>
            <dd className="font-bold text-[#73F94C]">{sum.photos}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-white/65">Trimiteri în sesiunea asta:</dt>
            <dd className="font-bold">{sum.sends}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-white/65">Unde:</dt>
            <dd className="font-bold">{sum.dests.length ? sum.dests.map((d) => DEST_SHORT[d]).join(", ") : "nicăieri, încă"}</dd>
          </div>
        </dl>
        <p className="mt-3 text-[13px] leading-snug text-white/55">
          ‹id aleator› = 8 caractere generate pe telefon, fără nume, email sau număr. Codurile de crew, cheile și poreclele apar
          mascate.
        </p>

        <div className="mt-4 space-y-2">
          {list.length === 0 ? (
            <p className="edge rounded-[16px] bg-white/[0.04] p-4 text-[15px] text-white/75">
              Încă n-a plecat nimic de pe telefonul ăsta în tab-ul ăsta.
            </p>
          ) : (
            list.map((e, i) => <Row key={e.id} e={e} open={i === firstAI} />)
          )}
        </div>

        <p className="mt-4 text-[13px] leading-snug text-white/55">Lista stă doar pe telefonul ăsta și dispare când închizi tab-ul.</p>
        {!inPrivacyPage && (
          <>
            <a
              href="/privacy"
              target="_blank"
              rel="noopener"
              className="press mt-2 flex min-h-11 items-center text-[15px] font-semibold text-white/65 underline decoration-white/30 underline-offset-4"
            >
              Ce date folosim și cum le ștergi
            </a>
            <div className="mt-4">
              <DeleteMyData />
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Buton text care deschide foaia. La închidere, focusul revine pe el. */
export function PrivacyLedgerLink({
  className = "press flex min-h-11 w-full items-center justify-center text-[15px] font-semibold text-white/65 underline decoration-white/30 underline-offset-4",
  label = "Ce a plecat de pe telefon",
  inPrivacyPage = false,
}: {
  className?: string;
  label?: string;
  inPrivacyPage?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    btn.current?.focus();
  }, []);
  return (
    <>
      <button ref={btn} type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      <PrivacyLedgerSheet open={open} onClose={close} inPrivacyPage={inPrivacyPage} />
    </>
  );
}

type Phase =
  | { s: "idle" }
  | { s: "confirm"; n: number }
  | { s: "busy" }
  | { s: "done"; left: number; failed: number; keys: number }
  | { s: "error" };

/** Reîncărcare completă, nu router.push: id-urile ținute în memorie (cheia crew de sesiune, id-ul de rezervă) se resetează. */
function reloadHome() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- vrem intenționat reîncărcare completă
  window.location.assign("/");
}

/** «Șterge datele mele»: niciodată fără al doilea tap. */
export function DeleteMyData() {
  const [p, setP] = useState<Phase>({ s: "idle" });

  async function ask() {
    try {
      const { crewsToLeave } = await import("@/lib/privacyDelete");
      setP({ s: "confirm", n: crewsToLeave().length });
    } catch {
      setP({ s: "error" });
    }
  }

  async function run() {
    setP({ s: "busy" });
    try {
      const { deleteMyDataNow } = await import("@/lib/privacyDelete");
      const r = await deleteMyDataNow();
      setP({ s: "done", left: r.crewsLeft, failed: r.crewsFailed, keys: r.keysCleared });
    } catch {
      setP({ s: "error" });
    }
  }

  return (
    <section aria-live="polite" className="edge rounded-[20px] bg-white/[0.04] p-4">
      <Eyebrow>Șterge datele mele</Eyebrow>
      {p.s === "idle" && (
        <>
          <p className="mt-2 text-[14px] leading-snug text-white/75">
            Ieși din crew-urile tale și ștergi de pe telefon recordul de mosh, porecla, lista crew-urilor, Wrapped-ul salvat pentru
            crew și lista «Ce a plecat». Primești un id nou.
          </p>
          <SecondaryButton type="button" onClick={ask} className="mt-3">
            Șterge datele mele
          </SecondaryButton>
        </>
      )}
      {p.s === "confirm" && (
        <>
          <p className="mt-2 text-[15px] leading-snug text-white">
            Sigur? {p.n > 0 ? `Ieși din ${crews(p.n)} și pierzi` : "Pierzi"} recordul de mosh, porecla și Wrapped-ul salvat pe
            telefon. Nu se poate anula.
          </p>
          <div className="mt-3 flex gap-2">
            <SecondaryButton type="button" onClick={run} className="flex-1">
              Da, șterge
            </SecondaryButton>
            <SecondaryButton type="button" autoFocus onClick={() => setP({ s: "idle" })} className="flex-1">
              Renunț
            </SecondaryButton>
          </div>
        </>
      )}
      {p.s === "busy" && (
        <SecondaryButton type="button" disabled className="mt-3">
          Șterg…
        </SecondaryButton>
      )}
      {p.s === "done" && (
        <>
          <p className="mt-2 text-[15px] leading-snug text-white">
            Gata. {p.left > 0 ? `Am ieșit din ${crews(p.left)} și am șters` : "Am șters"} {p.keys} {p.keys === 1 ? "dată" : "date"} de
            pe telefon. Data viitoare primești un id nou.
          </p>
          {p.failed > 0 && (
            <p className="mt-2 text-[14px] leading-snug text-white/75">
              {p.failed === 1
                ? "Un crew n-a răspuns: rândul tău de acolo se șterge singur în cel mult 7 zile."
                : `${p.failed} crew-uri n-au răspuns: rândurile tale de acolo se șterg singure în cel mult 7 zile.`}
            </p>
          )}
          <SecondaryButton type="button" onClick={reloadHome} className="mt-3">
            Înapoi la început
          </SecondaryButton>
        </>
      )}
      {p.s === "error" && (
        <>
          <p className="mt-2 text-[14px] leading-snug text-white/75">N-am putut porni ștergerea. Verifică internetul și încearcă din nou.</p>
          <SecondaryButton type="button" onClick={() => setP({ s: "idle" })} className="mt-3">
            Încearcă din nou
          </SecondaryButton>
        </>
      )}
    </section>
  );
}
