/**
 * La partida: estado, reglas, choques y dibujo de cada cuadro.
 * Mecánica propia: chocar un carrito ambulante derrama un charco resbaloso; el patrullero que lo pisa hace un
 * trompo de 360° (y suma puntos). Puntos por derrape y por patrullero perdido o destrozado.
 */
import { crearAzar } from './azar';
import { angDesdeRumbo, indiceAngulo, SQ, type CacheAngulos } from './cache';
import { CacheCono, Garua, Particulas, spriteLuz, type Crear } from './efectos';
import {
  AGARRE_CHARCO,
  AJUSTES_JUGADOR,
  AJUSTES_PATRULLA,
  derrapando,
  iniciarTrompo,
  marco,
  nuevoCuerpo,
  paso,
  rapidez,
  angNorm,
  type Ajustes,
  type Cuerpo,
  type Mando,
} from './fisica';
import { barra, estrella, texto, anchoTexto } from './hud';
import { carril, mandoPatrulla, pasoTrafico, reenganchar, rumboDe, type Cerebro, type Trafico, type Eje } from './ia';
import { ESPERA_SALIDA_S, SALIDA, alBorde, enSalida, ALTO, ANCHO, HY, INTERIORES, VX, crearPlano, hayVision, luzSemaforo, pintarCharco, pintarSuelo, type Fijo, type Plano } from './mundo';

type C2D = CanvasRenderingContext2D;
export type TipoVehiculo = 'jugador' | 'patrullero' | 'taxi' | 'combi' | 'mototaxi' | 'bus';

export interface Vehiculo {
  id: number;
  tipo: TipoVehiculo;
  c: Cuerpo;
  largo: number;
  ancho: number;
  masa: number;
  aj: Ajustes;
  dano: number;
  ko: boolean;
  koT: number;
  trafico: Trafico | null;
  /** s que sigue suelto (física) tras un golpe. */
  suelto: number;
  cerebro: Cerebro | null;
  perdidoT: number;
  charcoCd: number;
  huella: [number, number, number, number] | null;
  humoT: number;
  frenando: boolean;
  /** s que el patrullero espera antes de arrancar (ventaja inicial del jugador). */
  esperaT: number;
  /** s sin sumar daño tras un golpe (un choque largo no cuenta como muchos). */
  golpeCd: number;
}

interface Carrito extends Fijo {
  volcado: boolean;
  t: number;
}
interface Derrame {
  x: number;
  y: number;
  rx: number;
  ry: number;
  t: number;
}
interface Aviso {
  texto: string;
  x: number;
  y: number;
  t: number;
  color: string;
}

export interface Opciones {
  semilla: number;
  bench: boolean;
  piloto: boolean;
  vivo: boolean;
  sinMovimiento: boolean;
}

const MEDIDAS: Record<TipoVehiculo, { largo: number; ancho: number; masa: number; vel: number }> = {
  jugador: { largo: 40, ancho: 20, masa: 1, vel: 0 },
  patrullero: { largo: 44, ancho: 22, masa: 1.1, vel: 0 },
  taxi: { largo: 36, ancho: 18, masa: 0.9, vel: 118 },
  combi: { largo: 50, ancho: 22, masa: 1.8, vel: 104 },
  mototaxi: { largo: 30, ancho: 16, masa: 0.6, vel: 84 },
  bus: { largo: 88, ancho: 26, masa: 4, vel: 80 },
};

export interface Recursos {
  caches: Map<string, CacheAngulos>;
  crear: Crear;
}

export interface Stats {
  cuadroMs: number[];
  intervaloMs: number[];
  objetos: number[];
  patrulleros: number;
}

const ATRAPADO_S = 3.5;

export class Juego {
  W = 640;
  H = 360;
  t = 0;
  estado: 'jugando' | 'atrapado' | 'destrozado' | 'escapado' = 'jugando';
  pausado = false;
  puntos = 0;
  calor = 0;
  vehiculos: Vehiculo[] = [];
  jugador!: Vehiculo;
  carritos: Carrito[] = [];
  derrames: Derrame[] = [];
  avisos: Aviso[] = [];
  derrape = { t: 0, acum: 0, fin: 0 };
  atrapadoT = 0;
  trompos = 0;
  perdidos = 0;
  destrozados = 0;
  carritosVolcados = 0;
  cam = { x: 0, y: 0 };
  sacudida = 0;
  /** destello rojo al recibir daño (1 → 0). */
  destello = 0;
  /** momento en que terminó la partida: el cartel espera a que se vea la explosión. */
  finT = 0;
  esperaPatrulla = 0;
  stats: Stats = { cuadroMs: [], intervaloMs: [], objetos: [], patrulleros: 0 };
  readonly plano: Plano;
  private azar: () => number;
  private sigId = 1;
  private readonly suelo: HTMLCanvasElement;
  private readonly huellas: HTMLCanvasElement;
  private readonly mascaraCharcos: HTMLCanvasElement;
  private mascara!: HTMLCanvasElement;
  private reflejo!: HTMLCanvasElement;
  private readonly part: Particulas;
  private readonly garua: Garua;
  private readonly cono: CacheCono;
  private readonly luces: Record<string, HTMLCanvasElement>;
  private readonly reflejos: Record<string, HTMLCanvasElement>;
  private camAntes = { x: 0, y: 0 };

  constructor(
    private readonly rec: Recursos,
    readonly op: Opciones,
  ) {
    this.azar = crearAzar(op.semilla);
    const azarMapa = crearAzar(op.semilla ^ 0x9e3779b9);
    this.plano = crearPlano(azarMapa);
    const altoSuelo = Math.ceil(ALTO * SQ);
    this.suelo = rec.crear(ANCHO, altoSuelo);
    pintarSuelo(this.suelo.getContext('2d')!, this.plano, azarMapa);
    this.huellas = rec.crear(ANCHO, altoSuelo);
    this.mascaraCharcos = rec.crear(ANCHO, altoSuelo);
    const mc = this.mascaraCharcos.getContext('2d')!;
    for (const ch of this.plano.charcos) pintarCharco(mc, ch.x, ch.y, ch.rx - 1, ch.ry - 1, '#fff', '#fff');
    this.part = new Particulas(rec.crear, crearAzar(op.semilla + 7));
    this.garua = new Garua(crearAzar(op.semilla + 11));
    this.cono = new CacheCono(rec.crear);
    const L = (r: number, rgb: [number, number, number], f: number) => spriteLuz(rec.crear, r, rgb, f);
    this.luces = {
      farol: L(62, [255, 196, 118], 0.32),
      vitrina: L(26, [255, 206, 130], 0.32),
      rojo: L(64, [255, 34, 52], 0.62),
      azul: L(64, [52, 116, 255], 0.62),
      chicaRoja: L(6, [255, 70, 80], 0.9),
      chicaAzul: L(6, [90, 150, 255], 0.9),
      piloto: L(8, [255, 40, 60], 0.45),
      semVerde: L(14, [77, 255, 154], 0.4),
      semAmbar: L(14, [255, 176, 46], 0.4),
      semRojo: L(14, [255, 48, 72], 0.4),
      chispa: L(10, [255, 200, 90], 0.6),
    };
    const refl = (rgb: [number, number, number], rx: number, ry: number) =>
      spriteLuzVertical(rec.crear, rx, ry, rgb);
    this.reflejos = {
      farol: refl([255, 214, 150], 4, 22),
      rojo: refl([255, 60, 70], 4, 14),
      azul: refl([80, 140, 255], 4, 14),
      faro: refl([255, 244, 214], 3, 10),
      verde: refl([77, 255, 154], 2, 12),
      ambar: refl([255, 176, 46], 2, 12),
      rojoSem: refl([255, 48, 72], 2, 12),
    };
    this.reiniciar();
  }

  /* ---------------- Montaje ---------------- */

  private nuevoVehiculo(tipo: TipoVehiculo, x: number, y: number, rumbo: number): Vehiculo {
    const m = MEDIDAS[tipo];
    return {
      id: this.sigId++,
      tipo,
      c: nuevoCuerpo(x, y, rumbo),
      largo: m.largo,
      ancho: m.ancho,
      masa: m.masa,
      aj: tipo === 'jugador' ? AJUSTES_JUGADOR : AJUSTES_PATRULLA,
      dano: 0,
      ko: false,
      koT: 0,
      trafico: null,
      suelto: 0,
      cerebro: tipo === 'patrullero' ? { atascadoT: 0, reversaT: 0, giroReversa: 1 } : null,
      perdidoT: 0,
      charcoCd: 0,
      huella: null,
      humoT: 0,
      frenando: false,
      golpeCd: 0,
      esperaT: 0,
    };
  }

  reiniciar(): void {
    this.azar = crearAzar(this.op.semilla);
    this.sigId = 1;
    this.t = 0;
    this.estado = 'jugando';
    this.puntos = 0;
    this.calor = this.op.bench ? 4.5 : 0;
    this.trompos = this.perdidos = this.destrozados = this.carritosVolcados = 0;
    this.derrames = [];
    this.avisos = [];
    this.derrape = { t: 0, acum: 0, fin: 0 };
    this.atrapadoT = 0;
    this.esperaPatrulla = 0;
    this.sacudida = this.destello = this.finT = 0;
    this.part.limpiar();
    this.huellas.getContext('2d')!.clearRect(0, 0, this.huellas.width, this.huellas.height);
    this.carritos = this.plano.carritos.map((c) => ({ ...c, volcado: false, t: 0 }));
    this.vehiculos = [];
    // jugador en la calle central, carril hacia el este
    this.jugador = this.nuevoVehiculo('jugador', VX[1]! - 150, carril('h', 1, 1), 0);
    this.vehiculos.push(this.jugador);
    // tráfico repartido por las calles
    const tipos: TipoVehiculo[] = ['combi', 'mototaxi', 'taxi', 'combi', 'taxi', 'mototaxi', 'bus', 'taxi', 'combi', 'mototaxi', 'taxi', 'bus'];
    const cuantos = this.op.bench ? tipos.length : 10;
    for (let k = 0; k < cuantos; k++) {
      const tipo = tipos[k % tipos.length]!;
      const eje: Eje = k % 2 === 0 ? 'v' : 'h';
      const calle = Math.floor(this.azar() * 3);
      const dir: 1 | -1 = this.azar() < 0.5 ? 1 : -1;
      const tramo = Math.floor(this.azar() * 2);
      const ejes = eje === 'v' ? HY : VX;
      const a = (ejes[tramo]! + ejes[tramo + 1]!) / 2 + (this.azar() - 0.5) * 120;
      const lin = carril(eje, dir, calle);
      const x = eje === 'v' ? lin : a;
      const y = eje === 'v' ? a : lin;
      if (Math.hypot(x - this.jugador.c.x, y - this.jugador.c.y) < 120) continue;
      const v = this.nuevoVehiculo(tipo, x, y, rumboDe(eje, dir));
      v.trafico = { eje, dir, calle, vel: MEDIDAS[tipo].vel * 0.6, velCrucero: MEDIDAS[tipo].vel * (0.9 + this.azar() * 0.2), plan: null };
      this.vehiculos.push(v);
    }
    const inicial = this.op.bench ? 6 : 2;
    for (let k = 0; k < inicial; k++) this.aparecerPatrulla(this.op.bench);
    if (!this.op.bench) for (const p of this.patrullas()) p.esperaT = 2.5 + this.azar() * 1.5;
    this.cam = { x: this.jugador.c.x, y: this.jugador.c.y };
    this.camAntes = { ...this.cam };
  }

  private patrullas(): Vehiculo[] {
    return this.vehiculos.filter((v) => v.tipo === 'patrullero');
  }

  estrellas(): number {
    return Math.min(5, 1 + Math.floor(this.calor));
  }

  private aparecerPatrulla(cerca = false): void {
    const j = this.jugador.c;
    const cand: [number, number][] = [];
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 3; k++) {
        const d = Math.hypot(VX[i]! - j.x, HY[k]! - j.y);
        if (cerca ? d > 120 && d < 420 : d > 420) cand.push([i, k]);
      }
    if (!cand.length) return;
    const [i, k] = cand[Math.floor(this.azar() * cand.length)]!;
    const x = VX[i]!;
    const y = HY[k]!;
    const p = this.nuevoVehiculo('patrullero', x, y, Math.atan2(j.y - y, j.x - x));
    // no aparecer encima de otro
    if (this.vehiculos.some((o) => Math.hypot(o.c.x - x, o.c.y - y) < 50)) {
      p.c.x += 40;
    }
    this.vehiculos.push(p);
  }

  /* ---------------- Actualización ---------------- */

  actualizar(dt: number, mandoJugador: Mando): void {
    if (this.pausado) return;
    this.t += dt;
    const j = this.jugador;
    const vivo = this.estado === 'jugando';
    const mando = vivo ? (this.op.piloto ? this.pilotoAutomatico() : mandoJugador) : { acel: 0, giro: 0, freno: true };

    // calor y patrullas
    if (vivo) this.calor = Math.min(5, this.calor + dt * 0.055);
    const queremos = this.op.bench ? 6 : Math.min(4, 1 + this.estrellas());
    const activas = this.patrullas().filter((p) => !p.ko).length;
    if (vivo && activas < queremos) {
      this.esperaPatrulla -= dt;
      if (this.esperaPatrulla <= 0) {
        this.aparecerPatrulla();
        this.esperaPatrulla = 2.5;
      }
    }

    const patrullasCuerpos = this.patrullas().map((p) => p.c);
    const obst = this.vehiculos.map((v) => ({ x: v.c.x, y: v.c.y, largo: v.largo }));
    for (const v of this.vehiculos) {
      const agarre = this.agarreEn(v.c.x, v.c.y);
      v.charcoCd = Math.max(0, v.charcoCd - dt);
      v.golpeCd = Math.max(0, v.golpeCd - dt);
      v.frenando = false;
      if (v.ko) {
        v.koT += dt;
        paso(v.c, { acel: 0, giro: 0, freno: true }, dt, v.aj, agarre);
        continue;
      }
      if (v === j) {
        v.frenando = mando.acel < 0 || mando.freno;
        paso(v.c, mando, dt, v.aj, agarre);
      } else if (v.tipo === 'patrullero') {
        v.esperaT = Math.max(0, v.esperaT - dt);
        const m = vivo && v.esperaT === 0 ? mandoPatrulla(v.c, v.cerebro!, j.c, patrullasCuerpos, dt) : { acel: 0, giro: 0, freno: true };
        v.frenando = m.freno || m.acel < 0;
        paso(v.c, m, dt, v.aj, agarre);
        // el charco: trompo de 360°
        if (agarre < 1 && v.charcoCd === 0 && rapidez(v.c) > 45) {
          const { lateral } = marco(v.c);
          if (iniciarTrompo(v.c, lateral >= 0 ? 1 : -1)) {
            v.charcoCd = 2.5;
            this.trompos++;
            this.sumar(150, 'TROMPO!', v.c.x, v.c.y, '#4dff9a');
          }
        }
        // perdido: lejos y sin verte un rato
        const d = Math.hypot(v.c.x - j.c.x, v.c.y - j.c.y);
        if (vivo && d > 560 && !hayVision(v.c.x, v.c.y, j.c.x, j.c.y)) v.perdidoT += dt;
        else v.perdidoT = Math.max(0, v.perdidoT - dt);
      } else if (v.trafico) {
        if (v.suelto > 0) {
          v.suelto -= dt;
          paso(v.c, { acel: 0, giro: 0, freno: true }, dt, v.aj, agarre);
          if (v.suelto <= 0) reenganchar(v.trafico, v.c);
        } else {
          const otros = obst.filter((o, i) => this.vehiculos[i] !== v);
          pasoTrafico(v.trafico, v.c, v.largo, dt, this.t, otros, this.azar);
        }
      }
    }

    this.chocar(dt);

    // patrulleros perdidos y destrozados
    for (const p of this.patrullas()) {
      if (p.perdidoT > 4) {
        p.ko = true;
        p.koT = 99;
        this.perdidos++;
        this.sumar(300, 'PERDIDO', j.c.x, j.c.y - 30, '#bfe3ff');
        this.calor = Math.max(0, this.calor - 0.4);
      }
    }
    this.vehiculos = this.vehiculos.filter((v) => !(v.ko && v.koT > (v.tipo === 'patrullero' ? 7 : 12)));

    // carritos y derrames
    for (const c of this.carritos) {
      if (c.volcado) {
        c.t += dt;
        if (c.t > 30) {
          const orig = this.plano.carritos.find((o) => o.x === c.x || o.y === c.y);
          c.volcado = false;
          c.t = 0;
          if (orig) c.ang = orig.ang;
        }
      }
    }
    for (const d of this.derrames) d.t -= dt;
    this.derrames = this.derrames.filter((d) => d.t > 0);

    // derrape: puntos al terminarlo sin chocar
    if (vivo && derrapando(j.c)) {
      this.derrape.t += dt;
      const cerca = this.patrullas().filter((p) => !p.ko && Math.hypot(p.c.x - j.c.x, p.c.y - j.c.y) < 170).length;
      this.derrape.acum += dt * rapidez(j.c) * 0.5 * (1 + cerca * 0.5);
      this.derrape.fin = 0;
    } else if (this.derrape.t > 0) {
      this.derrape.fin += dt;
      if (this.derrape.fin > 0.35) {
        if (this.derrape.t > 0.4) this.sumar(Math.round(this.derrape.acum / 5) * 5, 'DERRAPE', j.c.x, j.c.y - 24, '#ffd27a');
        this.derrape = { t: 0, acum: 0, fin: 0 };
      }
    }

    if (vivo && !this.op.bench && enSalida(j.c.x, j.c.y, this.t)) {
      this.estado = 'escapado';
      this.finT = this.t;
      this.puntos += 1000;
    }

    // atrapado: casi parado con dos patrullas pegadas
    if (this.estado === 'jugando') {
      const pegadas = this.patrullas().filter((p) => !p.ko && Math.hypot(p.c.x - j.c.x, p.c.y - j.c.y) < 58).length;
      if (rapidez(j.c) < 22 && pegadas >= 2 && !this.op.bench) this.atrapadoT += dt;
      else this.atrapadoT = Math.max(0, this.atrapadoT - dt * 2);
      if (this.atrapadoT > ATRAPADO_S) {
        this.estado = 'atrapado';
        this.finT = this.t;
      }
      if (j.dano >= 100) {
        this.estado = 'destrozado';
        this.finT = this.t;
        j.ko = true;
        this.reventar(j);
        this.sacudida = 10;
      }
    }

    // efectos por vehículo: huellas, humo
    for (const v of this.vehiculos) this.efectosVehiculo(v, dt);
    this.part.actualizar(dt);
    for (const a of this.avisos) {
      a.t -= dt;
      a.y -= 16 * dt;
    }
    this.avisos = this.avisos.filter((a) => a.t > 0);

    // cámara: sigue al jugador con adelanto según la velocidad
    const ade = 0.42;
    const tx = j.c.x + Math.max(-140, Math.min(140, j.c.vx * ade));
    const ty = j.c.y + Math.max(-110, Math.min(110, j.c.vy * ade));
    const k = 1 - Math.exp(-4.5 * dt);
    this.camAntes = { ...this.cam };
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    const mx = this.W / 2;
    const my = this.H / 2 / SQ;
    this.cam.x = Math.max(mx, Math.min(ANCHO - mx, this.cam.x));
    this.cam.y = Math.max(my, Math.min(ALTO - my, this.cam.y));
    this.sacudida *= Math.exp(-7 * dt);
    this.destello = Math.max(0, this.destello - dt * 3);
    this.garua.actualizar(dt, this.W, this.H, (this.cam.x - this.camAntes.x) / dt, ((this.cam.y - this.camAntes.y) * SQ) / dt);
  }

  private pilotoAutomatico(): Mando {
    // vuelta a la manzana central-oeste en sentido horario, derrapando en las esquinas (para medir y para el GIF)
    const ruta: [number, number][] = [
      [VX[1]!, HY[1]!],
      [VX[1]!, HY[2]!],
      [VX[0]!, HY[2]!],
      [VX[0]!, HY[1]!],
    ];
    const c = this.jugador.c;
    let mejor = 0;
    let dmin = Infinity;
    ruta.forEach(([x, y], i) => {
      const d = Math.hypot(x - c.x, y - c.y);
      if (d < dmin) {
        dmin = d;
        mejor = i;
      }
    });
    // apuntar al siguiente vértice si ya está cerca del actual
    const [ax, ay] = ruta[mejor]!;
    const [bx, by] = ruta[(mejor + 1) % ruta.length]!;
    const delante = (bx - ax) * (c.x - ax) + (by - ay) * (c.y - ay) > 0 || dmin < 70;
    const [tx, ty] = delante ? [bx, by] : [ax, ay];
    const dif = angNorm(Math.atan2(ty - c.y, tx - c.x) - c.rumbo);
    const v = rapidez(c);
    return { acel: Math.abs(dif) > 1.2 && v > 150 ? 0 : 1, giro: Math.max(-1, Math.min(1, dif * 2.6)), freno: Math.abs(dif) > 0.55 && v > 110 };
  }

  private agarreEn(x: number, y: number): number {
    for (const d of this.derrames) {
      const u = ((x - d.x) / d.rx) ** 2 + ((y - d.y) / d.ry) ** 2;
      if (u < 1) return AGARRE_CHARCO;
    }
    return 1;
  }

  private sumar(p: number, motivo: string, x: number, y: number, color: string): void {
    if (this.estado !== 'jugando') return;
    this.puntos += p;
    this.avisos.push({ texto: `${motivo} +${p}`, x, y, t: 1.4, color });
  }

  /* ---------------- Choques ---------------- */

  private circulos(v: Vehiculo): { x: number; y: number; r: number; ox: number; oy: number }[] {
    const r = v.ancho / 2;
    const n = Math.max(2, Math.round(v.largo / v.ancho));
    const fx = Math.cos(v.c.rumbo);
    const fy = Math.sin(v.c.rumbo);
    const tramo = v.largo / 2 - r;
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = -tramo + (2 * tramo * i) / (n - 1);
      out.push({ x: v.c.x + fx * s, y: v.c.y + fy * s, r, ox: fx * s, oy: fy * s });
    }
    return out;
  }

  private reventar(v: Vehiculo): void {
    this.part.explotar(v.c.x, v.c.y);
    // mancha de quemado en la pista
    pintarCharco(this.huellas.getContext('2d')!, v.c.x, v.c.y, 24, 18, 'rgba(8,6,8,0.6)', 'rgba(8,6,8,0.35)');
  }

  private golpe(v: Vehiculo, impacto: number, x: number, y: number): void {
    if (impacto < 30) return;
    const mio = v === this.jugador;
    const k = mio ? 0.025 : v.tipo === 'patrullero' ? 0.1 : 0.12;
    if (v.golpeCd <= 0 && impacto > 60) {
      v.dano += (impacto - 60) * k;
      v.golpeCd = mio ? 0.6 : 0.3;
      if (mio && this.estado === 'jugando') this.destello = Math.min(1, (impacto - 60) / 120);
    }
    if (impacto > 55) this.part.chispear(x, y, Math.min(30, Math.round(impacto / 8)), impacto * 0.6);
    // choque fuerte: fogonazo
    if (impacto > 150) for (let i = 0; i < 5; i++) this.part.llama(x, y);
    if (v === this.jugador && impacto > 70) {
      this.sacudida = Math.min(6, this.sacudida + impacto / 60);
      if (this.derrape.t > 0) this.derrape = { t: 0, acum: 0, fin: 0 }; // el choque corta el derrape
    }
    if (v.trafico && impacto > 35) v.suelto = 2.2;
    if (!v.ko && v.dano >= 100 && v.tipo !== 'jugador') {
      v.ko = true;
      v.koT = 0;
      this.reventar(v);
      if (v.tipo === 'patrullero') {
        this.destrozados++;
        this.calor = Math.min(5, this.calor + 0.5);
        this.sumar(250, 'PATRULLA KO', v.c.x, v.c.y, '#ff3048');
      }
    }
  }

  private chocar(_dt: number): void {
    const vs = this.vehiculos;
    // contra edificios
    for (const v of vs) {
      for (const ci of this.circulos(v)) {
        for (const r of INTERIORES) {
          const qx = Math.max(r.x, Math.min(r.x + r.w, ci.x));
          const qy = Math.max(r.y, Math.min(r.y + r.h, ci.y));
          let nx = ci.x - qx;
          let ny = ci.y - qy;
          let d = Math.hypot(nx, ny);
          if (d >= ci.r) continue;
          if (d < 1e-6) {
            // centro dentro: salir por el lado más cercano
            const izq = ci.x - r.x;
            const der = r.x + r.w - ci.x;
            const arr = ci.y - r.y;
            const aba = r.y + r.h - ci.y;
            const m = Math.min(izq, der, arr, aba);
            [nx, ny] = m === izq ? [-1, 0] : m === der ? [1, 0] : m === arr ? [0, -1] : [0, 1];
            d = -m;
          } else {
            nx /= d;
            ny /= d;
          }
          this.empujar(v, nx, ny, ci.r - d, ci.ox, ci.oy, qx, qy);
        }
        // contra mobiliario fijo
        for (const p of this.plano.props) {
          if (p.radio <= 0) continue;
          this.contraCirculo(v, ci, p.x, p.y, p.radio);
        }
        for (const s of this.plano.semaforos) this.contraCirculo(v, ci, s.x, s.y, s.radio);
        for (const c of this.carritos) {
          if (c.volcado) continue;
          const dx = ci.x - c.x;
          const dy = ci.y - c.y;
          if (Math.hypot(dx, dy) < ci.r + c.radio) this.volcarCarrito(c, v);
        }
      }
    }
    // bordes del mapa: el tráfico da la vuelta; el jugador y la policía rebotan
    for (const v of vs) {
      const t = v.trafico;
      if (t && v.suelto <= 0) {
        const [dx, dy] = alBorde(v.c.x, v.c.y, v.largo / 2);
        if ((t.eje === 'h' ? dx : dy) * t.dir < 0) {
          t.dir = t.dir === 1 ? -1 : 1;
          t.plan = null;
          if (t.eje === 'h') v.c.y = carril('h', t.dir, t.calle);
          else v.c.x = carril('v', t.dir, t.calle);
          v.c.rumbo = rumboDe(t.eje, t.dir);
          v.c.vx = v.c.vy = 0;
        }
        continue;
      }
      for (const ci of this.circulos(v)) {
        const [dx, dy] = alBorde(ci.x, ci.y, ci.r);
        if (dx) this.empujar(v, Math.sign(dx), 0, Math.abs(dx), ci.ox, ci.oy, ci.x, ci.y);
        if (dy) this.empujar(v, 0, Math.sign(dy), Math.abs(dy), ci.ox, ci.oy, ci.x, ci.y);
      }
    }
    // entre vehículos
    for (let a = 0; a < vs.length; a++)
      for (let b = a + 1; b < vs.length; b++) {
        const va = vs[a]!;
        const vb = vs[b]!;
        if (Math.abs(va.c.x - vb.c.x) > 70 || Math.abs(va.c.y - vb.c.y) > 70) continue;
        for (const ca of this.circulos(va))
          for (const cb of this.circulos(vb)) {
            let nx = ca.x - cb.x;
            let ny = ca.y - cb.y;
            const d = Math.hypot(nx, ny);
            const solape = ca.r + cb.r - d;
            if (solape <= 0 || d < 1e-6) continue;
            nx /= d;
            ny /= d;
            const ma = va.trafico && va.suelto <= 0 ? va.masa * 2.5 : va.masa;
            const mb = vb.trafico && vb.suelto <= 0 ? vb.masa * 2.5 : vb.masa;
            const tot = ma + mb;
            va.c.x += nx * solape * (mb / tot);
            va.c.y += ny * solape * (mb / tot);
            vb.c.x -= nx * solape * (ma / tot);
            vb.c.y -= ny * solape * (ma / tot);
            const rv = (va.c.vx - vb.c.vx) * nx + (va.c.vy - vb.c.vy) * ny;
            if (rv >= 0) continue;
            const jimp = (-(1 + 0.3) * rv) / (1 / ma + 1 / mb);
            va.c.vx += (jimp / ma) * nx;
            va.c.vy += (jimp / ma) * ny;
            vb.c.vx -= (jimp / mb) * nx;
            vb.c.vy -= (jimp / mb) * ny;
            va.c.giroVel += (ca.ox * ny - ca.oy * nx) * jimp * 0.00035;
            vb.c.giroVel -= (cb.ox * ny - cb.oy * nx) * jimp * 0.00035;
            const imp = -rv;
            const px = (ca.x + cb.x) / 2;
            const py = (ca.y + cb.y) / 2;
            this.golpe(va, imp * (mb / tot) * 2, px, py);
            this.golpe(vb, imp * (ma / tot) * 2, px, py);
          }
      }
  }

  private contraCirculo(v: Vehiculo, ci: { x: number; y: number; r: number; ox: number; oy: number }, x: number, y: number, r: number): void {
    let nx = ci.x - x;
    let ny = ci.y - y;
    const d = Math.hypot(nx, ny);
    if (d >= ci.r + r || d < 1e-6) return;
    nx /= d;
    ny /= d;
    this.empujar(v, nx, ny, ci.r + r - d, ci.ox, ci.oy, x + nx * r, y + ny * r);
  }

  private empujar(v: Vehiculo, nx: number, ny: number, prof: number, ox: number, oy: number, px: number, py: number): void {
    v.c.x += nx * prof;
    v.c.y += ny * prof;
    const vn = v.c.vx * nx + v.c.vy * ny;
    if (vn >= 0) return;
    const e = 0.28;
    v.c.vx -= (1 + e) * vn * nx;
    v.c.vy -= (1 + e) * vn * ny;
    v.c.vx *= 0.88;
    v.c.vy *= 0.88;
    v.c.giroVel += Math.max(-4, Math.min(4, (ox * ny - oy * nx) * -vn * 0.0009));
    this.golpe(v, -vn, px, py);
  }

  private volcarCarrito(c: Carrito, v: Vehiculo): void {
    c.volcado = true;
    c.t = 0;
    c.ang += Math.PI / 2 + (this.azar() - 0.5);
    // el charco se riega hacia la pista, en la dirección del golpe
    const vel = Math.max(40, rapidez(v.c));
    const dx = (v.c.vx / vel) * 26;
    const dy = (v.c.vy / vel) * 26;
    this.derrames.push({ x: c.x + dx, y: c.y + dy, rx: 34, ry: 26, t: 40 });
    this.part.chispear(c.x, c.y, 8, 60);
    this.carritosVolcados++;
    if (v === this.jugador || v.tipo === 'patrullero') this.sumar(50, 'CARRITO', c.x, c.y - 20, '#e0782c');
  }

  /* ---------------- Efectos por vehículo ---------------- */

  private efectosVehiculo(v: Vehiculo, dt: number): void {
    const c = v.c;
    const fx = Math.cos(c.rumbo);
    const fy = Math.sin(c.rumbo);
    const rx = -fy;
    const ry = fx;
    const atras = v.largo / 2 - 7;
    const lado = v.ancho / 2 - 3;
    const marca = (derrapando(c) || c.trompo > 0 || (v.frenando && rapidez(c) > 90)) && !v.trafico;
    const ix = c.x - fx * atras;
    const iy = c.y - fy * atras;
    const ruedas: [number, number, number, number] = [ix + rx * lado, iy + ry * lado, ix - rx * lado, iy - ry * lado];
    if (marca && v.huella) {
      const h = this.huellas.getContext('2d')!;
      h.fillStyle = 'rgba(8,9,16,0.55)';
      lineaPx(h, v.huella[0], v.huella[1] * SQ, ruedas[0], ruedas[1] * SQ);
      lineaPx(h, v.huella[2], v.huella[3] * SQ, ruedas[2], ruedas[3] * SQ);
    }
    v.huella = marca ? ruedas : null;
    // en llamas: destrozado o casi
    if (v.dano >= 75 && this.azar() < dt * (v.ko ? 28 : 12)) this.part.llama(c.x, c.y);
    v.humoT -= dt;
    if (v.humoT <= 0) {
      if (marca) {
        this.part.humear(ruedas[0], ruedas[1], -c.vx * 0.15, -c.vy * 0.15);
        this.part.humear(ruedas[2], ruedas[3], -c.vx * 0.15, -c.vy * 0.15);
        v.humoT = 0.035;
      } else if (v.ko || v.dano > 45) {
        this.part.humear(c.x, c.y, 0, -12);
        v.humoT = 0.12;
      } else v.humoT = 0.05;
    }
  }

  /* ---------------- Dibujo ---------------- */

  dibujar(ctx: C2D): number {
    const W = this.W;
    const H = this.H;
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const s = this.op.sinMovimiento ? 0 : this.sacudida;
    const sx = s > 0.3 ? Math.round((this.azar() - 0.5) * 2 * s) : 0;
    const sy = s > 0.3 ? Math.round((this.azar() - 0.5) * 2 * s) : 0;
    const ox = Math.round(W / 2 - this.cam.x) + sx;
    const oy = Math.round(H / 2 - this.cam.y * SQ) + sy;
    // redondeo único al dibujar: todo lo demás es flotante
    const P = (x: number, y: number): [number, number] => [x + ox, y * SQ + oy];
    const enPantalla = (x: number, y: number, m: number) => {
      const [px, py] = P(x, y);
      return px > -m && px < W + m && py > -m && py < H + m * 1.6;
    };

    // 1. suelo, huellas y derrames
    ctx.fillStyle = '#151827';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(this.suelo, ox, oy);
    ctx.drawImage(this.huellas, ox, oy);
    for (const d of this.derrames) {
      if (!enPantalla(d.x, d.y, 60)) continue;
      ctx.globalAlpha = Math.min(1, d.t / 3);
      pintarCharco(ctx, d.x + ox, (d.y * SQ + oy) / SQ, d.rx, d.ry, '#c08a3a', '#6e4a1e');
    }
    ctx.globalAlpha = 1;

    // luces en el suelo (aditivas)
    const tSir = Math.floor(this.t / 0.16) % 2;
    const lucesSuelo: { img: HTMLCanvasElement; x: number; y: number; a: number }[] = [];
    for (const f of this.plano.faroles) lucesSuelo.push({ img: this.luces.farol!, x: f.x, y: f.y, a: 1 });
    for (const v of this.plano.vitrinas) lucesSuelo.push({ img: this.luces.vitrina!, x: v.x, y: v.y, a: 1 });
    for (const sm of this.plano.semaforos) {
      const l = luzSemaforo(this.t, sm.cruce!, sm.eje!);
      lucesSuelo.push({ img: l === 'verde' ? this.luces.semVerde! : l === 'ambar' ? this.luces.semAmbar! : this.luces.semRojo!, x: sm.x, y: sm.y + 6, a: 1 });
    }
    const vehVis = this.vehiculos.filter((v) => enPantalla(v.c.x, v.c.y, 160));
    for (const v of vehVis) {
      if (v.tipo === 'patrullero' && !v.ko) lucesSuelo.push({ img: tSir ? this.luces.rojo! : this.luces.azul!, x: v.c.x, y: v.c.y, a: 1 });
      if (v.frenando || v.tipo === 'bus') {
        const fx = Math.cos(v.c.rumbo);
        const fy = Math.sin(v.c.rumbo);
        lucesSuelo.push({ img: this.luces.piloto!, x: v.c.x - fx * (v.largo / 2 + 3), y: v.c.y - fy * (v.largo / 2 + 3), a: 1 });
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lucesSuelo) {
      if (!enPantalla(l.x, l.y, 80)) continue;
      const [px, py] = P(l.x, l.y);
      ctx.globalAlpha = l.a;
      ctx.drawImage(l.img, Math.round(px - l.img.width / 2), Math.round(py - l.img.height / 2));
    }
    // conos de faro
    for (const v of vehVis) {
      if (v.ko) continue;
      const fx = Math.cos(v.c.rumbo);
      const fy = Math.sin(v.c.rumbo);
      const img = this.cono.cuadro(v.c.rumbo);
      const [px, py] = P(v.c.x + fx * (v.largo / 2 - 2), v.c.y + fy * (v.largo / 2 - 2));
      ctx.globalAlpha = v.tipo === 'jugador' ? 1 : 0.75;
      ctx.drawImage(img, Math.round(px - img.width / 2), Math.round(py - img.height / 2));
    }
    ctx.globalAlpha = 1;

    // 2. reflejos en los charcos (garúa y derrames)
    this.dibujarReflejos(ctx, ox, oy, vehVis, tSir, P, enPantalla);
    ctx.globalCompositeOperation = 'source-over';

    // 3. objetos apilados: sombras y luego orden por y
    type Dib = { y: number; cache: CacheAngulos; x: number; py: number; ang: number; sombra: boolean };
    const lista: Dib[] = [];
    const meter = (pieza: string, x: number, y: number, ang: number, sombra = true) => {
      const cache = this.rec.caches.get(pieza);
      if (!cache) return;
      if (!enPantalla(x, y, Math.max(cache.fw, cache.fh))) return;
      lista.push({ y, cache, x, py: y, ang, sombra });
    };
    for (const e of this.plano.edificios) meter(e.pieza, e.x, e.y, 0, false);
    for (const p of this.plano.props) meter(p.pieza, p.x, p.y, p.ang);
    for (const sm of this.plano.semaforos) meter(`semaforo-${luzSemaforo(this.t, sm.cruce!, sm.eje!)}`, sm.x, sm.y, sm.ang);
    for (const c of this.carritos) meter('carrito', c.x, c.y, c.ang);
    for (const v of vehVis) meter(v.tipo, v.c.x, v.c.y, angDesdeRumbo(v.c.rumbo));
    lista.sort((a, b) => a.y - b.y);

    for (const d of lista) {
      if (!d.sombra) continue;
      const q = d.cache.cuadro(indiceAngulo(d.ang, d.cache.angulos));
      const [px, py] = P(d.x, d.py);
      const { fw, fh } = d.cache;
      ctx.drawImage(q.atlas as HTMLCanvasElement, q.sx, q.sySombra, fw, fh, Math.round(px - d.cache.ax + 2), Math.round(py - d.cache.ay + 1), fw, fh);
    }
    for (const d of lista) {
      const [px, py] = P(d.x, d.py);
      if (this.op.vivo) {
        dibujarCortesVivo(ctx, d.cache, px, py, d.ang);
        continue;
      }
      const q = d.cache.cuadro(indiceAngulo(d.ang, d.cache.angulos));
      const dx = Math.round(px - d.cache.ax);
      const dy = Math.round(py - d.cache.ay);
      const { fw, fh } = d.cache;
      const atlas = q.atlas as HTMLCanvasElement;
      ctx.drawImage(atlas, q.sx, q.syColor, fw, fh, dx, dy, fw, fh);
      if (q.syBrillo >= 0) {
        // los emisivos brillan sin tapar lo que se dibuje delante después
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(atlas, q.sx, q.syBrillo, fw, fh, dx, dy, fw, fh);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // 4. partículas y bruma de luz sobre los objetos
    this.part.dibujarHumo(ctx, ox, oy);
    this.part.dibujarFuego(ctx, ox, oy);
    ctx.globalCompositeOperation = 'lighter';
    this.part.dibujarChispas(ctx, ox, oy);
    for (const v of vehVis) {
      if (v.tipo !== 'patrullero' || v.ko) continue;
      // barra de luces: alterna roja (izquierda) y azul (derecha) sobre el techo
      const lx = -Math.sin(v.c.rumbo) * 4 * (tSir ? -1 : 1);
      const ly = Math.cos(v.c.rumbo) * 4 * (tSir ? -1 : 1);
      const [px, py] = P(v.c.x + lx, v.c.y + ly);
      const img = tSir ? this.luces.chicaRoja! : this.luces.chicaAzul!;
      ctx.drawImage(img, Math.round(px - img.width / 2), Math.round(py - 14 - img.height / 2));
      const halo = tSir ? this.luces.rojo! : this.luces.azul!;
      ctx.globalAlpha = 0.22;
      ctx.drawImage(halo, Math.round(px - halo.width / 2), Math.round(py - 10 - halo.height / 2));
      ctx.globalAlpha = 1;
    }
    for (const v of vehVis) {
      if (v.ko) continue;
      const fx = Math.cos(v.c.rumbo);
      const fy = Math.sin(v.c.rumbo);
      const img = this.cono.cuadro(v.c.rumbo);
      const [px, py] = P(v.c.x + fx * (v.largo / 2 - 2), v.c.y + fy * (v.largo / 2 - 2));
      ctx.globalAlpha = 0.18;
      ctx.drawImage(img, Math.round(px - img.width / 2), Math.round(py - 3 - img.height / 2));
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // 5. garúa
    this.garua.dibujar(ctx);

    // 6. HUD
    this.dibujarHud(ctx, ox, oy);
    return lista.length;
  }

  private dibujarReflejos(
    ctx: C2D,
    ox: number,
    oy: number,
    vehVis: Vehiculo[],
    tSir: number,
    P: (x: number, y: number) => [number, number],
    enPantalla: (x: number, y: number, m: number) => boolean,
  ): void {
    const W = this.W;
    const H = this.H;
    if (!this.reflejo || this.reflejo.width !== W || this.reflejo.height !== H) {
      this.reflejo = this.rec.crear(W, H);
      this.mascara = this.rec.crear(W, H);
    }
    const r = this.reflejo.getContext('2d')!;
    r.imageSmoothingEnabled = false;
    r.globalCompositeOperation = 'source-over';
    r.clearRect(0, 0, W, H);
    const ondula = Math.floor(this.t * 6) % 3;
    const poner = (img: HTMLCanvasElement, x: number, y: number, alto: number, a = 1) => {
      if (!enPantalla(x, y, 60)) return;
      const [px, py] = P(x, y);
      r.globalAlpha = a;
      r.drawImage(img, Math.round(px - img.width / 2) + (ondula - 1), Math.round(py + alto - img.height / 2));
    };
    for (const f of this.plano.faroles) poner(this.reflejos.farol!, f.x, f.y, 26);
    for (const sm of this.plano.semaforos) {
      const l = luzSemaforo(this.t, sm.cruce!, sm.eje!);
      poner(l === 'verde' ? this.reflejos.verde! : l === 'ambar' ? this.reflejos.ambar! : this.reflejos.rojoSem!, sm.x, sm.y, 28);
    }
    for (const v of vehVis) {
      if (v.ko) continue;
      if (v.tipo === 'patrullero') poner(tSir ? this.reflejos.rojo! : this.reflejos.azul!, v.c.x, v.c.y, 14);
      const fx = Math.cos(v.c.rumbo);
      const fy = Math.sin(v.c.rumbo);
      poner(this.reflejos.faro!, v.c.x + fx * (v.largo / 2 + 4), v.c.y + fy * (v.largo / 2 + 4), 4, 0.8);
    }
    r.globalAlpha = 1;
    // máscara: charcos de garúa + derrames
    const m = this.mascara.getContext('2d')!;
    m.imageSmoothingEnabled = false;
    m.clearRect(0, 0, W, H);
    m.drawImage(this.mascaraCharcos, ox, oy);
    for (const d of this.derrames) pintarCharco(m, d.x + ox, (d.y * SQ + oy) / SQ, d.rx - 2, d.ry - 2, '#fff', '#fff');
    r.globalCompositeOperation = 'destination-in';
    r.drawImage(this.mascara, 0, 0);
    r.globalCompositeOperation = 'source-over';
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(this.reflejo, 0, 0);
  }

  private dibujarHud(ctx: C2D, ox: number, oy: number): void {
    const W = this.W;
    // avisos flotantes en el mundo
    for (const a of this.avisos) {
      const w = anchoTexto(a.texto);
      texto(ctx, a.texto, Math.round(a.x + ox - w / 2), Math.round(a.y * SQ + oy - 30), a.color);
    }
    texto(ctx, `PUNTOS ${this.puntos}`, 6, 6, '#e6e9f5', 2);
    const est = this.estrellas();
    for (let k = 0; k < 5; k++) estrella(ctx, W - 6 - 5 * 9 + k * 9, 6, k < est);
    texto(ctx, `PATRULLAS ${this.patrullas().filter((p) => !p.ko).length}`, W - 6 - anchoTexto('PATRULLAS 0'), 17, '#a3abc8');
    const vida = Math.max(0, 100 - this.jugador.dano);
    const colorVida = vida > 60 ? '#2ee27a' : vida > 30 ? '#ffb02e' : '#ff3048';
    if (vida > 30 || Math.floor(this.t * 4) % 2 || this.estado !== 'jugando') texto(ctx, `VIDA ${Math.ceil(vida)}`, 6, 20, colorVida);
    barra(ctx, 6, 28, 90, vida / 100, colorVida);
    if (this.estado === 'jugando' && this.atrapadoT > 0.2) {
      const t = 'TE ATRAPAN! MUEVETE';
      texto(ctx, t, Math.round(W / 2 - anchoTexto(t, 2) / 2), this.H - 80, '#ff3048', 2);
      barra(ctx, Math.round(W / 2 - 50), this.H - 66, 100, this.atrapadoT / ATRAPADO_S, '#ff3048');
    }
    if (this.destello > 0 && !this.op.sinMovimiento) {
      ctx.fillStyle = `rgba(255,40,60,${(this.destello * 0.3).toFixed(2)})`;
      ctx.fillRect(0, 0, W, this.H);
    }
    if (this.derrape.t > 0.4) {
      const t = `DERRAPE +${Math.round(this.derrape.acum / 5) * 5}`;
      texto(ctx, t, Math.round(W / 2 - anchoTexto(t, 2) / 2), this.H - 30, '#ffd27a', 2);
    }
    if (this.t < 6 && this.estado === 'jugando' && !this.op.bench) {
      const l1 = 'WASD O FLECHAS · ESPACIO FRENO DE MANO · R REINICIA';
      const l0 = `AGUANTA ${ESPERA_SALIDA_S} S Y ESCAPA POR LA SALIDA VERDE`;
      texto(ctx, l0, Math.round(W / 2 - anchoTexto(l0) / 2), this.H - 54, '#2ee27a');
      const l2 = 'CHOCA UN CARRITO: EL CHARCO HACE TROMPEAR A LA PATRULLA';
      texto(ctx, l1, Math.round(W / 2 - anchoTexto(l1) / 2), this.H - 46, '#a3abc8');
      texto(ctx, l2, Math.round(W / 2 - anchoTexto(l2) / 2), this.H - 38, '#e0782c');
    }
    if (this.estado === 'jugando' && !this.op.bench) {
      const falta = Math.ceil(ESPERA_SALIDA_S - this.t);
      const meta = falta > 0 ? `SALIDA EN ${falta}` : 'ESCAPA!';
      texto(ctx, meta, Math.round(W / 2 - anchoTexto(meta, 2) / 2), 6, falta > 0 ? '#e6e9f5' : '#2ee27a', 2);
      if (falta <= 0) {
        // marcador pegado al borde de la pantalla, apuntando a la salida
        const mx = Math.max(24, Math.min(W - 24, SALIDA.x + ox));
        const my = Math.max(24, Math.min(this.H - 24, SALIDA.y * SQ + oy));
        if (Math.floor(this.t * 3) % 2) texto(ctx, 'SALIDA', Math.round(mx - anchoTexto('SALIDA') / 2), Math.round(my), '#2ee27a');
      }
    }
    if (this.pausado || (this.estado !== 'jugando' && this.t - this.finT > 1.4)) {
      ctx.fillStyle = 'rgba(11,13,23,0.55)';
      ctx.fillRect(0, this.H / 2 - 26, W, 52);
      const t = this.pausado ? 'PAUSA' : this.estado === 'escapado' ? 'ESCAPASTE!' : this.estado === 'atrapado' ? 'ATRAPADO' : 'DESTROZADO';
      texto(ctx, t, Math.round(W / 2 - anchoTexto(t, 3) / 2), this.H / 2 - 18, this.pausado ? '#e6e9f5' : this.estado === 'escapado' ? '#2ee27a' : '#ff3048', 3);
      const sub = this.pausado ? 'P PARA SEGUIR' : `${this.puntos} PUNTOS · R REINICIA`;
      texto(ctx, sub, Math.round(W / 2 - anchoTexto(sub) / 2), this.H / 2 + 6, '#ffd27a');
    }
  }

  /** Resumen para pruebas y medición. */
  resumen() {
    const j = this.jugador.c;
    const { avance, lateral } = marco(j);
    return {
      t: this.t,
      estado: this.estado,
      pausado: this.pausado,
      puntos: this.puntos,
      estrellas: this.estrellas(),
      jugador: { x: j.x, y: j.y, rumbo: j.rumbo, rapidez: rapidez(j), avance, lateral, dano: this.jugador.dano, derrapando: derrapando(j) },
      patrullas: this.patrullas().map((p) => ({ x: p.c.x, y: p.c.y, ko: p.ko, trompo: p.c.trompo > 0, dano: p.dano })),
      trafico: this.vehiculos.filter((v) => v.trafico).length,
      trompos: this.trompos,
      perdidos: this.perdidos,
      destrozados: this.destrozados,
      carritosVolcados: this.carritosVolcados,
      derrames: this.derrames.length,
    };
  }

  /** Solo pruebas: pone al jugador en un punto con un rumbo y velocidad. */
  colocarJugador(x: number, y: number, rumbo: number, vel: number): void {
    const c = this.jugador.c;
    c.x = x;
    c.y = y;
    c.rumbo = rumbo;
    c.vx = Math.cos(rumbo) * vel;
    c.vy = Math.sin(rumbo) * vel;
    this.cam = { x, y };
  }

  /**
   * Solo pruebas y evidencia: arma la mecánica del charco cerca del jugador. Pone al jugador yendo hacia el carrito
   * más cercano (lo choca solo) y un patrullero detrás, en la misma línea, que pisará el derrame.
   */
  escenaCharco(): void {
    const j = this.jugador;
    let c = this.carritos[0]!;
    for (const k of this.carritos) if (Math.hypot(k.x - j.c.x, k.y - j.c.y) < Math.hypot(c.x - j.c.x, c.y - j.c.y)) c = k;
    // el carrito está en la vereda norte de una calle horizontal: llegar en diagonal desde el sureste
    const rumbo = Math.atan2(-0.35, -1);
    this.colocarJugador(c.x + 150, c.y + 52, rumbo, 190);
    for (const p of this.patrullas()) {
      p.ko = true;
      p.koT = 99;
    }
    this.vehiculos = this.vehiculos.filter((v) => !v.ko);
    const p = this.nuevoVehiculo('patrullero', c.x + 260, c.y + 72, rumbo);
    p.c.vx = Math.cos(rumbo) * 200;
    p.c.vy = Math.sin(rumbo) * 200;
    this.vehiculos.push(p);
    this.esperaPatrulla = 99;
    // que el tráfico no se cruce en la escena
    this.vehiculos = this.vehiculos.filter((v) => !v.trafico || Math.hypot(v.c.x - c.x, v.c.y - c.y) > 260);
  }

  /** Solo pruebas: los carritos (para buscar uno y chocarlo). */
  carritosPublicos(): { x: number; y: number; volcado: boolean }[] {
    return this.carritos.map((c) => ({ x: c.x, y: c.y, volcado: c.volcado }));
  }
}

/** Reflejo vertical (estela de luz en el agua), tramado. */
function spriteLuzVertical(crear: Crear, rx: number, ry: number, rgb: [number, number, number]): HTMLCanvasElement {
  const w = rx * 2 + 1;
  const h = ry * 2 + 1;
  const l = crear(w, h);
  const c = l.getContext('2d')!;
  const img = c.createImageData(w, h);
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - rx) / (rx + 0.5), (y - ry) / (ry + 0.5));
      if (d >= 1) continue;
      const a = (1 - d) * 0.9;
      const q = Math.floor(a * 4 + (B[(y & 3) * 4 + (x & 3)]! + 0.5) / 16) / 4;
      if (q <= 0 || y % 2 === 1) continue; // líneas alternas: agua
      const o = (y * w + x) * 4;
      img.data[o] = rgb[0];
      img.data[o + 1] = rgb[1];
      img.data[o + 2] = rgb[2];
      img.data[o + 3] = Math.round(Math.min(1, q) * 255);
    }
  c.putImageData(img, 0, 0);
  return l;
}

/** Línea de 1 px sin antialias (las huellas). */
function lineaPx(c: C2D, x0: number, y0: number, x1: number, y1: number): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  if (n > 40) return; // saltos (teletransporte, reinicio)
  for (let k = 0; k <= n; k++) c.fillRect(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), 1, 1);
}

/** Modo de medición: cortes rotados en canvas en cada cuadro (sin caché). */
function dibujarCortesVivo(ctx: C2D, cache: CacheAngulos, px: number, py: number, ang: number): void {
  const cortes = cache.cortesColor;
  const w = cache.pieza.w;
  const h = cache.pieza.h;
  for (let z = 0; z < cortes.length; z++) {
    ctx.setTransform(1, 0, 0, 1, Math.round(px), Math.round(py) - z);
    ctx.scale(1, SQ);
    ctx.rotate(ang);
    ctx.drawImage(cortes[z] as HTMLCanvasElement, -w / 2, -h / 2);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
