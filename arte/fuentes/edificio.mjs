// Bloque de edificio genérico de Lima (arte original por código): azotea con tanque de agua y fierros de columna,
// fachada con ventanas encendidas (emisivas) y bodega con toldo en la planta baja.
import { Vista, P } from './lib.mjs';

/** Generador determinista (mismo arte en cada corrida). */
function azar(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/**
 * @param {object} o
 * @param {number} o.W ancho (fachada), o.L fondo, o.H alto
 * @param {string} o.muro color de muro, o.zocalo de planta baja, o.toldo del toldo
 * @param {number} o.semilla ventanas encendidas
 */
export function edificio(o) {
  const { W, L, H, muro, zocalo, toldo } = o;
  const r = azar(o.semilla);
  const arriba = new Vista(W, L);
  const lado = new Vista(L, H);
  const frente = new Vista(W, H);
  const atras = new Vista(W, H);
  const f = (z) => H - 1 - z;
  const techo = H - 4; // z de la azotea; encima: tanque y fierros
  const ventana = () => {
    const t = r();
    return t < 0.45 ? P.ventana : t < 0.62 ? P.ventanaFria : P.vidrio;
  };

  for (const [s, ancho, conBodega] of [
    [frente, W, true],
    [atras, W, false],
    [lado, L, false],
  ]) {
    for (let x = 0; x < ancho; x++) for (let z = 0; z <= techo; z++) s.set(x, f(z), z < 8 ? zocalo : muro);
    for (let x = 0; x < ancho; x++) s.set(x, f(techo), P.gris); // parapeto
    // pisos de ventanas 3×4 cada 6 px
    for (let z = 10; z + 4 < techo; z += 6)
      for (let x = 3; x + 3 < ancho - 1; x += 6) {
        const c = ventana();
        s.rect(x, f(z + 3), 3, 4, c);
        s.rect(x, f(z), 3, 1, P.pizarra); // alféizar
      }
    if (conBodega) {
      // bodega: vitrina encendida y toldo a rayas
      for (let x = 4; x < ancho - 4; x++) for (let z = 1; z <= 5; z++) s.set(x, f(z), x % 9 === 0 ? P.pizarra : P.ventana);
      for (let x = 2; x < ancho - 2; x++) s.set(x, f(7), Math.floor(x / 3) % 2 ? toldo : P.crema);
      for (let x = 2; x < ancho - 2; x++) s.set(x, f(6), P.pizarra);
    } else {
      for (let x = 4; x < ancho - 4; x += 10) for (let z = 0; z <= 6; z++) s.set(x, f(z), P.pizarra);
    }
  }
  // tanque de agua y fierros de columna sobre la azotea (siluetas en lado y frente)
  const tq = { x0: W - 14, x1: W - 6, y0: 4, y1: 11 };
  for (let z = techo + 1; z < H; z++) {
    for (let x = tq.x0; x <= tq.x1; x++) frente.set(x, f(z), z === H - 1 ? P.grisClaro : P.plata);
    for (let x = tq.x0; x <= tq.x1; x++) atras.set(W - 1 - x, f(z), P.plata);
    for (let y = tq.y0; y <= tq.y1; y++) lado.set(L - 1 - y, f(z), z === H - 1 ? P.grisClaro : P.plata);
  }
  for (const x of [3, 4 + Math.floor(W / 3)]) {
    for (let z = techo + 1; z < H; z++) {
      frente.set(x, f(z), P.tronco);
      atras.set(W - 1 - x, f(z), P.tronco);
    }
  }
  for (const y of [3, L - 4]) for (let z = techo + 1; z < H; z++) lado.set(L - 1 - y, f(z), P.tronco);

  // ARRIBA (frente abajo): azotea con borde, tanque, fierros en 4 puntos y una claraboya
  arriba.rect(0, 0, W, L, P.pizarra);
  for (let x = 0; x < W; x++) arriba.set(x, 0, P.gris).set(x, L - 1, P.gris);
  for (let y = 0; y < L; y++) arriba.set(0, y, P.gris).set(W - 1, y, P.gris);
  arriba.rect(tq.x0, tq.y0, tq.x1 - tq.x0 + 1, tq.y1 - tq.y0 + 1, P.plata);
  arriba.rect(tq.x0 + 1, tq.y0 + 1, tq.x1 - tq.x0 - 1, 2, P.grisClaro);
  for (const x of [3, 4 + Math.floor(W / 3)]) for (const y of [3, L - 4]) arriba.set(x, y, P.tronco);
  arriba.rect(8, Math.floor(L / 2), 8, 5, P.asfalto);
  for (let i = 0; i < 6; i++) arriba.set(9 + i, Math.floor(L / 2) + 1 + (i % 3), P.gris);
  return { arriba, lado, frente, atras };
}

export const edificioA = () =>
  edificio({ W: 64, L: 44, H: 40, muro: P.ladrillo, zocalo: P.pizarra, toldo: P.verde, semilla: 7 });
export const edificioB = () =>
  edificio({ W: 48, L: 44, H: 30, muro: P.grisClaro, zocalo: P.azulOscuro, toldo: P.rojo, semilla: 23 });
