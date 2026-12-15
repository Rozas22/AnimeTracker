-- ════════════════════════════════════════════════════════════════════════
-- Cromos v8 · Estado "Supremo"
-- ────────────────────────────────────────────────────────────────────────
-- Requiere v7. Debe coincidir con frontend/src/lib/cromos/rarity.ts
-- (SUPREME_*) y bonuses.ts.
--
-- · card_definitions.evolvable: la carta puede evolucionar a Supremo. Se
--   activa para las míticas de personaje; se puede cambiar carta a carta.
-- · user_cards.supreme: tu copia es Supremo. La carta sigue en Nv. 5, así
--   que todo lo que ya existe (niveles, costes, álbum) no cambia.
-- · evolve_card_supreme(): solo si es tuya, evolucionable, Nv. 5, aún no
--   Supremo y tienes copias repetidas suficientes (5). Gasta las copias.
--   Una clave por petición evita cobrar dos veces.
-- · Supremo en el escaparate: produce 18 monedas al día (en vez de 12),
--   resonancia +20 % (en vez de +15 %) y su ventaja de rareza sube un paso:
--   rara +12 % XP · mítica +12 % XP · épica +18 monedas en el Reto (los
--   topes de v7 se mantienen: 15 % de XP, 30 monedas en el Reto).
--
-- No toca monthly_quiz_points, quiz_points ni la liga oficial.
-- Se puede ejecutar varias veces (idempotente).
-- ════════════════════════════════════════════════════════════════════════

alter table public.card_definitions add column if not exists evolvable boolean not null default false;
alter table public.user_cards       add column if not exists supreme   boolean not null default false;

update public.card_definitions set evolvable = true
 where rarity = 'mythic' and kind = 'character' and evolvable = false;

-- Las míticas nuevas que entren al catálogo también son evolucionables
create or replace function public.card_definitions_set_evolvable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.rarity = 'mythic' and new.kind = 'character' then
    new.evolvable := true;
  end if;
  return new;
end;
$$;
drop trigger if exists card_definitions_evolvable on public.card_definitions;
create trigger card_definitions_evolvable before insert on public.card_definitions
  for each row execute function public.card_definitions_set_evolvable();

-- ─── Evolución ─────────────────────────────────────────────────────────────

create or replace function public.supreme_copies()
returns integer
language sql
immutable
set search_path = ''
as $$ select 5 $$;

create or replace function public.evolve_card_supreme(p_user bigint, p_card bigint, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row   record;
  v_cost  integer := public.supreme_copies();
begin
  if p_user is null or p_card is null or p_key is null or char_length(p_key) not between 1 and 80 then
    return jsonb_build_object('status', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));

  -- La misma petición otra vez: se devuelve cómo quedó, sin cobrar
  if exists (select 1 from public.reward_grants where anilist_id = p_user and reward_key = p_key) then
    select copies into v_row from public.user_cards where anilist_id = p_user and card_id = p_card;
    return jsonb_build_object('status', 'already', 'copies', v_row.copies);
  end if;

  select uc.copies, uc.level, uc.supreme, d.evolvable, d.kind
    into v_row
    from public.user_cards uc
    join public.card_definitions d on d.id = uc.card_id
   where uc.anilist_id = p_user and uc.card_id = p_card
   for update of uc;

  if not found then
    return jsonb_build_object('status', 'not_owned');
  end if;
  if v_row.kind <> 'character' or not v_row.evolvable then
    return jsonb_build_object('status', 'not_evolvable');
  end if;
  if v_row.supreme then
    return jsonb_build_object('status', 'already_supreme');
  end if;
  if v_row.level < 5 then
    return jsonb_build_object('status', 'needs_max');
  end if;
  -- Se queda siempre al menos la copia de la carta
  if v_row.copies - 1 < v_cost then
    return jsonb_build_object('status', 'not_enough', 'copies', v_row.copies);
  end if;

  update public.user_cards
     set supreme = true, copies = copies - v_cost, leveled_at = now()
   where anilist_id = p_user and card_id = p_card;
  insert into public.reward_grants (anilist_id, reward_key, source, pack_type, packs, coins)
  values (p_user, p_key, 'supremo', null, 0, 0);

  return jsonb_build_object('status', 'ok', 'copies', v_row.copies - v_cost, 'used', v_cost);
end;
$$;

-- ─── Escaparate con Supremo ────────────────────────────────────────────────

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

  -- Producción por nivel (Supremo 18) + monedas por rareza; resonancia (Supremo 20)
  select coalesce(sum(case when uc.supreme then 18 else public.showcase_tribute(uc.level) end
                      + public.showcase_rarity_coins(d.rarity)), 0)::integer,
         coalesce(sum(case when uc.supreme then 20 else public.showcase_resonance(uc.level) end), 0)::integer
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

-- XP extra con Supremo: rara y mítica +12 % (tope total 15 % como en v7)
create or replace function public.showcase_xp_pct(p_user bigint)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select least(15,
           coalesce(sum(case when d.rarity = 'rare'
                              then case when uc.supreme then 12 else 2 * least(5, greatest(1, uc.level)) end
                              else 0 end), 0)
         + coalesce(max(case when d.rarity = 'mythic'
                              then case when uc.supreme then 12
                                        else case least(5, greatest(1, uc.level)) when 1 then 3 when 2 then 4 when 3 then 5 when 4 then 7 else 10 end end
                              else 0 end), 0))::integer
    from public.user_showcase s
    join public.card_definitions d on d.id = s.card_id and d.kind = 'character'
    join public.user_cards uc on uc.anilist_id = s.anilist_id and uc.card_id = s.card_id
   where s.anilist_id = p_user;
$$;

-- Solo el servidor (service role) puede llamarlas
revoke all on function public.supreme_copies() from public, anon, authenticated;
revoke all on function public.evolve_card_supreme(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.claim_showcase_tribute(bigint) from public, anon, authenticated;
revoke all on function public.showcase_xp_pct(bigint) from public, anon, authenticated;
revoke all on function public.card_definitions_set_evolvable() from public, anon, authenticated;
grant execute on function public.supreme_copies() to service_role;
grant execute on function public.evolve_card_supreme(bigint, bigint, text) to service_role;
grant execute on function public.claim_showcase_tribute(bigint) to service_role;
grant execute on function public.showcase_xp_pct(bigint) to service_role;

notify pgrst, 'reload schema';
