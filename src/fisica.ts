/**
 * Física arcade de los autos: rumbo ≠ velocidad, agarre lateral, freno de mano y trompo.
 *
 * El modelo (descomponer la velocidad en avance y lateral respecto al rumbo, amortiguar el lateral con
 * `exp(-agarre·dt)` y bajar el agarre con el freno de mano) está portado del modo «Drive» de
 * `scripts/viewer.html` de `sprite-stacking` (`updateDrive`), MIT © 2026 Daniel White;
 * ver public/licencias.md. Lo demás (trompo, charco, giro por choque, ajustes por vehículo) es propio.
 *
 * Diferencia con el original: aquí el morro gira primero y la velocidad se descompone en el marco NUEVO, así la
 * inercia conserva su dirección en el mundo y el deslizamiento lateral aparece de verdad al girar con poco agarre.
 *
 * Unidades: px del mundo y segundos. Ángulos en radianes; rumbo 0 = +x (derecha), crece en sentido horario
 * en pantalla (y hacia abajo).
 */

export interface Cuerpo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Hacia dónde apunta el morro. */
  rumbo: number;
  /** Velocidad angular extra (choques, trompo), rad/s. */
  giroVel: number;
  /** Segundos que le quedan al trompo (0 = sin trompo). */
  trompo: number;
  /** Rotación acumulada del trompo en curso (rad), para cerrar la vuelta exacta. */
  trompoHecho: number;
  /** Sentido del trompo: 1 horario, -1 antihorario. */
  trompoSentido: number;
}

export interface Mando {
  /** -1 (freno / reversa) … 1 (acelerar). */
  acel: number;
  /** -1 izquierda … 1 derecha. */
  giro: number;
  /** Freno de mano. */
  freno: boolean;
}

export interface Ajustes {
  velMax: number;
  acel: number;
  frenado: number;
  /** rad/s a velocidad plena. */
  giro: number;
  /** Agarre lateral normal (1/s). */
  agarre: number;
  /** Agarre lateral con freno de mano (1/s). */
  agarreFreno: number;
  /** Rozamiento sin acelerar (1/s). */
  roce: number;
}

export const AJUSTES_JUGADOR: Ajustes = {
  velMax: 250,
  acel: 240,
  frenado: 430,
  giro: 3.2,
  agarre: 10,
  agarreFreno: 1.3,
  roce: 0.9,
};

export const AJUSTES_PATRULLA: Ajustes = {
  velMax: 232,
  acel: 225,
  frenado: 400,
  giro: 3.0,
  agarre: 9,
  agarreFreno: 1.6,
  roce: 0.9,
};

/** Duración del trompo de 360° (s). */
export const TROMPO_S = 0.9;
/** El charco multiplica el agarre lateral por esto. */
export const AGARRE_CHARCO = 0.08;

export function nuevoCuerpo(x: number, y: number, rumbo: number): Cuerpo {
  return { x, y, vx: 0, vy: 0, rumbo, giroVel: 0, trompo: 0, trompoHecho: 0, trompoSentido: 1 };
}

/** Velocidad descompuesta en el marco del auto. */
export function marco(c: Cuerpo): { avance: number; lateral: number } {
  const fx = Math.cos(c.rumbo);
  const fy = Math.sin(c.rumbo);
  return { avance: c.vx * fx + c.vy * fy, lateral: c.vx * -fy + c.vy * fx };
}

export function rapidez(c: Cuerpo): number {
  return Math.hypot(c.vx, c.vy);
}

/** ¿Está derrapando? (lateral alto con velocidad). */
export function derrapando(c: Cuerpo): boolean {
  const { lateral } = marco(c);
  return Math.abs(lateral) > 55 && rapidez(c) > 70;
}

/** Empieza un trompo de 360° si no hay uno en curso. Devuelve true si empezó. */
export function iniciarTrompo(c: Cuerpo, sentido = 1): boolean {
  if (c.trompo > 0) return false;
  c.trompo = TROMPO_S;
  c.trompoHecho = 0;
  c.trompoSentido = sentido >= 0 ? 1 : -1;
  return true;
}

/**
 * Un paso de física. `agarreMul` < 1 en superficies resbalosas (charco).
 * Muta `c` y lo devuelve.
 */
export function paso(c: Cuerpo, m: Mando, dt: number, aj: Ajustes, agarreMul = 1): Cuerpo {
  const enTrompo = c.trompo > 0;
  const antes = marco(c).avance;

  // 1. Girar el morro (volante, trompo o golpe). La velocidad NO gira con él: eso es lo que hace derrapar.
  if (enTrompo) {
    // Trompo: gira a ritmo fijo hasta completar exactamente 2π; el volante no manda.
    const ritmo = (Math.PI * 2) / TROMPO_S;
    const d = Math.min(Math.PI * 2 - c.trompoHecho, ritmo * dt);
    c.rumbo += d * c.trompoSentido;
    c.trompoHecho += d;
    if (c.trompoHecho >= Math.PI * 2 - 1e-9) {
      c.trompo = 0;
      c.trompoHecho = Math.PI * 2;
    } else c.trompo = Math.max(1e-6, c.trompo - dt);
  } else {
    const norm = Math.min(1, Math.abs(antes) / 60);
    // a mucha velocidad el volante gira algo menos (si no, todo giro sería un derrape)
    const alta = 1 - 0.35 * Math.max(0, Math.min(1, (Math.abs(antes) - 120) / 130));
    const ritmo = (m.freno ? aj.giro * 1.35 : aj.giro) * alta * (antes >= -2 ? 1 : -1);
    c.rumbo += m.giro * ritmo * norm * dt;
  }
  if (c.giroVel !== 0) {
    c.rumbo += c.giroVel * dt;
    c.giroVel *= Math.exp(-5 * dt);
    if (Math.abs(c.giroVel) < 0.01) c.giroVel = 0;
  }

  // 2. Velocidad en el marco NUEVO: avance (motor y frenos) y lateral (lo amortigua el agarre).
  let { avance, lateral } = marco(c);
  if (!enTrompo && m.acel !== 0) {
    const frena = Math.sign(m.acel) !== Math.sign(avance) && Math.abs(avance) > 4;
    avance += m.acel * (frena ? aj.frenado : aj.acel) * dt;
  } else {
    avance *= Math.exp(-(enTrompo ? 1.4 : aj.roce) * dt);
  }
  if (m.freno && !enTrompo) avance *= Math.exp(-0.7 * dt);
  avance = Math.max(-aj.velMax * 0.45, Math.min(aj.velMax, avance));
  const agarre = (enTrompo ? 0.25 : m.freno ? aj.agarreFreno : aj.agarre) * agarreMul;
  lateral *= Math.exp(-agarre * dt);

  const fx = Math.cos(c.rumbo);
  const fy = Math.sin(c.rumbo);
  c.vx = fx * avance - fy * lateral;
  c.vy = fy * avance + fx * lateral;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  return c;
}

/** Normaliza un ángulo a (-π, π]. */
export function angNorm(a: number): number {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}
