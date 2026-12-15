/**
 * Aspecto de la carta por nivel (Nv. 1-5): silueta, grosor del marco,
 * acabado, sello y cómo reacciona al tocarla. Solo es visual: lo que da cada
 * nivel (monedas, resonancia, poder) vive en CARD_LEVELS (rarity.ts).
 *
 * Las medidas van en "unidades de carta": 1 = 1 % del ancho. Las usan a la vez
 * el CSS (como cqw, con las variables --cut/--notch/--arch/--bw que pone
 * HoloCard) y los SVG de CardFrameOrnaments (viewBox 100×140), así el dibujo
 * y el recorte coinciden en todos los tamaños.
 */
export type CardFinish = 'base' | 'steel' | 'chrome' | 'gold' | 'master';
export type CardSeal = 'silver' | 'gold' | 'fire' | null;

export interface CardLook {
  level: number;
  finish: CardFinish;
  /** Grosor del marco */
  frame: number;
  /** Esquinas biseladas */
  cut: number;
  /** Muesca en el centro de los laterales */
  notch: number;
  /** Altura del pico arriba y abajo (silueta de Maestría) */
  arch: number;
  /** Sello con el número de nivel (vitrina y álbum) */
  seal: CardSeal;
  tap: {
    /** Grados que se inclina hacia el punto tocado */
    tilt: number;
    /** Cuánto se hunde (escala) */
    squash: number;
    /** Duración del rebote (ms) */
    duration: number;
    /** Onda circular desde el punto tocado */
    ripple: boolean;
    sparks: number;
    /** Barrido del foil por la carta */
    sweep: boolean;
    /** Estallido de fuego y monedas que suben */
    burst: boolean;
  };
}

export const CARD_LOOKS: Record<number, CardLook> = {
  1: {
    level: 1,
    finish: 'base',
    frame: 0.9,
    cut: 0,
    notch: 0,
    arch: 0,
    seal: null,
    tap: { tilt: 4, squash: 0.03, duration: 380, ripple: false, sparks: 0, sweep: false, burst: false },
  },
  2: {
    level: 2,
    finish: 'steel',
    frame: 1.25,
    cut: 5,
    notch: 0,
    arch: 0,
    seal: null,
    tap: { tilt: 6, squash: 0.035, duration: 420, ripple: false, sparks: 0, sweep: false, burst: false },
  },
  3: {
    level: 3,
    finish: 'chrome',
    frame: 1.55,
    cut: 6,
    notch: 4,
    arch: 0,
    seal: 'silver',
    tap: { tilt: 8, squash: 0.045, duration: 460, ripple: true, sparks: 6, sweep: false, burst: false },
  },
  4: {
    level: 4,
    finish: 'gold',
    frame: 1.8,
    cut: 7,
    notch: 5,
    arch: 0,
    seal: 'gold',
    tap: { tilt: 10, squash: 0.05, duration: 520, ripple: true, sparks: 10, sweep: true, burst: false },
  },
  5: {
    level: 5,
    finish: 'master',
    frame: 2.1,
    cut: 8,
    notch: 4,
    arch: 5,
    seal: 'fire',
    tap: { tilt: 12, squash: 0.06, duration: 580, ripple: true, sparks: 14, sweep: true, burst: true },
  },
};

export function cardLook(level: number): CardLook {
  return CARD_LOOKS[Math.min(5, Math.max(1, Math.trunc(level)))]!;
}

type Pt = readonly [number, number];
const W = 100;
const H = 140;

/** Vértices de la silueta (sentido horario, viewBox 100×140) */
export function silhouette(look: Pick<CardLook, 'cut' | 'notch' | 'arch'>): Pt[] {
  const { cut: c, notch: n, arch: a } = look;
  const top: Pt[] = a > 0 ? [[0, c + a], [c, a], [W * 0.36, a], [W / 2, 0], [W * 0.64, a], [W - c, a], [W, c + a]] : [[c, 0], [W - c, 0], [W, c]];
  const right: Pt[] = n > 0 ? [[W, H / 2 - n], [W - n, H / 2], [W, H / 2 + n]] : [];
  const bottom: Pt[] =
    a > 0
      ? [[W, H - c - a], [W - c, H - a], [W * 0.64, H - a], [W / 2, H], [W * 0.36, H - a], [c, H - a], [0, H - c - a]]
      : [[W, H - c], [W - c, H], [c, H], [0, H - c]];
  const left: Pt[] = n > 0 ? [[0, H / 2 + n], [n, H / 2], [0, H / 2 - n]] : [];
  // Sin bisel (c = 0) quedarían vértices repetidos: no molestan al polígono
  return [...top, ...right, ...bottom, ...left];
}

/**
 * La misma silueta metida hacia dentro `d` unidades (para grabar líneas en
 * el marco): desplaza cada lado y corta los lados vecinos.
 */
export function insetPolygon(points: Pt[], d: number): Pt[] {
  const pts = points.filter((p, i) => {
    const q = points[(i + 1) % points.length]!;
    return Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6;
  });
  const len = pts.length;
  // Lados desplazados hacia dentro (polígono en sentido horario con y hacia abajo)
  const lines = pts.map((p, i) => {
    const q = pts[(i + 1) % len]!;
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const l = Math.hypot(dx, dy);
    const nx = -dy / l;
    const ny = dx / l;
    return { x: p[0] + nx * d, y: p[1] + ny * d, dx, dy };
  });
  return lines.map((a, i) => {
    const b = lines[(i + 1) % len]!;
    const det = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(det) < 1e-9) return [b.x, b.y] as Pt;
    const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / det;
    return [a.x + a.dx * t, a.y + a.dy * t] as Pt;
  });
}

export const toPath = (pts: Pt[]): string => `M${pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('L')}Z`;

/**
 * Emblema 3D (.glb, p. ej. generado con Meshy) que flota sobre las cartas de
 * Maestría en la vista ampliada. null = desactivado: se ve la cresta 2D y no
 * se descarga nada. Para activarlo, sube el archivo a /public/models y pon
 * aquí su ruta, p. ej. '/models/emblema-maestria.glb'.
 */
export const MASTERY_EMBLEM_MODEL: string | null = null;
