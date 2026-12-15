-- ════════════════════════════════════════════════════════════════════════════
-- Cromos v3 · Fase 1: cartas de Campeón Mensual distintas cada mes
-- Se puede ejecutar varias veces sin romper nada.
--
-- · Añade card_definitions.edition (jsonb) con el mes, la estación, el número
--   de edición, los puntos con los que se ganó y la "musa" del mes.
-- · Pone nombre y edición a las cartas de campeón que ya existen, SOBRE LAS
--   MISMAS FILAS (mismo id y mismo slug): reward_grants, user_cards y las
--   vitrinas no cambian y nadie recibe nada repetido.
-- · La musa (personaje de AniList) la completa el servidor la próxima vez que
--   el campeón abre la app; si AniList falla, se queda el arte genérico.
-- · No toca monthly_quiz_points ni nada de la liga.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.card_definitions add column if not exists edition jsonb;

-- Cartas de campeón existentes (slug campeon-AAAA-MM)
with champ as (
  select d.id,
         split_part(d.slug, '-', 2)::int as y,
         split_part(d.slug, '-', 3)::int as m
    from public.card_definitions d
   where d.kind = 'exclusive'
     and d.slug ~ '^campeon-[0-9]{4}-[0-9]{2}$'
),
scored as (
  select c.id, c.y, c.m,
         (select max(w.score) from public.monthly_winners w where w.year = c.y and w.month = c.m) as score
    from champ c
)
update public.card_definitions d
   set name = 'Campeón de '
              || (array['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'])[s.m]
              || ' ' || s.y,
       edition = coalesce(d.edition, '{}'::jsonb) || jsonb_build_object(
         'v', 1,
         'month', s.m,
         'year', s.y,
         'season', (array['WINTER','SPRING','SUMMER','FALL'])[((s.m - 1) / 3) + 1],
         'edition', (s.y - 2026) * 12 + (s.m - 8) + 1,   -- agosto 2026 = 1
         'score', s.score,
         -- se conserva la musa si ya la tenía
         'muse', coalesce(d.edition -> 'muse', 'null'::jsonb),
         'museTried', coalesce(d.edition -> 'museTried', 'null'::jsonb)
       ),
       image_url = coalesce(nullif(d.image_url, ''), '/cards/campeon.webp')
  from scored s
 where d.id = s.id;

notify pgrst, 'reload schema';

-- Comprobación (opcional): deberían salir tus meses con su nombre y edición
-- select id, slug, name, edition from public.card_definitions where slug like 'campeon-%' order by slug;


-- ════════════════════════════════════════════════════════════════════════════
-- Cromos v3 · Fase 2: reciclar cromos repetidos por Monedas Kurama
--
-- Valores: común 5 · rara 15 · épica 40 · mítica 120 monedas por copia.
-- (Un sobre estándar cuesta 100: reciclar nunca da más que abrir.)
-- · Siempre te quedas al menos con 1 copia de cada carta.
-- · Las cartas exclusivas (Campeón Mensual) no se pueden reciclar.
-- · Cada reciclaje se apunta en reward_grants con su clave (p_key): si la
--   misma petición llega dos veces (doble clic, reintento), no paga dos veces.
-- · Todo ocurre en una sola transacción con el mismo cerrojo por usuario que
--   grant_reward, así que no se mezcla con abrir o canjear sobres a la vez.
-- · No toca monthly_quiz_points ni nada de la liga.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.recycle_value(p_rarity text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_rarity when 'common' then 5 when 'rare' then 15 when 'epic' then 40 when 'mythic' then 120 else 0 end;
$$;

-- Recicla p_count copias de UNA carta. Devuelve jsonb con status:
--   ok | already (esa clave ya se usó) | not_enough (te quedarías sin ella)
--   | blocked (carta exclusiva) | invalid
create or replace function public.recycle_duplicates(p_user bigint, p_card bigint, p_count integer, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind   text;
  v_rarity text;
  v_copies integer;
  v_gain   integer;
  v_coins  integer;
begin
  if p_user is null or p_card is null or p_count is null or p_count < 1 or p_count > 999
     or p_key is null or p_key !~ '^reciclaje:[0-9a-f-]{36}(:[0-9]+)?$' then
    return jsonb_build_object('status', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));

  if exists (select 1 from public.reward_grants where anilist_id = p_user and reward_key = p_key) then
    select kurama_coins into v_coins from public.users where anilist_id = p_user;
    return jsonb_build_object('status', 'already', 'coins', v_coins);
  end if;

  select kind, rarity into v_kind, v_rarity from public.card_definitions where id = p_card;
  if v_kind is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  if v_kind <> 'character' then
    return jsonb_build_object('status', 'blocked');
  end if;

  select copies into v_copies from public.user_cards where anilist_id = p_user and card_id = p_card for update;
  if v_copies is null or v_copies - p_count < 1 then
    return jsonb_build_object('status', 'not_enough', 'copies', coalesce(v_copies, 0));
  end if;

  v_gain := public.recycle_value(v_rarity) * p_count;
  update public.user_cards set copies = copies - p_count where anilist_id = p_user and card_id = p_card;
  -- La vitrina no se toca: la carta sigue siendo tuya (te queda al menos 1)
  insert into public.reward_grants (anilist_id, reward_key, source, pack_type, packs, coins)
  values (p_user, p_key, 'reciclaje', null, 0, v_gain);
  update public.users set kurama_coins = kurama_coins + v_gain where anilist_id = p_user
  returning kurama_coins into v_coins;

  return jsonb_build_object('status', 'ok', 'recycled', p_count, 'gained', v_gain, 'copies', v_copies - p_count, 'coins', v_coins);
end;
$$;

-- Recicla TODAS las repetidas de golpe (deja 1 copia de cada carta normal).
-- Misma idea: una transacción, una clave, nunca paga dos veces.
create or replace function public.recycle_all_duplicates(p_user bigint, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cards  integer;
  v_copies integer;
  v_gain   integer;
  v_coins  integer;
begin
  if p_user is null or p_key is null or p_key !~ '^reciclaje:[0-9a-f-]{36}$' then
    return jsonb_build_object('status', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));

  if exists (select 1 from public.reward_grants where anilist_id = p_user and reward_key = p_key) then
    select kurama_coins into v_coins from public.users where anilist_id = p_user;
    return jsonb_build_object('status', 'already', 'coins', v_coins);
  end if;

  with dup as (
    select uc.card_id, uc.copies - 1 as extra, public.recycle_value(d.rarity) as value
      from public.user_cards uc
      join public.card_definitions d on d.id = uc.card_id
     where uc.anilist_id = p_user and uc.copies > 1 and d.kind = 'character'
       for update of uc
  ), upd as (
    update public.user_cards uc set copies = 1
      from dup where uc.anilist_id = p_user and uc.card_id = dup.card_id
    returning dup.extra, dup.value
  )
  select count(*), coalesce(sum(extra), 0), coalesce(sum(extra * value), 0) into v_cards, v_copies, v_gain from upd;

  if v_copies = 0 then
    return jsonb_build_object('status', 'nothing');
  end if;

  insert into public.reward_grants (anilist_id, reward_key, source, pack_type, packs, coins)
  values (p_user, p_key, 'reciclaje', null, 0, v_gain);
  update public.users set kurama_coins = kurama_coins + v_gain where anilist_id = p_user
  returning kurama_coins into v_coins;

  return jsonb_build_object('status', 'ok', 'cards', v_cards, 'recycled', v_copies, 'gained', v_gain, 'coins', v_coins);
end;
$$;

-- Solo el servidor (service role) puede llamarlas
revoke all on function public.recycle_value(text) from public, anon, authenticated;
revoke all on function public.recycle_duplicates(bigint, bigint, integer, text) from public, anon, authenticated;
revoke all on function public.recycle_all_duplicates(bigint, text) from public, anon, authenticated;
grant execute on function public.recycle_value(text) to service_role;
grant execute on function public.recycle_duplicates(bigint, bigint, integer, text) to service_role;
grant execute on function public.recycle_all_duplicates(bigint, text) to service_role;

notify pgrst, 'reload schema';


-- ════════════════════════════════════════════════════════════════════════════
-- Cromos v3 · Fase 3: progreso de colección por anime (sets)
--
-- · Un set son los personajes que el pool de sobres puede dar de un anime:
--   los 15 con más favoritos en AniList que tienen foto.
-- · card_sets es una caché de AniList: el servidor la rellena y la refresca
--   como mucho una vez al día por anime. RLS activado y sin políticas: solo
--   el servidor (service_role) la lee y escribe.
-- · Completar un set da 1 sobre de temporada y la insignia
--   "Coleccionista: <anime>". La clave set:<animeId> en reward_grants hace
--   que nunca se dé dos veces, aunque el set cambie después.
-- · La comprobación de que el set está completo la hace la base de datos,
--   no el navegador.
-- · No toca monthly_quiz_points ni nada de la liga.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.card_sets (
  anime_id      bigint      primary key,
  anime_title   text        not null check (char_length(anime_title) between 1 and 200),
  cover_url     text        check (cover_url is null or char_length(cover_url) <= 400),
  character_ids bigint[]    not null default '{}' check (cardinality(character_ids) <= 15),
  refreshed_at  timestamptz not null default now()
);

alter table public.card_sets enable row level security;
revoke all on public.card_sets from public, anon, authenticated;
grant select, insert, update, delete on public.card_sets to service_role;

-- Sets con menos personajes que esto no cuentan (serían demasiado fáciles)
create or replace function public.set_min_size()
returns integer language sql immutable set search_path = '' as $$ select 5 $$;

-- Reclama el premio de un set si de verdad está completo.
-- Devuelve: granted | already | incomplete | invalid
create or replace function public.claim_set_reward(p_user bigint, p_anime bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_set   public.card_sets%rowtype;
  v_owned integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));

  if exists (select 1 from public.reward_grants where anilist_id = p_user and reward_key = 'set:' || p_anime) then
    return 'already';
  end if;

  select * into v_set from public.card_sets where anime_id = p_anime;
  if not found or cardinality(v_set.character_ids) < public.set_min_size() then
    return 'invalid';
  end if;

  select count(distinct d.anilist_character_id) into v_owned
    from public.user_cards uc
    join public.card_definitions d on d.id = uc.card_id
   where uc.anilist_id = p_user
     and uc.copies > 0
     and d.kind = 'character'
     and d.anilist_character_id = any (v_set.character_ids);

  if v_owned < cardinality(v_set.character_ids) then
    return 'incomplete';
  end if;

  return public.grant_reward(p_user, 'set:' || p_anime, 'coleccion', 'season', 1, 0, 0);
end;
$$;

revoke all on function public.set_min_size() from public, anon, authenticated;
revoke all on function public.claim_set_reward(bigint, bigint) from public, anon, authenticated;
grant execute on function public.set_min_size() to service_role;
grant execute on function public.claim_set_reward(bigint, bigint) to service_role;

notify pgrst, 'reload schema';
