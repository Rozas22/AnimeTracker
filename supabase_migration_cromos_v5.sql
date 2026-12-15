-- ════════════════════════════════════════════════════════════════════════
-- Cromos v5 · Tributo diario de la vitrina
-- ────────────────────────────────────────────────────────────────────────
-- · Cada carta de personaje de tu vitrina (máx. 3) da monedas Kurama una vez
--   al día según su nivel: Nv.1 0 · Nv.2 2 · Nv.3 4 · Nv.4 7 · Nv.5 12.
--   Debe coincidir con CARD_LEVELS en frontend/src/lib/cromos/rarity.ts.
-- · El día es el de Madrid y lo decide la base de datos (no el cliente).
-- · Una sola vez al día: clave tributo:<AAAA-MM-DD> en reward_grants, con el
--   mismo bloqueo por usuario que el resto de funciones de cromos.
-- · No toca monthly_quiz_points ni la liga oficial.
-- · Se puede ejecutar varias veces (idempotente).
-- ════════════════════════════════════════════════════════════════════════

create or replace function public.showcase_tribute(p_level integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_level when 2 then 2 when 3 then 4 when 4 then 7 when 5 then 12 else 0 end;
$$;

create or replace function public.claim_showcase_tribute(p_user bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day   date := (now() at time zone 'Europe/Madrid')::date;
  v_key   text;
  v_gain  integer;
  v_coins integer;
begin
  if p_user is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  v_key := 'tributo:' || to_char(v_day, 'YYYY-MM-DD');
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));

  if exists (select 1 from public.reward_grants where anilist_id = p_user and reward_key = v_key) then
    select kurama_coins into v_coins from public.users where anilist_id = p_user;
    return jsonb_build_object('status', 'already', 'coins', v_coins, 'day', v_day);
  end if;

  -- Solo cartas de personaje de la vitrina que el usuario tiene de verdad
  select coalesce(sum(public.showcase_tribute(uc.level)), 0)::integer into v_gain
    from public.user_showcase s
    join public.card_definitions d on d.id = s.card_id and d.kind = 'character'
    join public.user_cards uc on uc.anilist_id = s.anilist_id and uc.card_id = s.card_id
   where s.anilist_id = p_user;

  if v_gain <= 0 then
    select kurama_coins into v_coins from public.users where anilist_id = p_user;
    return jsonb_build_object('status', 'nothing', 'coins', v_coins, 'day', v_day);
  end if;

  update public.users set kurama_coins = kurama_coins + v_gain where anilist_id = p_user
  returning kurama_coins into v_coins;
  if v_coins is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  insert into public.reward_grants (anilist_id, reward_key, source, pack_type, packs, coins)
  values (p_user, v_key, 'tributo', null, 0, v_gain);

  return jsonb_build_object('status', 'ok', 'gained', v_gain, 'coins', v_coins, 'day', v_day);
end;
$$;

-- Solo el servidor (service role) puede llamarlas
revoke all on function public.showcase_tribute(integer) from public, anon, authenticated;
revoke all on function public.claim_showcase_tribute(bigint) from public, anon, authenticated;
grant execute on function public.showcase_tribute(integer) to service_role;
grant execute on function public.claim_showcase_tribute(bigint) to service_role;

notify pgrst, 'reload schema';
