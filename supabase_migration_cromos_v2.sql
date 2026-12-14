-- Cromos v2: los sobres épicos por nivel pasan a darse por tramos (cada 10
-- niveles alcanzados) con su propia clave en reward_grants (nivel-tramo:N),
-- desde la app. Así se entregan también a quien ya tenía esos niveles al
-- entrar, y nunca dos veces. Se puede ejecutar varias veces.

-- Bienvenida: solo sobres estándar (los épicos llegan por los tramos de nivel)
create or replace function public.enrol_cards(p_user bigint, p_episodes integer, p_level integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrolled timestamptz;
  v_standard integer;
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
  insert into public.reward_grants (anilist_id, reward_key, source, pack_type, packs)
  values (p_user, 'bienvenida', 'bienvenida', 'standard', v_standard)
  on conflict do nothing;
  insert into public.user_packs (anilist_id, pack_type, source, reward_key)
  select p_user, 'standard', 'bienvenida', 'bienvenida' from generate_series(1, v_standard);
  return v_standard;
end;
$$;

-- Progreso: cada 25 episodios y cada nivel nuevo, 1 sobre estándar
-- (el épico de cada 10 niveles va aparte, por tramos).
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
    insert into public.user_packs (anilist_id, pack_type, source) values (p_user, 'standard', 'nivel');
    v_lvl := v_lvl + 1;
    v_room := v_room - 1;
  end loop;

  update public.users
     set cards_episodes_awarded = cards_episodes_awarded + v_eps,
         cards_level_awarded = greatest(cards_level_awarded, l)
   where anilist_id = p_user;
  return jsonb_build_object('episodes', v_eps, 'levels', v_lvl, 'epic', 0);
end;
$$;

-- Rareza mítica: el umbral de 40.000 favoritos no lo alcanzaba ningún personaje.
-- Ahora es 20.000 (unos 30 personajes). Las cartas ya creadas solo suben.
update public.card_definitions
   set rarity = 'mythic'
 where kind = 'character' and favourites >= 20000 and rarity <> 'mythic';

revoke all on function public.enrol_cards(bigint, integer, integer) from public, anon, authenticated;
revoke all on function public.award_progress_packs(bigint, integer, integer) from public, anon, authenticated;
grant execute on function public.enrol_cards(bigint, integer, integer) to service_role;
grant execute on function public.award_progress_packs(bigint, integer, integer) to service_role;

notify pgrst, 'reload schema';
