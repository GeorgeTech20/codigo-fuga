/**
 * Caché de ángulos por objeto: cada pieza se hornea en N ángulos (64 por defecto) dibujando sus cortes rotados,
 * aplastados por el pitch y elevados 1 px por corte; después cada objeto en pantalla es UN drawImage.
 *
 * El bucle de cortes (rotar cada corte alrededor de su centro simétrico, escalar y por el pitch, subir `z·spacing`,
 * vecino más cercano) es la receta Canvas 2D de `sprite-stacking`
 * (`engines.md` y `scripts/viewer.html`), MIT © 2026 Daniel White (ver public/licencias.md). El tinte nocturno
 * por cara, el contorno, la capa de brillo de los emisivos y la sombra tramada son propios.
 *
 * Medido: hornear al cargar cuesta unos ms por pieza y deja el cuadro en ~1 drawImage;
 * dibujar los cortes en vivo cuesta n drawImage con transformación por objeto y cuadro. Gana el horneado.
 */
import { hexRgb, type Pieza } from './pfx';

export const ANGULOS = 64;
/** Pitch (aplastamiento del suelo). Valor usado: ~0,8–0,87. */
export const SQ = 0.8;
/** px que sube cada corte. */
export const SPACING = 1;

export const TINTE_ARRIBA: [number, number, number] = [0.8, 0.82, 0.96];
export const TINTE_LADO: [number, number, number] = [0.5, 0.52, 0.7];
export const CONTORNO: [number, number, number] = [11, 13, 23];

/* ---- Interfaces mínimas de canvas (para probar sin DOM) ---- */
export interface ImgData {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
export interface Ctx2D {
  imageSmoothingEnabled: boolean;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  scale(x: number, y: number): void;
  rotate(a: number): void;
  drawImage(img: never, dx: number, dy: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  getImageData(x: number, y: number, w: number, h: number): ImgData;
  putImageData(img: ImgData, x: number, y: number): void;
  createImageData(w: number, h: number): ImgData;
}
export interface Lienzo {
  width: number;
  height: number;
  getContext(tipo: '2d'): unknown;
}
/** `lectura`: lienzo de trabajo que se lee con getImageData (en el navegador: willReadFrequently). */
export type CrearLienzo = (w: number, h: number, lectura?: boolean) => Lienzo;
const ctxDe = (l: Lienzo): Ctx2D => {
  const c = l.getContext('2d') as Ctx2D | null;
  if (!c) throw new Error('sin contexto 2d');
  c.imageSmoothingEnabled = false;
  return c;
};

/** Índice del ángulo horneado más cercano (envuelve negativos y vueltas). */
export function indiceAngulo(ang: number, n = ANGULOS): number {
  const i = Math.round((ang / (Math.PI * 2)) * n);
  return ((i % n) + n) % n;
}

/** Ángulo del arte para un rumbo de marcha: el arte mira con el frente hacia abajo (+y). */
export function angDesdeRumbo(rumbo: number): number {
  return rumbo - Math.PI / 2;
}

/** Lienzo y ancla del cuadro: solo dependen de w, h, n (nunca del ángulo). */
export function medidasCuadro(w: number, h: number, n: number): { fw: number; fh: number; ax: number; ay: number } {
  const diag = Math.ceil(Math.hypot(w, h));
  const fw = diag + 6 + ((diag + 6) % 2); // par: el centro cae en borde de píxel (pivote simétrico)
  const suelo = Math.ceil(diag * SQ) + 2;
  const fh = suelo + Math.ceil((n - 1) * SPACING) + 6;
  return { fw, fh, ax: fw / 2, ay: fh - 3 - Math.ceil(suelo / 2) };
}

/** Cortes en RGBA con el tinte nocturno: cara de arriba (sin corte encima) más clara, lados más oscuros. */
export function tintarCorte(p: Pieza, z: number, emisivos: ReadonlySet<string>): { color: Uint8ClampedArray; brillo: Uint8ClampedArray; hayBrillo: boolean } {
  const n = p.w * p.h;
  const color = new Uint8ClampedArray(n * 4);
  const brillo = new Uint8ClampedArray(n * 4);
  const arriba = p.cortes[z + 1];
  const corte = p.cortes[z]!;
  let hayBrillo = false;
  for (let i = 0; i < n; i++) {
    const hex = corte[i];
    if (!hex) continue;
    const [r, g, b] = hexRgb(hex);
    const o = i * 4;
    color[o + 3] = 255;
    brillo[o + 3] = 255;
    if (emisivos.has(hex)) {
      color[o] = r;
      color[o + 1] = g;
      color[o + 2] = b;
      brillo[o] = r;
      brillo[o + 1] = g;
      brillo[o + 2] = b;
      hayBrillo = true;
      continue;
    }
    const t = arriba && arriba[i] ? TINTE_LADO : TINTE_ARRIBA;
    color[o] = r * t[0];
    color[o + 1] = g * t[1];
    color[o + 2] = b * t[2];
    // brillo: negro opaco (tapa los emisivos de detrás)
  }
  return { color, brillo, hayBrillo };
}

/** Contorno exterior de 1 px (4 vecinos) en su sitio. */
export function contornear(d: Uint8ClampedArray, w: number, h: number, rgb = CONTORNO): void {
  const a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3]! > 0 ? 1 : 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (a[i]) continue;
      if ((x > 0 && a[i - 1]) || (x < w - 1 && a[i + 1]) || (y > 0 && a[i - w]) || (y < h - 1 && a[i + w])) {
        d[i * 4] = rgb[0];
        d[i * 4 + 1] = rgb[1];
        d[i * 4 + 2] = rgb[2];
        d[i * 4 + 3] = 255;
      }
    }
}

/** Dilatación de 1 px (vecindad 3×3) de una máscara 0/1, separable. */
function dilatar(m: Uint8Array, w: number, h: number): Uint8Array {
  const f = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      f[i] = m[i]! | (x > 0 ? m[i - 1]! : 0) | (x < w - 1 ? m[i + 1]! : 0);
    }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      out[i] = f[i]! | (y > 0 ? f[i - w]! : 0) | (y < h - 1 ? f[i + w]! : 0);
    }
  return out;
}

/** Sombra suave pixelada: núcleo sólido y un anillo de 2 px tramado en damero. */
export function sombraTramada(mask: Uint8ClampedArray, w: number, h: number, alfa = 150): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  const m0 = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m0[i] = mask[i * 4 + 3]! > 0 ? 1 : 0;
  const m1 = dilatar(m0, w, h);
  const m2 = dilatar(m1, w, h);
  const borde = Math.round(alfa * 0.7);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (m0[i]) out[i * 4 + 3] = alfa;
      else if (m1[i]) out[i * 4 + 3] = (x + y) % 2 === 0 ? alfa : 0;
      else if (m2[i] && x % 2 === 0 && y % 2 === 0) out[i * 4 + 3] = borde;
    }
  return out;
}

/**
 * Capa de brillo de los emisivos (para sumarla con 'lighter'): un realce suave sobre el píxel encendido y un halo
 * tramado de 1 px alrededor. Los píxeles negros (cuerpo no emisivo) quedan transparentes.
 */
export function halo(d: Uint8ClampedArray, w: number, h: number, nucleo = 28, borde = 64): void {
  const src = new Uint8ClampedArray(d);
  const emisivo = (i: number) => src[i * 4 + 3]! > 0 && src[i * 4]! + src[i * 4 + 1]! + src[i * 4 + 2]! >= 24;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = i * 4;
      if (emisivo(i)) {
        d[o + 3] = nucleo;
        continue;
      }
      d[o + 3] = 0;
      if ((x + y) % 2) continue;
      const n = x > 0 && emisivo(i - 1) ? i - 1 : x < w - 1 && emisivo(i + 1) ? i + 1 : y > 0 && emisivo(i - w) ? i - w : y < h - 1 && emisivo(i + w) ? i + w : -1;
      if (n < 0) continue;
      d[o] = src[n * 4]!;
      d[o + 1] = src[n * 4 + 1]!;
      d[o + 2] = src[n * 4 + 2]!;
      d[o + 3] = borde;
    }
}

/**
 * Un ángulo horneado dentro del atlas de la pieza: columna sx; filas 0 = color, 1 = brillo (si hay emisivos),
 * 2 = sombra. Todas las celdas miden fw × fh y comparten el ancla (ax, ay).
 */
export interface Cuadro {
  atlas: Lienzo;
  sx: number;
  syColor: number;
  /** -1 si la pieza no tiene emisivos. */
  syBrillo: number;
  sySombra: number;
}

export class CacheAngulos {
  readonly fw: number;
  readonly fh: number;
  readonly ax: number;
  readonly ay: number;
  readonly hayBrillo: boolean;
  /** ms gastados horneando. */
  msHorneo = 0;
  private readonly cuadros: (Cuadro | undefined)[];
  private readonly cColor: Lienzo[] = [];
  private readonly cBrillo: Lienzo[] = [];
  private readonly cSilueta: Lienzo[] = [];

  constructor(
    readonly pieza: Pieza,
    emisivos: ReadonlySet<string>,
    private readonly crear: CrearLienzo,
    readonly angulos = ANGULOS,
    private readonly ahora: () => number = () => performance.now(),
  ) {
    const m = medidasCuadro(pieza.w, pieza.h, pieza.n);
    this.fw = m.fw;
    this.fh = m.fh;
    this.ax = m.ax;
    this.ay = m.ay;
    this.cuadros = new Array<Cuadro | undefined>(angulos);
    let algunBrillo = false;
    for (let z = 0; z < pieza.n; z++) {
      const t = tintarCorte(pieza, z, emisivos);
      algunBrillo ||= t.hayBrillo;
      this.cColor.push(this.lienzoDe(t.color));
      this.cBrillo.push(this.lienzoDe(t.brillo));
      const sil = new Uint8ClampedArray(t.color.length);
      for (let i = 3; i < sil.length; i += 4) sil[i] = t.color[i]!;
      this.cSilueta.push(this.lienzoDe(sil));
    }
    this.hayBrillo = algunBrillo;
  }

  get horneados(): number {
    return this.cuadros.filter(Boolean).length;
  }

  /** Cortes ya tintados (para el modo «cortes en vivo» de la medición). */
  get cortesColor(): readonly Lienzo[] {
    return this.cColor;
  }

  private lienzoDe(rgba: Uint8ClampedArray): Lienzo {
    // los cortes solo se usan para hornear: en memoria, como el lienzo de trabajo (sin ida y vuelta a la GPU)
    const l = this.crear(this.pieza.w, this.pieza.h, true);
    const c = ctxDe(l);
    const img = c.createImageData(this.pieza.w, this.pieza.h);
    img.data.set(rgba);
    c.putImageData(img, 0, 0);
    return l;
  }

  private pila(c: Ctx2D, cortes: Lienzo[], ang: number, elevar: boolean): void {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.fw, this.fh);
    const ox = -this.pieza.w / 2;
    const oy = -this.pieza.h / 2;
    for (let z = 0; z < cortes.length; z++) {
      c.setTransform(1, 0, 0, 1, this.ax, this.ay - (elevar ? Math.round(z * SPACING) : 0));
      c.scale(1, SQ);
      c.rotate(ang);
      c.drawImage(cortes[z] as never, ox, oy);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  private trabajo: Lienzo | null = null;

  /** Dibuja la pila en el lienzo de trabajo y devuelve sus píxeles. */
  private pixeles(cortes: Lienzo[], ang: number, elevar: boolean): ImgData {
    this.trabajo ??= this.crear(this.fw, this.fh, true);
    const c = ctxDe(this.trabajo);
    this.pila(c, cortes, ang, elevar);
    return c.getImageData(0, 0, this.fw, this.fh);
  }

  private atlas: Lienzo | null = null;

  /** Un solo lienzo (de dibujo rápido) por pieza: 64 columnas × 3 filas. */
  private poner(img: ImgData, i: number, fila: number): void {
    this.atlas ??= this.crear(this.fw * this.angulos, this.fh * 3);
    ctxDe(this.atlas).putImageData(img, i * this.fw, fila * this.fh);
  }

  /** Hornea (si hace falta) y devuelve el cuadro del ángulo i. */
  cuadro(i: number): Cuadro {
    const hecho = this.cuadros[i];
    if (hecho) return hecho;
    const t0 = this.ahora();
    const ang = (i / this.angulos) * Math.PI * 2;
    const ci = this.pixeles(this.cColor, ang, true);
    contornear(ci.data, this.fw, this.fh);
    this.poner(ci, i, 0);
    if (this.hayBrillo) {
      const bi = this.pixeles(this.cBrillo, ang, true);
      halo(bi.data, this.fw, this.fh);
      this.poner(bi, i, 1);
    }
    const si = this.pixeles(this.cSilueta, ang, false);
    si.data.set(sombraTramada(si.data, this.fw, this.fh));
    this.poner(si, i, 2);

    const q: Cuadro = { atlas: this.atlas!, sx: i * this.fw, syColor: 0, syBrillo: this.hayBrillo ? this.fh : -1, sySombra: this.fh * 2 };
    this.cuadros[i] = q;
    this.msHorneo += this.ahora() - t0;
    return q;
  }

  /** Hornea los N ángulos de una vez. Devuelve los ms. */
  hornearTodo(): number {
    const t0 = this.ahora();
    for (let i = 0; i < this.angulos; i++) this.cuadro(i);
    return this.ahora() - t0;
  }
}
