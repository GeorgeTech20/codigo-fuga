import { describe, expect, it } from 'vitest';
import { ALTO, ANCHO, BORDE, ESPERA_SALIDA_S, SALIDA, alBorde, enSalida } from '../src/mundo';

describe('límites y salida', () => {
  it('nada sale del mapa', () => {
    expect(alBorde(-50, ALTO + 50, 10)).toEqual([BORDE + 60, -(60 + BORDE)]);
    expect(alBorde(ANCHO / 2, ALTO / 2, 10)).toEqual([0, 0]);
  });
  it('la salida solo cuenta tras aguantar', () => {
    expect(enSalida(SALIDA.x - 10, SALIDA.y, ESPERA_SALIDA_S - 1)).toBe(false);
    expect(enSalida(SALIDA.x - 10, SALIDA.y, ESPERA_SALIDA_S)).toBe(true);
    expect(enSalida(ANCHO / 2, SALIDA.y, ESPERA_SALIDA_S)).toBe(false);
  });
});
