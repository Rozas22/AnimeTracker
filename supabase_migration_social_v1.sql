-- ════════════════════════════════════════════════════════════════════════
-- Social v1 · Batallas de cromos entre amigos
-- ────────────────────────────────────────────────────────────────────────
-- El servidor (frontend/src/lib/cromos/battle.ts) calcula el combate con una
-- semilla y lo guarda aquí. Esta función solo registra y premia:
--   · como mucho 20 batallas al día (día de Madrid) por retador;
--   · victoria = +5 monedas, máximo 3 victorias premiadas al día y una por
--     rival y día (clave batalla:<día>:<rival> en reward_grants);
--   · misma request_key = misma batalla (nunca se cobra ni paga dos veces).
-- No se apuestan ni se pierden cartas ni monedas. No toca la liga oficial,
-- quiz_points ni monthly_quiz_points.
-- Tabla con RLS y sin políticas (solo service role). Idempotente.
-- ════════════════════════════════════════════════════════════════════════

create table if not exists public.card_battles (
  id              uuid        primary key default gen_random_uuid(),
  request_key     text        not null unique check (char_length(request_key) between 1 and 80),
  challenger      bigint      not null,
  opponent        bigint      not null,
  challenger_score smallint   not null,
  opponent_score  smallint    not null,
  winner          bigint,
  rounds          jsonb       not null default '[]'::jsonb,
  coins           integer     not null default 0,
  created_at      timestamptz not null default now()
);
create index if not exists card_battles_challenger on public.card_battles (challenger, created_at desc);
create index if not exists card_battles_opponent   on public.card_battles (opponent, created_at desc);

alter table public.card_battles enable row level security;
revoke all on public.card_battles from anon, authenticated;

create or replace function public.record_card_battle(
  p_user bigint, p_opponent bigint, p_key text, p_my_score integer, p_opp_score integer, p_rounds jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day      date := (now() at time zone 'Europe/Madrid')::date;
  v_start    timestamptz := (v_day::timestamp at time zone 'Europe/Madrid');
  v_existing public.card_battles%rowtype;
  v_count    integer;
  v_wins     integer;
  v_won      boolean;
  v_coins    integer := 0;
  v_reward   text;
  v_id       uuid;
begin
  if p_user is null or p_opponent is null or p_key is null
     or p_my_score not between 0 and 3 or p_opp_score not between 0 and 3
     or jsonb_typeof(p_rounds) <> 'array' or jsonb_array_length(p_rounds) > 5 then
    return jsonb_build_object('status', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cromos-' || p_user, 0));

  select * into v_existing from public.card_battles where request_key = p_key;
  if found then
    if v_existing.challenger <> p_user then
      return jsonb_build_object('status', 'invalid');
    end if;
    return jsonb_build_object('status', 'already', 'id', v_existing.id, 'coins', v_existing.coins);
  end if;

  select count(*) into v_count from public.card_battles where challenger = p_user and created_at >= v_start;
  if v_count >= 20 then
    return jsonb_build_object('status', 'limit');
  end if;

  v_won := p_my_score > p_opp_score;
  if v_won and p_opponent <> p_user then
    v_reward := 'batalla:' || to_char(v_day, 'YYYY-MM-DD') || ':' || p_opponent;
    select count(*) into v_wins from public.reward_grants
     where anilist_id = p_user and source = 'batalla' and granted_at >= v_start;
    if v_wins < 3 and not exists (select 1 from public.reward_grants where anilist_id = p_user and reward_key = v_reward) then
      insert into public.reward_grants (anilist_id, reward_key, source, coins) values (p_user, v_reward, 'batalla', 5);
      update public.users set kurama_coins = kurama_coins + 5 where anilist_id = p_user;
      v_coins := 5;
    end if;
  end if;

  insert into public.card_battles (request_key, challenger, opponent, challenger_score, opponent_score, winner, rounds, coins)
  values (
    p_key, p_user, p_opponent, p_my_score, p_opp_score,
    case when p_my_score > p_opp_score then p_user when p_opp_score > p_my_score then p_opponent end,
    p_rounds, v_coins
  )
  returning id into v_id;

  return jsonb_build_object('status', 'ok', 'id', v_id, 'coins', v_coins, 'left', 19 - v_count);
end;
$$;

revoke all on function public.record_card_battle(bigint, bigint, text, integer, integer, jsonb) from public, anon, authenticated;
grant execute on function public.record_card_battle(bigint, bigint, text, integer, integer, jsonb) to service_role;
