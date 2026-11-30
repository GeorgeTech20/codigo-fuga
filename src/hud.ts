/** HUD pixel mínimo con una fuente propia de 3×5 (dibujada aquí, sin fuentes externas). */

type C2D = CanvasRenderingContext2D;

// Cada glifo: 5 filas de 3 bits (1 = píxel encendido).
const G: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111',
  '9': '111101111001110', ' ': '000000000000000', '.': '000000000000010', ':': '000010000010000', '!': '010010010000010',
  '+': '000010111010000', '-': '000000111000000', '×': '000101010101000', '/': '001001010100100', '·': '000000010000000',
  '?': '110001010000010', ',': '000000000010100',
};

/** Ancho en px de un texto a escala e. */
export function anchoTexto(t: string, e = 1): number {
  return t.length * 4 * e - e;
}

export function texto(c: C2D, t: string, x: number, y: number, color: string, e = 1, sombra = '#0b0d17'): void {
  const s = t.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  for (const [col, dx] of [
    [sombra, 1],
    [color, 0],
  ] as const) {
    c.fillStyle = col;
    let cx = Math.round(x) + dx;
    for (const ch of s) {
      const g = G[ch] ?? G['?']!;
      for (let k = 0; k < 15; k++) if (g[k] === '1') c.fillRect(cx + (k % 3) * e, Math.round(y) + dx + Math.floor(k / 3) * e, e, e);
      cx += 4 * e;
    }
  }
}

const ESTRELLA = ['0001000', '0011100', '1111111', '0111110', '0011100', '0110110', '0100010'];
export function estrella(c: C2D, x: number, y: number, llena: boolean): void {
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 7; i++) {
      if (ESTRELLA[j]![i] !== '1') continue;
      const borde = i === 0 || i === 6 || j === 0 || ESTRELLA[j]![i - 1] !== '1' || ESTRELLA[j]![i + 1] !== '1' || ESTRELLA[j - 1]?.[i] !== '1' || ESTRELLA[j + 1]?.[i] !== '1';
      c.fillStyle = llena ? (borde ? '#b0801c' : '#f2c230') : borde ? '#2f3550' : '#444b6b';
      c.fillRect(x + i, y + j, 1, 1);
    }
}

export function barra(c: C2D, x: number, y: number, w: number, frac: number, color: string): void {
  c.fillStyle = '#0b0d17';
  c.fillRect(x - 1, y - 1, w + 2, 5);
  c.fillStyle = '#2f3550';
  c.fillRect(x, y, w, 3);
  c.fillStyle = color;
  c.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, frac))), 3);
}
