-- =====================================================================
-- Kurama Tracker · Cromos y sobres
-- EJECUTAR ANTES de desplegar el código de esta fase. Solo añade tablas,
-- columnas y funciones: no toca la liga, el quiz ni sus puntos. Se puede
-- ejecutar más de una vez.
--
-- Seguridad: la app no usa Supabase Auth (la identidad es el anilist_id
-- verificado en el servidor), así que todas las tablas tienen RLS activado
-- y SIN políticas: el navegador (anon) no puede leer ni escribir nada. Solo
-- el servidor, con la clave de servicio, entra a través de estas funciones,
-- que hacen cada recompensa una sola vez y de forma atómica.
--
-- Imágenes: no se guarda ninguna. Las cartas apuntan a las URLs de AniList
-- y una carta solo se registra la primera vez que alguien la consigue.
-- Los sobres nunca se compran con dinero real.
-- =====================================================================

-- 1. Definiciones de cartas ---------------------------------------------
create table if not exists public.card_definitions (
  id                   bigint generated always as identity primary key,
  kind                 text        not null default 'character' check (kind in ('character', 'exclusive')),
  anilist_character_id integer     unique,
  slug                 text        unique,
  name                 text        not null check (char_length(name) between 1 and 120),
  image_url            text,
  anime_id             integer,
  anime_title          text,
  rarity               text        not null check (rarity in ('common', 'rare', 'epic', 'mythic')),
  favourites           integer     not null default 0,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check ((kind = 'character' and anilist_character_id is not null) or (kind = 'exclusive' and slug is not null))
);
create index if not exists card_definitions_anime on public.card_definitions (anime_id);
create index if not exists card_definitions_rarity on public.card_definitions (rarity);

-- 2. Colección de cada usuario ------------------------------------------
create table if not exists public.user_cards (
  anilist_id        bigint      not null,
  card_id           bigint      not null references public.card_definitions (id) on delete cascade,
  copies            integer     not null default 1 check (copies > 0),
  first_obtained_at timestamptz not null default now(),
  last_obtained_at  timestamptz not null default now(),
  primary key (anilist_id, card_id)
);
create index if not exists user_cards_card on public.user_cards (card_id);
create index if not exists user_cards_recent on public.user_cards (anilist_id, last_obtained_at desc);

-- 3. Sobres (inventario + registro de aperturas) --------------------------
-- opened_at null = sin abrir. opening = ids de las cartas que salieron.
create table if not exists public.user_packs (
  id         uuid        primary key default gen_random_uuid(),
  anilist_id bigint      not null,
  pack_type  text        not null check (pack_type in ('standard', 'season', 'epic', 'mythic')),
  source     text        not null check (char_length(source) between 1 and 40),
  reward_key text,
  created_at timestamptz not null default now(),
  opened_at  timestamptz,
  opening    jsonb
);
create index if not exists user_packs_unopened on public.user_packs (anilist_id, created_at) where opened_at is null;
create index if not exists user_packs_history on public.user_packs (anilist_id, opened_at desc) where opened_at is not null;

-- 4. Registro de recompensas (cada clave se da una sola vez) --------------
create table if not exists public.reward_grants (
  anilist_id bigint      not null,
  reward_key text        not null check (char_length(reward_key) between 1 and 80),
  source     text        not null,
  pack_type  text,
  packs      integer     not null default 0,
  coins      integer     not null default 0,
  granted_at timestamptz not null default now(),
  primary key (anilist_id, reward_key)
);
create index if not exists reward_grants_daily on public.reward_grants (anilist_id, source, granted_at desc);

-- 5. Vitrina (hasta 3 cartas fijadas) -------------------------------------
create table if not exists public.user_showcase (
  anilist_id bigint   not null,
  slot       smallint not null check (slot between 1 and 3),
  card_id    bigint   not null references public.card_definitions (id) on delete cascade,
  primary key (anilist_id, slot)
);

-- 6. Columnas nuevas en users ----------------------------------------------
-- Monedas Kurama: aparte de los puntos de liga, que nunca se gastan.
-- cards_*: punto de partida para no regalar cientos de sobres a veteranos.
alter table public.users add column if not exists kurama_coins           integer not null default 0;
alter table public.users add column if not exists cards_enrolled_at      timestamptz;
alter table public.users add column if not exists cards_episode_baseline integer not null default 0;
alter table public.users add column if not exists cards_episodes_awarded integer not null default 0;
alter table public.users add column if not exists cards_level_awarded    integer not null default 0;
do $$ begin
  alter table public.users add constraint users_kurama_coins_nonneg check (kurama_coins >= 0);
exception when duplicate_object then null; end $$;

alter table public.card_definitions enable row level security;
alter table public.user_cards       enable row level security;
alter table public.user_packs       enable row level security;
alter table public.reward_grants    enable row level security;
alter table public.user_showcase    enable row level security;

-- =====================================================================
-- Funciones (solo el servidor puede ejecutarlas)
-- =====================================================================

-- Da una recompensa una sola vez por clave. p_daily_cap limita cuántas de
-- ese origen se dan al día (0 = sin límite); si se pasa, no se guarda la
-- clave y se podrá conseguir otro día.
create or replace function public.grant_reward(
  p_user bigint, p_key text, p_source text, p_pack_type text, p_packs integer, p_coins integer, p_daily_cap integer default 0
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today integer;
begin
  if p_packs < 0 or p_packs > 10 or p_coins < 0 or p_coins > 5000 then
    return 'invalid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));
  if exists (select 1 from public.reward_grants where anilist_id = p_user and reward_key = p_key) then
    return 'already';
  end if;
  if p_daily_cap > 0 then
    select count(*) into v_today from public.reward_grants
     where anilist_id = p_user and source = p_source and granted_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
    if v_today >= p_daily_cap then
      return 'capped';
    end if;
  end if;

  insert into public.reward_grants (anilist_id, reward_key, source, pack_type, packs, coins)
  values (p_user, p_key, p_source, p_pack_type, p_packs, p_coins);
  if p_packs > 0 then
    insert into public.user_packs (anilist_id, pack_type, source, reward_key)
    select p_user, p_pack_type, p_source, p_key from generate_series(1, p_packs);
  end if;
  if p_coins > 0 then
    update public.users set kurama_coins = kurama_coins + p_coins where anilist_id = p_user;
  end if;
  return 'granted';
end;
$$;

-- Alta en los cromos: guarda el punto de partida y da el sobre de bienvenida
-- según el nivel. Devuelve cuántos sobres dio (0 si ya estaba dado de alta).
create or replace function public.enrol_cards(p_user bigint, p_episodes integer, p_level integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrolled timestamptz;
  v_standard integer;
  v_epic integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));
  select cards_enrolled_at into v_enrolled from public.users where anilist_id = p_user for update;
  if not found or v_enrolled is not null then
    return 0;
  end if;
  update public.users
     set cards_enrolled_at = now(),
         cards_episode_baseline = greatest(0, p_episodes),
         cards_episodes_awarded = 0,
         cards_level_awarded = greatest(0, p_level)
   where anilist_id = p_user;

  v_standard := case when p_level >= 10 then 3 else 2 end;
  v_epic := case when p_level >= 50 then 2 when p_level >= 30 then 1 else 0 end;
  insert into public.reward_grants (anilist_id, reward_key, source, pack_type, packs)
  values (p_user, 'bienvenida', 'bienvenida', 'standard', v_standard + v_epic)
  on conflict do nothing;
  insert into public.user_packs (anilist_id, pack_type, source, reward_key)
  select p_user, 'standard', 'bienvenida', 'bienvenida' from generate_series(1, v_standard);
  if v_epic > 0 then
    insert into public.user_packs (anilist_id, pack_type, source, reward_key)
    select p_user, 'epic', 'bienvenida', 'bienvenida' from generate_series(1, v_epic);
  end if;
  return v_standard + v_epic;
end;
$$;

-- Sobres por episodios (cada 25 desde el alta) y por subir de nivel (cada
-- nivel, épico cada 10). Como mucho 4 sobres por llamada y día para que
-- marcar animes a lo loco no llene el inventario.
create or replace function public.award_progress_packs(p_user bigint, p_episodes integer, p_level integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u record;
  v_due integer;
  v_today integer;
  v_room integer;
  v_eps integer := 0;
  v_lvl integer := 0;
  v_epic integer := 0;
  l integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));
  select cards_enrolled_at, cards_episode_baseline, cards_episodes_awarded, cards_level_awarded
    into u from public.users where anilist_id = p_user for update;
  if not found or u.cards_enrolled_at is null then
    return jsonb_build_object('episodes', 0, 'levels', 0);
  end if;

  select count(*) into v_today from public.user_packs
   where anilist_id = p_user and source in ('episodios', 'nivel')
     and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_room := greatest(0, 4 - v_today);

  v_due := floor(greatest(0, p_episodes - u.cards_episode_baseline) / 25.0)::integer - u.cards_episodes_awarded;
  -- Un salto enorme de golpe (p. ej. sincronizar con AniList) no es progreso
  -- de ahora: se da por cobrado y solo cuentan 2 sobres.
  if v_due > 12 then
    u.cards_episodes_awarded := u.cards_episodes_awarded + v_due - 2;
    update public.users set cards_episodes_awarded = u.cards_episodes_awarded where anilist_id = p_user;
    v_due := 2;
  end if;
  v_eps := least(greatest(v_due, 0), v_room);
  if v_eps > 0 then
    insert into public.user_packs (anilist_id, pack_type, source)
    select p_user, 'standard', 'episodios' from generate_series(1, v_eps);
    v_room := v_room - v_eps;
  end if;

  l := u.cards_level_awarded;
  if p_level - l > 5 then
    l := p_level - 2;
  end if;
  while l < p_level and v_room > 0 loop
    l := l + 1;
    if l % 10 = 0 then
      insert into public.user_packs (anilist_id, pack_type, source) values (p_user, 'epic', 'nivel');
      v_epic := v_epic + 1;
    else
      insert into public.user_packs (anilist_id, pack_type, source) values (p_user, 'standard', 'nivel');
    end if;
    v_lvl := v_lvl + 1;
    v_room := v_room - 1;
  end loop;

  update public.users
     set cards_episodes_awarded = cards_episodes_awarded + v_eps,
         cards_level_awarded = greatest(cards_level_awarded, l)
   where anilist_id = p_user;
  return jsonb_build_object('episodes', v_eps, 'levels', v_lvl, 'epic', v_epic);
end;
$$;

-- Abre un sobre: lo marca como abierto y suma las cartas, todo a la vez.
-- Si ya estaba abierto devuelve lo que salió entonces (no da cartas dos veces).
create or replace function public.open_pack(p_user bigint, p_pack uuid, p_cards bigint[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pack record;
  c bigint;
begin
  select id, opened_at, opening into v_pack from public.user_packs
   where id = p_pack and anilist_id = p_user for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_pack.opened_at is not null then
    return jsonb_build_object('status', 'already_opened', 'cards', v_pack.opening);
  end if;
  if p_cards is null or array_length(p_cards, 1) is null or array_length(p_cards, 1) > 6 then
    return jsonb_build_object('status', 'invalid');
  end if;

  foreach c in array p_cards loop
    insert into public.user_cards (anilist_id, card_id) values (p_user, c)
    on conflict (anilist_id, card_id)
    do update set copies = public.user_cards.copies + 1, last_obtained_at = now();
  end loop;
  update public.user_packs set opened_at = now(), opening = to_jsonb(p_cards) where id = p_pack;
  return jsonb_build_object('status', 'ok', 'cards', to_jsonb(p_cards));
end;
$$;

-- Canjea monedas por un sobre (como mucho 3 canjes al día).
create or replace function public.redeem_pack(p_user bigint, p_pack_type text, p_price integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today integer;
  v_left integer;
  v_id uuid;
begin
  if p_pack_type not in ('standard', 'season', 'epic') or p_price <= 0 then
    return jsonb_build_object('status', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));
  select count(*) into v_today from public.user_packs
   where anilist_id = p_user and source = 'canje'
     and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  if v_today >= 3 then
    return jsonb_build_object('status', 'daily_limit');
  end if;
  update public.users set kurama_coins = kurama_coins - p_price
   where anilist_id = p_user and kurama_coins >= p_price
  returning kurama_coins into v_left;
  if not found then
    return jsonb_build_object('status', 'no_coins');
  end if;
  insert into public.user_packs (anilist_id, pack_type, source) values (p_user, p_pack_type, 'canje')
  returning id into v_id;
  insert into public.reward_grants (anilist_id, reward_key, source, pack_type, packs, coins)
  values (p_user, 'canje:' || v_id, 'canje', p_pack_type, 1, -p_price);
  return jsonb_build_object('status', 'ok', 'pack', v_id, 'coins', v_left);
end;
$$;

-- Da una carta concreta (exclusivas del ganador del mes), una vez por clave.
create or replace function public.grant_card(p_user bigint, p_card bigint, p_key text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));
  if exists (select 1 from public.reward_grants where anilist_id = p_user and reward_key = p_key) then
    return 'already';
  end if;
  insert into public.reward_grants (anilist_id, reward_key, source) values (p_user, p_key, 'carta');
  insert into public.user_cards (anilist_id, card_id) values (p_user, p_card)
  on conflict (anilist_id, card_id) do update set copies = public.user_cards.copies + 1, last_obtained_at = now();
  return 'granted';
end;
$$;

-- Fija hasta 3 cartas en la vitrina; solo cartas que el usuario tiene.
create or replace function public.set_showcase(p_user bigint, p_cards bigint[])
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  i integer;
begin
  if coalesce(array_length(p_cards, 1), 0) > 3 then
    return 'too_many';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_cards, '{}')) as x(card_id)
     where not exists (select 1 from public.user_cards uc where uc.anilist_id = p_user and uc.card_id = x.card_id)
  ) then
    return 'not_owned';
  end if;
  delete from public.user_showcase where anilist_id = p_user;
  for i in 1 .. coalesce(array_length(p_cards, 1), 0) loop
    insert into public.user_showcase (anilist_id, slot, card_id) values (p_user, i, p_cards[i])
    on conflict do nothing;
  end loop;
  return 'ok';
end;
$$;

revoke all on function public.grant_reward(bigint, text, text, text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.enrol_cards(bigint, integer, integer) from public, anon, authenticated;
revoke all on function public.award_progress_packs(bigint, integer, integer) from public, anon, authenticated;
revoke all on function public.open_pack(bigint, uuid, bigint[]) from public, anon, authenticated;
revoke all on function public.redeem_pack(bigint, text, integer) from public, anon, authenticated;
revoke all on function public.grant_card(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.set_showcase(bigint, bigint[]) from public, anon, authenticated;
grant execute on function public.grant_reward(bigint, text, text, text, integer, integer, integer) to service_role;
grant execute on function public.enrol_cards(bigint, integer, integer) to service_role;
grant execute on function public.award_progress_packs(bigint, integer, integer) to service_role;
grant execute on function public.open_pack(bigint, uuid, bigint[]) to service_role;
grant execute on function public.redeem_pack(bigint, text, integer) to service_role;
grant execute on function public.grant_card(bigint, bigint, text) to service_role;
grant execute on function public.set_showcase(bigint, bigint[]) to service_role;

notify pgrst, 'reload schema';
