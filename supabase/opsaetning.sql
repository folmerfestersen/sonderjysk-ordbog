-- Sønderjysk Ordbog: database til admin-dashboardet
-- Kør hele filen én gang i Supabase: SQL Editor -> New query -> indsæt -> Run.
-- Filen kan køres igen uden at slette data (den opretter kun det, der mangler, og opdaterer funktioner).

-- ============ Tabeller ============

-- Hvem må redigere. Tilføj en række pr. person (samme mail som deres login).
create table if not exists public.admins (
  email text primary key,
  navn  text not null
);

create table if not exists public.kilder (
  noegle text primary key check (noegle ~ '^[A-Za-z0-9_-]{1,40}$'),
  titel  text not null check (char_length(titel) <= 500),
  url    text check (url is null or url ~ '^https?://'),
  nr     bigint not null default (extract(epoch from now()) * 1000)::bigint
);

-- Ét opslag pr. sønderjysk ord. Felterne svarer til ordbog.json:
-- betydning = gloser, klasse = k, eksempel = e, eksempel_da = d, varianter = v, kilde = s, egn = eg
create table if not exists public.ord (
  id           bigint generated always as identity primary key,
  ord          text not null unique check (char_length(trim(ord)) between 1 and 120),
  betydning    text check (char_length(betydning) <= 2000),
  klasse       text check (char_length(klasse) <= 40),
  eksempel     text check (char_length(eksempel) <= 1000),
  eksempel_da  text check (char_length(eksempel_da) <= 1000),
  varianter    text[] not null default '{}',
  egn          text check (char_length(egn) <= 200),
  kilde        text references public.kilder(noegle) on update cascade on delete set null,
  nr_g         bigint,  -- rækkefølge i gloser (null = ingen betydning endnu)
  nr_d         bigint,  -- rækkefølge i detaljer
  oprettet     timestamptz not null default now(),
  opdateret    timestamptz not null default now(),
  opdateret_af text
);

-- Rigsdansk -> sønderjysk (bruges af MojnBots oversætter og af ordbogens "Æwersæt")
create table if not exists public.oversaet (
  da text primary key check (char_length(da) between 1 and 120),
  sj text not null check (char_length(sj) between 1 and 200),
  nr bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create index if not exists oversaet_sj_idx on public.oversaet (lower(sj));

-- Forslag fra "Foreslå et oe" og "Ret eller foreslå" på ordbogen
create table if not exists public.forslag (
  id           bigint generated always as identity primary key,
  tid          timestamptz not null default now(),
  type         text not null check (type in ('nyt', 'ret')),
  ord          text not null check (char_length(trim(ord)) between 1 and 120),
  betydning    text check (char_length(betydning) <= 600),
  stavemaader  text check (char_length(stavemaader) <= 300),
  eksempel     text check (char_length(eksempel) <= 600),
  eksempel_da  text check (char_length(eksempel_da) <= 600),
  egn          text check (char_length(egn) <= 120),
  kommentar    text check (char_length(kommentar) <= 1500),
  status       text not null default 'ny' check (status in ('ny', 'faerdig', 'afvist')),
  behandlet_af text,
  behandlet    timestamptz
);
-- Tilføjet 3. dec. 2026: forslag til den rigsdanske oversættelse af eksemplet
alter table public.forslag add column if not exists eksempel_da text check (char_length(eksempel_da) <= 600);
create index if not exists forslag_status_idx on public.forslag (status, tid desc);

-- Besøg pr. dag og opslag pr. ord pr. dag. Ingen oplysninger om de besøgende.
create table if not exists public.besog (
  dag   date primary key,
  antal integer not null default 0
);
create table if not exists public.opslag (
  dag   date not null,
  ord   text not null,
  antal integer not null default 0,
  primary key (dag, ord)
);

-- Log over ændringer i ordbogen
create table if not exists public.aendringer (
  id       bigint generated always as identity primary key,
  tid      timestamptz not null default now(),
  hvem     text not null,
  tabel    text not null,
  handling text not null,
  noegle   text,
  foer     jsonb,
  efter    jsonb
);
create index if not exists aendringer_tid_idx on public.aendringer (tid desc);

-- ============ Hjælpefunktioner ============

create or replace function public.er_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a
                 where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function public.mit_navn() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select a.navn from public.admins a
                   where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))), 'system');
$$;

create or replace function public.i_dag() returns date
language sql stable as $$ select (now() at time zone 'Europe/Copenhagen')::date $$;

-- Stempler hvem og hvornår, og holder oversaet i trit når et ord omdøbes eller slettes
create or replace function public.ord_foer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.ord := trim(new.ord);
  new.opdateret := now();
  if coalesce(current_setting('app.import', true), '') <> '1' then
    new.opdateret_af := public.mit_navn();
  end if;
  if new.betydning is not null and trim(new.betydning) = '' then new.betydning := null; end if;
  if new.betydning is not null and new.nr_g is null then new.nr_g := (extract(epoch from now()) * 1000)::bigint; end if;
  if new.nr_d is null and (coalesce(new.klasse, new.eksempel, new.eksempel_da, new.egn, new.kilde) is not null
                           or cardinality(new.varianter) > 0) then
    new.nr_d := (extract(epoch from now()) * 1000)::bigint;
  end if;
  return new;
end $$;

create or replace function public.ord_efter() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.ord <> new.ord then
    update public.oversaet set sj = new.ord where sj = old.ord;
  elsif tg_op = 'DELETE' then
    delete from public.oversaet where sj = old.ord;
  end if;
  return null;
end $$;

create or replace function public.log_aendring() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if coalesce(current_setting('app.import', true), '') = '1' then return null; end if;
  -- Nøglefeltets navn kommer som argument fra triggeren (ord, da eller noegle)
  k := coalesce(case when tg_op <> 'DELETE' then to_jsonb(new) end,
                case when tg_op <> 'INSERT' then to_jsonb(old) end) ->> tg_argv[0];
  insert into public.aendringer (hvem, tabel, handling, noegle, foer, efter)
  values (public.mit_navn(), tg_table_name, lower(tg_op), k,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

drop trigger if exists ord_foer on public.ord;
create trigger ord_foer before insert or update on public.ord for each row execute function public.ord_foer();
drop trigger if exists ord_efter on public.ord;
create trigger ord_efter after update or delete on public.ord for each row execute function public.ord_efter();
drop trigger if exists log_ord on public.ord;
create trigger log_ord after insert or update or delete on public.ord for each row execute function public.log_aendring('ord');
drop trigger if exists log_oversaet on public.oversaet;
create trigger log_oversaet after insert or update or delete on public.oversaet for each row execute function public.log_aendring('da');
drop trigger if exists log_kilder on public.kilder;
create trigger log_kilder after insert or update or delete on public.kilder for each row execute function public.log_aendring('noegle');

-- Simpel spambremse: højst 30 forslag på 10 minutter fra hele internettet
create or replace function public.forslag_bremse() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.er_admin() then
    if (select count(*) from public.forslag where tid > now() - interval '10 minutes') >= 30 then
      raise exception 'For mange forslag lige nu. Prøv igen om lidt.';
    end if;
    new.status := 'ny'; new.behandlet_af := null; new.behandlet := null; new.tid := now();
  end if;
  return new;
end $$;
drop trigger if exists forslag_bremse on public.forslag;
create trigger forslag_bremse before insert on public.forslag for each row execute function public.forslag_bremse();

-- Er kaldet fra en robot? (PostgREST sender request-headers med)
create or replace function public.er_robot() returns boolean
language sql stable as $$
  select coalesce(current_setting('request.headers', true)::json ->> 'user-agent', '')
         ~* '(bot|crawl|spider|preview|headless|lighthouse)';
$$;

-- Tæl et besøg (kaldes af ordbogen én gang pr. sidevisning)
create or replace function public.tael_besog() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.er_robot() then return; end if;
  insert into public.besog (dag, antal) values (public.i_dag(), 1)
  on conflict (dag) do update set antal = public.besog.antal + 1;
end $$;

-- Tæl et opslag af et ord (kun ord, der findes i ordbogen)
create or replace function public.tael_opslag(p_ord text) returns void
language plpgsql security definer set search_path = public as $$
declare o text := lower(trim(coalesce(p_ord, '')));
begin
  if public.er_robot() or o = '' or char_length(o) > 120 then return; end if;
  if not exists (select 1 from public.ord where lower(ord) = o)
     and not exists (select 1 from public.oversaet where lower(sj) = o) then return; end if;
  insert into public.opslag (dag, ord, antal) values (public.i_dag(), o, 1)
  on conflict (dag, ord) do update set antal = public.opslag.antal + 1;
end $$;

-- Engangs-import af den eksisterende ordbog.json (kun admins, kun når databasen er tom)
create or replace function public.importer(p_kilder jsonb, p_ord jsonb, p_oversaet jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare n_ord int; n_ov int; n_k int;
begin
  if not public.er_admin() then raise exception 'Kun for admins'; end if;
  if exists (select 1 from public.ord) then raise exception 'Databasen har allerede ord. Importen er kun til første gang.'; end if;
  perform set_config('app.import', '1', true);

  insert into public.kilder (noegle, titel, url, nr)
  select x->>'noegle', x->>'titel', nullif(x->>'url', ''), (x->>'nr')::bigint
  from jsonb_array_elements(p_kilder) x
  on conflict (noegle) do nothing;
  get diagnostics n_k = row_count;

  insert into public.ord (ord, betydning, klasse, eksempel, eksempel_da, varianter, egn, kilde, nr_g, nr_d, opdateret_af)
  select x->>'ord', x->>'betydning', x->>'klasse', x->>'eksempel', x->>'eksempel_da',
         coalesce(array(select jsonb_array_elements_text(x->'varianter')), '{}'),
         x->>'egn', x->>'kilde', (x->>'nr_g')::bigint, (x->>'nr_d')::bigint, 'import'
  from jsonb_array_elements(p_ord) x;
  get diagnostics n_ord = row_count;

  insert into public.oversaet (da, sj, nr)
  select x->>'da', x->>'sj', (x->>'nr')::bigint from jsonb_array_elements(p_oversaet) x;
  get diagnostics n_ov = row_count;

  insert into public.aendringer (hvem, tabel, handling, noegle)
  values (public.mit_navn(), 'alle', 'import', format('%s ord, %s oversættelser, %s kilder', n_ord, n_ov, n_k));
  return format('%s ord, %s oversættelser og %s kilder er importeret', n_ord, n_ov, n_k);
end $$;

-- Tal til oversigten i dashboardet
create or replace function public.statistik(p_dage int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.er_admin() then raise exception 'Kun for admins'; end if;
  return jsonb_build_object(
    'i_dag', public.i_dag(),
    'besog', coalesce((select jsonb_object_agg(dag, antal) from public.besog), '{}'::jsonb),
    'top', coalesce((select jsonb_agg(t) from (
              select ord, sum(antal)::int as antal from public.opslag
              where dag > public.i_dag() - p_dage group by ord order by 2 desc, 1 limit 25) t), '[]'::jsonb),
    'opslag_ialt', coalesce((select sum(antal) from public.opslag where dag > public.i_dag() - p_dage), 0),
    'ord', (select count(*) from public.ord),
    'forslag_nye', (select count(*) from public.forslag where status = 'ny')
  );
end $$;

-- ============ Adgang (Row Level Security) ============

alter table public.admins     enable row level security;
alter table public.kilder     enable row level security;
alter table public.ord        enable row level security;
alter table public.oversaet   enable row level security;
alter table public.forslag    enable row level security;
alter table public.besog      enable row level security;
alter table public.opslag     enable row level security;
alter table public.aendringer enable row level security;

do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public'
           and tablename in ('admins','kilder','ord','oversaet','forslag','besog','opslag','aendringer') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Ordbogen er offentlig: alle må læse ord, oversættelser og kilder
create policy "alle laeser" on public.kilder   for select using (true);
create policy "alle laeser" on public.ord      for select using (true);
create policy "alle laeser" on public.oversaet for select using (true);
-- Kun admins må rette
create policy "admin retter" on public.kilder   for all to authenticated using (public.er_admin()) with check (public.er_admin());
create policy "admin retter" on public.ord      for all to authenticated using (public.er_admin()) with check (public.er_admin());
create policy "admin retter" on public.oversaet for all to authenticated using (public.er_admin()) with check (public.er_admin());
-- Alle må sende forslag, kun admins må se og behandle dem
create policy "alle foreslaar" on public.forslag for insert with check (true);
create policy "admin ser"      on public.forslag for select to authenticated using (public.er_admin());
create policy "admin behandler" on public.forslag for update to authenticated using (public.er_admin()) with check (public.er_admin());
create policy "admin sletter"  on public.forslag for delete to authenticated using (public.er_admin());
-- Tal, log og adminliste: kun admins må læse
create policy "admin ser" on public.besog      for select to authenticated using (public.er_admin());
create policy "admin ser" on public.opslag     for select to authenticated using (public.er_admin());
create policy "admin ser" on public.aendringer for select to authenticated using (public.er_admin());
create policy "admin ser" on public.admins     for select to authenticated using (public.er_admin());

-- Rettigheder til Data API'et (nye Supabase-projekter kræver dem eksplicit)
grant usage on schema public to anon, authenticated;
grant select on public.kilder, public.ord, public.oversaet to anon, authenticated;
grant insert, update, delete on public.kilder, public.ord, public.oversaet to authenticated;
grant insert on public.forslag to anon, authenticated;
grant select, update, delete on public.forslag to authenticated;
grant select on public.besog, public.opslag, public.aendringer, public.admins to authenticated;
revoke all on function public.importer(jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.statistik(int) from public, anon;
grant execute on function public.tael_besog() to anon, authenticated;
grant execute on function public.tael_opslag(text) to anon, authenticated;
grant execute on function public.importer(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.statistik(int) to authenticated;
grant execute on function public.er_admin() to anon, authenticated;

-- ============ Dagens oe (planlægges i dashboardet) ============
create table if not exists public.dagens_ord (
  dag      date primary key,
  ord      text not null check (char_length(trim(ord)) between 1 and 120),
  valgt_af text,
  oprettet timestamptz not null default now()
);
create or replace function public.dagens_ord_foer() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.ord := trim(new.ord); new.valgt_af := public.mit_navn(); return new; end $$;
drop trigger if exists dagens_ord_foer on public.dagens_ord;
create trigger dagens_ord_foer before insert or update on public.dagens_ord for each row execute function public.dagens_ord_foer();
drop trigger if exists log_dagens_ord on public.dagens_ord;
create trigger log_dagens_ord after insert or update or delete on public.dagens_ord for each row execute function public.log_aendring('dag');
alter table public.dagens_ord enable row level security;
drop policy if exists "alle ser i dag" on public.dagens_ord;
drop policy if exists "admin planlaegger" on public.dagens_ord;
-- Alle kan se dagens og tidligere dages oe, men ikke de kommende (så overraskelsen holder)
create policy "alle ser i dag" on public.dagens_ord for select using (dag <= public.i_dag());
create policy "admin planlaegger" on public.dagens_ord for all to authenticated using (public.er_admin()) with check (public.er_admin());
grant select on public.dagens_ord to anon, authenticated;
grant insert, update, delete on public.dagens_ord to authenticated;

-- ============ Automatisk dagens oe ============
-- Hvert ord får et "lod" pr. dag (md5 af dato + ord), og ordet med det laveste lod vinder.
-- Det giver et tilfældigt ord hver dag, og dagens ord skifter ikke, når der kommer nye ord i ordbogen
-- (kun hvis det nye ord tilfældigvis vinder). Siden og dashboardet bruger begge disse funktioner.
create or replace function public.auto_oe_liste(p_fra date, p_antal int default 1)
returns table (dag date, ord text)
language sql stable security definer set search_path = public as $$
  select d::date,
         (select o.ord from public.ord o
          where o.betydning is not null and char_length(o.ord) > 3 and o.ord = lower(o.ord) and o.ord !~ '[/(]'
            and o.ord <> all (array['mojn','nau','lich','hæ','goj','meje','ålle','hee','jem','wo','vå','gek','soj','daw','jen','tow','trej','fie','syw','ååt','tyyw','klok','ring','pråblem','put','pot','bull','kjø','wie','svat','røj','biel','boch','moe','fae','broe','duels'])
          order by md5(d::date::text || '|' || o.ord) limit 1)
  from generate_series(p_fra, p_fra + (least(greatest(p_antal, 1), 120) - 1), interval '1 day') d
$$;
-- Dagens oe: det planlagte, ellers det automatiske
create or replace function public.dagens_oe() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select d.ord from public.dagens_ord d where d.dag = public.i_dag()),
                  (select a.ord from public.auto_oe_liste(public.i_dag(), 1) a))
$$;
grant execute on function public.auto_oe_liste(date, int) to anon, authenticated;
grant execute on function public.dagens_oe() to anon, authenticated;
