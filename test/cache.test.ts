import { describe, expect, it } from 'vitest';
import {
  ANGULOS,
  CacheAngulos,
  angDesdeRumbo,
  contornear,
  indiceAngulo,
  medidasCuadro,
  sombraTramada,
  tintarCorte,
  type ImgData,
  type Lienzo,
} from '../src/cache';
import { piezaDesdePfx, type Pieza } from '../src/pfx';

interface Registro {
  rotate: number[];
  putImageData: number;
}

/** Lienzo falso (sin DOM): registra los giros y las escrituras. */
function lienzoFalso(w: number, h: number): Lienzo & { reg: Registro } {
  const reg: Registro = { rotate: [], putImageData: 0 };
  const img = (ww: number, hh: number): ImgData => ({ data: new Uint8ClampedArray(ww * hh * 4), width: ww, height: hh });
  const ctx = {
    imageSmoothingEnabled: true,
    setTransform() {},
    scale() {},
    rotate(a: number) {
      reg.rotate.push(a);
    },
    drawImage() {},
    clearRect() {},
    getImageData: (_x: number, _y: number, ww: number, hh: number) => img(ww, hh),
    putImageData() {
      reg.putImageData++;
    },
    createImageData: img,
  };
  return { width: w, height: h, getContext: () => ctx, reg };
}

/** Caja 4×6×3 con un píxel emisivo en el corte de arriba. */
function caja(): Pieza {
  const w = 4;
  const h = 6;
  const corte = () => new Array<string | null>(w * h).fill('#1fb5a5');
  const arriba = corte();
  arriba[5] = '#fff6d0';
  return { id: 'caja', w, h, n: 3, cortes: [corte(), corte(), arriba] };
}

describe('caché de ángulos', () => {
  it('hay al menos 64 ángulos y el índice envuelve vueltas y negativos', () => {
    expect(ANGULOS).toBeGreaterThanOrEqual(64);
    expect(indiceAngulo(0)).toBe(0);
    expect(indiceAngulo(Math.PI * 2)).toBe(0);
    expect(indiceAngulo(Math.PI)).toBe(ANGULOS / 2);
    expect(indiceAngulo(-Math.PI / 2)).toBe((ANGULOS * 3) / 4);
    expect(indiceAngulo(Math.PI * 2 * 5 + Math.PI / 2)).toBe(ANGULOS / 4);
    const paso = (Math.PI * 2) / ANGULOS;
    expect(indiceAngulo(paso * 0.49)).toBe(0);
    expect(indiceAngulo(paso * 0.51)).toBe(1);
    expect(indiceAngulo(-paso * 0.51)).toBe(ANGULOS - 1);
  });

  it('el arte mira hacia +y: rumbo hacia abajo = ángulo 0', () => {
    expect(angDesdeRumbo(Math.PI / 2)).toBe(0);
    expect(angDesdeRumbo(0)).toBeCloseTo(-Math.PI / 2);
  });

  it('lienzo y ancla deterministas, con el pivote en borde de píxel (simétrico)', () => {
    const m = medidasCuadro(20, 40, 13);
    expect(m.fw % 2).toBe(0);
    expect(m.ax).toBe(m.fw / 2);
    expect(m.fw).toBeGreaterThanOrEqual(Math.ceil(Math.hypot(20, 40)));
    expect(m.fh).toBeGreaterThan(13);
    expect(medidasCuadro(20, 40, 13)).toEqual(m);
  });

  it('hornea perezoso, una vez por ángulo, con los cortes rotados al ángulo de su columna', () => {
    const creados: (Lienzo & { reg: Registro })[] = [];
    const crear = (w: number, h: number) => {
      const l = lienzoFalso(w, h);
      creados.push(l);
      return l;
    };
    const cache = new CacheAngulos(caja(), new Set(['#fff6d0']), crear, ANGULOS, () => 0);
    expect(cache.hayBrillo).toBe(true);
    expect(cache.horneados).toBe(0);
    const q = cache.cuadro(16);
    expect(cache.horneados).toBe(1);
    expect(q.sx).toBe(16 * cache.fw);
    expect(q.syBrillo).toBe(cache.fh);
    expect(q.sySombra).toBe(cache.fh * 2);
    expect(cache.cuadro(16)).toBe(q); // la segunda vez sale de la caché
    // color, brillo y sombra: 3 pasadas × 3 cortes, todas al ángulo 16/64 de vuelta
    const trabajo = creados.find((l) => l.reg.rotate.length > 0)!;
    expect(trabajo.reg.rotate).toHaveLength(9);
    for (const a of trabajo.reg.rotate) expect(a).toBeCloseTo((16 / ANGULOS) * Math.PI * 2);
    cache.hornearTodo();
    expect(cache.horneados).toBe(ANGULOS);
    // un único atlas por pieza: 64 columnas × 3 filas
    const atlas = creados.find((l) => l.width === cache.fw * ANGULOS)!;
    expect(atlas.height).toBe(cache.fh * 3);
    expect(atlas.reg.putImageData).toBe(ANGULOS * 3);
  });

  it('tinte nocturno: la cara de arriba es más clara que el lado y los emisivos quedan intactos', () => {
    const p = caja();
    const abajo = tintarCorte(p, 0, new Set(['#fff6d0']));
    const tope = tintarCorte(p, 2, new Set(['#fff6d0']));
    expect(tope.color[1]!).toBeGreaterThan(abajo.color[1]!);
    expect([...tope.color.slice(5 * 4, 5 * 4 + 4)]).toEqual([255, 246, 208, 255]);
    expect(tope.hayBrillo).toBe(true);
    expect(abajo.hayBrillo).toBe(false);
  });

  it('contorno de 1 px y sombra tramada alrededor de la silueta', () => {
    const w = 7;
    const h = 7;
    const d = new Uint8ClampedArray(w * h * 4);
    d[(3 * w + 3) * 4 + 3] = 255;
    const s = sombraTramada(d, w, h, 150);
    expect(s[(3 * w + 3) * 4 + 3]).toBe(150);
    expect(s[(3 * w + 4) * 4 + 3]).toBe(0); // hueco de la trama
    expect(s[(4 * w + 4) * 4 + 3]).toBe(150);
    contornear(d, w, h);
    expect(d[(3 * w + 2) * 4 + 3]).toBe(255);
    expect(d[(2 * w + 2) * 4 + 3]).toBe(0); // la diagonal no
  });

  it('lee un .pfx.json v2: capa = corte, primer frame, capas ocultas vacías', () => {
    const doc = {
      pfx: 2,
      width: 2,
      height: 1,
      layers: [{ id: 'a' }, { id: 'b', visible: false }],
      frames: [{ id: 'f' }],
      cels: { 'a:f': ['#AABBCC', null], 'b:f': ['#112233', '#112233'] },
    };
    const p = piezaDesdePfx('x', doc);
    expect(p.n).toBe(2);
    expect(p.cortes[0]).toEqual(['#aabbcc', null]);
    expect(p.cortes[1]).toEqual([null, null]);
    expect(() => piezaDesdePfx('y', {})).toThrow();
  });
});
