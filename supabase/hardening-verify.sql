-- Verificare pentru hardening.sql: se rulează după PASUL 1 și, din nou, după PASUL 2.
-- Supabase → SQL Editor → lipești tot fișierul → Run → citești linia „QA-RESULT …” din eroare.
-- Eroarea e intenționată: anulează tot (evenimente, crew-uri, contoare), deci în baza de date nu rămâne nimic.
-- Apelurile se fac ca anon (ca aplicația), cu IP-uri de test 203.0.113.x (rezervate pentru documentație).
-- „insert direct” trebuie să fie „permis” înainte de PASUL 2 și „blocat” după.
begin;

-- ca prin PostgREST: headerele cererii, cu un IP de test
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.10"}', true);
set local role anon;

-- 1) track_event: 25 de apeluri cu același ref → 20 de rânduri; wrapped_generated 3× → 1; invalide → 0
do $$
begin
  for i in 1..25 loop
    perform public.track_event('mosh_join', 'qa_verify_ref');
  end loop;
  for i in 1..3 loop
    perform public.track_event('wrapped_generated', 'qa_verify_wg');
  end loop;
  perform public.track_event('hack', 'qa_verify_bad');       -- tip necunoscut
  perform public.track_event(null, 'qa_verify_bad');         -- fără tip
  perform public.track_event('mosh_join', 'qa verify bad');  -- spațiu în ref
  perform public.track_event('mosh_join', repeat('q', 33));  -- ref prea lung
end $$;

-- 2) n_demo: un eveniment cu ref „demo” crește n_demo din view cu 1 (anon citește doar view-ul)
do $$
declare
  v_before int := (select coalesce(sum(n_demo), 0)::int from public.event_counts);
begin
  perform public.track_event('presale_click', 'demo');
  perform set_config('qa.n_demo_delta',
    ((select coalesce(sum(n_demo), 0)::int from public.event_counts) - v_before)::text, true);
end $$;

-- 3) limita pe IP: 601 refuri diferite din același IP → 600 de rânduri
do $$
begin
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.11"}', true);
  for i in 1..601 loop
    perform public.track_event('story_shared', 'qa_ip_' || i);
  end loop;
end $$;

-- 4) insert direct în events cu cheia anon: permis înainte de PASUL 2, blocat după
do $$
begin
  begin
    insert into public.events (type, ref) values ('mosh_join', 'qa_verify_direct');
    perform set_config('qa.direct', 'permis', true);
  exception when insufficient_privilege then
    perform set_config('qa.direct', 'blocat', true);
  end;
end $$;

-- 5) crew: creat → intrat → ultimul iese → crew-ul dispare; un străin nu șterge un crew gol; 2 membri, 1 iese → rămâne
do $$
declare
  v_a text;
  v_b text;
  v_c text;
  v_members_a int;
  v_members_c int;
begin
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.12"}', true);
  v_a := public.crew_create('QA verificare');
  perform public.crew_join(v_a, 'qa-verify-device-1', 'QA', '{}'::jsonb);
  select i.members into v_members_a from public.crew_info(v_a) i;
  perform public.crew_leave(v_a, 'qa-verify-device-1');
  perform set_config('qa.crew_gone',
    (v_members_a = 1 and not exists (select 1 from public.crew_info(v_a)))::text, true);

  v_b := public.crew_create('QA gol');
  perform public.crew_leave(v_b, 'qa-verify-stranger');
  perform set_config('qa.crew_empty_kept', exists (select 1 from public.crew_info(v_b))::text, true);

  v_c := public.crew_create('QA doi');
  perform public.crew_join(v_c, 'qa-verify-device-a', 'QA A', '{}'::jsonb);
  perform public.crew_join(v_c, 'qa-verify-device-b', 'QA B', '{}'::jsonb);
  perform public.crew_leave(v_c, 'qa-verify-device-a');
  select i.members into v_members_c from public.crew_info(v_c) i;
  perform set_config('qa.crew_one_kept', coalesce(v_members_c = 1, false)::text, true);
  perform set_config('qa.crew_codes', v_a || ',' || v_b || ',' || v_c, true);
end $$;

-- 6) crew_create: 30 la 10 minute per IP; x-forwarded-for falsificat la fiecare cerere nu ajută
do $$
declare
  v_ok int := 0;
begin
  for i in 1..31 loop
    perform set_config('request.headers', json_build_object(
      'cf-connecting-ip', '203.0.113.13', 'x-forwarded-for', '10.0.0.' || i || ', 203.0.113.13')::text, true);
    begin
      perform public.crew_create('QA limită');
      v_ok := v_ok + 1;
    exception when sqlstate 'CRW29' then
      exit;
    end;
  end loop;
  perform set_config('qa.create_ok', v_ok::text, true);
end $$;

-- 7) crew_info: 300 pe minut per IP, apoi CRW29 (eroare, nu „nu există”)
do $$
declare
  v_ok int := 0;
begin
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.14"}', true);
  for i in 1..301 loop
    begin
      perform public.crew_info('ZZZZZZ');
      v_ok := v_ok + 1;
    exception when sqlstate 'CRW29' then
      exit;
    end;
  end loop;
  perform set_config('qa.info_ok', v_ok::text, true);
end $$;

-- 8) anon nu ajunge la funcțiile și tabelul interne
do $$
begin
  begin
    perform public.rate_hit('qa', interval '1 minute', 1);
    perform set_config('qa.internal_closed', 'false', true);
  exception when insufficient_privilege then
    begin
      perform count(*) from public.rate_hits;
      perform set_config('qa.internal_closed', 'false', true);
    exception when insufficient_privilege then
      perform set_config('qa.internal_closed', 'true', true);
    end;
  end;
end $$;

-- 9) rezultatele, ca postgres; raise exception = totul se anulează
reset role;

do $$
declare
  v_rows_ref int := (select count(*)::int from public.events where ref = 'qa_verify_ref');
  v_rows_wg int := (select count(*)::int from public.events where ref = 'qa_verify_wg');
  v_rows_bad int := (select count(*)::int from public.events where ref in ('qa_verify_bad', 'qa verify bad'));
  v_rows_ip int := (select count(*)::int from public.events where ref ~ '^qa_ip_[0-9]+$');
  v_policy boolean := exists (select 1 from pg_policies
                              where schemaname = 'public' and tablename = 'events' and policyname = 'anon poate doar insera');
  v_grant boolean := has_table_privilege('anon', 'public.events', 'INSERT');
  v_step2 text;
  v_direct_ok boolean;
  v_crews_gone boolean := not exists (select 1 from public.crews
                                      where code = split_part(current_setting('qa.crew_codes'), ',', 1));
  v_cols text := (select string_agg(column_name::text, ',' order by ordinal_position)
                  from information_schema.columns where table_schema = 'public' and table_name = 'event_counts');
  v_info_volatile boolean := (select provolatile = 'v' from pg_proc where oid = 'public.crew_info(text)'::regprocedure);
  v_rights boolean := has_function_privilege('anon', 'public.track_event(text, text)', 'EXECUTE')
                      and not has_function_privilege('anon', 'public.rate_hit(text, interval, integer)', 'EXECUTE')
                      and not has_function_privilege('anon', 'public.rate_ip_key()', 'EXECUTE')
                      and not has_table_privilege('anon', 'public.rate_hits', 'SELECT');
  v6a text;
  v6b text;
  v6c text;
  v4a text;
  v4b text;
  v_spoof_a text;
  v_spoof_b text;
  v_ipv6 boolean;
  v_spoof boolean;
  v_ok boolean;
  v_msg text;
begin
  -- cheia IP: un /64 IPv6 = un client; IPv4 scris ca IPv6 rămâne separat; cf-connecting-ip bate x-forwarded-for
  perform set_config('request.headers', '{"cf-connecting-ip":"2001:db8:1:2::1"}', true);
  v6a := public.rate_ip_key();
  perform set_config('request.headers', '{"cf-connecting-ip":"2001:db8:1:2:ffff::5"}', true);
  v6b := public.rate_ip_key();
  perform set_config('request.headers', '{"cf-connecting-ip":"2001:db8:1:3::1"}', true);
  v6c := public.rate_ip_key();
  perform set_config('request.headers', '{"x-forwarded-for":"::ffff:203.0.113.1"}', true);
  v4a := public.rate_ip_key();
  perform set_config('request.headers', '{"x-forwarded-for":"::ffff:203.0.113.2"}', true);
  v4b := public.rate_ip_key();
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.9","x-forwarded-for":"1.1.1.1, 203.0.113.9"}', true);
  v_spoof_a := public.rate_ip_key();
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.9","x-forwarded-for":"2.2.2.2, 203.0.113.9"}', true);
  v_spoof_b := public.rate_ip_key();
  v_ipv6 := v6a = v6b and v6a <> v6c and v4a <> v4b;
  v_spoof := v_spoof_a = v_spoof_b;

  v_step2 := case
    when not v_policy and not v_grant then 'aplicat'
    when v_policy and v_grant then 'nerulat'
    else 'parțial'
  end;
  -- înainte de PASUL 2 insertul direct trebuie să meargă (clienții vechi), după PASUL 2 trebuie blocat
  v_direct_ok := (v_step2 = 'nerulat' and current_setting('qa.direct') = 'permis')
                 or (v_step2 = 'aplicat' and current_setting('qa.direct') = 'blocat');

  v_ok := v_rows_ref = 20 and v_rows_wg = 1 and v_rows_bad = 0 and v_rows_ip = 600
          and current_setting('qa.n_demo_delta') = '1'
          and v_direct_ok
          and current_setting('qa.crew_gone')::boolean and v_crews_gone
          and current_setting('qa.crew_empty_kept')::boolean
          and current_setting('qa.crew_one_kept')::boolean
          and current_setting('qa.create_ok') = '30'
          and current_setting('qa.info_ok') = '300'
          and current_setting('qa.internal_closed')::boolean and v_rights
          and v_cols = 'type,n,unique_refs,n_24h,n_demo'
          and v_info_volatile and v_ipv6 and v_spoof;

  v_msg := format(
    'QA-RESULT %s | track_event 25× același ref → %s (aștept 20) | wrapped_generated 3× → %s (1) | invalide → %s (0)'
    ' | IP: 601 refuri → %s (600) | n_demo +%s (1) | PASUL 2: %s, insert direct anon: %s (%s)'
    ' | crew: ultimul iese → șters %s, străin pe crew gol → rămâne %s, 2 membri − 1 → rămâne %s'
    ' | crew_create/IP: %s apoi CRW29 (30), cu x-forwarded-for falsificat | crew_info/IP: %s apoi CRW29 (300)'
    ' | interne închise pentru anon: %s | view: %s | crew_info volatile: %s | IPv6 /64: %s | cf-connecting-ip > XFF: %s',
    case when v_ok then 'OK' else 'PROBLEMĂ' end,
    v_rows_ref, v_rows_wg, v_rows_bad, v_rows_ip, current_setting('qa.n_demo_delta'),
    v_step2, current_setting('qa.direct'),
    case v_step2 when 'nerulat' then 'aștept permis' when 'aplicat' then 'aștept blocat' else 'PASUL 2 incomplet' end,
    case when current_setting('qa.crew_gone')::boolean and v_crews_gone then 'da' else 'NU' end,
    case when current_setting('qa.crew_empty_kept')::boolean then 'da' else 'NU' end,
    case when current_setting('qa.crew_one_kept')::boolean then 'da' else 'NU' end,
    current_setting('qa.create_ok'), current_setting('qa.info_ok'),
    case when current_setting('qa.internal_closed')::boolean and v_rights then 'da' else 'NU' end,
    v_cols,
    case when v_info_volatile then 'da' else 'NU' end,
    case when v_ipv6 then 'da' else 'NU' end,
    case when v_spoof then 'da' else 'NU' end);
  raise exception '%', v_msg;
end $$;

rollback; -- nu se ajunge aici (eroarea de mai sus anulează deja tot); rămâne pentru siguranță
