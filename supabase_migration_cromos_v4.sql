-- ════════════════════════════════════════════════════════════════════════════
-- Cromos v4 · Fase A: subir de nivel los cromos (Nv. 1 a Nv. 5)
-- Se puede ejecutar varias veces sin romper nada.
--
-- · El nivel es de TU copia de la carta (user_cards.level), no de la carta.
-- · Subir gasta copias repetidas de esa misma carta + Monedas Kurama. Siempre
--   te quedas con al menos 1 copia.
--     v = valor de reciclaje (común 5 · rara 15 · épica 40 · mítica 120)
--     a Nv. 2: 1 copia            a Nv. 3: 1 copia + 2v
--     a Nv. 4: 2 copias + 4v      a Nv. 5: 2 copias + 8v
--   Desde el Nv. 3, cada copia que falte se puede pagar con 5v monedas
--   (más caro que reciclarla, que da 1v: no se puede sacar provecho).
-- · Las cartas exclusivas (Campeón Mensual) no suben de nivel.
-- · Cada subida se apunta en reward_grants con su clave (mejora:<uuid>) y
--   origen 'mejora' (no 'nivel': ese ya lo usan los sobres por nivel). Un
--   doble clic o un reintento no cobra dos veces. Mismo cerrojo por usuario
--   que abrir sobres y reciclar.
-- · No toca monthly_quiz_points ni nada de la liga.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.user_cards add column if not exists level      smallint    not null default 1;
alter table public.user_cards add column if not exists leveled_at timestamptz;
do $$ begin
  alter table public.user_cards add constraint user_cards_level_range check (level between 1 and 5);
exception when duplicate_object then null; end $$;

-- Coste de subir AL nivel p_to: copias de la carta y monedas
create or replace function public.card_level_copies(p_to integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_to when 2 then 1 when 3 then 1 when 4 then 2 when 5 then 2 else null end;
$$;

create or replace function public.card_level_coins(p_rarity text, p_to integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select public.recycle_value(p_rarity) * case p_to when 2 then 0 when 3 then 2 when 4 then 4 when 5 then 8 else null end;
$$;

-- Sube UNA carta un nivel. p_allow_coins: pagar con monedas las copias que
-- falten (solo desde el Nv. 3). Devuelve jsonb con status:
--   ok | already (esa clave ya se usó) | not_owned | max | blocked (exclusiva)
--   | not_enough (faltan copias) | no_coins | invalid
create or replace function public.level_up_card(p_user bigint, p_card bigint, p_key text, p_allow_coins boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind    text;
  v_rarity  text;
  v_copies  integer;
  v_level   integer;
  v_to      integer;
  v_need    integer;
  v_use     integer;
  v_missing integer;
  v_cost    integer;
  v_coins   integer;
begin
  if p_user is null or p_card is null or p_key is null or p_key !~ '^mejora:[0-9a-f-]{36}$' then
    return jsonb_build_object('status', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));

  if exists (select 1 from public.reward_grants where anilist_id = p_user and reward_key = p_key) then
    select uc.level, uc.copies into v_level, v_copies from public.user_cards uc where uc.anilist_id = p_user and uc.card_id = p_card;
    select kurama_coins into v_coins from public.users where anilist_id = p_user;
    return jsonb_build_object('status', 'already', 'level', v_level, 'copies', v_copies, 'coins', v_coins);
  end if;

  select kind, rarity into v_kind, v_rarity from public.card_definitions where id = p_card;
  if v_kind is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  if v_kind <> 'character' then
    return jsonb_build_object('status', 'blocked');
  end if;

  select copies, level into v_copies, v_level from public.user_cards where anilist_id = p_user and card_id = p_card for update;
  if v_copies is null then
    return jsonb_build_object('status', 'not_owned');
  end if;
  if v_level >= 5 then
    return jsonb_build_object('status', 'max', 'level', v_level);
  end if;

  v_to      := v_level + 1;
  v_need    := public.card_level_copies(v_to);
  v_use     := least(v_copies - 1, v_need);
  v_missing := v_need - v_use;
  if v_missing > 0 and (v_to < 3 or not coalesce(p_allow_coins, false)) then
    return jsonb_build_object('status', 'not_enough', 'need', v_need, 'have', v_copies - 1);
  end if;

  v_cost := public.card_level_coins(v_rarity, v_to) + v_missing * 5 * public.recycle_value(v_rarity);
  select kurama_coins into v_coins from public.users where anilist_id = p_user for update;
  if coalesce(v_coins, 0) < v_cost then
    return jsonb_build_object('status', 'no_coins', 'cost', v_cost, 'coins', coalesce(v_coins, 0));
  end if;

  update public.user_cards
     set copies = copies - v_use, level = v_to, leveled_at = now()
   where anilist_id = p_user and card_id = p_card;
  if v_cost > 0 then
    update public.users set kurama_coins = kurama_coins - v_cost where anilist_id = p_user
    returning kurama_coins into v_coins;
  end if;
  insert into public.reward_grants (anilist_id, reward_key, source, pack_type, packs, coins)
  values (p_user, p_key, 'mejora', null, 0, 0);

  return jsonb_build_object('status', 'ok', 'level', v_to, 'copies', v_copies - v_use, 'usedCopies', v_use, 'spent', v_cost, 'coins', v_coins);
end;
$$;

-- Solo el servidor (service role) puede llamarlas
revoke all on function public.card_level_copies(integer) from public, anon, authenticated;
revoke all on function public.card_level_coins(text, integer) from public, anon, authenticated;
revoke all on function public.level_up_card(bigint, bigint, text, boolean) from public, anon, authenticated;
grant execute on function public.card_level_copies(integer) to service_role;
grant execute on function public.card_level_coins(text, integer) to service_role;
grant execute on function public.level_up_card(bigint, bigint, text, boolean) to service_role;

notify pgrst, 'reload schema';
