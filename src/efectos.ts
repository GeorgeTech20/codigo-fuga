/**
 * Efectos de ambiente, todos pixelados (trama ordenada de Bayer, nada de blur): luces aditivas, conos de faro,
 * sirenas, humo, chispas y garúa.
 */
import { SQ, ANGULOS, indiceAngulo } from './cache';

type C2D = CanvasRenderingContext2D;
export type Crear = (w: number, h: number) => HTMLCanvasElement;

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
/** Cuantiza un alfa 0-1 a 4 niveles con trama ordenada: degradados pixelados. */
export function trama(alfa: number, x: number, y: number, niveles = 4): number {
  const umbral = BAYER4[(y & 3) * 4 + (x & 3)]!;
  const v = Math.floor(alfa * niveles + umbral) / niveles;
  return Math.max(0, Math.min(1, v));
}

function pintar(crear: Crear, w: number, h: number, f: (x: number, y: number) => [number, number, number, number] | null): HTMLCanvasElement {
  const l = crear(w, h);
  const c = l.getContext('2d')!;
  const img = c.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = f(x, y);
      if (!p) continue;
      const o = (y * w + x) * 4;
      img.data[o] = p[0];
      img.data[o + 1] = p[1];
      img.data[o + 2] = p[2];
      img.data[o + 3] = p[3];
    }
  c.putImageData(img, 0, 0);
  return l;
}

/** Charco de luz en el suelo (elipse aplastada por el pitch), para dibujar con 'lighter'. */
export function spriteLuz(crear: Crear, radio: number, rgb: [number, number, number], fuerza: number): HTMLCanvasElement {
  const w = radio * 2 + 1;
  const h = Math.ceil(radio * 2 * SQ) + 1;
  return pintar(crear, w, h, (x, y) => {
    const dx = (x - radio) / radio;
    const dy = (y - h / 2) / (radio * SQ);
    const d = Math.hypot(dx, dy);
    if (d >= 1) return null;
    const a = trama((1 - d) ** 1.6 * fuerza, x, y, 5);
    return a > 0 ? [rgb[0], rgb[1], rgb[2], Math.round(a * 255)] : null;
  });
}

/** Conos de faro por ángulo (64), con origen en el centro del lienzo. Se hornean al pedirlos. */
export class CacheCono {
  private readonly cuadros: (HTMLCanvasElement | undefined)[] = new Array(ANGULOS);
  readonly w: number;
  readonly h: number;
  constructor(
    private readonly crear: Crear,
    readonly largo = 96,
    private readonly abre = 0.42,
    private readonly rgb: [number, number, number] = [255, 236, 190],
    private readonly fuerza = 0.42,
  ) {
    this.w = largo * 2 + 1;
    this.h = Math.ceil(largo * 2 * SQ) + 1;
  }
  cuadro(rumbo: number): HTMLCanvasElement {
    const i = indiceAngulo(rumbo);
    const hecho = this.cuadros[i];
    if (hecho) return hecho;
    const ang = (i / ANGULOS) * Math.PI * 2;
    const ca = Math.cos(-ang);
    const sa = Math.sin(-ang);
    const L = this.largo;
    const cy = this.h / 2;
    const l = pintar(this.crear, this.w, this.h, (x, y) => {
      const wx = x - L;
      const wy = (y - cy) / SQ;
      const ax = wx * ca - wy * sa; // a lo largo del faro
      const ay = wx * sa + wy * ca;
      if (ax <= 2 || ax > L) return null;
      const lat = Math.abs(ay) / (ax * Math.tan(this.abre) + 4);
      if (lat >= 1) return null;
      const a = trama((1 - ax / L) ** 0.9 * (1 - lat * lat) * this.fuerza, x, y, 5);
      return a > 0 ? [this.rgb[0], this.rgb[1], this.rgb[2], Math.round(a * 255)] : null;
    });
    this.cuadros[i] = l;
    return l;
  }
}

/* ---------------- Partículas ---------------- */

interface Humo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vida: number;
}
interface Chispa {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  vida: number;
  /** pedazo de carrocería (2 px) en vez de chispa. */
  trozo?: boolean;
}
interface Fuego {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  r: number;
  vida: number;
}

export class Particulas {
  humo: Humo[] = [];
  chispas: Chispa[] = [];
  fuegos: Fuego[] = [];
  ondas: { x: number; y: number; t: number }[] = [];
  /** discos de fuego: [blanco-amarillo, naranja, rojo][radio-1] */
  private readonly llamas: HTMLCanvasElement[][];
  private readonly discos: HTMLCanvasElement[] = [];

  constructor(
    crear: Crear,
    private readonly azar: () => number,
  ) {
    this.llamas = ([[255, 240, 170], [255, 150, 40], [200, 48, 36]] as const).map((rgb) =>
      Array.from({ length: 9 }, (_, i) =>
        pintar(crear, i * 2 + 3, i * 2 + 3, (x, y) => {
          const d = Math.hypot(x - i - 1, y - i - 1) / (i + 1.5);
          if (d >= 1) return null;
          const a = trama(1.2 - d, x, y, 3);
          return a > 0 ? [rgb[0], rgb[1], rgb[2], Math.round(a * 255)] : null;
        }),
      ),
    );
    for (let r = 1; r <= 9; r++) {
      const w = r * 2 + 1;
      this.discos.push(
        pintar(crear, w, w, (x, y) => {
          const d = Math.hypot(x - r, y - r) / (r + 0.5);
          if (d >= 1) return null;
          const a = trama((1 - d * d) * 0.85, x, y, 4);
          const g = 168 + Math.round((1 - d) * 40);
          return a > 0 ? [g, g + 4, g + 18, Math.round(a * 255)] : null;
        }),
      );
    }
  }

  humear(x: number, y: number, vx: number, vy: number): void {
    if (this.humo.length > 220) this.humo.shift();
    const a = this.azar;
    this.humo.push({ x: x + (a() - 0.5) * 4, y: y + (a() - 0.5) * 4, vx: vx + (a() - 0.5) * 14, vy: vy + (a() - 0.5) * 14, r: 1.5 + a() * 2, vida: 1 });
  }

  chispear(x: number, y: number, n: number, fuerza: number): void {
    const a = this.azar;
    for (let k = 0; k < n; k++) {
      if (this.chispas.length > 300) this.chispas.shift();
      const ang = a() * Math.PI * 2;
      const v = fuerza * (0.4 + a() * 0.8);
      this.chispas.push({ x, y, z: 4 + a() * 4, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vz: 30 + a() * 60, vida: 0.4 + a() * 0.5 });
    }
  }

  llama(x: number, y: number, fuerza = 1): void {
    if (this.fuegos.length > 260) this.fuegos.shift();
    const a = this.azar;
    this.fuegos.push({ x: x + (a() - 0.5) * 10, y: y + (a() - 0.5) * 8, z: 6, vx: (a() - 0.5) * 20 * fuerza, vy: (a() - 0.5) * 20 * fuerza, r: 1 + a() * 2 * fuerza, vida: 1 });
  }

  explotar(x: number, y: number): void {
    const a = this.azar;
    for (let k = 0; k < 46; k++) {
      this.llama(x, y, 2);
      const f = this.fuegos[this.fuegos.length - 1]!;
      f.vx *= 4;
      f.vy *= 4;
      f.r += 2;
      f.vida = 0.7 + a() * 0.5;
    }
    for (let k = 0; k < 14; k++) this.humear(x + (a() - 0.5) * 20, y + (a() - 0.5) * 14, (a() - 0.5) * 70, (a() - 0.5) * 70);
    this.chispear(x, y, 40, 170);
    const n = this.chispas.length;
    this.chispear(x, y, 18, 120);
    for (const c of this.chispas.slice(n)) {
      c.trozo = true;
      c.vz += 50;
      c.vida += 0.8;
    }
    this.ondas.push({ x, y, t: 0 });
  }

  limpiar(): void {
    this.humo = [];
    this.chispas = [];
    this.fuegos = [];
    this.ondas = [];
  }

  actualizar(dt: number): void {
    for (const f of this.fuegos) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += 18 * dt;
      f.vx *= Math.exp(-4 * dt);
      f.vy *= Math.exp(-4 * dt);
      f.r += 5 * dt;
      f.vida -= dt * 1.5;
    }
    this.fuegos = this.fuegos.filter((f) => f.vida > 0);
    for (const o of this.ondas) o.t += dt;
    this.ondas = this.ondas.filter((o) => o.t < 0.35);
    for (const h of this.humo) {
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.vx *= Math.exp(-1.5 * dt);
      h.vy *= Math.exp(-1.5 * dt);
      h.r += 7 * dt;
      h.vida -= dt * 0.9;
    }
    this.humo = this.humo.filter((h) => h.vida > 0);
    for (const c of this.chispas) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      c.vz -= 220 * dt;
      if (c.z < 0) {
        c.z = 0;
        c.vz *= -0.35;
        c.vx *= 0.6;
        c.vy *= 0.6;
      }
      c.vida -= dt;
    }
    this.chispas = this.chispas.filter((c) => c.vida > 0);
  }

  dibujarHumo(c: C2D, ox: number, oy: number): void {
    for (const h of this.humo) {
      const d = this.discos[Math.min(8, Math.max(0, Math.round(h.r) - 1))]!;
      c.globalAlpha = Math.max(0, Math.min(1, h.vida)) * 0.75;
      c.drawImage(d, Math.round(h.x + ox - d.width / 2), Math.round(h.y * SQ + oy - d.height / 2 - 4));
    }
    c.globalAlpha = 1;
  }

  dibujarFuego(c: C2D, ox: number, oy: number): void {
    for (const f of this.fuegos) {
      const d = this.llamas[f.vida > 0.7 ? 0 : f.vida > 0.35 ? 1 : 2]![Math.min(8, Math.max(0, Math.round(f.r) - 1))]!;
      c.globalAlpha = Math.min(1, f.vida * 1.6);
      c.drawImage(d, Math.round(f.x + ox - d.width / 2), Math.round(f.y * SQ + oy - f.z - d.height / 2));
    }
    c.globalAlpha = 1;
    // onda expansiva: anillo de píxeles
    for (const o of this.ondas) {
      const r = 8 + o.t * 260;
      c.fillStyle = o.t < 0.15 ? '#fff6d0' : '#ffb02e';
      for (let k = 0; k < 64; k++) {
        const a = (k / 64) * Math.PI * 2;
        c.fillRect(Math.round(o.x + ox + Math.cos(a) * r), Math.round((o.y + Math.sin(a) * r) * SQ + oy), 2, 2);
      }
    }
  }

  dibujarChispas(c: C2D, ox: number, oy: number): void {
    for (const s of this.chispas) {
      c.fillStyle = s.trozo ? '#8a90a8' : s.vida > 0.5 ? '#fff6d0' : s.vida > 0.25 ? '#ffb02e' : '#e0782c';
      const t = s.trozo ? 2 : 1;
      c.fillRect(Math.round(s.x + ox), Math.round(s.y * SQ - s.z + oy), t, t);
    }
  }
}

/* ---------------- Garúa ---------------- */

export class Garua {
  private gotas: { x: number; y: number; v: number; l: number }[] = [];
  private salpicones: { x: number; y: number; t: number }[] = [];
  constructor(
    private readonly azar: () => number,
    private readonly n = 260,
  ) {}

  actualizar(dt: number, W: number, H: number, camDx: number, camDy: number): void {
    const a = this.azar;
    while (this.gotas.length < this.n) this.gotas.push({ x: a() * W, y: a() * H, v: 110 + a() * 70, l: a() < 0.5 ? 2 : 3 });
    for (const g of this.gotas) {
      g.x += (-22 - camDx * 0.6) * dt;
      g.y += (g.v - camDy * 0.6) * dt;
      if (g.y > H || g.x < -4 || g.x > W + 4 || g.y < -4) {
        if (a() < 0.35 && g.y > H * 0.1) this.salpicones.push({ x: g.x, y: Math.min(g.y, H - 1), t: 0.18 });
        g.x = a() * (W + 40);
        g.y = -a() * 20;
      }
    }
    for (const s of this.salpicones) s.t -= dt;
    this.salpicones = this.salpicones.filter((s) => s.t > 0).slice(-80);
    // salpicones al azar sobre la escena (la garúa toca el suelo en todas partes)
    if (a() < dt * 40) this.salpicones.push({ x: a() * W, y: a() * H, t: 0.2 });
  }

  dibujar(c: C2D): void {
    c.fillStyle = 'rgba(178,192,228,0.42)';
    for (const g of this.gotas) {
      const x = Math.round(g.x);
      const y = Math.round(g.y);
      c.fillRect(x, y, 1, 1);
      c.fillRect(x, y - 1, 1, 1);
      if (g.l === 3) c.fillRect(x + 1, y - 2, 1, 1);
    }
    c.fillStyle = 'rgba(190,205,240,0.5)';
    for (const s of this.salpicones) {
      const x = Math.round(s.x);
      const y = Math.round(s.y);
      if (s.t > 0.1) c.fillRect(x, y, 1, 1);
      else {
        c.fillRect(x - 1, y, 1, 1);
        c.fillRect(x + 1, y, 1, 1);
      }
    }
  }
}
