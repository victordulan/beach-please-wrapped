-- Evenimente anonime pentru dashboard și tracțiune (Task 8). Fără date personale.
-- ref = id aleator de dispozitiv sau cod scurt de invitație, niciodată nume/email.
-- Ordinea: schema.sql → crew.sql → hardening.sql (track_event, n_demo în view, PASUL 2 scoate politica de insert).
-- După hardening.sql nu-l mai rula: în SQL Editor dă „cannot drop columns from view” și nu schimbă nimic.
create table if not exists public.events (
  id bigint generated always as identity primary key,
  type text not null check (type in ('wrapped_generated','story_shared','presale_click','mosh_peak','mosh_join','invite_click')),
  ref text check (char_length(ref) <= 32),
  created_at timestamptz not null default now()
);

alter table public.events enable row level security;

drop policy if exists "anon poate doar insera" on public.events;
create policy "anon poate doar insera" on public.events for insert to anon with check (true);

-- anon vede doar agregate, nu rândurile
create or replace view public.event_counts as
  select type,
         count(*)::int as n,
         count(distinct ref)::int as unique_refs,
         count(*) filter (where created_at > now() - interval '24 hours')::int as n_24h
  from public.events
  group by type;

grant select on public.event_counts to anon;
