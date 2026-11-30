// Mototaxi genérico (moto de tres ruedas con cabina trasera y toldo), arte original por código.
import { Vista, P } from './lib.mjs';

export function mototaxi() {
  const W = 16;
  const L = 30;
  const H = 19;
  const arriba = new Vista(W, L);
  const lado = new Vista(L, H);
  const frente = new Vista(W, H);
  const atras = new Vista(W, H);
  const f = (z) => H - 1 - z;
  const yDe = (x) => L - 1 - x;

  // LADO: rueda delantera (x 4), chasis, asiento, cabina trasera con toldo rojo
  for (let x = 4; x <= 28; x++) for (let z = 2; z <= 4; z++) lado.set(x, f(z), P.gris); // chasis
  for (let x = 6; x <= 13; x++) for (let z = 5; z <= 6; z++) lado.set(x, f(z), P.rojo); // tanque/carenado
  for (let z = 5; z <= 11; z++) lado.set(3, f(z), P.plata); // horquilla
  lado.set(2, f(11), P.negro).set(3, f(12), P.negro).set(4, f(12), P.negro); // manubrio
  lado.set(2, f(9), P.faro);
  for (let x = 12; x <= 28; x++) for (let z = 5; z <= 13; z++) {
    const borde = x === 12 || x === 28 || z === 13;
    lado.set(x, f(z), borde ? P.rojoOscuro : z <= 8 ? P.rojo : P.vidrio); // cabina
  }
  for (let x = 10; x <= 29; x++) for (let z = 14; z <= 15; z++) lado.set(x, f(z), z === 15 ? P.rojo : P.rojoOscuro); // toldo
  for (let x = 11; x <= 29; x += 3) lado.set(x, f(16), P.amarillo); // flecos del toldo
  for (let x = 12; x <= 28; x++) lado.set(x, f(17), P.rojo);
  for (let x = 14; x <= 26; x++) lado.set(x, f(18), P.rojo);
  lado.elipse(4, f(2), 2, 2, P.llanta).set(4, f(2), P.plata);
  lado.elipse(24, f(2), 2, 2, P.llanta).set(24, f(2), P.plata);
  lado.set(29, f(6), P.piloto);

  // FRENTE / ATRÁS: rueda delantera al centro; las traseras a los lados; cabina y toldo más anchos
  for (const [v, delante] of [
    [frente, true],
    [atras, false],
  ]) {
    for (let x = 1; x <= W - 2; x++) for (let z = 5; z <= 13; z++) {
      const borde = x === 1 || x === W - 2 || z === 13;
      v.set(x, f(z), borde ? P.rojoOscuro : delante ? P.vidrioClaro : z <= 8 ? P.rojo : P.vidrio);
    }
    for (let x = 0; x < W; x++) for (let z = 14; z <= 15; z++) v.set(x, f(z), z === 15 ? P.rojo : P.rojoOscuro);
    for (let x = 1; x < W - 1; x++) v.set(x, f(16), x % 3 === 0 ? P.amarillo : P.rojo);
    for (let x = 2; x < W - 2; x++) v.set(x, f(17), P.rojo);
    for (let x = 4; x < W - 4; x++) v.set(x, f(18), P.rojo);
    for (let x = 2; x <= W - 3; x++) for (let z = 2; z <= 4; z++) v.set(x, f(z), P.gris);
    for (let z = 0; z <= 3; z++) {
      v.set(1, f(z), P.llanta).set(2, f(z), P.llanta);
      v.set(W - 2, f(z), P.llanta).set(W - 3, f(z), P.llanta);
    }
  }
  for (let z = 0; z <= 11; z++) frente.set(7, f(z), z < 4 ? P.llanta : P.plata).set(8, f(z), z < 4 ? P.llanta : P.plata);
  for (let x = 3; x <= 12; x++) frente.set(x, f(12), P.negro); // manubrio
  frente.set(7, f(9), P.faro).set(8, f(9), P.faro);
  atras.set(3, f(6), P.piloto).set(W - 4, f(6), P.piloto);

  // ARRIBA: moto estrecha delante (abajo en la vista), toldo ancho detrás
  for (let x = 0; x <= 12; x++) for (let i = 5; i <= 10; i++) arriba.set(i, yDe(x), x < 3 ? P.negro : P.rojo);
  for (let i = 2; i <= 13; i++) arriba.set(i, yDe(2), P.negro); // manubrio
  arriba.set(7, yDe(0), P.faro).set(8, yDe(0), P.faro);
  for (let x = 10; x <= 29; x++) for (let i = 0; i < W; i++) {
    const franja = Math.floor(i / 2) % 2 === 0;
    arriba.set(i, yDe(x), franja ? P.rojo : P.rojoOscuro);
  }
  for (let i = 0; i < W; i++) arriba.set(i, yDe(10), P.amarillo);
  return { arriba, lado, frente, atras };
}
