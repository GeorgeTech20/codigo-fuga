/** Arranque: carga el arte, hornea la caché de ángulos y corre el bucle a 60 fps. */
import paleta from '../arte/paleta.json';
import { CacheAngulos } from './cache';
import { Entrada } from './entrada';
import { Juego, type Opciones } from './juego';
import { piezaDesdePfx } from './pfx';
import { texto, barra } from './hud';

const PIEZAS = ['jugador', 'patrullero', 'taxi', 'combi', 'mototaxi', 'bus', 'carrito', 'poste', 'ficus', 'kiosko', 'semaforo-rojo', 'semaforo-ambar', 'semaforo-verde', 'edificio-a', 'edificio-b'];
/** Las que giran: se hornean enteras al cargar (64 ángulos). Las fijas, al primer uso. */
const GIRAN = new Set(['jugador', 'patrullero', 'taxi', 'combi', 'mototaxi', 'bus', 'carrito']);

const lienzo = document.getElementById('pantalla') as HTMLCanvasElement;
const ctx = lienzo.getContext('2d', { alpha: false })!;
const crear = (w: number, h: number, lectura = false): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  // los lienzos de trabajo del horneado se leen con getImageData: mejor en memoria
  if (lectura) c.getContext('2d', { willReadFrequently: true });
  return c;
};

const q = new URLSearchParams(location.search);
const bench = q.has('bench');
const op: Opciones = {
  semilla: Number(q.get('semilla') ?? 1729) || 1729,
  bench,
  piloto: q.has('piloto') || bench,
  vivo: q.get('modo') === 'vivo',
  sinMovimiento: matchMedia('(prefers-reduced-motion: reduce)').matches,
};

/** Escala entera y lienzo interno: ~640×360 a 1080p (píxel ×3). */
function medir(): { e: number; W: number; H: number } {
  const iw = innerWidth;
  const ih = innerHeight;
  const e = Math.max(1, Math.floor(Math.min(iw / 560, ih / 315)));
  return { e, W: Math.min(960, Math.ceil(iw / e)), H: Math.min(540, Math.ceil(ih / e)) };
}
function ajustar(j?: Juego): void {
  const { e, W, H } = medir();
  lienzo.width = W;
  lienzo.height = H;
  lienzo.style.width = `${W * e}px`;
  lienzo.style.height = `${H * e}px`;
  ctx.imageSmoothingEnabled = false;
  if (j) {
    j.W = W;
    j.H = H;
  }
}
ajustar();

function pantallaCarga(hecho: number, total: number): void {
  ctx.fillStyle = '#0b0d17';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  texto(ctx, 'CODIGO FUGA', 20, 20, '#ffd27a', 4);
  texto(ctx, '45 SEGUNDOS PARA ESCAPAR', 20, 48, '#a3abc8');
  barra(ctx, 20, 62, 160, hecho / total, '#1fb5a5');
}

async function cargar(): Promise<{ caches: Map<string, CacheAngulos>; horneo: Record<string, number> }> {
  const emisivos = new Set(paleta.emisivos.map((k) => (paleta.colores as Record<string, string>)[k]!.toLowerCase()));
  const caches = new Map<string, CacheAngulos>();
  const horneo: Record<string, number> = {};
  let hecho = 0;
  for (const id of PIEZAS) {
    const r = await fetch(`./arte/${id}.pfx.json`);
    if (!r.ok) throw new Error(`no se pudo cargar arte/${id}.pfx.json (${r.status})`);
    const cache = new CacheAngulos(piezaDesdePfx(id, await r.json()), emisivos, crear);
    horneo[id] = GIRAN.has(id) ? Math.round(cache.hornearTodo() * 10) / 10 : 0;
    caches.set(id, cache);
    pantallaCarga(++hecho, PIEZAS.length);
    await new Promise((res) => setTimeout(res, 0));
  }
  return { caches, horneo };
}

declare global {
  interface Window {
    __juego?: {
      listo: boolean;
      juego: Juego;
      horneo: Record<string, number>;
      resumen: () => ReturnType<Juego['resumen']>;
      stats: Juego['stats'];
    };
  }
}

async function iniciar(): Promise<void> {
  pantallaCarga(0, PIEZAS.length);
  const { caches, horneo } = await cargar();
  const juego = new Juego({ caches, crear }, op);
  ajustar(juego);
  addEventListener('resize', () => ajustar(juego));
  const entrada = new Entrada(window);
  let pausaManual = false;
  document.addEventListener('visibilitychange', () => {
    juego.pausado = document.hidden || pausaManual;
  });
  window.__juego = { listo: true, juego, horneo, resumen: () => juego.resumen(), stats: juego.stats };

  let antes = performance.now();
  const tope = 3000;
  const bucle = (ahora: number) => {
    const t0 = performance.now();
    const dt = Math.min(1 / 30, Math.max(0, (ahora - antes) / 1000));
    juego.stats.intervaloMs.push(ahora - antes);
    antes = ahora;
    if (entrada.pidioReinicio()) juego.reiniciar();
    if (entrada.pidioPausa()) {
      pausaManual = !pausaManual;
      juego.pausado = pausaManual || document.hidden;
    }
    const mando = entrada.leer();
    juego.actualizar(dt, mando);
    const n = juego.dibujar(ctx);
    const s = juego.stats;
    s.cuadroMs.push(performance.now() - t0);
    s.objetos.push(n);
    s.patrulleros = juego.resumen().patrullas.filter((p) => !p.ko).length;
    if (s.cuadroMs.length > tope) {
      s.cuadroMs.splice(0, s.cuadroMs.length - tope);
      s.intervaloMs.splice(0, s.intervaloMs.length - tope);
      s.objetos.splice(0, s.objetos.length - tope);
    }
    requestAnimationFrame(bucle);
  };
  requestAnimationFrame(bucle);
}

iniciar().catch((e: unknown) => {
  ctx.fillStyle = '#0b0d17';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  texto(ctx, 'ERROR AL CARGAR', 20, 20, '#ff3048', 2);
  throw e;
});
