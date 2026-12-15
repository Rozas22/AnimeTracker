-- ════════════════════════════════════════════════════════════════════════
-- Cromos v6 · Producción y resonancia del escaparate
-- ────────────────────────────────────────────────────────────────────────
-- Sustituye el cálculo del tributo diario de v5:
-- · Cada carta de personaje del escaparate produce según su nivel:
--   Nv.1 1 · Nv.2 3 · Nv.3 5 · Nv.4 8 · Nv.5 12 monedas al día.
-- · Resonancia: Nv.3 +5 % · Nv.4 +10 % · Nv.5 +15 % al total del escaparate.
-- · Total = round(producción × (100 + resonancia) / 100).
--   Debe coincidir con CARD_LEVELS / showcaseTribute() en
--   frontend/src/lib/cromos/rarity.ts.
-- · Se mantiene todo lo demás de v5: día de Madrid, una vez al día con la
--   clave tributo:<AAAA-MM-DD>, mismo bloqueo por usuario y mismos permisos.
-- · No toca monthly_quiz_points ni la liga oficial.
-- · Se puede ejecutar varias veces (idempotente).
-- ════════════════════════════════════════════════════════════════════════

create or replace function public.showcase_tribute(p_level integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_level when 1 then 1 when 2 then 3 when 3 then 5 when 4 then 8 when 5 then 12 else 0 end;
$$;

create or replace function public.showcase_resonance(p_level integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_level when 3 then 5 when 4 then 10 when 5 then 15 else 0 end;
$$;

create or replace function public.claim_showcase_tribute(p_user bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day        date := (now() at time zone 'Europe/Madrid')::date;
  v_key        text;
  v_production integer;
  v_resonance  integer;
  v_gain       integer;
  v_coins      integer;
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

  -- Solo cartas de personaje del escaparate que el usuario tiene de verdad
  select coalesce(sum(public.showcase_tribute(uc.level)), 0)::integer,
         coalesce(sum(public.showcase_resonance(uc.level)), 0)::integer
    into v_production, v_resonance
    from public.user_showcase s
    join public.card_definitions d on d.id = s.card_id and d.kind = 'character'
    join public.user_cards uc on uc.anilist_id = s.anilist_id and uc.card_id = s.card_id
   where s.anilist_id = p_user;

  v_gain := round(v_production * (100 + v_resonance) / 100.0)::integer;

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

  return jsonb_build_object('status', 'ok', 'gained', v_gain, 'production', v_production,
                            'resonance', v_resonance, 'coins', v_coins, 'day', v_day);
end;
$$;

-- Solo el servidor (service role) puede llamarlas
revoke all on function public.showcase_tribute(integer) from public, anon, authenticated;
revoke all on function public.showcase_resonance(integer) from public, anon, authenticated;
revoke all on function public.claim_showcase_tribute(bigint) from public, anon, authenticated;
grant execute on function public.showcase_tribute(integer) to service_role;
grant execute on function public.showcase_resonance(integer) to service_role;
grant execute on function public.claim_showcase_tribute(bigint) to service_role;

notify pgrst, 'reload schema';
