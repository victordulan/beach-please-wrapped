"use client";

// B2: previzualizarea „Timp pe scene”, înainte de poveste: sesiunea AFTR importată (Estimare GPS / Simulare GPS).
// Totalurile, proporțiile și, la cerere, intrările și ieșirile. Fără „exact”: sunt estimări din intervale.
// Aceleași primitive ca ecranele din /bilet. Importul nu părăsește telefonul; „Elimină sesiunea” o uită.
import Link from "next/link";
import { AftrLogo } from "@/components/brand/Logo";
import { Eyebrow, haptic, PrimaryButton, Screen, Title } from "@/components/wrapped/ui";
import type { StageView } from "@/lib/stageView";

export default function StagePreview({
  view,
  festivalName,
  onStart,
  onRemove,
}: {
  view: StageView;
  festivalName: string;
  /** lipsă = fără poveste (zona de test nu e festivalul: doar rezumatul) */
  onStart?: () => void;
  onRemove: () => void;
}) {
  return (
    <Screen className="flex flex-col justify-between gap-8 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" aria-label="Înapoi la început" className="press -m-2 rounded-xl p-2">
          <AftrLogo height={30} />
        </Link>
        <p className="text-[13px] font-semibold text-white/48">{festivalName}</p>
      </header>

      <div className="space-y-6">
        <div className="space-y-3">
          <Eyebrow accent>{view.sourceLabel}</Eyebrow>
          <Title poster>Timp pe scene</Title>
        </div>
        <p className="max-w-[36ch] text-[17px] leading-[1.4] tracking-[-0.01em] text-pretty text-white/65">
          {view.summary}
        </p>
        <StageTimeTable view={view} />
      </div>

      <div className="space-y-3">
        {onStart ? (
          <PrimaryButton
            onClick={() => {
              haptic();
              onStart();
            }}
          >
            Vezi Wrapped-ul
          </PrimaryButton>
        ) : (
          <p className="text-[15px] leading-snug text-white/65">
            Zona de test nu e un festival: fără program, artiști sau brățară. Rezumatul de mai sus e tot ce măsurăm.
          </p>
        )}
        <button
          type="button"
          className="press btn btn-quiet"
          onClick={() => {
            haptic();
            onRemove();
          }}
        >
          Elimină sesiunea
        </button>
        {view.privacy && <p className="pt-1 text-[13px] leading-snug text-white/48">{view.privacy}</p>}
      </div>
    </Screen>
  );
}

/** Tabelul „Timp pe scene”: totalul, o bară pe scenă și, la cerere, intrările și ieșirile. Refolosit în TicketIntro. */
export function StageTimeTable({ view }: { view: StageView }) {
  return (
    <section className="edge rounded-[20px] bg-[#0B1B45]" aria-label="Timp pe scene">
      <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-2">
        <span className="label">Timp pe scene</span>
        <span className="text-[15px] font-semibold tabular-nums">{view.totalLabel}</span>
      </div>
      <ul>
        {view.rows.map((r) => (
          <li key={r.name} className="border-t border-white/[0.09] px-4 py-3">
            <div className="flex items-center justify-between gap-3 text-[15px]">
              <span className={r.top ? "font-semibold" : ""}>{r.name}</span>
              <span className="text-white/65 tabular-nums">{r.label}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]" aria-hidden>
              <div className="h-full rounded-full bg-white/70" style={{ width: `${Math.round(r.share * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {view.note && <p className="border-t border-white/[0.09] px-4 py-3 text-[13px] leading-snug text-white/48">{view.note}</p>}
      {view.visits.length > 0 && (
        <details className="border-t border-white/[0.09] px-4 py-3 text-[15px]">
          <summary className="cursor-pointer font-semibold text-white/80">Intrări și ieșiri ({view.visits.length})</summary>
          <ul className="mt-2 space-y-1">
            {view.visits.map((v, k) => (
              <li key={k} className="flex justify-between gap-3 text-white/65 tabular-nums">
                <span className="min-w-0 truncate">
                  {v.day} · {v.stage}
                </span>
                <span className="shrink-0">
                  {v.from} → {v.to}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
