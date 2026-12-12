-- Hardening, după schema.sql și crew.sql: cifrele de pe /dashboard nu se mai pot umfla cu cheia anon,
-- crew_create/crew_info au limite pe IP, iar un crew rămas fără membri dispare.
-- Se rulează în Supabase → SQL Editor (proiectul „hackstage-wrapped”). Idempotent: se poate rula din nou.
--
-- Ordinea, o singură dată:
--   1. deploy la clientul nou: track() cheamă rpc('track_event'), cu insert direct cât timp funcția lipsește;
--   2. PASUL 1 = tot fișierul până la linia „PASUL 2” (selectezi → Run);
--   3. verifici că evenimentele vin prin track_event (interogarea de la PASUL 2);
--   4. supabase/hardening-verify.sql (totul se anulează la final);
--   5. PASUL 2 = doar blocul de la final (selectezi → Run): închide insert-ul direct.
-- Dacă rulezi din nou crew.sql, rulează după el și PASUL 1 (crew.sql pune la loc funcțiile fără limite).
--
-- Limitele (câte o constantă c_* în fiecare funcție):
--   track_event: 20 de evenimente/minut per ref (dispozitiv), 1 „wrapped_generated” per ref la 10 minute,
--                invite_click 120/minut per ref-ul celui care a invitat, 600/minut per IP (o sală pe același Wi-Fi);
--   crew_create: 30 la 10 minute per IP; crew_info: 300/minut per IP (o pagină de crew deschisă = 4/minut).
--   Peste limită: track_event ignoră în tăcere, crew_create/crew_info dau eroarea CRW29 („error” în client).
-- IP-ul: cf-connecting-ip (îl pune Cloudflare, nu se poate falsifica din browser); dacă lipsește, primul IP din
-- x-forwarded-for (acela se poate falsifica). IPv6: tot /64-ul e un singur client. Fără headere (SQL Editor):
-- fără limită pe IP. IP-ul nu se salvează în clar: doar sha256, în rate_hits; rândurile mai vechi de 20 de minute
-- se șterg din mers, la cererile următoare.

-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════
-- PASUL 1: se rulează acum
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════

-- ── intern: contoare pe ferestre fixe (1 minut / 10 minute), pentru toate limitele ─────────────────────
create table if not exists public.rate_hits (
  bucket text not null,              -- ce numărăm: 'ev:ref:<ref>', 'ev:ip:<sha256>', 'crew_info:ip:<sha256>'…
  window_start timestamptz not null, -- începutul ferestrei
  hits int not null default 1,
  primary key (bucket, window_start)
);
create index if not exists rate_hits_window_start_idx on public.rate_hits (window_start);
-- RLS pornit și fără politici, fără drepturi: doar funcțiile de mai jos scriu aici.
alter table public.rate_hits enable row level security;
revoke all on table public.rate_hits from public, anon, authenticated;

-- ── intern: cheia IP-ului clientului (sha256), din headerele puse de PostgREST. null = fără headere ─────
create or replace function public.rate_ip_key()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_h json := nullif(current_setting('request.headers', true), '')::json;
  v_raw text := btrim(coalesce(nullif(btrim(v_h->>'cf-connecting-ip'), ''),
                               split_part(v_h->>'x-forwarded-for', ',', 1)));
  v_ip inet;
begin
  if v_raw is null or v_raw = '' then
    return null;
  end if;
  begin
    v_ip := v_raw::inet;
    -- IPv6: un telefon sau o rețea primește un /64 întreg (altfel un client ar avea miliarde de „IP-uri”).
    -- IPv4 scris ca IPv6 (::ffff:1.2.3.4) rămâne adresa întreagă.
    v_raw := case
      when family(v_ip) = 4 or v_ip <<= inet '::ffff:0:0/96' then host(v_ip)
      else network(set_masklen(v_ip, 64))::text
    end;
  exception when others then
    v_raw := left(v_raw, 64); -- nu e un IP valid (header falsificat): îl numărăm ca text
  end;
  return encode(sha256(convert_to(v_raw, 'utf8')), 'hex');
end;
$$;

-- ── intern: +1 în fereastra curentă a bucket-ului; true = încă sub limită ──────────────────────────────
create or replace function public.rate_hit(p_bucket text, p_window interval, p_max int)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_hits int;
begin
  -- Tranzacție read-only = nu putem număra. Prin POST se întâmplă doar câteva secunde după rulare, cât PostgREST
  -- mai ține crew_info drept stable în cache: lăsăm să treacă. Prin GET/HEAD ar ocoli limita: refuzăm.
  if current_setting('transaction_read_only') = 'on' then
    return coalesce(current_setting('request.method', true), '') not in ('GET', 'HEAD');
  end if;

  insert into public.rate_hits as r (bucket, window_start)
  values (p_bucket, date_bin(p_window, now(), timestamptz '2000-01-01 00:00:00+00'))
  on conflict (bucket, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  -- curățenie din când în când: ferestrele mai vechi de 20 de minute nu mai contează (cea mai lungă e de 10).
  -- skip locked + limit: cererile simultane nu se așteaptă una pe alta (fără blocaje reciproce, fără coadă).
  if random() < 0.05 then
    delete from public.rate_hits
    where ctid = any (array(
      select ctid from public.rate_hits
      where window_start < now() - interval '20 minutes'
      limit 500
      for update skip locked));
  end if;

  return v_hits <= p_max;
end;
$$;

-- ── track_event: singura cale prin care aplicația scrie în events ─────────────────────────────────────────
-- Validează tipul și ref-ul și aplică limitele. Ce nu trece e ignorat în tăcere: clientul nu crapă niciodată.
create or replace function public.track_event(p_type text, p_ref text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_per_ref constant int := 20;      -- evenimente pe minut per ref (dispozitiv)
  c_per_inviter constant int := 120; -- invite_click pe minut per ref-ul celui care a invitat (un link viral)
  c_per_ip constant int := 600;      -- evenimente pe minut per IP (o sală întreagă pe același Wi-Fi)
  v_ref text := nullif(p_ref, '');
  v_ip text;
begin
  -- aceeași listă ca check-ul de pe events.type (schema.sql)
  if p_type is null or p_type not in ('wrapped_generated', 'story_shared', 'presale_click', 'mosh_peak',
                                      'mosh_join', 'invite_click') then
    return;
  end if;
  -- ref = id aleator de dispozitiv sau cod scurt (max 32 de caractere [A-Za-z0-9_-]), niciodată nume/email
  if v_ref is not null and (char_length(v_ref) > 32 or v_ref !~ '^[A-Za-z0-9_-]+$') then
    return;
  end if;

  -- per ref. invite_click poartă ref-ul celui care a invitat, deci are contorul lui, mai larg.
  if p_type = 'invite_click' then
    if not public.rate_hit('ev:inv:' || coalesce(v_ref, ''), interval '1 minute', c_per_inviter) then
      return;
    end if;
  elsif not public.rate_hit('ev:ref:' || coalesce(v_ref, ''), interval '1 minute', c_per_ref) then
    return;
  end if;

  -- un Wrapped generat per ref la 10 minute: refăcutul nu umflă cifra (ref „demo” = toate demo-urile)
  if p_type = 'wrapped_generated'
     and not public.rate_hit('ev:wg:' || coalesce(v_ref, ''), interval '10 minutes', 1) then
    return;
  end if;

  -- per IP, ultima: un telefon care trimite în buclă nu consumă limita întregii săli
  v_ip := public.rate_ip_key();
  if v_ip is not null and not public.rate_hit('ev:ip:' || v_ip, interval '1 minute', c_per_ip) then
    return;
  end if;

  insert into public.events (type, ref) values (p_type, v_ref);
end;
$$;

revoke all on function public.track_event(text, text) from public;
grant execute on function public.track_event(text, text) to anon, authenticated;

-- ── event_counts: aceleași coloane, în aceeași ordine, plus n_demo la final ─────────────────────────────
-- n_demo = evenimentele cu ref „demo” (/wrapped?demo), ca /dashboard să arate n − n_demo.
-- Fără security_invoker, intenționat: view-ul citește tabelul ca proprietar, iar anon vede doar agregatele.
create or replace view public.event_counts as
  select type,
         count(*)::int as n,
         count(distinct ref)::int as unique_refs,
         count(*) filter (where created_at > now() - interval '24 hours')::int as n_24h,
         count(*) filter (where ref = 'demo')::int as n_demo
  from public.events
  group by type;

grant select on public.event_counts to anon;

-- ── crew_leave: ca înainte, plus: a plecat ultimul membru → crew-ul se șterge ───────────────────────────
-- (Înainte rămâneau numele și ecranul de intrare până la expirare.) Doar dacă ai fost membru: un străin cu
-- codul nu poate șterge un crew nou, încă gol.
create or replace function public.crew_leave(p_code text, p_device text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_removed int;
begin
  -- blocăm rândul crew-ului (ca crew_join): o intrare simultană nu se pierde când pleacă ultimul membru
  perform 1 from public.crews where code = v_code for update;

  delete from public.crew_members
  where crew_code = v_code
    and device_hash = encode(sha256(convert_to(coalesce(p_device, ''), 'utf8')), 'hex');
  get diagnostics v_removed = row_count;

  if v_removed > 0 and not exists (select 1 from public.crew_members where crew_code = v_code) then
    delete from public.crews where code = v_code;
  end if;
end;
$$;

-- ── crew_create: ca înainte, plus limita pe IP ──────────────────────────────────────────────────────────
create or replace function public.crew_create(p_name text default null)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_per_ip constant int := 30; -- crew-uri noi la 10 minute per IP (o sală întreagă pe același Wi-Fi)
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 de caractere, ca în lib/crew.ts
  v_name text := nullif(left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g')), 40), '');
  v_ip text := public.rate_ip_key();
  v_bytes bytea;
  v_code text;
begin
  if v_ip is not null and not public.rate_hit('crew_create:ip:' || v_ip, interval '10 minutes', c_per_ip) then
    raise exception 'crew_create: prea multe crew-uri noi din aceeași rețea, mai încearcă peste câteva minute'
      using errcode = 'CRW29';
  end if;

  delete from public.crews where expires_at < now(); -- membrii pleacă și ei (on delete cascade)

  for attempt in 1..20 loop
    -- primii 6 octeți dintr-un UUID v4 sunt aleatori; 256 % 32 = 0, deci fiecare literă e la fel de probabilă
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(v_alpha, 1 + (get_byte(v_bytes, i) % 32), 1);
    end loop;
    begin
      insert into public.crews (code, name) values (v_code, v_name);
      return v_code;
    exception when unique_violation then
      -- cod deja folosit: mai încercăm
    end;
  end loop;
  raise exception 'crew_create: niciun cod liber' using errcode = 'CRW05';
end;
$$;

-- ── crew_info: ca înainte, plus limita pe IP. Acum volatile (scrie în rate_hits), deci PostgREST o rulează
--    read-write prin POST (supabase.rpc) ────────────────────────────────────────────────────────────────
create or replace function public.crew_info(p_code text)
returns table (name text, created_at timestamptz, expires_at timestamptz, members int)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_per_ip constant int := 300; -- citiri pe minut per IP (pagina crew-ului se reîmprospătează la 15 s)
  v_ip text := public.rate_ip_key();
begin
  if v_ip is not null and not public.rate_hit('crew_info:ip:' || v_ip, interval '1 minute', c_per_ip) then
    -- eroare, nu 0 rânduri: 0 rânduri = „nu există”, iar clientul ar uita crew-ul
    raise exception 'crew_info: prea multe cereri din aceeași rețea, mai încearcă peste un minut'
      using errcode = 'CRW29';
  end if;
  return query
    select c.name, c.created_at, c.expires_at,
           (select count(*)::int from public.crew_members m where m.crew_code = c.code)
    from public.crews c
    where c.code = upper(btrim(coalesce(p_code, ''))) and c.expires_at > now();
end;
$$;

-- Aceleași drepturi ca în crew.sql. Funcțiile interne nu se cheamă din aplicație.
revoke all on function public.crew_create(text) from public;
revoke all on function public.crew_info(text) from public;
revoke all on function public.crew_leave(text, text) from public;
grant execute on function public.crew_create(text) to anon, authenticated;
grant execute on function public.crew_info(text) to anon, authenticated;
grant execute on function public.crew_leave(text, text) to anon, authenticated;
revoke all on function public.rate_ip_key() from public, anon, authenticated;
revoke all on function public.rate_hit(text, interval, int) from public, anon, authenticated;

-- PostgREST vede imediat track_event și noul crew_info (volatile).
notify pgrst, 'reload schema';

-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════
-- PASUL 2: DOAR după ce clientul nou e live și evenimentele vin prin track_event. Selectezi doar blocul ăsta → Run.
-- Închide insert-ul direct cu cheia anon; tab-urile deschise de dinainte de deploy nu mai numără (nu crapă).
-- Verificare înainte: faci ceva în aplicație pe telefon (fără ?qa), apoi rezultatul trebuie să fie > 0:
--   select count(*) from public.rate_hits where bucket like 'ev:ip:%';
-- Înapoi, dacă e nevoie:
--   grant insert on public.events to anon;
--   create policy "anon poate doar insera" on public.events for insert to anon with check (true);
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════
drop policy if exists "anon poate doar insera" on public.events;
revoke insert, update, delete, truncate on table public.events from anon, authenticated;
