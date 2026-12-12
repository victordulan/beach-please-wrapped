"use client";

// F14 „Premiile găștii”: secțiunea de pe /crew/CODE. Un tap → 4–6 premii pentru gașcă.
// Art. 9.5: la AI pleacă doar M1…Mn și cifre (lib/crewAwards toAwardStats); poreclele le pune la loc telefonul.
// Premiile calculate pe telefon apar IMEDIAT; cele scrise de AI le înlocuiesc când vin (UI-ul nu așteaptă după Claude).
// Art. 9.2: textul AI e marcat „✦ text generat cu AI”; datele demo, „exemplu · date simulate”.
// Self-contained: o eroare aici nu dărâmă pagina crew-ului (granița de mai jos randează nimic).
// Stil: doar piesele din components/wrapped/ui.tsx și clasele existente, ca să preia redesign-ul L2.
import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { displayFont, Eyebrow, haptic, SecondaryButton } from "@/components/wrapped/ui";
import { fetchCrewAwards } from "@/lib/ai/crewAwardsClient";
import { DEMO_CREW_CODE, type CrewMember } from "@/lib/crew";
import {
  applyNames,
  type Award,
  awardsKey,
  type CrewAwardsCard,
  deterministicAwards,
  mergeAwards,
  nominees,
  readAwardsCache,
  toAwardStats,
  validateAwards,
  withDemoNominee,
  writeAwardsCache,
} from "@/lib/crewAwards";
import { track } from "@/lib/events";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { buildCrewAwardsFile, SAVE_HINT, saveToPhotos, shareFiles } from "@/lib/share";

type Props = { code: string; crewName: string; crewSetLine: string | null; members: CrewMember[]; onInvite: () => void };

const hairlines = "border-t border-white/[0.09] [&>*]:border-b [&>*]:border-white/[0.09]";
const screenName = (m: CrewMember) => (m.isMe && m.nickname !== "Tu" ? `${m.nickname} (tu)` : m.nickname);

/** O eroare de randare în premii → secțiunea dispare, restul crew-ului rămâne. */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function CrewAwards(props: Props) {
  return (
    <Boundary>
      <Awards {...props} />
    </Boundary>
  );
}

/** pending = premiile de pe telefon, AI-ul încă scrie; done = cu AI; failed = AI-ul n-a răspuns; cached = din cache. */
type St = { key: string; awards: Award[]; ai: "pending" | "done" | "failed" | "cached" };

function Awards({ code, crewName, crewSetLine, members, onInvite }: Props) {
  const demo = code === DEMO_CREW_CODE;
  const all = useMemo(() => withDemoNominee(code, members ?? []), [code, members]);
  const base = useMemo(() => toAwardStats(all), [all]);
  const key = useMemo(() => (base ? awardsKey(base.stats) : ""), [base]);
  const noms = useMemo(() => nominees(all), [all]);
  const meWithout = all.some((m) => m.isMe && !m.payload);

  const [st, setSt] = useState<St | null>(null);
  const [card, setCard] = useState<{ of: Award[]; file: File | null } | null>(null);
  const [hint, setHint] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // la încărcare: premiile date deja pentru aceleași cifre, fără rețea
  useEffect(() => {
    if (!key) return;
    const cached = readAwardsCache(code, key);
    if (cached?.length) setSt({ key, awards: cached, ai: "cached" }); // eslint-disable-line react-hooks/set-state-in-effect
  }, [code, key]);

  const cur = st && st.key === key ? st : null;
  const stale = !!st && st.key !== key; // cineva și-a făcut Wrapped-ul: M-id-urile s-au mutat
  const ready = cur && cur.ai !== "pending" ? cur : null;
  const views = useMemo(() => (cur && base ? applyNames(cur.awards, base.stats, base.byId, screenName) : []), [cur, base]);
  const ai = views.some((v) => v.source === "ai");

  // PNG-ul se desenează ÎNAINTE de click: share-ul pleacă sincron din click (Safari pierde gestul după un await)
  const cardData = useMemo<CrewAwardsCard | null>(() => {
    if (!ready || !base) return null;
    return {
      festival: FESTIVAL_BRAND.name,
      crewName,
      crewSetLine,
      awards: applyNames(ready.awards, base.stats, base.byId), // pe card fără „(tu)”
      nominees: noms,
      ai: ready.awards.some((a) => a.source === "ai"),
      demo,
      nextEdition: FESTIVAL_BRAND.nextEdition,
      code,
    };
  }, [ready, base, crewName, crewSetLine, noms, demo, code]);
  useEffect(() => {
    if (!cardData || !ready) return;
    let on = true;
    const of = ready.awards;
    buildCrewAwardsFile(cardData)
      .then((file) => on && setCard({ of, file }))
      .catch(() => on && setCard({ of, file: null }));
    return () => {
      on = false;
    };
  }, [cardData, ready]);
  const cardFile = ready && card?.of === ready.awards ? card.file : undefined; // undefined = încă se desenează

  if (!base) return null;

  function give() {
    if (!base || cur?.ai === "pending") return;
    haptic();
    setHint("");
    const k = key;
    const stats = base.stats;
    const rules = deterministicAwards(stats);
    setSt({ key: k, awards: rules, ai: "pending" }); // premiile de pe telefon, imediat
    void fetchCrewAwards(stats).then((raw) => {
      const fromAi = raw ? validateAwards(raw, stats).awards : [];
      const merged = fromAi.length ? mergeAwards(fromAi, rules) : rules;
      if (fromAi.length) writeAwardsCache(code, k, merged);
      if (!alive.current) return;
      setSt((s) => (s && s.key === k ? { key: k, awards: merged, ai: fromAi.length ? "done" : "failed" } : s));
      if (fromAi.length) haptic("success");
    });
  }

  function share() {
    if (!cardFile) {
      if (cardFile === null) setHint("N-am putut desena cardul. Încearcă din nou.");
      return;
    }
    haptic();
    setHint("");
    const files = [cardFile];
    // sincron din click, fără await înainte
    void shareFiles(files, `Premiile găștii „${crewName}”. Intră și ia-ți premiul: ${location.origin}/crew/${code}`).then((r) => {
      if (r === "shared") track("story_shared");
      if (r !== "unsupported") return;
      const save = saveToPhotos(files);
      setHint(SAVE_HINT[save.via]);
      void save.then((s) => setHint(s === "downloaded" ? SAVE_HINT.download : s === "unsupported" ? SAVE_HINT.inapp : ""));
    });
  }

  function invite() {
    track("invite_click");
    onInvite();
  }

  const pending = cur?.ai === "pending";
  return (
    <section className="space-y-3" data-testid="crew-awards">
      <Eyebrow>Premiile găștii</Eyebrow>
      <p className="text-[15px] leading-snug text-white/65">AI-ul vede doar M1, M2… și cifre. Poreclele rămân pe telefonul tău.</p>
      {demo && <p className="text-[13px] font-semibold text-[#FD7FD2]">exemplu · date simulate</p>}

      {views.length > 0 && (
        <ul className={hairlines}>
          {views.map((v, i) => (
            <li key={`${v.title}-${i}`} data-testid="crew-award" className="flex min-h-16 items-center gap-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-[17px] leading-snug font-semibold tracking-[-0.01em] text-pretty">{v.title}</p>
                <p className="text-[15px] leading-snug text-pretty text-white/65">
                  <span className="text-white">{v.who}</span>: {v.reason}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="text-[32px] leading-none font-black" style={displayFont()}>
                  {v.value}
                </p>
                <p className="mt-1 text-[13px] text-white/48">{v.valueLabel}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {views.length > 0 && (
        <p className="text-[13px] leading-snug text-white/48">
          {ai
            ? "✦ text generat cu AI. Premiile sunt scrise cu AI din cifre anonime, iar poreclele le pune telefonul."
            : pending
              ? "Premii calculate pe telefon. AI-ul le scrie acum din cifre anonime."
              : "Premii calculate pe telefon din cifrele găștii."}
        </p>
      )}

      {noms.length > 0 && (
        <ul className={hairlines}>
          {noms.map((n, i) => (
            <li key={`${n}-${i}`} data-testid="crew-awards-nominee" className="flex min-h-12 items-center py-2">
              <p className="text-[15px] leading-snug text-white/65">
                <span className="font-semibold text-white">{n}</span>: Premiu în așteptare, intră cu Wrapped-ul tău
              </p>
            </li>
          ))}
        </ul>
      )}
      {meWithout && <p className="text-[15px] leading-snug text-white/65">Tu nu ești încă în premii: fă-ți Wrapped-ul.</p>}

      <div className="space-y-2 pt-1">
        {ready && !stale ? (
          <SecondaryButton data-testid="crew-awards-share" onClick={share} disabled={cardFile === undefined} aria-busy={cardFile === undefined}>
            Distribuie premiile
          </SecondaryButton>
        ) : (
          <SecondaryButton data-testid="crew-awards-give" onClick={give} disabled={pending} aria-busy={pending}>
            {pending ? "Juriul deliberează…" : stale ? "Refă premiile" : "Dă premiile găștii"}
          </SecondaryButton>
        )}
        {ready?.ai === "failed" && (
          <button type="button" onClick={give} className="press flex min-h-11 w-full items-center justify-center text-[15px] font-semibold text-white/65">
            Încearcă din nou cu AI
          </button>
        )}
        {noms.length > 0 && <SecondaryButton onClick={invite}>Trimite-le invitația</SecondaryButton>}
        {hint && (
          <p role="status" className="text-center text-[13px] text-white/65">
            {hint}
          </p>
        )}
        <a
          data-testid="crew-awards-presale"
          href={FESTIVAL_BRAND.presaleUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("presale_click")}
          className="press flex min-h-11 items-center justify-center text-[15px] font-semibold text-white/65 underline decoration-white/30 underline-offset-4"
        >
          Presale {FESTIVAL_BRAND.nextEdition} pentru toată gașca
        </a>
      </div>
    </section>
  );
}
