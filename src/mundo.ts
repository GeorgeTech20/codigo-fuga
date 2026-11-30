/**
 * El mapa: 4 manzanas (2×2) entre 3 calles verticales y 3 horizontales (9 cruces), rodeadas de más ciudad.
 * Coordenadas del mundo en px; en pantalla y se aplasta por SQ (el suelo se pinta ya aplastado).
 */
import { SQ } from './cache';

export const R = 72; // ancho de calzada
export const CARRIL = 18; // distancia del eje de la calle al centro de cada carril
export const VEREDA = 14;
export const BW = 448;
export const BH = 352;
export const M = 240; // ciudad de relleno alrededor
/** Cortes del edificio más alto (edificio-a). */
export const ALTURA_EDIFICIO = 40;
export const ANCHO = 2 * M + 3 * R + 2 * BW;
export const ALTO = 2 * M + 3 * R + 2 * BH;
/** Ejes de las calles verticales (x) y horizontales (y). */
export const VX = [0, 1, 2].map((i) => M + R / 2 + i * (R + BW));
export const HY = [0, 1, 2].map((j) => M + R / 2 + j * (R + BH));

/** Límite del mapa: barreras a este margen del borde. */
export const BORDE = 24;
/** Única salida: extremo este de la calle de arriba. Se abre tras aguantar la persecución. */
export const SALIDA = { x: ANCHO - BORDE, y: HY[0]! };
export const ESPERA_SALIDA_S = 45;
export const enSalida = (x: number, y: number, t: number): boolean =>
  t >= ESPERA_SALIDA_S && x >= SALIDA.x - 40 && Math.abs(y - SALIDA.y) <= R / 2;
/** Cuánto hay que mover un círculo (x, y, r) para que quede dentro del mapa. */
export const alBorde = (x: number, y: number, r: number): [number, number] => [
  Math.max(0, BORDE + r - x) - Math.max(0, x + r - (ANCHO - BORDE)),
  Math.max(0, BORDE + r - y) - Math.max(0, y + r - (ALTO - BORDE)),
];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Tramos (inicio, fin) de las manzanas en un eje, incluidas las de relleno del borde. */
function tramos(ejes: number[], total: number): [number, number][] {
  const t: [number, number][] = [];
  let desde = 0;
  for (const e of ejes) {
    t.push([desde, e - R / 2]);
    desde = e + R / 2;
  }
  t.push([desde, total]);
  return t;
}
export const TRAMOS_X = tramos(VX, ANCHO);
export const TRAMOS_Y = tramos(HY, ALTO);

/** Manzanas (con vereda) y su interior edificado (lo que choca). */
export const MANZANAS: Rect[] = [];
export const INTERIORES: Rect[] = [];
for (const [y0, y1] of TRAMOS_Y)
  for (const [x0, x1] of TRAMOS_X) {
    MANZANAS.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    INTERIORES.push({ x: x0 + VEREDA, y: y0 + VEREDA, w: x1 - x0 - 2 * VEREDA, h: y1 - y0 - 2 * VEREDA });
  }

export function enRect(r: Rect, x: number, y: number, margen = 0): boolean {
  return x >= r.x - margen && x <= r.x + r.w + margen && y >= r.y - margen && y <= r.y + r.h + margen;
}

/** ¿El punto está sobre edificio (o fuera del mapa)? */
export function bloqueado(x: number, y: number, margen = 0): boolean {
  if (x < 0 || y < 0 || x > ANCHO || y > ALTO) return true;
  for (const r of INTERIORES) if (enRect(r, x, y, margen)) return true;
  return false;
}

/** ¿El segmento cruza algún edificio? (línea de visión). */
export function hayVision(x0: number, y0: number, x1: number, y1: number, margen = 8): boolean {
  const pasos = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 12);
  for (let k = 1; k < pasos; k++) {
    const t = k / pasos;
    if (bloqueado(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, margen)) return false;
  }
  return true;
}

/** Cruce (i, j) más cercano a un punto. */
export function cruceCercano(x: number, y: number): [number, number] {
  let bi = 0;
  let bj = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(VX[i]! - x) < Math.abs(VX[bi]! - x)) bi = i;
  for (let j = 1; j < 3; j++) if (Math.abs(HY[j]! - y) < Math.abs(HY[bj]! - y)) bj = j;
  return [bi, bj];
}

/** Siguiente cruce en el camino más corto por la rejilla de calles (BFS en 3×3). */
export function siguienteCruce(desde: [number, number], hasta: [number, number]): [number, number] {
  if (desde[0] === hasta[0] && desde[1] === hasta[1]) return hasta;
  const clave = (c: [number, number]) => c[0] * 3 + c[1];
  const previo = new Map<number, number>();
  const cola: [number, number][] = [desde];
  previo.set(clave(desde), -1);
  while (cola.length) {
    const c = cola.shift()!;
    if (c[0] === hasta[0] && c[1] === hasta[1]) break;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const n: [number, number] = [c[0] + di, c[1] + dj];
      if (n[0] < 0 || n[0] > 2 || n[1] < 0 || n[1] > 2 || previo.has(clave(n))) continue;
      previo.set(clave(n), clave(c));
      cola.push(n);
    }
  }
  let k = clave(hasta);
  let ant = previo.get(k)!;
  while (ant !== clave(desde) && ant !== -1) {
    k = ant;
    ant = previo.get(k)!;
  }
  return [Math.floor(k / 3), k % 3];
}

/** Fase de los semáforos de un cruce: estado para el eje vertical u horizontal. */
export type Luz = 'verde' | 'ambar' | 'rojo';
export const CICLO_S = 10;
export function luzSemaforo(t: number, cruce: number, eje: 'v' | 'h'): Luz {
  const f = (((t + cruce * 1.7) % CICLO_S) + CICLO_S) % CICLO_S;
  if (eje === 'v') return f < 4 ? 'verde' : f < 5 ? 'ambar' : 'rojo';
  return f < 5 ? 'rojo' : f < 9 ? 'verde' : 'ambar';
}

/* ---------------- Objetos fijos ---------------- */

export interface Fijo {
  pieza: string;
  x: number;
  y: number;
  /** ángulo del arte (rad, horario). */
  ang: number;
  /** radio de choque (0 = no choca: edificios van por INTERIORES). */
  radio: number;
  /** cruce y eje (semáforos). */
  cruce?: number;
  eje?: 'v' | 'h';
}

export interface Plano {
  edificios: Fijo[];
  props: Fijo[];
  carritos: Fijo[];
  semaforos: Fijo[];
  /** Faroles: punto del suelo bajo la lámpara. */
  faroles: { x: number; y: number }[];
  /** Bodegas con vitrina encendida (luz en la vereda). */
  vitrinas: { x: number; y: number; w: number }[];
  charcos: { x: number; y: number; rx: number; ry: number }[];
  /** Plazuelas de esquina (vereda ancha con kiosko). */
  plazas: Rect[];
}

export function crearPlano(azar: () => number): Plano {
  const edificios: Fijo[] = [];
  const props: Fijo[] = [];
  const carritos: Fijo[] = [];
  const semaforos: Fijo[] = [];
  const faroles: { x: number; y: number }[] = [];
  const vitrinas: { x: number; y: number; w: number }[] = [];
  const plazas: Rect[] = [];

  // Edificios: filas de 44 de fondo, anchos 64 / 48 alternados, dentro de cada interior.
  for (const r of INTERIORES) {
    // la primera fila empieza más abajo: su techo, elevado por los cortes, llega justo al borde norte (no tapa la calle)
    for (let y = r.y + 1 + Math.ceil(ALTURA_EDIFICIO / SQ); y + 44 <= r.y + r.h; y += 46) {
      let x = r.x + 1;
      let k = Math.floor(azar() * 2);
      const ultimaFila = y + 46 + 44 > r.y + r.h;
      while (true) {
        const a = k % 2 === 0;
        const w = a ? 64 : 48;
        if (x + w > r.x + r.w) break;
        edificios.push({ pieza: a ? 'edificio-a' : 'edificio-b', x: x + w / 2, y: y + 22, ang: 0, radio: 0 });
        if (ultimaFila) vitrinas.push({ x: x + w / 2, y: y + 44 + 6, w: w - 8 });
        x += w + 2;
        k++;
      }
    }
  }

  // Mobiliario en las veredas que dan a una calle.
  const centros = MANZANAS.map((m, idx) => ({ m, idx }));
  for (const { m } of centros) {
    const lados: { x0: number; y0: number; x1: number; y1: number; ang: number; nx: number; ny: number }[] = [];
    const v = VEREDA / 2;
    if (m.y > 0) lados.push({ x0: m.x, y0: m.y + v, x1: m.x + m.w, y1: m.y + v, ang: Math.PI, nx: 0, ny: -1 }); // calle arriba
    if (m.y + m.h < ALTO) lados.push({ x0: m.x, y0: m.y + m.h - v, x1: m.x + m.w, y1: m.y + m.h - v, ang: 0, nx: 0, ny: 1 });
    if (m.x > 0) lados.push({ x0: m.x + v, y0: m.y, x1: m.x + v, y1: m.y + m.h, ang: Math.PI / 2, nx: -1, ny: 0 });
    if (m.x + m.w < ANCHO) lados.push({ x0: m.x + m.w - v, y0: m.y, x1: m.x + m.w - v, y1: m.y + m.h, ang: -Math.PI / 2, nx: 1, ny: 0 });
    for (const l of lados) {
      const largo = Math.hypot(l.x1 - l.x0, l.y1 - l.y0);
      let k = 0;
      for (let s = 40; s < largo - 40; s += 92, k++) {
        const t = s / largo;
        const x = l.x0 + (l.x1 - l.x0) * t;
        const y = l.y0 + (l.y1 - l.y0) * t;
        if (k % 2 === 0) {
          props.push({ pieza: 'poste', x, y, ang: l.ang, radio: 3 });
          faroles.push({ x: x + l.nx * 14, y: y + l.ny * 14 });
        } else props.push({ pieza: 'ficus', x, y, ang: Math.floor(azar() * 4) * (Math.PI / 2), radio: 5 });
      }
    }
  }

  // Cruces: semáforos en dos esquinas, kioskos y carritos cerca de algunas esquinas.
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const cx = VX[i]!;
      const cy = HY[j]!;
      const c = j * 3 + i;
      const d = R / 2 + VEREDA / 2;
      semaforos.push({ pieza: 'semaforo', x: cx - d, y: cy + d, ang: 0, radio: 3, cruce: c, eje: 'v' });
      semaforos.push({ pieza: 'semaforo', x: cx + d, y: cy - d, ang: Math.PI, radio: 3, cruce: c, eje: 'h' });
      if ((i + j) % 2 === 0) {
        // plazuela en la esquina sureste con kiosko (se quitan los edificios que la pisan)
        const pz = { x: cx + R / 2, y: cy + R / 2, w: 46, h: 40 };
        plazas.push(pz);
        props.push({ pieza: 'kiosko', x: pz.x + 24, y: pz.y + 22, ang: 0, radio: 0 });
      }
      if (c % 2 === 1 || c === 4) carritos.push({ pieza: 'carrito', x: cx - R / 2 - 66, y: cy - d + 2, ang: Math.PI / 2, radio: 8 });
    }

  const pisaPlaza = (e: Fijo) => plazas.some((p) => Math.abs(e.x - (p.x + p.w / 2)) < (p.w + 64) / 2 && Math.abs(e.y - (p.y + p.h / 2)) < (p.h + 44) / 2);
  const quedan = edificios.filter((e) => !pisaPlaza(e));
  edificios.length = 0;
  edificios.push(...quedan);
  const libres = props.filter((p) => p.pieza === 'kiosko' || !plazas.some((z) => enRect(z, p.x, p.y, 8)));
  props.length = 0;
  props.push(...libres);
  const farolesLibres = faroles.filter((f) => !plazas.some((z) => enRect(z, f.x, f.y, 22)));
  faroles.length = 0;
  faroles.push(...farolesLibres);

  // Charcos de garúa en la calzada (reflejan las luces).
  const charcos: Plano['charcos'] = [];
  for (let k = 0; k < 22; k++) {
    const vertical = azar() < 0.5;
    const e = vertical ? VX[Math.floor(azar() * 3)]! : HY[Math.floor(azar() * 3)]!;
    const s = M + azar() * (vertical ? ALTO - 2 * M : ANCHO - 2 * M);
    const off = (azar() - 0.5) * (R - 20);
    const x = vertical ? e + off : s;
    const y = vertical ? s : e + off;
    charcos.push({ x, y, rx: 8 + azar() * 12, ry: 5 + azar() * 8 });
  }
  return { edificios, props, carritos, semaforos, faroles, vitrinas, charcos, plazas };
}

/* ---------------- Pintura del suelo (una vez, ya aplastado) ---------------- */

type C2D = CanvasRenderingContext2D;
const sy = (y: number) => Math.round(y * SQ);

function caja(c: C2D, x: number, y: number, w: number, h: number, color: string): void {
  c.fillStyle = color;
  c.fillRect(Math.round(x), sy(y), Math.round(w), Math.max(1, sy(y + h) - sy(y)));
}

export function pintarSuelo(c: C2D, plano: Plano, azar: () => number): void {
  c.fillStyle = '#151827';
  c.fillRect(0, 0, ANCHO, sy(ALTO));
  // calzadas
  for (const x of VX) caja(c, x - R / 2, 0, R, ALTO, '#262a3e');
  for (const y of HY) caja(c, 0, y - R / 2, ANCHO, R, '#262a3e');
  // grano del asfalto mojado
  for (let k = 0; k < 9000; k++) {
    const x = azar() * ANCHO;
    const y = azar() * ALTO;
    if (bloqueado(x, y, VEREDA)) continue;
    c.fillStyle = azar() < 0.6 ? '#22263a' : '#2c3147';
    c.fillRect(Math.round(x), sy(y), 1, 1);
  }
  // veredas: anillo de cada manzana, con baldosas y sardinel
  for (const m of MANZANAS) {
    caja(c, m.x, m.y, m.w, VEREDA, '#363b57');
    caja(c, m.x, m.y + m.h - VEREDA, m.w, VEREDA, '#363b57');
    caja(c, m.x, m.y, VEREDA, m.h, '#363b57');
    caja(c, m.x + m.w - VEREDA, m.y, VEREDA, m.h, '#363b57');
    for (let x = m.x; x < m.x + m.w; x += 10) {
      caja(c, x, m.y, 1, VEREDA, '#30354f');
      caja(c, x, m.y + m.h - VEREDA, 1, VEREDA, '#30354f');
    }
    for (let y = m.y; y < m.y + m.h; y += 10) {
      caja(c, m.x, y, VEREDA, 1, '#30354f');
      caja(c, m.x + m.w - VEREDA, y, VEREDA, 1, '#30354f');
    }
    // sardinel (borde claro hacia la pista)
    caja(c, m.x, m.y + m.h - 2, m.w, 2, '#59607f');
    caja(c, m.x, m.y, m.w, 1, '#4a5170');
    caja(c, m.x, m.y, 1, m.h, '#4a5170');
    caja(c, m.x + m.w - 1, m.y, 1, m.h, '#4a5170');
  }
  for (const p of plano.plazas) {
    caja(c, p.x, p.y, p.w, p.h, '#363b57');
    for (let x = p.x; x < p.x + p.w; x += 10) caja(c, x, p.y, 1, p.h, '#30354f');
    for (let y = p.y; y < p.y + p.h; y += 10) caja(c, p.x, y, p.w, 1, '#30354f');
  }
  // líneas: doble amarilla al centro (fuera de los cruces), cebras y líneas de pare
  const enCruceX = (x: number) => VX.some((v) => Math.abs(x - v) < R / 2 + 10);
  const enCruceY = (y: number) => HY.some((h) => Math.abs(y - h) < R / 2 + 10);
  for (const x of VX)
    for (let y = 0; y < ALTO; y += 2) {
      if (enCruceY(y)) continue;
      caja(c, x - 2, y, 1, 2, '#9a7420');
      caja(c, x + 1, y, 1, 2, '#9a7420');
    }
  for (const y of HY)
    for (let x = 0; x < ANCHO; x += 1) {
      if (enCruceX(x)) continue;
      caja(c, x, y - 2, 1, 1, '#9a7420');
      caja(c, x, y + 1, 1, 1, '#9a7420');
    }
  for (const cx of VX)
    for (const cy of HY) {
      const d = R / 2 + 3;
      for (let k = -R / 2 + 4; k < R / 2 - 4; k += 8) {
        caja(c, cx + k, cy - d - 8, 4, 8, '#6d7494'); // cebra norte
        caja(c, cx + k, cy + d, 4, 8, '#6d7494'); // cebra sur
        caja(c, cx - d - 8, cy + k, 8, 4, '#6d7494'); // oeste
        caja(c, cx + d, cy + k, 8, 4, '#6d7494'); // este
      }
    }
  // buzones
  for (let k = 0; k < 16; k++) {
    const x = VX[k % 3]! + (azar() < 0.5 ? -CARRIL : CARRIL);
    const y = M + azar() * (ALTO - 2 * M);
    if (enCruceY(y)) continue;
    c.fillStyle = '#4a5170';
    c.beginPath();
    c.ellipse(Math.round(x), sy(y), 6, 6 * SQ, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#171a28';
    c.beginPath();
    c.ellipse(Math.round(x), sy(y), 4, 4 * SQ, 0, 0, Math.PI * 2);
    c.fill();
  }
  // barreras al final de cada calle; la salida va en verde
  for (const x of VX)
    for (let k = -R / 2; k < R / 2; k += 12)
      for (const y of [BORDE - 8, ALTO - BORDE]) caja(c, x + k, y, 12, 8, ((k + R / 2) / 12) % 2 ? '#e6e9f5' : '#ff3048');
  for (const y of HY)
    for (let k = -R / 2; k < R / 2; k += 12)
      for (const x of [BORDE - 8, ANCHO - BORDE]) {
        const salida = x === SALIDA.x && y === SALIDA.y;
        caja(c, x, y + k, 8, 12, ((k + R / 2) / 12) % 2 ? '#e6e9f5' : salida ? '#2ee27a' : '#ff3048');
      }
  // charcos de garúa (oscuros y azulados, con borde claro)
  for (const ch of plano.charcos) pintarCharco(c, ch.x, ch.y, ch.rx, ch.ry, '#2a3656', '#1a2238');
}

/** Charco pixelado: elipse irregular, sin suavizado. */
export function pintarCharco(c: C2D, x: number, y: number, rx: number, ry: number, borde: string, cuerpo: string): void {
  const cx = Math.round(x);
  const cy = sy(y);
  const ryq = ry * SQ;
  for (let j = Math.floor(-ryq - 1); j <= Math.ceil(ryq + 1); j++)
    for (let i = Math.floor(-rx - 1); i <= Math.ceil(rx + 1); i++) {
      const ondula = 1 + 0.18 * Math.sin(i * 0.7 + j * 1.3) + 0.12 * Math.cos(i * 0.31 - j * 0.9);
      const u = (i / rx) ** 2 + (j / ryq) ** 2;
      if (u > ondula) continue;
      c.fillStyle = u > ondula * 0.72 ? borde : cuerpo;
      c.fillRect(cx + i, cy + j, 1, 1);
    }
}
