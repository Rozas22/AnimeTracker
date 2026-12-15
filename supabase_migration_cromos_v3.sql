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
