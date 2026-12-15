-- ════════════════════════════════════════════════════════════════════════════
-- Kurama Wrapped · Fase A: datos del resumen anual
-- Se puede ejecutar varias veces sin romper nada.
--
-- · wrapped_snapshots: el resumen de cada usuario y año ya calculado (jsonb).
--   En diciembre el servidor lo actualiza como mucho cada 6 horas, leyendo de
--   AniList solo la actividad nueva (activity_state guarda por dónde iba).
--   El 1 de enero un cron lo congela (finalized_at) y queda como histórico.
-- · league_month_history: puntos y puesto de cada mes de la liga, para los
--   próximos Wrapped. Hoy solo constan los ganadores (monthly_winners), que
--   se copian aquí; los meses futuros se rellenarán al cerrar el mes (fase D,
--   con tu visto bueno, sin cambiar ningún cálculo).
-- · RLS activado y sin políticas: solo el servidor (service_role) lee y escribe.
-- · No toca monthly_quiz_points ni el cálculo de la liga oficial.
-- · No guarda imágenes: solo las URLs de portada de AniList.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.wrapped_snapshots (
  anilist_id     bigint      not null,
  year           integer     not null check (year between 2026 and 2100),
  data           jsonb       not null default '{}'::jsonb,
  -- Estado interno de la lectura de AniList (cursor y acumulados)
  activity_state jsonb       not null default '{}'::jsonb,
  computed_at    timestamptz not null default now(),
  finalized_at   timestamptz,
  -- La tarjeta compartible solo enseña el nombre si el usuario lo activa
  show_name      boolean     not null default false,
  primary key (anilist_id, year),
  check (octet_length(data::text) <= 200000),
  check (octet_length(activity_state::text) <= 400000)
);

create table if not exists public.league_month_history (
  year       integer     not null check (year between 2026 and 2100),
  month      integer     not null check (month between 1 and 12),
  anilist_id bigint      not null,
  points     integer     not null check (points >= 0),
  rank       integer     check (rank is null or rank >= 1),
  created_at timestamptz not null default now(),
  primary key (year, month, anilist_id)
);
create index if not exists league_month_history_user on public.league_month_history (anilist_id, year);

alter table public.wrapped_snapshots    enable row level security;
alter table public.league_month_history enable row level security;
revoke all on public.wrapped_snapshots    from public, anon, authenticated;
revoke all on public.league_month_history from public, anon, authenticated;
grant select, insert, update, delete on public.wrapped_snapshots    to service_role;
grant select, insert, update, delete on public.league_month_history to service_role;

-- Lo que ya consta: los ganadores de cada mes (puesto 1)
insert into public.league_month_history (year, month, anilist_id, points, rank, created_at)
select w.year, w.month, w.anilist_id, greatest(coalesce(w.score, 0), 0)::integer, 1, w.created_at
  from public.monthly_winners w
 where w.anilist_id is not null
on conflict (year, month, anilist_id) do nothing;

notify pgrst, 'reload schema';
