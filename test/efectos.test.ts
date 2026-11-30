import { describe, expect, it } from 'vitest';
import { Particulas } from '../src/efectos';

const lienzo = () => ({ getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) as unknown as HTMLCanvasElement;

describe('explosión', () => {
  it('echa fuego, pedazos y onda, y se apaga sola', () => {
    let n = 0;
    const p = new Particulas(lienzo, () => (n = (n + 0.37) % 1));
    p.explotar(0, 0);
    expect(p.fuegos.length).toBeGreaterThan(30);
    expect(p.chispas.some((c) => c.trozo)).toBe(true);
    expect(p.ondas).toHaveLength(1);
    for (let k = 0; k < 120; k++) p.actualizar(1 / 30);
    expect(p.fuegos.length + p.chispas.length + p.ondas.length + p.humo.length).toBe(0);
  });
});
