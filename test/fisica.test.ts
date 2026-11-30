import { describe, expect, it } from 'vitest';
import {
  AGARRE_CHARCO,
  AJUSTES_JUGADOR,
  TROMPO_S,
  derrapando,
  iniciarTrompo,
  marco,
  nuevoCuerpo,
  paso,
  rapidez,
  type Cuerpo,
  type Mando,
} from '../src/fisica';

const DT = 1 / 60;
const correr = (c: Cuerpo, m: Mando, s: number, agarre = 1): Cuerpo => {
  for (let t = 0; t < s; t += DT) paso(c, m, DT, AJUSTES_JUGADOR, agarre);
  return c;
};

describe('física arcade', () => {
  it('acelera en la dirección del rumbo y respeta la velocidad máxima', () => {
    const c = correr(nuevoCuerpo(0, 0, 0), { acel: 1, giro: 0, freno: false }, 4);
    expect(c.vx).toBeGreaterThan(200);
    expect(Math.abs(c.vy)).toBeLessThan(1e-6);
    expect(rapidez(c)).toBeLessThanOrEqual(AJUSTES_JUGADOR.velMax + 1e-6);
  });

  it('derrape: con freno de mano el rumbo se separa de la velocidad (rumbo ≠ velocidad)', () => {
    const conFreno = correr(nuevoCuerpo(0, 0, 0), { acel: 1, giro: 0, freno: false }, 2.5);
    const sinFreno = structuredClone(conFreno);
    correr(conFreno, { acel: 1, giro: 1, freno: true }, 0.5);
    correr(sinFreno, { acel: 1, giro: 1, freno: false }, 0.5);
    const deriva = (c: Cuerpo) => Math.abs(Math.atan2(marco(c).lateral, marco(c).avance));
    expect(Math.abs(marco(conFreno).lateral)).toBeGreaterThan(Math.abs(marco(sinFreno).lateral) * 2);
    expect(deriva(conFreno)).toBeGreaterThan(0.35);
    expect(derrapando(conFreno)).toBe(true);
    expect(derrapando(sinFreno)).toBe(false);
  });

  it('el agarre lateral devuelve el auto a su rumbo al soltar el freno', () => {
    const c = correr(nuevoCuerpo(0, 0, 0), { acel: 1, giro: 0, freno: false }, 2.5);
    correr(c, { acel: 1, giro: 1, freno: true }, 0.5);
    correr(c, { acel: 1, giro: 0, freno: false }, 1);
    expect(Math.abs(marco(c).lateral)).toBeLessThan(5);
  });

  it('el charco quita agarre: el deslizamiento lateral dura mucho más', () => {
    const base = nuevoCuerpo(0, 0, 0);
    base.vy = 150; // todo lateral respecto a un morro hacia +x
    const seco = correr(structuredClone(base), { acel: 0, giro: 0, freno: false }, 0.4);
    const mojado = correr(structuredClone(base), { acel: 0, giro: 0, freno: false }, 0.4, AGARRE_CHARCO);
    expect(Math.abs(marco(seco).lateral)).toBeLessThan(10);
    expect(Math.abs(marco(mojado).lateral)).toBeGreaterThan(100);
    expect(AGARRE_CHARCO).toBeLessThan(0.15);
  });

  it('trompo: gira exactamente 360° en TROMPO_S y el volante no manda mientras dura', () => {
    const c = nuevoCuerpo(0, 0, 0.3);
    c.vx = Math.cos(0.3) * 180;
    c.vy = Math.sin(0.3) * 180;
    expect(iniciarTrompo(c, 1)).toBe(true);
    expect(iniciarTrompo(c, 1)).toBe(false); // no se apilan
    let t = 0;
    let max = 0;
    const r0 = c.rumbo;
    while (c.trompo > 0 && t < 3) {
      paso(c, { acel: 1, giro: -1, freno: false }, DT, AJUSTES_JUGADOR, AGARRE_CHARCO);
      max = Math.max(max, c.rumbo - r0);
      t += DT;
    }
    expect(c.trompo).toBe(0);
    expect(c.rumbo - r0).toBeCloseTo(Math.PI * 2, 6);
    expect(t).toBeGreaterThan(TROMPO_S - 2 * DT);
    expect(t).toBeLessThan(TROMPO_S + 2 * DT);
    expect(max).toBeLessThanOrEqual(Math.PI * 2 + 1e-9);
    // y en sentido antihorario
    const d = nuevoCuerpo(0, 0, 0);
    iniciarTrompo(d, -1);
    while (d.trompo > 0) paso(d, { acel: 0, giro: 0, freno: false }, DT, AJUSTES_JUGADOR);
    expect(d.rumbo).toBeCloseTo(-Math.PI * 2, 6);
  });
});
