-- ════════════════════════════════════════════════════════════════════════
-- Cromos v7 · Ventajas por rareza del escaparate
-- ────────────────────────────────────────────────────────────────────────
-- Solo cuentan las cartas de personaje fijadas en el escaparate que el
-- usuario tiene de verdad. Debe coincidir con
-- frontend/src/lib/cromos/bonuses.ts.
--
-- 1) Monedas por rareza en el tributo diario: común +0 · rara +1 · épica +2 ·
--    mítica +3 por carta, sumadas a la producción por nivel (v6) antes de
--    aplicar la resonancia. Mismo día de Madrid y misma clave tributo:<día>.
-- 2) XP extra al registrar episodios nuevos (solo sube el nivel de perfil):
--    · raras: +2/4/6/8/10 % por nivel (se suman entre raras);
--    · míticas: +3/4/5/7/10 % por nivel (no se suman: cuenta la mayor);
--    · total como mucho +15 % y 60 XP al día (10 XP = 1 episodio).
--    Se guarda en users.card_bonus_xp_cents (centésimas de XP) y no toca
--    anime_points, así que los PL de la liga no cambian.
--    Solo cuentan episodios por encima del máximo ya registrado de ese anime
--    (card_xp_progress): bajar y volver a subir el progreso no da nada.
-- 3) Las monedas extra del Reto diario de las épicas se dan desde el
--    servidor con grant_reward (clave reto-epica:<día>, una vez al día).
--
-- No toca monthly_quiz_points, quiz_points ni la liga oficial.
-- Tablas nuevas con RLS y sin políticas (solo service role).
-- Se puede ejecutar varias veces (idempotente).
-- ════════════════════════════════════════════════════════════════════════

alter table public.users add column if not exists card_bonus_xp_cents integer not null default 0;

create table if not exists public.card_xp_progress (
  anilist_id   bigint  not null,
  media_id     integer not null,
  max_progress integer not null default 0,
  primary key (anilist_id, media_id)
);

create table if not exists public.card_xp_log (
  anilist_id bigint  not null,
  day        date    not null,
  cents      integer not null default 0,
  primary key (anilist_id, day)
);

alter table public.card_xp_progress enable row level security;
alter table public.card_xp_log      enable row level security;
revoke all on public.card_xp_progress from anon, authenticated;
revoke all on public.card_xp_log      from anon, authenticated;

-- ─── Monedas por rareza ────────────────────────────────────────────────────

create or replace function public.showcase_rarity_coins(p_rarity text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_rarity when 'rare' then 1 when 'epic' then 2 when 'mythic' then 3 else 0 end;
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

  -- Producción por nivel + monedas por rareza; resonancia por nivel
  select coalesce(sum(public.showcase_tribute(uc.level) + public.showcase_rarity_coins(d.rarity)), 0)::integer,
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

-- ─── XP extra ──────────────────────────────────────────────────────────────

-- % de XP extra del escaparate de un usuario (raras se suman, mítica la mayor, tope 15)
create or replace function public.showcase_xp_pct(p_user bigint)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select least(15,
           coalesce(sum(case when d.rarity = 'rare' then 2 * least(5, greatest(1, uc.level)) else 0 end), 0)
         + coalesce(max(case when d.rarity = 'mythic'
                              then case least(5, greatest(1, uc.level)) when 1 then 3 when 2 then 4 when 3 then 5 when 4 then 7 else 10 end
                              else 0 end), 0))::integer
    from public.user_showcase s
    join public.card_definitions d on d.id = s.card_id and d.kind = 'character'
    join public.user_cards uc on uc.anilist_id = s.anilist_id and uc.card_id = s.card_id
   where s.anilist_id = p_user;
$$;

-- Da la XP extra de un guardado de progreso. p_progress: progreso nuevo del
-- anime; p_delta: episodios sumados en este guardado (con signo, se acota a
-- ±30). Devuelve las centésimas de XP dadas (0 si nada).
create or replace function public.grant_card_xp(p_user bigint, p_media integer, p_progress integer, p_delta integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day      date := (now() at time zone 'Europe/Madrid')::date;
  v_delta    integer := greatest(-30, least(30, coalesce(p_delta, 0)));
  v_progress integer := greatest(0, coalesce(p_progress, 0));
  v_prev     integer;
  v_base     integer;
  v_new      integer;
  v_pct      integer;
  v_gain     integer;
  v_today    integer;
begin
  if p_user is null or p_media is null or p_media <= 0 then
    return 0;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cromos-xp-' || p_user, 0));

  -- Máximo ya registrado; si es la primera vez, el progreso de antes de este guardado
  select max_progress into v_prev from public.card_xp_progress where anilist_id = p_user and media_id = p_media;
  v_base := coalesce(v_prev, greatest(0, v_progress - v_delta));
  v_new  := least(30, greatest(0, least(v_delta, v_progress - v_base)));

  insert into public.card_xp_progress (anilist_id, media_id, max_progress)
  values (p_user, p_media, greatest(v_base, v_progress))
  on conflict (anilist_id, media_id) do update set max_progress = greatest(public.card_xp_progress.max_progress, excluded.max_progress);

  if v_new <= 0 then
    return 0;
  end if;
  v_pct := public.showcase_xp_pct(p_user);
  if v_pct <= 0 then
    return 0;
  end if;

  -- 1 episodio = 10 XP = 1000 centésimas; tope diario 60 XP = 6000
  select coalesce(cents, 0) into v_today from public.card_xp_log where anilist_id = p_user and day = v_day;
  v_gain := least(v_new * 10 * v_pct, 6000 - coalesce(v_today, 0));
  if v_gain <= 0 then
    return 0;
  end if;

  insert into public.card_xp_log (anilist_id, day, cents) values (p_user, v_day, v_gain)
  on conflict (anilist_id, day) do update set cents = public.card_xp_log.cents + excluded.cents;
  update public.users set card_bonus_xp_cents = card_bonus_xp_cents + v_gain where anilist_id = p_user;
  return v_gain;
end;
$$;

-- Solo el servidor (service role) puede llamarlas
revoke all on function public.showcase_rarity_coins(text) from public, anon, authenticated;
revoke all on function public.claim_showcase_tribute(bigint) from public, anon, authenticated;
revoke all on function public.showcase_xp_pct(bigint) from public, anon, authenticated;
revoke all on function public.grant_card_xp(bigint, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.showcase_rarity_coins(text) to service_role;
grant execute on function public.claim_showcase_tribute(bigint) to service_role;
grant execute on function public.showcase_xp_pct(bigint) to service_role;
grant execute on function public.grant_card_xp(bigint, integer, integer, integer) to service_role;

notify pgrst, 'reload schema';
