"use client";

// Pagina unui crew: intrarea (cu acord, Art. 9.5), apoi „Cu cine ai stat cel mai mult” (cifra mare + nopțile voastre
// pe program, components/crew/OverlapNight), recordurile, membrii, invitația. DEMO42 merge fără rețea (lib/crewDemo.ts).
// Numele artiștilor vin din program (data/), nu din cod (Art. 9.1).
// Fără animație de intrare pe ecran: cardul de sus avea .rise (opacitate 0 → 1) și, prins de un cadru pictat înainte să
// se termine animația (tab în fundal, hidratare lentă pe telefon, previzualizare ascunsă), rămânea estompat.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Qr from "@/components/Qr";
import { OverlapNight } from "@/components/crew/OverlapNight";
import { BottomBar, Check, displayFont, ErrorDot, Eyebrow, haptic, PrimaryButton, Screen, SecondaryButton, Title } from "@/components/wrapped/ui";
import { PERSONAS } from "@/lib/ai/personas";
import {
  type CrewData,
  crewHighlights,
  type CrewMember,
  type CrewPayload,
  DEMO_CREW_CODE,
  expiryLabel,
  fmtDuration,
  forgetCrew,
  isCrewCode,
  isMyCrew,
  isNewCrew,
  membersLabel,
  normalizeCrewCode,
  plural,
  rankCompanions,
  rememberCreatedCrew,
  rememberCrew,
  setsTogether,
  topCompanion,
  topSetLine,
} from "@/lib/crew";
import {
  getCrew,
  joinCrew,
  leaveAndForget,
  loadMyPayload,
  loadNickname,
  realPayload,
  saveNickname,
  setPendingCrew,
} from "@/lib/crewApi";
import { demoCrewData } from "@/lib/crewDemo";
import { slotById } from "@/lib/timetable";

type View =
  | { kind: "loading" }
  | { kind: "not_ready" }
  | { kind: "not_found" }
  | { kind: "error" }
  | { kind: "crew"; data: CrewData; demo: boolean };

const REFRESH_MS = 15_000;
/** /mosh citește cheia asta și preselectează crew-ul (dacă e în myCrews()). */
const MOSH_CREW_KEY = "bpw.moshCrew";
const who = (m: CrewMember) => (m.isMe ? "Tu" : m.nickname);
const crewTitle = (d: CrewData) => d.name ?? `Crew ${d.code}`;
const shell =
  "flex flex-col gap-10 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(9rem+env(safe-area-inset-bottom))]";
const hairlines = "border-t border-white/[0.09] [&>*]:border-b [&>*]:border-white/[0.09]";

const readLocal = () => ({ real: realPayload(), demo: loadMyPayload()?.demo === true });

/** Un „%” stricat în URL nu dărâmă pagina: devine un cod invalid. */
function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return "";
  }
}

/** Membrii: non-membrii primesc lista goală de la server, deci numărul vine din crew_info (memberCount). */
const memberCount = (d: CrewData) => d.memberCount ?? d.members.length;

/** „dispare în 6 zile” (expiryLabel din lib/crew): după expires_at crew-ul nu mai e vizibil. Litera mică: vine după virgulă. */
function expiresIn(expiresAt: string | null): string | null {
  const s = expiryLabel(expiresAt);
  return s ? s[0].toLowerCase() + s.slice(1) : null;
}

const sentence = (parts: (string | null | false)[]) => {
  const s = parts.filter(Boolean).join(", ");
  return s ? s[0].toUpperCase() + s.slice(1) : "";
};

export default function CrewView({ code: raw }: { code: string }) {
  const code = normalizeCrewCode(safeDecode(raw));
  const demo = code === DEMO_CREW_CODE;
  const [view, setView] = useState<View>(() => (demo ? { kind: "crew", data: demoCrewData(), demo: true } : { kind: "loading" }));
  // Wrapped-ul de pe telefon: doar cel real intră într-un crew real; cel demo nu pleacă nicăieri.
  const [local, setLocal] = useState<{ real: CrewPayload | null; demo: boolean }>({ real: null, demo: false });
  const synced = useRef(false);

  const load = useCallback(async () => {
    if (demo) return;
    if (!isCrewCode(code)) {
      setView({ kind: "not_found" });
      return;
    }
    const r = await getCrew(code);
    if (r.status === "ok") {
      const me = r.data.members.find((m) => m.isMe);
      if (me) rememberCrew(code, r.data.name, r.data.expiresAt);
      else if (isNewCrew(code)) rememberCreatedCrew(code, r.data.name, r.data.expiresAt); // l-am creat, încă n-am intrat
      else if (isMyCrew(code)) forgetCrew(code); // nu mai sunt membru (am ieșit de pe alt ecran / a expirat)
      // Autoreparare, o dată: dacă pe server am alt payload decât Wrapped-ul REAL de pe telefon, îl trimitem din nou.
      const real = realPayload();
      if (me && real && !synced.current && JSON.stringify(me.payload) !== JSON.stringify(real)) {
        synced.current = true;
        void joinCrew(code, loadNickname() || me.nickname, real);
      }
      setView({ kind: "crew", data: r.data, demo: false });
    } else if (r.status === "not_found") {
      forgetCrew(code);
      setView({ kind: "not_found" });
    } else {
      // la reîmprospătare, o eroare de rețea nu șterge ce e deja pe ecran
      setView((v) => (v.kind === "crew" ? v : { kind: r.status === "not_ready" ? "not_ready" : "error" }));
    }
  }, [code, demo]);

  useEffect(() => {
    setLocal(readLocal()); // eslint-disable-line react-hooks/set-state-in-effect
    void load();
    if (demo) return;
    // se actualizează singur cât timp ecranul e deschis (prietenii intră din QR în timpul demo-ului)
    const t = setInterval(() => document.visibilityState === "visible" && void load(), REFRESH_MS);
    const onVis = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load, demo]);

  if (view.kind === "loading") return <Loading />;
  if (view.kind === "not_ready")
    return (
      <StateScreen title="Crew-urile pornesc în curând" text="Până atunci, vezi cum arată un crew, cu date demo.">
        <Link href={`/crew/${DEMO_CREW_CODE}`} className="press btn btn-quiet">
          Vezi crew-ul demo
        </Link>
      </StateScreen>
    );
  if (view.kind === "not_found")
    return (
      <StateScreen
        title="Crew-ul ăsta nu există"
        text={`Codul ${code || "ăsta"} nu e bun sau crew-ul a expirat (un crew nu mai e vizibil după 7 zile).`}
      >
        <Link href="/crew" className="press btn btn-quiet">
          Înapoi la crew-uri
        </Link>
      </StateScreen>
    );
  if (view.kind === "error")
    return (
      <StateScreen title="N-am putut încărca crew-ul" text="Verifică netul și încearcă din nou." error>
        <SecondaryButton onClick={() => void load()}>Încearcă din nou</SecondaryButton>
      </StateScreen>
    );

  // Non-membrii primesc de la server lista goală de membri: ajung tot aici, pe ecranul de intrare.
  const me = view.data.members.find((m) => m.isMe);
  if (!me)
    return (
      <JoinScreen
        data={view.data}
        wrapped={local.real ? "real" : local.demo ? "demo" : "none"}
        onJoined={() => {
          setLocal(readLocal());
          void load();
        }}
      />
    );
  return <CrewScreen data={view.data} demo={view.demo} myPayload={me.payload ?? local.real} />;
}

// ── Ecranul de intrare: ce vede crew-ul, cât rămâne vizibil, acordul ─────────────────────────────────

const SHARED = [
  "Porecla ta",
  "Seturile la care ai fost și câte minute ai stat",
  "Scorul tău maxim din Mosh Mode",
  "Câte zile ai fost și ora ultimei poze",
  "Tipul tău de festivalier",
];

/** wrapped: ce Wrapped e pe telefon. „demo” nu intră niciodată într-un crew real → îi cerem Wrapped-ul real. */
function JoinScreen({ data, wrapped, onJoined }: { data: CrewData; wrapped: "real" | "demo" | "none"; onJoined: () => void }) {
  const router = useRouter();
  const [nick, setNick] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created] = useState(() => isNewCrew(data.code)); // creatorul: nu „te-a invitat cineva”
  useEffect(() => setNick(loadNickname()), []); // eslint-disable-line react-hooks/set-state-in-effect

  const ready = consent && nick.trim().length > 0 && !busy;

  /** Cu Wrapped demo: după acord, codul așteaptă Wrapped-ul real; /wrapped intră în fundal când e gata. */
  function makeWrapped() {
    if (!ready) return;
    haptic();
    saveNickname(nick);
    setPendingCrew(data.code);
    router.push(`/wrapped?crew=${data.code}`);
  }

  async function join() {
    if (!ready) return;
    haptic();
    setBusy(true);
    setError("");
    saveNickname(nick);
    // doar Wrapped-ul real pleacă; demo sau nimic → doar porecla ({})
    const r = await joinCrew(data.code, nick, wrapped === "real" ? realPayload() : null);
    setBusy(false);
    if (r.status === "ok") {
      haptic("success");
      rememberCrew(data.code, data.name, data.expiresAt);
      onJoined();
      return;
    }
    if (r.status === "not_found") forgetCrew(data.code);
    haptic("error");
    setError(
      r.status === "full"
        ? "Crew-ul e plin: are deja 30 de membri."
        : r.status === "not_found"
          ? "Crew-ul ăsta nu mai există (a expirat)."
          : r.status === "not_ready"
            ? "Crew-urile pornesc în curând. Încearcă puțin mai târziu."
            : "N-am putut intra. Verifică netul și mai încearcă.",
    );
  }

  const count = memberCount(data);
  return (
    <Screen className={shell}>
      <Header />
      <div className="space-y-3">
        <Eyebrow>{created ? "Crew-ul tău nou" : "Te-a invitat cineva în crew-ul"}</Eyebrow>
        <Title>{crewTitle(data)}</Title>
        <p className="text-[15px] text-white/48 tabular-nums">
          {sentence([count > 0 && membersLabel(count), expiresIn(data.expiresAt)])}
        </p>
      </div>

      <section className="space-y-3">
        <Eyebrow>Ce vede crew-ul despre tine</Eyebrow>
        <ul className={hairlines}>
          {SHARED.map((s) => (
            <li key={s} className="flex min-h-12 items-center gap-3 py-2 text-[17px] tracking-[-0.01em]">
              <Tick />
              {s}
            </li>
          ))}
        </ul>
        <p className="text-[15px] leading-snug text-white/65">
          Nu vede pozele tale, numele tău real sau telefonul tău. Crew-ul nu mai e vizibil după 7 zile, iar „Ieși din
          crew” îți șterge rândul oricând.
        </p>
      </section>

      <div className="space-y-5">
        <label className="block">
          <span className="label mb-2 block">Porecla ta</span>
          <input
            className="field"
            value={nick}
            maxLength={16}
            autoComplete="nickname"
            placeholder="ex. Ana de la gard"
            onChange={(e) => setNick(e.target.value)}
          />
        </label>
        <label className="press flex min-h-11 cursor-pointer items-start gap-3 py-1">
          <input type="checkbox" className="sr-only" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <Check on={consent} />
          <span className="text-[15px] leading-snug">
            Sunt de acord ca membrii crew-ului să vadă datele de mai sus. Crew-ul nu mai e vizibil după 7 zile. La
            „Premiile găștii”, cifrele mele pleacă la AI fără poreclă.
          </span>
        </label>
        {wrapped === "none" && (
          <p className="text-[15px] leading-snug text-white/48">
            Încă n-ai Wrapped pe telefonul ăsta: intri cu porecla, iar seturile apar după ce ți-l faci.
          </p>
        )}
        {wrapped === "demo" && (
          <div className="space-y-1">
            <p className="text-[17px] font-semibold tracking-[-0.01em]">Fă-ți Wrapped-ul ca să intri în comparație</p>
            <p className="text-[15px] leading-snug text-white/65">
              Pe telefonul ăsta e doar Wrapped-ul demo, iar datele demo nu intră într-un crew real. Fă-ți Wrapped-ul din
              pozele tale și intri automat, cu acordul de mai sus.
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="edge flex gap-3 rounded-[20px] bg-[#0B1B45] p-4 text-[15px] leading-snug">
            <ErrorDot />
            <span>{error}</span>
          </p>
        )}
      </div>

      <BottomBar>
        {wrapped === "demo" ? (
          <>
            <PrimaryButton disabled={!ready} onClick={makeWrapped}>
              Fă-ți Wrapped-ul
            </PrimaryButton>
            <button
              type="button"
              disabled={!ready}
              onClick={join}
              className="press mt-1 flex min-h-11 w-full items-center justify-center text-[15px] font-semibold text-white/65 disabled:opacity-40"
            >
              {busy ? "Intru…" : "Intră doar cu porecla"}
            </button>
          </>
        ) : (
          <>
            <PrimaryButton disabled={!ready} onClick={join}>
              {busy ? "Intru…" : "Intră în crew"}
            </PrimaryButton>
            <Link href="/crew" className="press mt-1 flex min-h-11 items-center justify-center text-[15px] font-semibold text-white/65">
              Nu acum
            </Link>
          </>
        )}
      </BottomBar>
    </Screen>
  );
}

// ── Crew-ul: cu cine ai stat cel mai mult, recordurile, membrii, invitația ──────────────────────────

function CrewScreen({ data, demo, myPayload }: { data: CrewData; demo: boolean; myPayload: CrewPayload | null }) {
  const router = useRouter();
  const ranked = useMemo(() => rankCompanions(myPayload, data.members), [myPayload, data.members]);
  // eu intru în recorduri cu payload-ul de pe telefon dacă serverul încă nu-l are
  const members = useMemo(() => data.members.map((m) => (m.isMe ? { ...m, payload: myPayload } : m)), [data.members, myPayload]);
  const h = useMemo(() => crewHighlights(members), [members]);
  const [hint, setHint] = useState("");
  const [leaving, setLeaving] = useState(false);
  const inviteIsPrimary = !demo && !!myPayload; // atunci „Invită” e butonul lime de jos

  async function invite() {
    haptic();
    const url = `${location.origin}/crew/${data.code}`;
    const text = `Intră în crew-ul meu „${crewTitle(data)}”: vedem cu cine am stat cel mai mult la festival.`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: crewTitle(data), text, url });
        return;
      }
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setHint("Link copiat");
    } catch {
      setHint(url);
    }
    setTimeout(() => setHint(""), 3000);
  }

  async function leave() {
    if (!window.confirm("Ieși din crew? Îți ștergem rândul de pe server.")) return;
    setLeaving(true);
    const r = await leaveAndForget(data.code);
    setLeaving(false);
    if (r.status === "ok") router.push("/crew");
    else setHint("N-am putut ieși acum. Încearcă din nou.");
  }

  /** Spre pit, sărind pentru crew-ul ăsta: /mosh îl preselectează din bpw.moshCrew (dacă e în crew-urile mele). */
  function toPit() {
    haptic();
    rememberCrew(data.code, data.name, data.expiresAt);
    try {
      localStorage.setItem(MOSH_CREW_KEY, data.code);
    } catch {
      // mod privat / stocare plină: /mosh pornește fără crew preselectat
    }
  }

  // Lista membrilor, în ordinea clasamentului: eu, apoi cu cine am stat cel mai mult, apoi restul.
  const rows = useMemo(() => {
    const rank = new Map(ranked.map((c, i) => [c.member, { n: i + 1, c }]));
    const mine = members.filter((m) => m.isMe);
    const others = data.members.filter((m) => !m.isMe);
    const byRank = others.filter((m) => rank.has(m)).sort((a, b) => rank.get(a)!.n - rank.get(b)!.n);
    const rest = others.filter((m) => !rank.has(m));
    return [...mine, ...byRank, ...rest].map((m) => ({ m, r: rank.get(m) ?? null }));
  }, [ranked, members, data.members]);

  // 0 minute împreună → null: „N-ați prins niciun set împreună încă” (alții au Wrapped) sau „Încă nu e nimeni de comparat”
  const top = topCompanion(ranked);
  const nights = top ? new Set(top.slotIds.map((id) => slotById(id)?.day).filter(Boolean)).size : 0;
  return (
    <Screen className={shell}>
      <Header />
      <div className="space-y-3">
        <Title>{crewTitle(data)}</Title>
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] text-white/48 tabular-nums">
          {demo && (
            <span className="inline-flex h-6 items-center rounded-full px-2.5 text-[13px] font-semibold text-[#FD7FD2] shadow-[inset_0_0_0_1px_rgb(253_127_210/0.45)]">
              Date demo
            </span>
          )}
          <span>{sentence([membersLabel(memberCount(data)), expiresIn(data.expiresAt)])}</span>
        </p>
      </div>

      {myPayload ? (
        <section className="space-y-7">
          <div>
            <Eyebrow>Cu cine ai stat cel mai mult</Eyebrow>
            {!top ? (
              <p className="mt-2 text-[17px] leading-snug text-white/65">
                {ranked.length > 0
                  ? "N-ați prins niciun set împreună încă."
                  : "Încă nu e nimeni de comparat. Invită-ți gașca: comparația apare când își fac și ei Wrapped-ul."}
              </p>
            ) : (
              <>
                <p
                  className="mt-3 inline-block bg-gradient-to-r from-[#EE43DF] to-[#FD7FD2] bg-clip-text pr-1 text-[clamp(88px,28vw,120px)] leading-[0.8] font-black tracking-[-0.02em] text-transparent tabular-nums"
                  style={displayFont(62)}
                >
                  {fmtDuration(top.minutes)}
                </p>
                <p className="mt-3 text-[34px] leading-[0.92] font-black text-balance uppercase" style={displayFont()}>
                  cu {top.member.nickname}
                </p>
                <p className="mt-2 text-[17px] text-white/65 tabular-nums">
                  {top.slotIds.length
                    ? `${setsTogether(top.slotIds.length)}, în ${plural(nights, "noapte", "nopți")}`
                    : "Niciun set comun încă"}
                </p>
              </>
            )}
          </div>
          {top?.member.payload && (
            <OverlapNight key={top.member.nickname} mine={myPayload.sets} theirs={top.member.payload.sets} name={top.member.nickname} />
          )}
        </section>
      ) : (
        <section className="space-y-3">
          <Eyebrow>Cu cine ai stat cel mai mult</Eyebrow>
          <p className="text-[34px] leading-[0.92] font-black text-balance uppercase" style={displayFont()}>
            <span className="whitespace-nowrap">Fă-ți</span> <span className="whitespace-nowrap">Wrapped-ul</span> ca să intri în
            comparație
          </p>
          <p className="text-[17px] leading-snug text-white/65">
            Citim ora pozelor pe telefonul tău și vedem cu cine din crew ai fost la aceleași concerte.
          </p>
        </section>
      )}

      {h.compared > 0 && (
        <section className="space-y-3">
          <Eyebrow>Recordurile crew-ului</Eyebrow>
          <ul className={hairlines}>
            {h.topSet && <Row title={topSetLine(h.topSet)} sub="Setul crew-ului" />}
            {h.topMosher && <Row title={who(h.topMosher.member)} sub="Cel mai tare în Mosh Mode" value={String(h.topMosher.score)} />}
            {h.nightOwl && <Row title={who(h.nightOwl.member)} sub="A stat cel mai târziu (ultima poză)" value={h.nightOwl.time} />}
            <Row title="Seturi văzute de crew" sub="În total, fără dubluri" value={String(h.distinctSets)} />
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <Eyebrow>{membersLabel(data.members.length)}</Eyebrow>
        <ul className={hairlines}>
          {rows.map(({ m, r }, i) => (
            <li key={`${m.nickname}-${i}`} className="flex min-h-16 items-center gap-3 py-2.5">
              {ranked.length > 0 && (
                <span className="w-5 shrink-0 text-[15px] font-semibold text-white/48 tabular-nums">{r ? r.n : ""}</span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[17px] font-semibold tracking-[-0.01em]">
                  {m.nickname}
                  {m.isMe && m.nickname !== "Tu" && <span className="font-normal text-white/48"> (tu)</span>}
                </p>
                <p className="truncate text-[15px] text-white/65">
                  {m.payload
                    ? sentence([m.payload.persona && PERSONAS[m.payload.persona].name, plural(m.payload.daysPresent, "zi", "zile")])
                    : "Fără Wrapped încă"}
                </p>
              </div>
              {r &&
                (r.c.slotIds.length ? (
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="text-[17px] font-semibold">{fmtDuration(r.c.minutes)}</p>
                    <p className="text-[13px] text-white/48">{plural(r.c.slotIds.length, "set", "seturi")}</p>
                  </div>
                ) : (
                  <p className="shrink-0 text-[13px] text-white/48">niciun set comun</p>
                ))}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-4">
        <Eyebrow>Invită-ți gașca</Eyebrow>
        <div className="flex items-center gap-5">
          <Qr path={`/crew/${data.code}`} size={124} className="shrink-0" />
          <div className="min-w-0 space-y-2">
            <p className="text-[44px] leading-none font-black tracking-[0.04em] tabular-nums" style={displayFont()}>
              {data.code}
            </p>
            <p className="text-[15px] leading-snug text-white/65">
              Scanează sau trimite link-ul. {demo ? "Crew-ul demo merge pe orice telefon." : "Intră cu acordul lor."}
            </p>
          </div>
        </div>
        {!inviteIsPrimary && <SecondaryButton onClick={invite}>Trimite link-ul</SecondaryButton>}
        {hint && (
          <p role="status" className="text-center text-[13px] break-all text-white/65">
            {hint}
          </p>
        )}
      </section>

      {demo ? (
        <p className="text-[13px] leading-snug text-white/48">
          Date demo: porecle și seturi inventate. „Tu” e Wrapped-ul demo, comparat cu ceilalți patru.
        </p>
      ) : (
        <div className="space-y-1 text-center">
          <button
            type="button"
            disabled={leaving}
            onClick={leave}
            className="press min-h-11 text-[15px] font-semibold text-white/65 underline decoration-white/30 underline-offset-4"
          >
            {leaving ? "Ies…" : "Ieși din crew"}
          </button>
          <p className="text-[13px] text-white/48">Îți șterge rândul de pe server.</p>
        </div>
      )}

      <BottomBar>
        {demo ? (
          <Link href="/crew" className="press btn btn-primary" onClick={() => haptic()}>
            Fă-ți crew-ul tău
          </Link>
        ) : !myPayload ? (
          <Link
            href={`/wrapped?crew=${data.code}`}
            className="press btn btn-primary"
            onClick={() => {
              haptic();
              setPendingCrew(data.code);
            }}
          >
            Fă-ți Wrapped-ul
          </Link>
        ) : (
          <PrimaryButton onClick={invite}>Invită în crew</PrimaryButton>
        )}
        {!demo && (
          <Link href="/mosh" onClick={toPit} className="press btn btn-quiet mt-2 h-11">
            Intră în pit pentru crew
          </Link>
        )}
      </BottomBar>
    </Screen>
  );
}

// ── Piese mici ───────────────────────────────────────────────────────────────────────────────────────

function Header() {
  return (
    <header className="flex items-center justify-between gap-4">
      <Link href="/crew" className="press -ml-2 flex min-h-11 items-center gap-1 px-2 text-[15px] font-semibold text-white/65">
        <svg aria-hidden viewBox="0 0 12 20" className="h-4 w-2.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 2 2 10l8 8" />
        </svg>
        Crew-uri
      </Link>
    </header>
  );
}

/** Un rând de listă: faptul (17px), ce e (white/65) și, opțional, cifra în dreapta, în fontul de afiș. */
function Row({ title, sub, value }: { title: string; sub: string; value?: string }) {
  return (
    <li className="flex min-h-16 items-center gap-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-snug font-semibold tracking-[-0.01em] text-pretty">{title}</p>
        <p className="text-[15px] text-white/65">{sub}</p>
      </div>
      {value && (
        <p className="shrink-0 text-[32px] leading-none font-black tabular-nums" style={displayFont()}>
          {value}
        </p>
      )}
    </li>
  );
}

function Tick() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-[#73F94C]" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="m4.5 10.5 3.5 3.5 7.5-8" />
    </svg>
  );
}

function Loading() {
  return (
    <Screen className={shell}>
      <Header />
      <p className="text-[17px] text-white/65">Se încarcă crew-ul…</p>
    </Screen>
  );
}

function StateScreen({ title, text, error, children }: { title: string; text: string; error?: boolean; children: ReactNode }) {
  return (
    <Screen className={shell}>
      <Header />
      <section className="space-y-4 pt-4">
        <Title>{title}</Title>
        <p className="flex gap-3 text-[17px] leading-snug text-pretty text-white/65">
          {error && <ErrorDot />}
          <span>{text}</span>
        </p>
        <div className="pt-4">{children}</div>
      </section>
    </Screen>
  );
}

export { Loading as CrewLoading };
