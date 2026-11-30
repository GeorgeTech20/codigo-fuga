/**
 * Cerebros: tráfico por carriles con semáforos (cinemático) y patrulleros que persiguen
 * (dirección de persecución con predicción + ruta por la rejilla de cruces + evitación con antenas).
 */
import { angNorm, rapidez, type Cuerpo, type Mando } from './fisica';
import { bloqueado, cruceCercano, hayVision, luzSemaforo, siguienteCruce, CARRIL, HY, R, VX } from './mundo';

export type Eje = 'v' | 'h';
export type Giro = 'recto' | 'derecha' | 'izquierda';

/** Coordenada transversal del carril (x en calles verticales, y en horizontales). Se maneja por la derecha. */
export function carril(eje: Eje, dir: 1 | -1, calle: number): number {
  if (eje === 'v') return VX[calle]! + (dir === 1 ? -CARRIL : CARRIL); // hacia el sur va por el lado oeste
  return HY[calle]! + (dir === 1 ? CARRIL : -CARRIL); // hacia el este va por el lado sur
}

export function rumboDe(eje: Eje, dir: 1 | -1): number {
  if (eje === 'v') return dir === 1 ? Math.PI / 2 : -Math.PI / 2;
  return dir === 1 ? 0 : Math.PI;
}

export interface Trafico {
  eje: Eje;
  dir: 1 | -1;
  calle: number;
  vel: number;
  velCrucero: number;
  /** índice del cruce (a lo largo) para el que ya se decidió el giro, y el giro. */
  plan: { k: number; giro: Giro; eje: Eje; dir: 1 | -1; calle: number } | null;
}

/** Giros posibles en el cruce k (índice en el eje perpendicular) para un vehículo en (eje, dir, calle). */
export function girosPosibles(t: Pick<Trafico, 'eje' | 'dir' | 'calle'>, k: number): { giro: Giro; eje: Eje; dir: 1 | -1; calle: number }[] {
  const out: { giro: Giro; eje: Eje; dir: 1 | -1; calle: number }[] = [];
  const otro: Eje = t.eje === 'v' ? 'h' : 'v';
  if (k + t.dir >= 0 && k + t.dir <= 2) out.push({ giro: 'recto', eje: t.eje, dir: t.dir, calle: t.calle });
  // derecha / izquierda en coordenadas de pantalla (y hacia abajo)
  const derechaDir: 1 | -1 = t.eje === 'v' ? (t.dir === 1 ? -1 : 1) : t.dir === 1 ? 1 : -1;
  for (const [giro, d] of [
    ['derecha', derechaDir],
    ['izquierda', (-derechaDir) as 1 | -1],
  ] as const) {
    const sigue = t.calle + d;
    if (sigue >= 0 && sigue <= 2) out.push({ giro, eje: otro, dir: d, calle: k });
  }
  return out;
}

export interface Obstaculo {
  x: number;
  y: number;
  largo: number;
}

/**
 * Un paso del tráfico cinemático. Mueve `c` por su carril, frena ante semáforos y ante lo que tenga delante,
 * y gira en los cruces. Devuelve la velocidad objetivo usada (para probar).
 */
export function pasoTrafico(t: Trafico, c: Cuerpo, largo: number, dt: number, tiempo: number, otros: Obstaculo[], azar: () => number): void {
  const a = t.eje === 'v' ? c.y : c.x;
  const cruces = t.eje === 'v' ? HY : VX;
  // próximo cruce por delante (o en el que estoy)
  let k = -1;
  for (let i = 0; i < 3; i++) {
    const i2 = t.dir === 1 ? i : 2 - i;
    if ((cruces[i2]! - a) * t.dir > -R / 2) {
      k = i2;
      break;
    }
  }
  let objetivo = t.velCrucero;
  if (k >= 0) {
    const centro = cruces[k]!;
    const dist = (centro - a) * t.dir;
    if ((!t.plan || t.plan.k !== k) && dist < 160) {
      const ops = girosPosibles(t, k);
      const pesos = ops.map((o) => (o.giro === 'recto' ? 5 : o.giro === 'derecha' ? 3.5 : 1.5));
      let r = azar() * pesos.reduce((s, p) => s + p, 0);
      let elegido = ops[0]!;
      for (let i = 0; i < ops.length; i++) {
        r -= pesos[i]!;
        if (r <= 0) {
          elegido = ops[i]!;
          break;
        }
      }
      t.plan = { k, ...elegido };
    }
    // semáforo: parar antes de la cebra si no está en verde
    const linea = dist - (R / 2 + 10 + largo / 2);
    const cruceId = t.eje === 'v' ? k * 3 + t.calle : t.calle * 3 + k;
    const luz = luzSemaforo(tiempo, cruceId, t.eje);
    if (luz !== 'verde' && linea > -2 && linea < 70 && !(luz === 'ambar' && linea < 8)) {
      objetivo = Math.min(objetivo, Math.max(0, linea) * 2.2);
    }
    // giro: al llegar al carril de destino
    if (t.plan && t.plan.k === k && t.plan.giro !== 'recto') {
      const destino = carril(t.plan.eje, t.plan.dir, t.plan.calle);
      if ((a - destino) * t.dir >= 0) {
        t.eje = t.plan.eje;
        t.dir = t.plan.dir;
        t.calle = t.plan.calle;
        t.plan = null;
        if (t.eje === 'v') c.x = destino;
        else c.y = destino;
      } else objetivo = Math.min(objetivo, t.velCrucero * 0.6);
    }
  }
  // lo que tengo delante en mi carril
  const fx = t.eje === 'h' ? t.dir : 0;
  const fy = t.eje === 'v' ? t.dir : 0;
  for (const o of otros) {
    const dx = o.x - c.x;
    const dy = o.y - c.y;
    const adelante = dx * fx + dy * fy;
    const lado = Math.abs(dx * -fy + dy * fx);
    if (adelante <= 0 || lado > 15) continue;
    const hueco = adelante - largo / 2 - o.largo / 2 - 6;
    if (hueco < 60) objetivo = Math.min(objetivo, Math.max(0, hueco) * 2);
  }
  const dv = objetivo - t.vel;
  t.vel += Math.max(-320 * dt, Math.min(90 * dt, dv));
  t.vel = Math.max(0, t.vel);
  // avanzar y volver al carril de a poco (tras un choque)
  const lin = carril(t.eje, t.dir, t.calle);
  if (t.eje === 'v') {
    c.y += t.vel * t.dir * dt;
    c.x += Math.max(-40 * dt, Math.min(40 * dt, lin - c.x));
  } else {
    c.x += t.vel * t.dir * dt;
    c.y += Math.max(-40 * dt, Math.min(40 * dt, lin - c.y));
  }
  const r = rumboDe(t.eje, t.dir);
  c.rumbo += angNorm(r - c.rumbo) * Math.min(1, dt * 7);
  c.vx = Math.cos(r) * t.vel;
  c.vy = Math.sin(r) * t.vel;
  c.giroVel = 0;
}

/** Tras un choque: el carril y sentido más cercanos a donde quedó el vehículo. */
export function reenganchar(t: Trafico, c: Cuerpo): void {
  let bi = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(VX[i]! - c.x) < Math.abs(VX[bi]! - c.x)) bi = i;
  let bj = 0;
  for (let j = 1; j < 3; j++) if (Math.abs(HY[j]! - c.y) < Math.abs(HY[bj]! - c.y)) bj = j;
  const dv = Math.abs(VX[bi]! - c.x);
  const dh = Math.abs(HY[bj]! - c.y);
  if (dv < dh) {
    t.eje = 'v';
    t.calle = bi;
    t.dir = Math.sin(c.rumbo) >= 0 ? 1 : -1;
  } else {
    t.eje = 'h';
    t.calle = bj;
    t.dir = Math.cos(c.rumbo) >= 0 ? 1 : -1;
  }
  t.plan = null;
  t.vel = 0;
}

/* ---------------- Patrulleros ---------------- */

export interface Cerebro {
  atascadoT: number;
  reversaT: number;
  giroReversa: number;
}

const cruceXY = (c: [number, number]): [number, number] => [VX[c[0]]!, HY[c[1]]!];

/** Punto al que apuntar: el jugador (con predicción) si lo ve, si no el siguiente cruce de la ruta. */
export function objetivoPatrulla(p: Cuerpo, j: Cuerpo): { x: number; y: number; ve: boolean } {
  const d = Math.hypot(j.x - p.x, j.y - p.y);
  if (hayVision(p.x, p.y, j.x, j.y, 6)) {
    const t = Math.min(0.9, d / 320);
    return { x: j.x + j.vx * t, y: j.y + j.vy * t, ve: true };
  }
  const meta = cruceCercano(j.x, j.y);
  const yo = cruceCercano(p.x, p.y);
  const [yx, yy] = cruceXY(yo);
  // en un tramo de calle: elegir el extremo que deja la ruta más corta
  const enV = Math.abs(p.x - VX[yo[0]]!) < R / 2 + 12;
  const enH = Math.abs(p.y - HY[yo[1]]!) < R / 2 + 12;
  if (Math.hypot(p.x - yx, p.y - yy) < 44 || (enV && enH)) {
    const sig = siguienteCruce(yo, meta);
    const [sx, sy] = cruceXY(sig);
    return { x: sx, y: sy, ve: false };
  }
  const extremos: [number, number][] = [];
  if (enV) {
    const jb = HY.findIndex((h, k) => h <= p.y && (HY[k + 1] ?? Infinity) > p.y);
    if (jb >= 0) extremos.push([yo[0], jb]);
    if (jb + 1 <= 2) extremos.push([yo[0], Math.max(0, jb + 1)]);
  } else if (enH) {
    const ib = VX.findIndex((v, k) => v <= p.x && (VX[k + 1] ?? Infinity) > p.x);
    if (ib >= 0) extremos.push([ib, yo[1]]);
    if (ib + 1 <= 2) extremos.push([Math.max(0, ib + 1), yo[1]]);
  }
  if (!extremos.length) extremos.push(yo);
  let mejor = extremos[0]!;
  let costo = Infinity;
  for (const e of extremos) {
    const [ex, ey] = cruceXY(e);
    const [mx, my] = cruceXY(meta);
    const c = Math.hypot(p.x - ex, p.y - ey) + Math.abs(ex - mx) + Math.abs(ey - my);
    if (c < costo) {
      costo = c;
      mejor = e;
    }
  }
  const [bx, by] = cruceXY(mejor);
  return { x: bx, y: by, ve: false };
}

export function mandoPatrulla(p: Cuerpo, cer: Cerebro, j: Cuerpo, vecinos: Cuerpo[], dt: number): Mando {
  const obj = objetivoPatrulla(p, j);
  const deseado = Math.atan2(obj.y - p.y, obj.x - p.x);
  const v = rapidez(p);
  let dif = angNorm(deseado - p.rumbo);

  // antenas: si delante hay edificio, girar hacia el lado libre
  const alcance = 22 + v * 0.28;
  const libre = (da: number) => !bloqueado(p.x + Math.cos(p.rumbo + da) * alcance, p.y + Math.sin(p.rumbo + da) * alcance, 2);
  const frente = libre(0);
  const izq = libre(-0.45);
  const der = libre(0.45);
  if (!frente || !izq || !der) {
    if (izq && !der) dif -= 0.8;
    else if (der && !izq) dif += 0.8;
    else if (!frente) dif += dif >= 0 ? 0.6 : -0.6;
  }
  // separación de otros patrulleros
  for (const o of vecinos) {
    if (o === p) continue;
    const dx = o.x - p.x;
    const dy = o.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < 34) {
      const lado = Math.sign(dx * -Math.sin(p.rumbo) + dy * Math.cos(p.rumbo));
      dif -= lado * 0.35;
    }
  }
  let giro = Math.max(-1, Math.min(1, dif * 2.4));
  let acel = Math.abs(dif) > 2.3 && v < 60 ? 0.4 : 1;
  const freno = Math.abs(dif) > 1.0 && v > 130;
  if (Math.abs(dif) > 1.4 && v > 170) acel = 0;

  // atascado: reversa un momento con el volante al revés
  if (cer.reversaT > 0) {
    cer.reversaT -= dt;
    return { acel: -1, giro: cer.giroReversa, freno: false };
  }
  if (v < 14 && acel > 0) cer.atascadoT += dt;
  else cer.atascadoT = Math.max(0, cer.atascadoT - dt * 2);
  if (cer.atascadoT > 0.9) {
    cer.atascadoT = 0;
    cer.reversaT = 0.75;
    cer.giroReversa = -Math.sign(giro || 1);
    giro = cer.giroReversa;
    acel = -1;
  }
  return { acel, giro, freno };
}
