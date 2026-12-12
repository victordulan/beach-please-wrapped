-- Crew: prieteni și grupuri fără cont (lib/crew.ts, lib/crewApi.ts, /crew).
-- Se rulează o dată în Supabase → SQL Editor (proiectul „hackstage-wrapped”). Idempotent: se poate rula din nou.
-- După el: hardening.sql (PASUL 1) pune limite pe IP la crew_create/crew_info și șterge crew-ul rămas fără membri
-- la crew_leave. Dacă rulezi din nou fișierul ăsta, rulează după el și PASUL 1 (altfel revin funcțiile de aici).
--
-- Art. 9.5, păstrăm minimul:
--   - un membru = o poreclă + payload-ul de statistici: seturi {slotId, minutes}, scor mosh, zile, ora ultimei
--     poze „HH:MM”, persona. crew_join îl RECONSTRUIEȘTE câmp cu câmp, deci nimic altceva nu ajunge în tabel;
--   - p_device = cheia crew-ului (aleatorie, din localStorage bpw.crewKey, separată de id-ul din link-urile de
--     invitație). Nu se salvează: doar sha256 în hex (device_hash). crew_get întoarce doar is_me;
--   - crew-urile expiră după 7 zile (expires_at). Un crew expirat = inexistent pentru toate funcțiile (nu mai e vizibil)
--     și se șterge (cu membrii, cascade) la următorul crew_create / crew_join. crew_join nu prelungește expirarea;
--   - membrii (crew_get) îi vede doar cine e deja în crew; cu codul singur vezi doar numele și câți sunt (crew_info);
--   - „Ieși din crew” = crew_leave, care șterge rândul.
--
-- Acces: RLS pornit și FĂRĂ politici. Tabelele nu se citesc/scriu direct, doar prin funcțiile `security definer`.

create table if not exists public.crews (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{6}$'), -- 6 caractere, fără 0/O/1/I
  name text check (name is null or char_length(name) between 1 and 40),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index if not exists crews_expires_at_idx on public.crews (expires_at);

create table if not exists public.crew_members (
  crew_code text not null references public.crews(code) on delete cascade,
  device_hash text not null check (device_hash ~ '^[0-9a-f]{64}$'), -- sha256(cheia crew-ului), niciodată cheia în clar
  nickname text not null check (char_length(nickname) between 1 and 24),
  payload jsonb not null default '{}'::jsonb check (octet_length(payload::text) <= 8192),
  updated_at timestamptz not null default now(),
  primary key (crew_code, device_hash)
);

alter table public.crews enable row level security;
alter table public.crew_members enable row level security;
-- Fără politici: anon nu vede și nu scrie nimic direct. Plus, fără drepturi pe tabele.
revoke all on table public.crews from anon, authenticated;
revoke all on table public.crew_members from anon, authenticated;

-- ── intern: payload-ul curat (doar câmpurile permise, cu tipuri și limite). {} rămâne {} (fără Wrapped) ──
create or replace function public.crew_clean_payload(p jsonb)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p is null or jsonb_typeof(p) <> 'object' or p = '{}'::jsonb then '{}'::jsonb
    else jsonb_build_object(
      'v', 1,
      'sets', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'slotId', e->>'slotId',
                 'minutes', least(600, greatest(0, round((e->>'minutes')::numeric)))::int))
        from (
          select e from jsonb_array_elements(case when jsonb_typeof(p->'sets') = 'array' then p->'sets' else '[]'::jsonb end) e
          limit 200
        ) s
        where jsonb_typeof(e) = 'object'
          and (e->>'slotId') ~ '^[a-z0-9-]{1,40}$'
          and jsonb_typeof(e->'minutes') = 'number'
      ), '[]'::jsonb),
      'topMosh', case when jsonb_typeof(p->'topMosh') = 'number'
                      then least(100, greatest(0, round((p->>'topMosh')::numeric)))::int end,
      'daysPresent', case when jsonb_typeof(p->'daysPresent') = 'number'
                          then least(5, greatest(0, round((p->>'daysPresent')::numeric)))::int else 0 end,
      'latestShot', case when (p->>'latestShot') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then p->>'latestShot' end,
      'persona', case when (p->>'persona') ~ '^[a-z_]{1,32}$' then p->>'persona' end
    )
  end;
$$;

-- ── crew_create: un crew nou, cu cod unic de 6 caractere (și curățenia crew-urilor expirate) ──────────
create or replace function public.crew_create(p_name text default null)
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 de caractere, ca în lib/crew.ts
  v_name text := nullif(left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g')), 40), '');
  v_bytes bytea;
  v_code text;
begin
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

-- ── crew_info: numele, expirarea și numărul de membri (0 rânduri = nu există sau a expirat) ─────────
create or replace function public.crew_info(p_code text)
returns table (name text, created_at timestamptz, expires_at timestamptz, members int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.name, c.created_at, c.expires_at,
         (select count(*)::int from public.crew_members m where m.crew_code = c.code)
  from public.crews c
  where c.code = upper(btrim(coalesce(p_code, ''))) and c.expires_at > now();
$$;

-- ── crew_join: intră sau își actualizează porecla/payload-ul (upsert). Nu prelungește expirarea ─────
create or replace function public.crew_join(p_code text, p_device text, p_nick text, p_payload jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_nick text := btrim(regexp_replace(coalesce(p_nick, ''), '[[:cntrl:]]', '', 'g'));
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_hash text;
  v_others int;
begin
  if v_code !~ '^[A-HJ-NP-Z2-9]{6}$' then
    raise exception 'crew_join: cod invalid' using errcode = 'CRW00';
  end if;
  if p_device is null or char_length(p_device) not between 4 and 64 then
    raise exception 'crew_join: dispozitiv invalid' using errcode = 'CRW00';
  end if;
  if char_length(v_nick) not between 1 and 24 then
    raise exception 'crew_join: porecla are 1–24 de caractere' using errcode = 'CRW00';
  end if;
  if jsonb_typeof(v_payload) <> 'object' or octet_length(v_payload::text) > 8192 then
    raise exception 'crew_join: payload invalid sau peste 8 KB' using errcode = 'CRW00';
  end if;
  -- lista albă a cheilor (aceleași ca CrewPayload din lib/crew.ts): orice altceva = refuzat
  if exists (
    select 1 from jsonb_object_keys(v_payload) k
    where k not in ('v', 'sets', 'topMosh', 'daysPresent', 'latestShot', 'persona')
  ) then
    raise exception 'crew_join: payload cu chei nepermise' using errcode = 'CRW00';
  end if;

  delete from public.crews where expires_at < now();

  -- blocăm rândul crew-ului, ca două intrări simultane să nu treacă amândouă de limita de 30
  perform 1 from public.crews where code = v_code and expires_at > now() for update;
  if not found then
    raise exception 'crew_join: crew-ul nu există sau a expirat' using errcode = 'CRW04';
  end if;

  v_hash := encode(sha256(convert_to(p_device, 'utf8')), 'hex');
  select count(*) into v_others from public.crew_members where crew_code = v_code and device_hash <> v_hash;
  if v_others >= 30 then
    raise exception 'crew_join: crew-ul e plin (30)' using errcode = 'CRW09';
  end if;

  insert into public.crew_members (crew_code, device_hash, nickname, payload, updated_at)
  values (v_code, v_hash, v_nick, public.crew_clean_payload(v_payload), now())
  on conflict (crew_code, device_hash)
  do update set nickname = excluded.nickname, payload = excluded.payload, updated_at = now();
end;
$$;

-- ── crew_get: membrii unui crew activ, DOAR pentru cine e deja membru (review: codul singur nu ajunge).
--    Un străin cu codul vede doar crew_info (nume + câți membri) și ecranul de intrare. Fără id/hash: doar is_me ──
create or replace function public.crew_get(p_code text, p_device text)
returns table (nickname text, payload jsonb, updated_at timestamptz, is_me boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with me as (
    select encode(sha256(convert_to(coalesce(p_device, ''), 'utf8')), 'hex') as h
  )
  select m.nickname, m.payload, m.updated_at, (m.device_hash = me.h)
  from public.crew_members m
  cross join me
  join public.crews c on c.code = m.crew_code and c.expires_at > now()
  where m.crew_code = upper(btrim(coalesce(p_code, '')))
    and p_device is not null
    and exists (
      select 1 from public.crew_members x where x.crew_code = m.crew_code and x.device_hash = me.h
    )
  order by m.updated_at
  limit 30;
$$;

-- ── crew_leave: „Ieși din crew” = îți șterge rândul. (Și dintr-un crew expirat: ștergerea e mereu permisă.) ──
create or replace function public.crew_leave(p_code text, p_device text)
returns void
language sql
volatile
security definer
set search_path = public, pg_temp
as $$
  delete from public.crew_members
  where crew_code = upper(btrim(coalesce(p_code, '')))
    and device_hash = encode(sha256(convert_to(coalesce(p_device, ''), 'utf8')), 'hex');
$$;

-- Doar funcțiile publice sunt accesibile din aplicație (cheia anon). crew_clean_payload e internă.
revoke all on function public.crew_clean_payload(jsonb) from public, anon, authenticated;
revoke all on function public.crew_create(text) from public;
revoke all on function public.crew_info(text) from public;
revoke all on function public.crew_join(text, text, text, jsonb) from public;
revoke all on function public.crew_get(text, text) from public;
revoke all on function public.crew_leave(text, text) from public;
grant execute on function public.crew_create(text) to anon, authenticated;
grant execute on function public.crew_info(text) to anon, authenticated;
grant execute on function public.crew_join(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.crew_get(text, text) to anon, authenticated;
grant execute on function public.crew_leave(text, text) to anon, authenticated;

-- PostgREST vede funcțiile noi imediat (altfel: PGRST202 până la următorul reload al schemei).
notify pgrst, 'reload schema';
