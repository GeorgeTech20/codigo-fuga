import { describe, expect, it } from 'vitest';
import { nuevoCuerpo } from '../src/fisica';
import { carril, girosPosibles, pasoTrafico, rumboDe, type Trafico } from '../src/ia';
import { HY, R, VX, luzSemaforo, siguienteCruce } from '../src/mundo';

describe('tráfico y rutas', () => {
  it('se maneja por la derecha', () => {
    expect(carril('v', 1, 1)).toBeLessThan(VX[1]!); // al sur, por el lado oeste
    expect(carril('v', -1, 1)).toBeGreaterThan(VX[1]!);
    expect(carril('h', 1, 1)).toBeGreaterThan(HY[1]!); // al este, por el lado sur
  });

  it('en el borde del mapa no ofrece seguir recto ni girar hacia afuera', () => {
    const borde = girosPosibles({ eje: 'v', dir: 1, calle: 0 }, 2).map((o) => o.giro);
    expect(borde).toEqual(['izquierda']);
    const centro = girosPosibles({ eje: 'h', dir: 1, calle: 1 }, 1).map((o) => o.giro);
    expect(centro.sort()).toEqual(['derecha', 'izquierda', 'recto']);
  });

  it('para en rojo antes de la cebra', () => {
    let t = 0;
    while (luzSemaforo(t, 4, 'v') !== 'rojo') t += 0.1;
    const c = nuevoCuerpo(carril('v', 1, 1), HY[1]! - 200, rumboDe('v', 1));
    const tr: Trafico = { eje: 'v', dir: 1, calle: 1, vel: 100, velCrucero: 100, plan: null };
    const dt = 1 / 60;
    for (let k = 0; k < 200 && luzSemaforo(t, 4, 'v') === 'rojo'; k++, t += dt) pasoTrafico(tr, c, 36, dt, t, [], () => 0);
    expect(c.y).toBeLessThan(HY[1]! - R / 2);
    expect(tr.vel).toBeLessThan(5);
  });

  it('la ruta de los patrulleros avanza un cruce por la rejilla hacia el jugador', () => {
    expect(siguienteCruce([0, 0], [2, 2])).not.toEqual([0, 0]);
    const s = siguienteCruce([0, 0], [0, 2]);
    expect(s).toEqual([0, 1]);
    expect(siguienteCruce([1, 1], [1, 1])).toEqual([1, 1]);
  });
});
