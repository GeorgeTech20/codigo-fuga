// Utilidades para dibujar por código las vistas ortográficas de cada pieza (sin dependencias: PNG con zlib de Node).
// Convención de vistas: arriba con el frente ABAJO, lado con el frente a la IZQUIERDA,
// frente, y atrás vista desde detrás. Medidas: arriba = ancho × largo, lado = largo × alto, frente/atrás = ancho × alto.
import { deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
export const RAIZ_ARTE = join(aqui, '..');
const paleta = JSON.parse(readFileSync(join(RAIZ_ARTE, 'paleta.json'), 'utf8'));
/** Colores con nombre de la paleta compartida (hex). Usar un nombre que no existe es un error. */
export const P = new Proxy(paleta.colores, {
  get(t, k) {
    if (!(k in t)) throw new Error(`color fuera de la paleta: ${String(k)}`);
    return t[k];
  },
});

/** Rejilla de píxeles (hex o null) con primitivas de dibujo enteras. y crece hacia abajo. */
export class Vista {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }
  set(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
    return this;
  }
  get(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : null;
  }
  rect(x, y, w, h, c) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
    return this;
  }
  /** Rectángulo con las 4 esquinas recortadas `r` px (carrocerías). */
  redondo(x, y, w, h, c, r = 1) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const dx = Math.min(i, w - 1 - i);
        const dy = Math.min(j, h - 1 - j);
        if (dx + dy < r) continue;
        this.set(x + i, y + j, c);
      }
    return this;
  }
  elipse(cx, cy, rx, ry, c) {
    for (let j = Math.floor(cy - ry); j <= Math.ceil(cy + ry); j++)
      for (let i = Math.floor(cx - rx); i <= Math.ceil(cx + rx); i++) {
        const u = (i - cx) / (rx + 0.5);
        const v = (j - cy) / (ry + 0.5);
        if (u * u + v * v <= 1) this.set(i, j, c);
      }
    return this;
  }
  linea(x0, y0, x1, y1, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let k = 0; k <= n; k++) this.set(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, c);
    return this;
  }
  /** Solo pinta donde ya hay color (para detalles que no amplían la silueta). */
  sobre(x, y, w, h, c) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (this.get(i, j)) this.set(i, j, c);
    return this;
  }
  /** Copia espejada en horizontal. */
  espejo() {
    const v = new Vista(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) v.px[y * this.w + x] = this.px[y * this.w + (this.w - 1 - x)];
    return v;
  }
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}
function chunk(tipo, datos) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(datos.length);
  const td = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
/** RGBA → PNG (8 bits, sin entrelazar). */
export function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const filas = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    filas[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(filas, y * (w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(filas, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Fila 1×4 (arriba, lado, frente, atrás) sobre fondo transparente, con `hueco` px entre vistas, apoyadas abajo. */
export function hoja(vistas, hueco = 3) {
  const w = vistas.reduce((s, v) => s + v.w, 0) + hueco * (vistas.length + 1);
  const h = Math.max(...vistas.map((v) => v.h)) + hueco * 2;
  const rgba = new Uint8Array(w * h * 4);
  let ox = hueco;
  for (const v of vistas) {
    const oy = h - hueco - v.h;
    for (let y = 0; y < v.h; y++)
      for (let x = 0; x < v.w; x++) {
        const c = v.px[y * v.w + x];
        if (!c) continue;
        const [r, g, b] = hexRgb(c);
        const p = ((oy + y) * w + ox + x) * 4;
        rgba[p] = r;
        rgba[p + 1] = g;
        rgba[p + 2] = b;
        rgba[p + 3] = 255;
      }
    ox += v.w + hueco;
  }
  return { w, h, rgba };
}

/** Escribe arte/vistas/<id>-vistas.png y devuelve la ruta. Comprueba las medidas de la convención. */
export function guardarVistas(id, { arriba, lado, frente, atras }) {
  const err = [];
  if (arriba.h !== lado.w) err.push(`largo: arriba.h ${arriba.h} ≠ lado.w ${lado.w}`);
  if (arriba.w !== frente.w) err.push(`ancho: arriba.w ${arriba.w} ≠ frente.w ${frente.w}`);
  if (lado.h !== frente.h) err.push(`alto: lado.h ${lado.h} ≠ frente.h ${frente.h}`);
  if (atras && (atras.w !== frente.w || atras.h !== frente.h)) err.push('atrás ≠ frente');
  if (err.length) throw new Error(`${id}: ${err.join('; ')}`);
  const { w, h, rgba } = hoja(atras ? [arriba, lado, frente, atras] : [arriba, lado, frente]);
  const ruta = join(RAIZ_ARTE, 'vistas', `${id}-vistas.png`);
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, png(w, h, rgba));
  return { ruta, medidas: { ancho: arriba.w, largo: arriba.h, alto: lado.h } };
}

/** Sprite único (para stack3d_from_sprite): arte/vistas/<id>-sprite.png. */
export function guardarSprite(id, v) {
  const { w, h, rgba } = hoja([v], 0);
  const ruta = join(RAIZ_ARTE, 'vistas', `${id}-sprite.png`);
  writeFileSync(ruta, png(w, h, rgba));
  return { ruta, medidas: { ancho: v.w, alto: v.h } };
}
