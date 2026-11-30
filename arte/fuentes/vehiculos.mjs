// Vehículos genéricos del juego, dibujados por código en 4 vistas ortográficas (arte ORIGINAL del juego:
// sin marcas, logos, textos ni insignias; no imitan ningún modelo real).
import { Vista, P } from './lib.mjs';

/**
 * Carrocería de turismo/furgón parametrizada.
 * L = largo (eje del frente), W = ancho, H = alto. Las vistas usan z hacia arriba (fila = H-1-z).
 */
export function auto(o) {
  const { W, L, H, r = 3, piso = 1, cuerpo, cabina, colores: c } = o;
  // cabina = { desde, hasta, techo } en px medidos desde el frente; techo = z del techo
  const arriba = new Vista(W, L);
  const lado = new Vista(L, H);
  const frente = new Vista(W, H);
  const atras = new Vista(W, H);
  const fila = (v, z) => H - 1 - z;
  const ejeDel = Math.round(o.ejeDel ?? L * 0.2);
  const ejeTras = Math.round(o.ejeTras ?? L * 0.8);
  const inset = o.insetCabina ?? 2;
  const parab = o.parabrisas ?? 3; // inclinación del parabrisas (px)

  // ---- LADO (frente a la izquierda: x = distancia desde el frente)
  for (let x = 0; x < L; x++)
    for (let z = piso; z <= cuerpo; z++) {
      const esq = (x === 0 || x === L - 1) && (z === piso || z === cuerpo);
      if (!esq) lado.set(x, fila(lado, z), z <= piso + 1 ? c.bajo : c.cuerpo);
    }
  // franja de color propia
  if (c.franja) for (let x = 1; x < L - 1; x++) lado.set(x, fila(lado, o.zFranja ?? cuerpo - 2), c.franja);
  // cabina: trapecio con parabrisas inclinado delante y luneta detrás
  for (let z = cuerpo + 1; z <= cabina.techo; z++) {
    const t = (z - cuerpo) / Math.max(1, cabina.techo - cuerpo);
    const x0 = cabina.desde + Math.round(parab * t);
    const x1 = cabina.hasta - Math.round((o.luneta ?? 2) * t);
    for (let x = x0; x <= x1; x++) {
      const borde = z === cabina.techo || x === x0 || x === x1;
      lado.set(x, fila(lado, z), borde ? c.techo ?? c.cuerpo : c.vidrioLado ?? P.vidrio);
    }
  }
  // parantes entre ventanas
  for (const xp of o.parantes ?? []) for (let z = cuerpo + 1; z < cabina.techo; z++) lado.set(xp, fila(lado, z), c.techo ?? c.cuerpo);
  // ventanas encendidas (interior con luz) en furgones
  for (const [x0, x1] of o.ventanasLuz ?? [])
    for (let z = cuerpo + 2; z < cabina.techo - 1; z++) for (let x = x0; x <= x1; x++) lado.set(x, fila(lado, z), P.ventanaFria);
  // faro y piloto en el lado
  lado.set(0, fila(lado, cuerpo - 1), P.faro);
  lado.set(L - 1, fila(lado, cuerpo - 1), P.piloto);
  // ruedas encima del cuerpo (pasos de rueda)
  for (const ex of [ejeDel, ejeTras]) {
    lado.elipse(ex, fila(lado, r - 1), r, r, P.llanta);
    lado.set(ex, fila(lado, r - 1), P.plata);
  }
  if (o.extraLado) o.extraLado(lado, fila);

  // ---- FRENTE y ATRÁS (W × H)
  for (const [v, luz] of [
    [frente, P.faro],
    [atras, P.piloto],
  ]) {
    for (let x = 0; x < W; x++)
      for (let z = piso; z <= cuerpo; z++) {
        const esq = (x === 0 || x === W - 1) && z === cuerpo;
        if (!esq) v.set(x, fila(v, z), z <= piso + 1 ? c.bajo : c.cuerpo);
      }
    for (let z = cuerpo + 1; z <= cabina.techo; z++) {
      const t = (z - cuerpo) / Math.max(1, cabina.techo - cuerpo);
      const x0 = inset + Math.round(t);
      const x1 = W - 1 - inset - Math.round(t);
      for (let x = x0; x <= x1; x++) {
        const borde = z === cabina.techo || x === x0 || x === x1;
        v.set(x, fila(v, z), borde ? c.techo ?? c.cuerpo : v === frente ? P.vidrioClaro : P.vidrio);
      }
    }
    // luces: 2 px a cada lado
    const lw = o.anchoLuz ?? 3;
    for (let k = 0; k < lw; k++) {
      v.set(1 + k, fila(v, cuerpo - 1), luz);
      v.set(W - 2 - k, fila(v, cuerpo - 1), luz);
    }
    // parrilla / parachoques
    for (let x = 2; x < W - 2; x++) v.set(x, fila(v, piso), P.negro);
    // ruedas asomando abajo
    for (let z = 0; z < r; z++) {
      v.set(0, fila(v, z), P.llanta);
      v.set(1, fila(v, z), P.llanta);
      v.set(W - 1, fila(v, z), P.llanta);
      v.set(W - 2, fila(v, z), P.llanta);
    }
  }
  if (o.extraFrente) o.extraFrente(frente, fila, 'frente');
  if (o.extraFrente) o.extraFrente(atras, fila, 'atras');

  // ---- ARRIBA (ancho × largo, frente ABAJO: y = L-1-x)
  const yDe = (xLado) => L - 1 - xLado;
  arriba.redondo(0, 0, W, L, c.cuerpo, o.esquina ?? 2);
  // capó con una línea central más oscura
  if (c.capo) arriba.sobre(Math.floor(W / 2) - 1, yDe(cabina.desde - 1), 2, cabina.desde - 1, c.capo);
  // cabina vista desde arriba: parabrisas, techo, luneta
  const yTechoIni = yDe(cabina.hasta);
  const yTechoFin = yDe(cabina.desde);
  arriba.rect(inset, yTechoIni, W - inset * 2, yTechoFin - yTechoIni + 1, c.techo ?? c.cuerpo);
  arriba.rect(inset, yTechoFin - parab, W - inset * 2, parab, P.vidrioClaro); // parabrisas
  arriba.rect(inset, yTechoIni, W - inset * 2, o.luneta ?? 2, P.vidrio); // luneta
  // faros y pilotos asomando por arriba
  arriba.sobre(1, L - 1, o.anchoLuz ?? 3, 1, P.faro).sobre(W - 1 - (o.anchoLuz ?? 3), L - 1, o.anchoLuz ?? 3, 1, P.faro);
  arriba.sobre(1, 0, 2, 1, P.piloto).sobre(W - 3, 0, 2, 1, P.piloto);
  if (o.extraArriba) o.extraArriba(arriba, yDe);

  return { arriba, lado, frente, atras };
}

/** Auto del jugador: compacto turquesa de dos puertas, techo oscuro y franja crema. */
export const jugador = () =>
  auto({
    W: 20,
    L: 40,
    H: 13,
    r: 3,
    cuerpo: 6,
    cabina: { desde: 13, hasta: 31, techo: 12 },
    parabrisas: 4,
    luneta: 3,
    parantes: [22],
    colores: { cuerpo: P.turquesa, bajo: P.turquesaOscuro, techo: P.negro, franja: P.crema, capo: P.turquesaOscuro },
    extraArriba(v, yDe) {
      // dos franjas crema a lo largo del capó y el maletero (identidad del jugador)
      for (let x = 0; x < 13; x++) {
        v.sobre(6, yDe(x), 1, 1, P.crema);
        v.sobre(13, yDe(x), 1, 1, P.crema);
      }
      for (let x = 32; x < 40; x++) {
        v.sobre(6, yDe(x), 1, 1, P.crema);
        v.sobre(13, yDe(x), 1, 1, P.crema);
      }
    },
  });

/** Patrullero genérico: blanco con bajos azul oscuro y barra de luces roja | azul. Sin escudos ni textos. */
export const patrullero = () =>
  auto({
    W: 22,
    L: 44,
    H: 15,
    r: 3,
    cuerpo: 7,
    zFranja: 4,
    cabina: { desde: 13, hasta: 33, techo: 13 },
    parabrisas: 4,
    luneta: 3,
    parantes: [23],
    colores: { cuerpo: P.blanco, bajo: P.azulOscuro, techo: P.blanco, franja: P.azul },
    extraLado(v, fila) {
      // barra de luces sobre el techo
      for (let x = 21; x <= 26; x++) v.set(x, fila(v, 14), x < 24 ? P.sirenaRoja : P.sirenaAzul);
      // puertas: líneas verticales finas
      for (let z = 2; z <= 6; z++) {
        v.set(16, fila(v, z), P.plata);
        v.set(27, fila(v, z), P.plata);
      }
    },
    extraFrente(v, fila, cual) {
      for (let x = 5; x <= 16; x++) v.set(x, fila(v, 14), (cual === 'frente') === x < 11 ? P.sirenaRoja : P.sirenaAzul);
    },
    extraArriba(v, yDe) {
      // barra transversal: mitad roja (izquierda del conductor) y mitad azul
      for (let x = 21; x <= 26; x++) for (let i = 5; i <= 16; i++) v.set(i, yDe(x), i < 11 ? P.sirenaRoja : P.sirenaAzul);
      // capó azul
      v.sobre(4, yDe(12), 14, 12, P.azul);
    },
  });

/** Taxi amarillo pequeño de 4 puertas, con un cajetín de techo liso (sin textos). */
export const taxi = () =>
  auto({
    W: 18,
    L: 36,
    H: 14,
    r: 3,
    cuerpo: 6,
    cabina: { desde: 11, hasta: 28, techo: 11 },
    parabrisas: 3,
    luneta: 2,
    parantes: [19],
    colores: { cuerpo: P.amarillo, bajo: P.amarilloOscuro, techo: P.amarillo, capo: P.amarilloOscuro },
    extraLado(v, fila) {
      for (let x = 17; x <= 21; x++) for (let z = 12; z <= 13; z++) v.set(x, fila(v, z), P.crema);
    },
    extraFrente(v, fila) {
      for (let x = 6; x <= 11; x++) for (let z = 12; z <= 13; z++) v.set(x, fila(v, z), P.crema);
    },
    extraArriba(v, yDe) {
      for (let x = 17; x <= 21; x++) for (let i = 6; i <= 11; i++) v.set(i, yDe(x), P.crema);
    },
  });

/** Combi limeña genérica: furgón alto blanco con franjas roja y naranja, ventanas con luz interior. */
export const combi = () =>
  auto({
    W: 22,
    L: 50,
    H: 21,
    r: 3,
    cuerpo: 8,
    zFranja: 6,
    cabina: { desde: 6, hasta: 48, techo: 20 },
    parabrisas: 4,
    luneta: 0,
    insetCabina: 1,
    esquina: 2,
    parantes: [16, 25, 34, 43],
    ventanasLuz: [
      [18, 23],
      [27, 32],
      [36, 41],
    ],
    colores: { cuerpo: P.blanco, bajo: P.rojoOscuro, techo: P.blanco, franja: P.rojo },
    extraLado(v, fila) {
      for (let x = 1; x < 49; x++) v.set(x, fila(v, 4), P.naranja);
      // escalón de la puerta corrediza
      for (let z = 2; z <= 7; z++) v.set(14, fila(v, z), P.plata);
    },
    extraArriba(v, yDe) {
      // parrilla de techo
      for (let x = 14; x <= 44; x += 3) for (let i = 3; i <= 18; i++) v.set(i, yDe(x), P.plata);
    },
  });

/** Bus urbano genérico: largo, verde y crema, con ventanas encendidas y puerta delantera. */
export const bus = () =>
  auto({
    W: 26,
    L: 88,
    H: 25,
    r: 4,
    cuerpo: 9,
    zFranja: 7,
    ejeDel: 14,
    ejeTras: 70,
    cabina: { desde: 2, hasta: 87, techo: 24 },
    parabrisas: 2,
    luneta: 0,
    insetCabina: 1,
    esquina: 2,
    anchoLuz: 4,
    parantes: [12, 22, 32, 42, 52, 62, 72, 82],
    ventanasLuz: [
      [13, 21],
      [23, 31],
      [33, 41],
      [43, 51],
      [53, 61],
      [63, 71],
      [73, 81],
    ],
    colores: { cuerpo: P.verde, bajo: P.verdeOscuro, techo: P.crema, franja: P.crema },
    extraLado(v, fila) {
      // puerta delantera
      for (let z = 2; z <= 20; z++) for (let x = 4; x <= 8; x++) v.set(x, fila(v, z), z > 9 ? P.vidrioClaro : P.plata);
    },
    extraArriba(v, yDe) {
      // equipos del techo
      for (let x = 30; x <= 44; x++) for (let i = 6; i <= 19; i++) v.set(i, yDe(x), P.plata);
      for (let x = 60; x <= 66; x++) for (let i = 8; i <= 17; i++) v.set(i, yDe(x), P.gris);
    },
  });
