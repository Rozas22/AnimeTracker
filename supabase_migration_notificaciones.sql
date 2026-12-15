-- ════════════════════════════════════════════════════════════════════════════
-- Notificaciones: buzón de la campana + avisos de emisión + Web Push
-- Se puede ejecutar varias veces sin romper nada.
-- Todo se lee y escribe desde el servidor (service role): RLS activado y sin
-- políticas, así que el navegador (anon / authenticated) no puede leer nada.
-- ════════════════════════════════════════════════════════════════════════════

-- 1. Buzón de la campana ------------------------------------------------------
create table if not exists public.user_notifications (
  id          bigint generated always as identity primary key,
  anilist_id  bigint      not null,
  kind        text        not null,                 -- episodio | estreno | campeon | prueba …
  title       text        not null check (char_length(title) <= 140),
  body        text        check (char_length(body) <= 400),
  url         text        check (char_length(url) <= 200),
  image_url   text        check (char_length(image_url) <= 400),
  dedupe_key  text        not null,                 -- evita avisar dos veces de lo mismo
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create unique index if not exists user_notifications_dedupe on public.user_notifications (anilist_id, dedupe_key);
create index if not exists user_notifications_inbox on public.user_notifications (anilist_id, created_at desc);
alter table public.user_notifications enable row level security;
revoke all on public.user_notifications from anon, authenticated;

-- 2. Series que sigue cada usuario (Viendo / Planeado), para avisar de episodios
create table if not exists public.notify_watchlist (
  anilist_id  bigint      not null,
  anime_id    integer     not null,
  status      text        not null check (status in ('CURRENT', 'PLANNING')),
  updated_at  timestamptz not null default now(),
  primary key (anilist_id, anime_id)
);
create index if not exists notify_watchlist_anime on public.notify_watchlist (anime_id);
alter table public.notify_watchlist enable row level security;
revoke all on public.notify_watchlist from anon, authenticated;

-- 3. Suscripciones Web Push (la tabla ya existe en producción) -----------------
create table if not exists public.push_subscriptions (
  id          uuid        primary key default gen_random_uuid(),
  anilist_id  bigint      not null,
  endpoint    text        not null,
  p256dh      text        not null,
  auth        text        not null,
  user_agent  text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
-- Un dispositivo = una suscripción (si hubiera duplicados, se queda la más reciente)
delete from public.push_subscriptions a
 using public.push_subscriptions b
 where a.endpoint = b.endpoint and a.updated_at < b.updated_at;
create unique index if not exists push_subscriptions_endpoint on public.push_subscriptions (endpoint);
create index if not exists push_subscriptions_user on public.push_subscriptions (anilist_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

notify pgrst, 'reload schema';
