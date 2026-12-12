-- Song Heat (F4): reacția reală a pit-ului, piesă cu piesă. /mosh scrie (lib/songHeat.ts), /label citește (lib/labelBrief.ts).
-- Se rulează o dată în Supabase → SQL Editor (proiectul „hackstage-wrapped”), DUPĂ supabase/hardening.sql: refolosește
-- rate_hit și rate_ip_key de acolo. Idempotent (se poate rula din nou), fără niciun drop.
-- Până la rulare: fiecare telefon încearcă o singură dată pe sesiune (PGRST202), apoi Song Heat tace; /label arată nota
-- „pornește după supabase/song_heat.sql” și cardurile simulate, marcate.
--
-- Art. 9.5, păstrăm minimul:
--   - un rând = o piesă, de pe un telefon: vârful și media scorului (0–100), câte scoruri, câte secunde și piesa pusă
--     de operator pe /stage. Fără poreclă, crew, IP sau locație;
--   - telefonul = sha256('song_heat:' || id), calculat PE TELEFON: id-ul în clar nu pleacă (orice altceva decât 64 hex
--     e refuzat). Prefixul îl face diferit de hash-ul din crew_members;
--   - qa = rândurile din modul test (?qa): song_heat_agg nu le vede, song_heat_agg_all da (comutatorul de pe /label);
--   - citirea e doar agregată, pe piesă (telefoane, medie, vârf, secunde): nimeni nu vede rânduri sau hash-uri.
-- Acces: RLS pornit și FĂRĂ politici. anon/authenticated: doar execute pe song_heat_add și select pe cele 2 view-uri.
-- Limite: 12 rânduri/minut per telefon (normal 1–3: piesă nouă, ecran blocat, ieșire din pit) și 600/minut per IP
-- (o sală întreagă pe același Wi-Fi, la schimbarea piesei). Peste limită sau invalid: false, în tăcere.
-- Ștergere (după campanie sau la trecerea pe „Demo Fest”): truncate public.song_heat;

do $$
begin
  if to_regprocedure('public.rate_hit(text, interval, integer)') is null
     or to_regprocedure('public.rate_ip_key()') is null then
    raise exception 'song_heat.sql: rulează întâi supabase/hardening.sql (lipsesc rate_hit / rate_ip_key)';
  end if;
end
$$;

create table if not exists public.song_heat (
  device_hash text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  song_key text not null check (char_length(song_key) between 2 and 161), -- „artist|titlu”, normalizat pe telefon
  qa boolean not null default false,
  artist text not null default '' check (char_length(artist) <= 80),
  title text not null check (char_length(title) between 1 and 80),
  peak int not null check (peak between 0 and 100),
  mean int not null check (mean between 0 and 100),
  samples int not null check (samples between 1 and 7200),
  seconds int not null check (seconds between 5 and 3600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (device_hash, song_key, qa)
);
create index if not exists song_heat_song_idx on public.song_heat (song_key);

alter table public.song_heat enable row level security;
revoke all on table public.song_heat from public, anon, authenticated;

-- ── song_heat_add: un rând de la un telefon. true = salvat; false = refuzat (invalid sau peste limită) ──────────
create or replace function public.song_heat_add(
  p_device text,
  p_song text,
  p_artist text,
  p_title text,
  p_peak int,
  p_mean int,
  p_samples int,
  p_seconds int,
  p_qa boolean
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_per_device constant int := 12; -- rânduri pe minut per telefon
  c_per_ip constant int := 600;    -- rânduri pe minut per IP
  v_title text := left(btrim(regexp_replace(coalesce(p_title, ''), '[[:cntrl:]]', '', 'g')), 80);
  v_artist text := left(btrim(regexp_replace(coalesce(p_artist, ''), '[[:cntrl:]]', '', 'g')), 80);
  v_song text := coalesce(p_song, '');
  v_peak int := least(100, greatest(0, coalesce(p_peak, 0)));
  v_mean int;
  v_samples int := least(7200, greatest(1, coalesce(p_samples, 1)));
  v_seconds int := least(3600, coalesce(p_seconds, 0)); -- o piesă mai lungă de o oră: plafonată
  v_ip text;
begin
  -- telefonul doar ca sha256 în hex: un id în clar (sau orice altceva) nu intră
  if p_device is null or p_device !~ '^[0-9a-f]{64}$' then
    return false;
  end if;
  -- cheia piesei: „artist|titlu” (songKey din lib/songHeat.ts), fiecare parte ≤ 80, fără caractere de control
  if v_title = '' or v_song !~ '^[^|]{0,80}[|][^|]{1,80}$' or v_song ~ '[[:cntrl:]]' then
    return false;
  end if;
  -- telefonul nu trimite piese auzite sub 5 s
  if v_seconds < 5 then
    return false;
  end if;
  v_mean := least(v_peak, greatest(0, coalesce(p_mean, 0))); -- media nu trece de vârf

  if not public.rate_hit('sh:dev:' || p_device, interval '1 minute', c_per_device) then
    return false;
  end if;
  v_ip := public.rate_ip_key();
  if v_ip is not null and not public.rate_hit('sh:ip:' || v_ip, interval '1 minute', c_per_ip) then
    return false;
  end if;

  -- un rând per telefon și piesă. Rândurile vin cumulative (un checkpoint când se ascunde pagina, apoi rândul final),
  -- deci rămâne observația cea mai lungă (media, scorurile, secundele ei), iar vârful e maximul tuturor.
  insert into public.song_heat as h (device_hash, song_key, qa, artist, title, peak, mean, samples, seconds)
  values (p_device, v_song, coalesce(p_qa, false), v_artist, v_title, v_peak, v_mean, v_samples, v_seconds)
  on conflict (device_hash, song_key, qa) do update set
    peak = greatest(h.peak, excluded.peak),
    mean = case when excluded.seconds >= h.seconds then excluded.mean else h.mean end,
    samples = case when excluded.seconds >= h.seconds then excluded.samples else h.samples end,
    seconds = greatest(h.seconds, excluded.seconds),
    artist = excluded.artist,
    title = excluded.title,
    updated_at = now();
  return true;
end;
$$;

-- ── agregatele pe piesă, pentru /label ──────────────────────────────────────────────────────────────────
-- security_invoker = false, INTENȚIONAT (ca event_counts din hardening.sql): anon nu are niciun drept pe tabel, deci
-- view-ul îl citește ca proprietar. E sigur doar pentru că întoarce exclusiv totaluri pe piesă: fără device_hash,
-- fără rânduri. Un view nou pe song_heat care ar arăta rânduri sau hash-uri NU are voie să fie creat așa.
-- Titlul și artistul afișate sunt ale primului telefon care a raportat piesa (created_at nu vine de la client):
-- oricine are cheia anon poate trimite un rând cu un hash nou, dar nu poate rescrie numele unei piese deja măsurate.
create or replace view public.song_heat_agg with (security_invoker = false) as
  select h.song_key,
         (array_agg(h.artist order by h.created_at, h.device_hash))[1] as artist,
         (array_agg(h.title order by h.created_at, h.device_hash))[1] as title,
         count(distinct h.device_hash)::int as phones,
         round(avg(h.mean), 1) as avg_mean,
         max(h.peak)::int as peak,
         round(avg(h.seconds))::int as avg_seconds,
         min(h.created_at) as first_at,
         max(h.updated_at) as last_at
  from public.song_heat h
  where not h.qa
  group by h.song_key;

-- La fel, plus rândurile din modul test (comutatorul „Include testele” de pe /label).
create or replace view public.song_heat_agg_all with (security_invoker = false) as
  select h.song_key,
         (array_agg(h.artist order by h.created_at, h.device_hash))[1] as artist,
         (array_agg(h.title order by h.created_at, h.device_hash))[1] as title,
         count(distinct h.device_hash)::int as phones,
         round(avg(h.mean), 1) as avg_mean,
         max(h.peak)::int as peak,
         round(avg(h.seconds))::int as avg_seconds,
         min(h.created_at) as first_at,
         max(h.updated_at) as last_at
  from public.song_heat h
  group by h.song_key;

revoke all on public.song_heat_agg from public, anon, authenticated;
revoke all on public.song_heat_agg_all from public, anon, authenticated;
grant select on public.song_heat_agg to anon, authenticated;
grant select on public.song_heat_agg_all to anon, authenticated;

revoke all on function public.song_heat_add(text, text, text, text, int, int, int, int, boolean) from public;
grant execute on function public.song_heat_add(text, text, text, text, int, int, int, int, boolean) to anon, authenticated;

-- PostgREST vede imediat funcția și view-urile.
notify pgrst, 'reload schema';

-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════
-- VERIFICARE (opțională, după rulare). Selectezi liniile de mai jos, Cmd+/ (scoate „-- ”), Run și citești linia
-- „QA-RESULT …” din eroare. Eroarea e intenționată: anulează tot, deci în tabele nu rămâne nimic.
-- Apelurile se fac ca anon (ca aplicația), cu un IP de test 203.0.113.x (rezervat pentru documentație).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════
-- begin;
-- select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.20"}', true);
-- set local role anon;
-- do $$
-- declare
--   a text := repeat('a', 64);
--   b text := repeat('b', 64);
--   k text := 'artist test|piesa test';
--   v_add text;
--   v_rate int := 0;
--   v_row record;
--   v_hidden int;
--   v_read text := 'permis';
--   v_write text := 'permis';
--   v_cols int;
--   v_ok boolean;
-- begin
--   v_add := concat_ws(',',
--     public.song_heat_add(a, k, 'Artist Test', 'Piesa Test', 90, 61, 31, 31, true)::text,         -- true
--     public.song_heat_add(a, k, 'Artist Test', 'Piesa Test', 70, 40, 9, 9, true)::text,           -- true, rămâne 61 / 31 s
--     public.song_heat_add(a, k, 'Artist Test', 'Piesa Test', 80, 70, 50, 50, true)::text,         -- true, devine 70 / 50 s, vârf 90
--     public.song_heat_add('k3j9x2ab', k, 'Artist Test', 'Piesa Test', 90, 61, 31, 31, true)::text, -- false: id în clar
--     public.song_heat_add(b, k, 'Artist Test', 'Piesa Test', 90, 61, 4, 4, true)::text,           -- false: sub 5 s
--     public.song_heat_add(b, 'fara separator', 'A', 'T', 90, 61, 31, 31, true)::text);            -- false: cheie greșită
--   for i in 1..13 loop
--     if public.song_heat_add(b, 'artist test|limita ' || i, 'Artist Test', 'Limita ' || i, 50, 40, 10, 10, true) then
--       v_rate := v_rate + 1;
--     end if;
--   end loop;
--   select phones, avg_mean, peak, avg_seconds into v_row from public.song_heat_agg_all where song_key = k;
--   select count(*) into v_hidden from public.song_heat_agg where song_key like 'artist test|%';
--   begin
--     perform count(*) from public.song_heat;
--   exception when insufficient_privilege then v_read := 'blocat';
--   end;
--   begin
--     insert into public.song_heat (device_hash, song_key, title, peak, mean, samples, seconds) values (a, 'x|y', 'y', 1, 1, 1, 5);
--   exception when insufficient_privilege then v_write := 'blocat';
--   end;
--   select count(*) into v_cols from pg_catalog.pg_attribute
--   where attrelid in (to_regclass('public.song_heat_agg'), to_regclass('public.song_heat_agg_all'))
--     and attname = 'device_hash' and not attisdropped;
--   v_ok := v_add = 'true,true,true,false,false,false' and v_rate = 12 and v_row.phones = 1 and v_row.avg_mean = 70
--           and v_row.peak = 90 and v_row.avg_seconds = 50 and v_hidden = 0 and v_read = 'blocat' and v_write = 'blocat'
--           and v_cols = 0;
--   raise exception '%', format(
--     'QA-RESULT %s | adăugări: %s (aștept true,true,true,false,false,false) | limita pe telefon: %s din 13 (12)'
--     ' | rândul: %s telefon, media %s (70.0), vârf %s (90), %s s (50) | rânduri qa în song_heat_agg: %s (0)'
--     ' | anon citește tabelul: %s, scrie direct: %s (blocat, blocat) | device_hash în view-uri: %s (0)',
--     case when v_ok then 'OK' else 'PROBLEMĂ' end, v_add, v_rate, v_row.phones, v_row.avg_mean, v_row.peak,
--     v_row.avg_seconds, v_hidden, v_read, v_write, v_cols);
-- end $$;
-- rollback; -- nu se ajunge aici (eroarea de mai sus anulează deja tot); rămâne pentru siguranță
