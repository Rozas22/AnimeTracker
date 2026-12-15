// Solo servidor: la tarjeta para compartir tu Kurama Wrapped.
// Sin ID ni enlace a tu perfil, sin portadas de AniList, y tu nombre solo si lo activas.
import React from 'react';
import { ImageResponse } from 'next/og';
import { Brand, INK, LIME, MUTED, TEXT, loadAssets } from '@/lib/reto/card';
import type { WrappedData } from './types';

const fmt = (n: number): string => n.toLocaleString('es-ES');

function Stat({ value, label }: { value: string; label: string }): React.JSX.Element {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: 438, padding: '34px 38px', borderRadius: 36, background: 'rgba(255,255,255,0.07)' }}>
      <div style={{ display: 'flex', fontSize: 88, fontWeight: 800, color: TEXT, lineHeight: 1 }}>{value}</div>
      <div style={{ display: 'flex', marginTop: 14, fontSize: 34, color: MUTED }}>{label}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', padding: '28px 38px', borderRadius: 32, background: 'rgba(255,255,255,0.07)' }}>
      <div style={{ display: 'flex', fontSize: 30, color: MUTED }}>{label}</div>
      <div style={{ display: 'flex', marginTop: 8, fontSize: 44, fontWeight: 800, color: TEXT }}>{value}</div>
    </div>
  );
}

/** Corta un texto largo para que no se salga de la tarjeta */
function clip(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export async function renderWrappedCard(d: WrappedData, name: string | null, headers: Record<string, string>): Promise<ImageResponse> {
  const { fonts, logo } = await loadAssets();
  const top = d.anime.top[0];
  const genre = d.anime.genres[0];
  const rows: Array<[string, string]> = [];
  if (top) rows.push(['Anime del año', clip(top.title, 38)]);
  if (genre) rows.push(['Género del año', genre.name]);
  if (d.arena.monthsWon.length > 0) rows.push(['Liga Kurama', d.arena.monthsWon.length === 1 ? 'Campeón de 1 mes' : `Campeón de ${d.arena.monthsWon.length} meses`]);
  else if (d.cromos.cards > 0) rows.push(['Cromos', `${fmt(d.cromos.cards)} cartas nuevas`]);

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '110px 80px 120px', fontFamily: 'Lexend', color: TEXT, background: `radial-gradient(circle at 50% 0%, #2b3510, ${INK} 60%)` }}>
        <Brand logo={logo} size={96} />

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 36, fontWeight: 800, letterSpacing: 4, color: LIME }}>
            {name ? `KURAMA WRAPPED ${d.year} · ${clip(name, 20).toUpperCase()}` : `MI KURAMA WRAPPED ${d.year}`}
          </div>
          <div style={{ display: 'flex', marginTop: 18, fontSize: 112, fontWeight: 800, lineHeight: 1.05 }}>{d.persona.title}</div>
          <div style={{ display: 'flex', marginTop: 20, fontSize: 38, color: MUTED, lineHeight: 1.35 }}>{d.persona.line}</div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
          <Stat value={fmt(d.anime.episodes)} label="episodios" />
          <Stat value={fmt(Math.round(d.anime.minutes / 60))} label="horas" />
          <Stat value={fmt(d.anime.completed)} label="series completadas" />
          <Stat value={`${d.level.end}`} label={d.level.end > d.level.start ? `nivel (+${d.level.end - d.level.start})` : 'nivel'} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {rows.map(([k, v]) => (
            <Row key={k} label={k} value={v} />
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', fontSize: 34, color: MUTED }}>
          {d.final ? 'kuramatracker.com' : `Hasta el ${new Date(d.through).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' })} · kuramatracker.com`}
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts, headers }
  );
}
