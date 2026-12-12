"use client";

// F4 /label: Song Heat pentru artiști și case de discuri, pe proiector (1280×720). Reacția reală a pit-ului, piesă
// cu piesă, din view-ul song_heat_agg (supabase/song_heat.sql), la fiecare 3 s, doar cât tab-ul e vizibil.
// Sub 3 piese cu cel puțin 2 telefoane apar și cardurile simulate din data/artists-sim.json, marcate ca atare.
// „Raport pentru artist”: la /api/label-brief pleacă doar cifre (piesele ca #1, #2…); titlurile rămân pe laptop.
// ?qa: include și rândurile din modul test (comutator), iar QR-ul duce în pit tot în modul test.
// Logica: lib/labelBrief.ts (tests/label-brief.test.ts).
import { useEffect, useMemo, useRef, useState } from "react";
import { AiSpark } from "@/components/brand/Logo";
import Qr from "@/components/Qr";
import { displayFont, PrimaryButton, SecondaryButton } from "@/components/wrapped/ui";
import { ARTISTS, FEATURED_ARTIST_ID } from "@/lib/artists";
import { BRAND, HEAT } from "@/lib/brand";
import {
  AGG_COLUMNS,
  type AggQuery,
  briefFingerprint,
  briefInput,
  type CachedBrief,
  type Confidence,
  confidenceOf,
  createPoller,
  currentSet,
  fillSongRefs,
  labelQaMode,
  loadCachedBrief,
  loadSongHeat,
  type OrderedSong,
  playOrder,
  POLL_MS,
  type Poller,
  rankSongs,
  realEnough,
  requestLabelBrief,
  saveCachedBrief,
  type SongHeatAgg,
  templateBrief,
} from "@/lib/labelBrief";
import { supabase } from "@/lib/supabase";

type Status = "loading" | "live" | "error" | "not_ready";

// 1280×720: sub antet rămân ~500 px; un rând are ~80 px, deci încap 5 rânduri plus „încă N în listă”.
const ROWS_REAL = 5;
const ROWS_WITH_SIM = 3;

// Cardurile simulate: artistul arătat juriului primul, apoi următorii doi (numele vin din data/, Art. 9.1).
const SIM_CARDS = [
  ...ARTISTS.filter((a) => a.slotId === FEATURED_ARTIST_ID),
  ...ARTISTS.filter((a) => a.slotId !== FEATURED_ARTIST_ID),
].slice(0, 3);

const CONFIDENCE: Record<Confidence, string> = { slab: "eșantion slab", orientativ: "orientativ", solid: "solid" };

const db = supabase;
const query: AggQuery | null = db
  ? (view) => db.from(view).select(AGG_COLUMNS).order("last_at", { ascending: false }).limit(200)
  : null;

const dec = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
const heat = (score: number) => HEAT[Math.max(0, Math.min(HEAT.length - 1, Math.floor((score / 100) * HEAT.length)))];
const clock = (t: number, seconds: boolean) =>
  new Date(t).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit", ...(seconds ? { second: "2-digit" } : {}) });
const phones = (n: number) => (n === 1 ? "1 telefon" : `${n} ${n >= 20 && (n % 100 === 0 || n % 100 >= 20) ? "de " : ""}telefoane`);
const titleOf = (c: CachedBrief, idx: number) => c.titles[idx] ?? `#${idx}`;

function Chip({ children, tone }: { children: React.ReactNode; tone: "real" | "sim" | "qa" }) {
  const cls = {
    real: "bg-[#73F94C]/15 text-[#73F94C]",
    sim: "bg-[#FD7FD2]/15 text-[#FD7FD2]",
    qa: "bg-amber-300/15 text-amber-200",
  }[tone];
  return <span className={`rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap ${cls}`}>{children}</span>;
}

function SongRow({ s, rank }: { s: OrderedSong; rank: number }) {
  const conf = confidenceOf(s.phones);
  return (
    <li className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-4 border-t border-white/[0.09] py-2.5 first:border-t-0">
      <span className="text-3xl leading-none font-black text-white/45 tabular-nums" style={displayFont(62)}>
        {rank}
      </span>
      <div className="min-w-0">
        <p className="truncate text-xl font-bold">{s.title}</p>
        <p className="truncate text-sm text-white/55">
          {s.artist || "Artist necunoscut"} · vârf {s.peak} · ~{s.seconds} s în pit
        </p>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full" style={{ width: `${Math.max(2, s.avg)}%`, background: heat(s.avg) }} />
        </div>
      </div>
      <div className="text-right">
        <p className="text-4xl leading-none font-black tabular-nums" style={displayFont(62)}>
          {dec(s.avg)}
        </p>
        <p className={`mt-1 text-xs whitespace-nowrap ${conf === "slab" ? "text-[#FD7FD2]" : "text-white/55"}`}>
          n = {phones(s.phones)} · {CONFIDENCE[conf]}
        </p>
      </div>
    </li>
  );
}

function SimCards() {
  if (!SIM_CARDS.length) return null;
  return (
    <div className="mt-auto pt-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="label">Până se adună date din sală: Wrapped-ul artiștilor</p>
        <Chip tone="sim">Simulat pentru demo</Chip>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-3">
        {SIM_CARDS.map((a) => (
          <div key={a.slotId} className="edge min-w-0 rounded-2xl bg-white/[0.04] p-4">
            <p className="truncate text-lg font-bold">{a.artist}</p>
            <p className="truncate text-sm text-white/55">
              vârful la „{a.topSong}”, {a.peakTime}
            </p>
            <p className="mt-1 text-5xl leading-none font-black text-[#73F94C] tabular-nums" style={displayFont(62)}>
              {a.topScore}
            </p>
            <p className="mt-1 truncate text-xs text-white/55">{a.fansInPit.toLocaleString("ro-RO")} telefoane în pit · simulat</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LabelPage() {
  const [qaMode, setQaMode] = useState(false);
  const [includeQa, setIncludeQa] = useState<boolean | null>(null); // null = încă necitit (?qa, după montare)
  const [status, setStatus] = useState<Status>("loading");
  const [rows, setRows] = useState<SongHeatAgg[]>([]);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [brief, setBrief] = useState<CachedBrief | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const poller = useRef<Poller | null>(null);

  // ?qa și raportul salvat există doar în browser: se citesc după montare (fără hydration mismatch).
  // Modul test vine doar din URL-ul paginii (labelQaMode), nu din bpw.qa ținut minte de la repetiție.
  useEffect(() => {
    const qa = labelQaMode(window.location.search);
    setQaMode(qa); // eslint-disable-line react-hooks/set-state-in-effect
    setIncludeQa(qa);
    setBrief(loadCachedBrief());
  }, []);

  useEffect(() => {
    if (includeQa === null) return;
    let alive = true;
    const p = createPoller({
      everyMs: POLL_MS,
      visible: () => document.visibilityState === "visible",
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (h) => window.clearTimeout(h as number),
      run: async () => {
        const r = await loadSongHeat(query, includeQa);
        if (!alive) return false;
        if (r.status === "ok") {
          setRows(r.songs);
          setUpdatedAt(Date.now());
          setStatus("live");
          return;
        }
        if (r.status === "not_ready") {
          setStatus("not_ready");
          return false; // SQL-ul nerulat: nu mai întrebăm până la „Reîncearcă”
        }
        setStatus("error"); // trecător: rămân ultimele cifre
      },
    });
    poller.current = p;
    p.start();
    const onVis = () => {
      if (document.visibilityState === "visible") p.kick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      p.stop();
      document.removeEventListener("visibilitychange", onVis);
      if (poller.current === p) poller.current = null;
    };
  }, [includeQa]);

  const ranked = useMemo(() => rankSongs(playOrder(rows)), [rows]);
  const real = realEnough(rows);
  const shown = ranked.slice(0, real ? ROWS_REAL : ROWS_WITH_SIM);
  // Raportul e pe setul care cântă acum (artistul ultimei piese începute), cu piesele în ordinea din set.
  const setInput = useMemo(() => briefInput(playOrder(currentSet(rows))), [rows]);
  const fp = useMemo(() => briefFingerprint(setInput.songs), [setInput]);
  const fresh = brief !== null && brief.fp === fp && brief.qa === (includeQa === true);

  const statusLine =
    status === "live" && updatedAt !== null
      ? `live · actualizat la ${clock(updatedAt, true)}`
      : status === "error"
        ? "Conexiune slabă: arăt ultimele cifre primite"
        : status === "not_ready"
          ? "Song Heat nu e pornit încă"
          : "Se încarcă…";

  function retry() {
    setStatus("loading");
    poller.current?.start();
  }

  function toggleQa() {
    setRows([]);
    setUpdatedAt(null);
    setStatus("loading");
    setIncludeQa((v) => !v);
  }

  async function makeBrief() {
    const { songs, titles } = setInput;
    if (busy || !songs.length) return;
    if (fresh && brief?.source === "ai") {
      setNote("Aceleași cifre ca la raportul de mai sus: nu cerem altul.");
      return;
    }
    const qa = includeQa === true;
    setNote(null);
    // Rezumatul local apare instant; îl înlocuiește textul AI dacă vine.
    setBrief({ at: Date.now(), source: "template", brief: templateBrief(songs), titles, songs, fp, qa });
    setBusy(true);
    const r = await requestLabelBrief(songs);
    const c: CachedBrief = { at: Date.now(), source: r.source, brief: r.brief, titles, songs, fp, qa };
    setBrief(c);
    saveCachedBrief(c);
    setBusy(false);
    if (r.source === "template") setNote("AI-ul n-a răspuns acum: rămâne rezumatul automat, din aceleași cifre.");
  }

  const sponsor = brief ? brief.songs[brief.brief.sponsorMomentIdx - 1] : undefined;

  return (
    <main
      className="flex h-dvh w-full flex-col overflow-hidden px-10 pt-7 pb-5 text-white"
      style={{ background: "#000a26", fontFamily: "var(--font-text), system-ui, sans-serif" }}
    >
      <header className="flex items-start justify-between gap-8">
        <div className="min-w-0">
          <p className="label">Pentru artiști și case de discuri</p>
          <h1
            className="mt-1 text-6xl leading-none font-black uppercase"
            style={{ ...displayFont(62), textShadow: `3px 3px 0 ${BRAND.magenta}` }}
          >
            Song Heat
          </h1>
          <p className="mt-2 text-lg text-white/65">Cât de tare a mișcat pit-ul la fiecare piesă, măsurat de telefoanele din sală.</p>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <div className="text-right">
            <p className="text-lg font-bold">Intră în pit</p>
            <p className="text-sm text-white/55">Scanează, ține telefonul în mână</p>
            <p className="text-sm text-white/55">și sari pe piesă.</p>
          </div>
          <div className="rounded-2xl bg-white p-1.5">
            <Qr path={qaMode ? "/mosh?qa" : "/mosh"} size={96} />
          </div>
        </div>
      </header>

      <div className="mt-5 grid min-h-0 flex-1 grid-cols-[1.35fr_1fr] gap-8">
        <section className="flex min-h-0 flex-col">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold">Clasamentul pieselor</h2>
            <Chip tone="real">date reale, din sală</Chip>
            {includeQa && <Chip tone="qa">cu rândurile de test</Chip>}
            {qaMode && (
              <button type="button" onClick={toggleQa} className="press edge-2 rounded-full px-3 py-1 text-[13px] font-semibold text-amber-200">
                {includeQa ? "Doar datele reale" : "Include testele"}
              </button>
            )}
            <span className="ml-auto text-sm text-white/55 tabular-nums">{statusLine}</span>
          </div>

          {status === "not_ready" ? (
            <div className="edge mt-4 rounded-2xl bg-white/[0.04] p-5">
              <p className="text-lg font-semibold">Song Heat nu e pornit aici încă.</p>
              <p className="mt-1 text-white/65">Pornește după ce rulezi supabase/song_heat.sql (cu cheile Supabase setate).</p>
              <SecondaryButton className="mt-4 w-auto" onClick={retry}>
                Reîncearcă
              </SecondaryButton>
            </div>
          ) : shown.length ? (
            <ol className="mt-2">
              {shown.map((s, i) => (
                <SongRow key={s.key} s={s} rank={i + 1} />
              ))}
            </ol>
          ) : (
            <p className="mt-4 text-lg text-white/65">
              {status === "loading" ? "Se încarcă…" : "Nicio piesă măsurată încă. Pune o piesă pe ecranul mare și intră în pit."}
            </p>
          )}
          {status !== "not_ready" && ranked.length > shown.length && (
            <p className="mt-1 text-sm text-white/45">încă {ranked.length - shown.length} în listă, mai jos în clasament</p>
          )}

          {!real && <SimCards />}
        </section>

        <aside className="edge flex min-h-0 flex-col rounded-[22px] bg-gradient-to-br from-[#3A1260] via-[#1A1150] to-[#001030] p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-2xl font-bold">Raport pentru artist</h2>
            {brief && <span className="text-sm text-white/55 tabular-nums">scris la {clock(brief.at, false)}</span>}
          </div>
          {brief ? (
            <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
              <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[#FD7FD2]">
                {brief.source === "ai" ? (
                  <>
                    <AiSpark size={14} color={BRAND.pink} /> Generat cu AI din date anonime
                  </>
                ) : busy ? (
                  "Rezumat automat, fără AI · AI-ul scrie…"
                ) : (
                  "Rezumat automat, fără AI"
                )}
                {brief.qa && <span className="text-amber-200">· din date de test</span>}
              </p>
              {!fresh && !busy && <p className="mt-1 text-xs text-white/50">Cifrele s-au schimbat de atunci: apasă din nou pentru un raport nou.</p>}
              <p className="label mt-2">Piesa care a ridicat sala</p>
              <p className="truncate text-2xl leading-tight font-black" style={displayFont(75)}>
                „{titleOf(brief, brief.brief.bestSongIdx)}”
              </p>
              <ul className="mt-2 space-y-1.5 text-sm leading-snug text-white/90">
                {brief.brief.insights.map((t, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-white/40">•</span>
                    <span>{fillSongRefs(t, brief.titles)}</span>
                  </li>
                ))}
              </ul>
              <p className="label mt-2">Mutarea în setlist</p>
              <p className="text-sm leading-snug">{fillSongRefs(brief.brief.setlistMove, brief.titles)}</p>
              <p className="label mt-2">Momentul pentru sponsor</p>
              <p className="text-sm leading-snug">
                „{titleOf(brief, brief.brief.sponsorMomentIdx)}”
                {sponsor && (
                  <span className="text-white/55">
                    {" "}
                    · vârf {sponsor.peak}, pe {phones(sponsor.phones)}
                  </span>
                )}
              </p>
            </div>
          ) : (
            <p className="mt-3 flex-1 text-lg text-white/65">
              Un rezumat pentru artist și label, din cifrele setului care cântă acum: piesa care a ridicat sala, ce merită mutat în
              setlist și momentul bun pentru un sponsor.
            </p>
          )}
          <div className="mt-4">
            {note && <p className="mb-2 text-sm text-white/65">{note}</p>}
            <PrimaryButton type="button" onClick={makeBrief} disabled={busy || !setInput.songs.length}>
              {busy ? "AI-ul scrie…" : "Raport pentru artist"}
            </PrimaryButton>
            <p className="mt-2 text-xs text-white/45">La AI pleacă doar cifre, piesele ca #1, #2…; titlurile rămân pe acest laptop.</p>
          </div>
        </aside>
      </div>

      <footer className="mt-3 text-xs text-white/45">
        Scorul (0–100) vine din mișcarea telefoanelor din pit, mediat pe piesă; n = câte telefoane au măsurat piesa. Anonim: fără
        nume și fără poze, telefonul apare doar ca hash.
      </footer>
    </main>
  );
}
