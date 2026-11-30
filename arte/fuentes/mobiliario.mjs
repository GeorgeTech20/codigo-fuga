// Mobiliario urbano genérico (arte original por código): poste de luz, semáforo, ficus, carrito ambulante y kiosko.
import { Vista, P } from './lib.mjs';

const vistas = (W, L, H) => ({
  arriba: new Vista(W, L),
  lado: new Vista(L, H),
  frente: new Vista(W, H),
  atras: new Vista(W, H),
});

/** Poste de luz con brazo hacia el frente y farol de luz cálida (emisivo). */
export function poste() {
  const W = 6;
  const L = 16;
  const H = 44;
  const v = vistas(W, L, H);
  const f = (z) => H - 1 - z;
  const yDe = (x) => L - 1 - x;
  // lado (frente = brazo a la izquierda): fuste en x 12..13
  for (let z = 0; z <= 41; z++) for (let x = 12; x <= 13; x++) v.lado.set(x, f(z), z < 3 ? P.pizarra : P.gris);
  for (let x = 11; x <= 14; x++) for (let z = 0; z <= 2; z++) v.lado.set(x, f(z), P.pizarra); // base
  for (let x = 1; x <= 13; x++) v.lado.set(x, f(41), P.gris); // brazo
  for (let x = 0; x <= 4; x++) for (let z = 38; z <= 40; z++) v.lado.set(x, f(z), z === 38 ? P.ventana : P.pizarra); // farol
  // frente / atrás
  for (const fv of [v.frente, v.atras]) {
    for (let z = 0; z <= 41; z++) for (let x = 2; x <= 3; x++) fv.set(x, f(z), z < 3 ? P.pizarra : P.gris);
    for (let x = 1; x <= 4; x++) for (let z = 0; z <= 2; z++) fv.set(x, f(z), P.pizarra);
    for (let x = 1; x <= 4; x++) for (let z = 38; z <= 40; z++) fv.set(x, f(z), z === 38 ? P.ventana : P.pizarra);
    for (let x = 2; x <= 3; x++) fv.set(x, f(41), P.gris);
  }
  // arriba
  v.arriba.rect(1, yDe(14), 4, 4, P.pizarra);
  v.arriba.rect(2, yDe(13), 2, 2, P.gris);
  for (let x = 1; x <= 13; x++) v.arriba.rect(2, yDe(x), 2, 1, P.gris);
  v.arriba.rect(1, yDe(4), 4, 5, P.pizarra);
  return v;
}

/**
 * Semáforo: fuste y caja de 3 luces mirando al frente. `encendida` = 'rojo' | 'ambar' | 'verde'
 * (las demás quedan apagadas en tonos oscuros).
 */
export function semaforo(encendida) {
  const W = 6;
  const L = 8;
  const H = 40;
  const v = vistas(W, L, H);
  const f = (z) => H - 1 - z;
  const yDe = (x) => L - 1 - x;
  const luz = {
    rojo: encendida === 'rojo' ? P.piloto : P.rojoOscuro,
    ambar: encendida === 'ambar' ? P.ambar : P.amarilloOscuro,
    verde: encendida === 'verde' ? P.semaforoVerde : P.verdeOscuro,
  };
  // lado: fuste atrás (x 5..6), caja delante (x 1..4) arriba
  for (let z = 0; z <= 39; z++) for (let x = 5; x <= 6; x++) v.lado.set(x, f(z), z < 3 ? P.pizarra : P.gris);
  for (let x = 4; x <= 7; x++) for (let z = 0; z <= 1; z++) v.lado.set(x, f(z), P.pizarra);
  for (let x = 1; x <= 5; x++) for (let z = 26; z <= 39; z++) v.lado.set(x, f(z), P.negro);
  v.lado.set(0, f(37), luz.rojo).set(0, f(33), luz.ambar).set(0, f(29), luz.verde); // viseras con luz
  // frente: caja con 3 luces de 2×2; atrás: caja lisa
  for (const fv of [v.frente, v.atras]) {
    for (let z = 0; z <= 25; z++) for (let x = 2; x <= 3; x++) fv.set(x, f(z), z < 3 ? P.pizarra : P.gris);
    for (let x = 0; x <= 5; x++) for (let z = 0; z <= 1; z++) fv.set(x, f(z), P.pizarra);
    for (let x = 0; x <= 5; x++) for (let z = 26; z <= 39; z++) fv.set(x, f(z), P.negro);
  }
  for (const [z0, c] of [
    [36, luz.rojo],
    [32, luz.ambar],
    [28, luz.verde],
  ])
    v.frente.rect(2, f(z0 + 1), 2, 2, c);
  // arriba: caja 6×5 y fuste
  v.arriba.rect(0, yDe(5), 6, 5, P.negro);
  v.arriba.rect(1, yDe(7), 4, 2, P.pizarra);
  v.arriba.rect(2, yDe(0), 2, 1, luz[encendida]);
  return v;
}

/** Ficus podado en bola (típico de bermas limeñas) en un macetero bajo. Tallar con `redondo`. */
export function ficus() {
  const D = 28;
  const H = 34;
  const v = vistas(D, D, H);
  const f = (z) => H - 1 - z;
  const c = (D - 1) / 2;
  for (const s of [v.lado, v.frente, v.atras]) {
    for (let x = 9; x <= 18; x++) for (let z = 0; z <= 2; z++) s.set(x, f(z), z === 2 ? P.crema : P.ladrillo); // macetero
    for (let x = 12; x <= 15; x++) for (let z = 3; z <= 12; z++) s.set(x, f(z), P.tronco);
    s.elipse(c, f(22), 13, 11, P.verde);
    // manchas oscuras de follaje (deterministas)
    for (let k = 0; k < 40; k++) {
      const x = (k * 37) % 26;
      const z = 13 + ((k * 53) % 20);
      if (s.get(x, f(z)) === P.verde) s.set(x, f(z), P.verdeOscuro);
    }
    s.sobre(0, f(32), D, 4, P.verde);
  }
  v.arriba.elipse(c, c, 13, 13, P.verde);
  for (let k = 0; k < 60; k++) {
    const x = (k * 41) % 28;
    const y = (k * 29) % 28;
    if (v.arriba.get(x, y) === P.verde) v.arriba.set(x, y, P.verdeOscuro);
  }
  return v;
}

/** Carrito ambulante: caja crema con franja naranja, ruedas, farolito y sombrilla a rayas. */
export function carrito() {
  const W = 14;
  const L = 22;
  const H = 18;
  const v = vistas(W, L, H);
  const f = (z) => H - 1 - z;
  const yDe = (x) => L - 1 - x;
  // lado
  for (let x = 2; x <= 19; x++) for (let z = 3; z <= 10; z++) v.lado.set(x, f(z), z === 6 || z === 7 ? P.naranja : P.crema);
  for (let x = 2; x <= 19; x++) v.lado.set(x, f(10), P.plata); // mostrador
  for (let x = 0; x <= 2; x++) v.lado.set(x, f(8), P.gris); // manija
  for (let z = 11; z <= 14; z++) v.lado.set(10, f(z), P.gris); // mástil
  v.lado.set(10, f(12), P.ventana); // farolito
  for (let x = 1; x <= 20; x++) for (let z = 15; z <= 16; z++) v.lado.set(x, f(z), Math.floor(x / 3) % 2 ? P.rojo : P.blanco);
  for (let x = 5; x <= 16; x++) v.lado.set(x, f(17), P.rojo);
  v.lado.elipse(6, f(2), 2, 2, P.llanta).elipse(16, f(2), 2, 2, P.llanta);
  // frente / atrás
  for (const fv of [v.frente, v.atras]) {
    for (let x = 1; x <= 12; x++) for (let z = 3; z <= 10; z++) fv.set(x, f(z), z === 6 || z === 7 ? P.naranja : P.crema);
    for (let x = 1; x <= 12; x++) fv.set(x, f(10), P.plata);
    for (let z = 0; z <= 3; z++) fv.set(0, f(z), P.llanta).set(13, f(z), P.llanta);
    for (let z = 11; z <= 14; z++) fv.set(7, f(z), P.gris);
    fv.set(7, f(12), P.ventana);
    for (let x = 0; x <= 13; x++) for (let z = 15; z <= 16; z++) fv.set(x, f(z), Math.floor(x / 3) % 2 ? P.rojo : P.blanco);
    for (let x = 3; x <= 10; x++) fv.set(x, f(17), P.rojo);
  }
  // arriba: sombrilla a gajos
  v.arriba.elipse(6.5, yDe(10.5), 7, 10, P.blanco);
  for (let y = 0; y < L; y++)
    for (let x = 0; x < W; x++) {
      const a = Math.atan2(y - yDe(10.5), x - 6.5);
      if (v.arriba.get(x, y) && Math.floor(((a + Math.PI) / (2 * Math.PI)) * 8) % 2) v.arriba.set(x, y, P.rojo);
    }
  v.arriba.rect(6, yDe(10), 2, 2, P.rojoOscuro);
  for (let x = 0; x <= 2; x++) v.arriba.set(7, yDe(x), P.gris); // manija asomando
  return v;
}

/** Kiosko de esquina: caseta azul y crema con ventana de atención encendida y alero. */
export function kiosko() {
  const W = 24;
  const L = 20;
  const H = 26;
  const v = vistas(W, L, H);
  const f = (z) => H - 1 - z;
  const yDe = (x) => L - 1 - x;
  for (const [s, ancho, ventana] of [
    [v.lado, L, false],
    [v.frente, W, true],
    [v.atras, W, false],
  ]) {
    for (let x = 1; x < ancho - 1; x++) for (let z = 0; z <= 20; z++) s.set(x, f(z), z < 3 ? P.pizarra : z < 9 ? P.azul : P.crema);
    if (ventana) {
      for (let x = 4; x < ancho - 4; x++) for (let z = 10; z <= 17; z++) s.set(x, f(z), P.ventana);
      for (let x = 3; x < ancho - 3; x++) s.set(x, f(9), P.plata); // mostrador
    } else {
      for (let x = 4; x < ancho - 4; x += 4) for (let z = 3; z <= 20; z++) s.set(x, f(z), P.grisClaro);
    }
    for (let x = 0; x < ancho; x++) for (let z = 21; z <= 23; z++) s.set(x, f(z), z === 21 ? P.azulOscuro : P.azul); // alero
    for (let x = 3; x < ancho - 3; x++) s.set(x, f(24), P.azul);
    for (let x = 6; x < ancho - 6; x++) s.set(x, f(25), P.azulOscuro);
  }
  v.arriba.rect(0, 0, W, L, P.azul);
  v.arriba.rect(3, 3, W - 6, L - 6, P.azulOscuro);
  for (let i = 0; i < W; i += 3) v.arriba.rect(i, 0, 1, L, P.azulOscuro);
  v.arriba.rect(1, yDe(0), W - 2, 1, P.ventana); // luz del mostrador asomando
  return v;
}
