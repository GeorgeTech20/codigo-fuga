/**
 * Lee un `.pfx.json` (pila de cortes en JSON) como pila de cortes.
 * Capa = corte (capa 0 = suelo), primer frame. No genera arte: solo lee lo que hizo el MCP.
 */

export interface Pieza {
  id: string;
  /** ancho (x) y largo (y) del corte; n = cortes. */
  w: number;
  h: number;
  n: number;
  /** cortes[z][y*w+x] = '#rrggbb' o null. */
  cortes: (string | null)[][];
}

interface PfxCapa {
  id: string;
  visible?: boolean;
}
interface PfxDoc {
  pfx?: number;
  width: number;
  height: number;
  layers: PfxCapa[];
  frames: { id: string }[];
  cels: Record<string, (string | null)[] | undefined>;
}

export function piezaDesdePfx(id: string, json: unknown): Pieza {
  const d = json as PfxDoc;
  if (!d || typeof d.width !== 'number' || !Array.isArray(d.layers) || !Array.isArray(d.frames) || !d.frames[0]) {
    throw new Error(`${id}: no es un .pfx.json válido`);
  }
  const frame = d.frames[0].id;
  const vacio = (): (string | null)[] => new Array<string | null>(d.width * d.height).fill(null);
  const cortes = d.layers.map((capa) => {
    const cel = d.cels[`${capa.id}:${frame}`];
    if (capa.visible === false || !cel) return vacio();
    return cel.map((c) => (typeof c === 'string' && c.length >= 7 ? c.slice(0, 7).toLowerCase() : null));
  });
  return { id, w: d.width, h: d.height, n: cortes.length, cortes };
}

export function hexRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
