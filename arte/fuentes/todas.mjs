// Dibuja por código las vistas de TODAS las piezas en arte/vistas/. No genera 3D: eso lo hace un servidor MCP
// (stack3d_from_views), y cada llamada queda en arte/MANIFIESTO.json. Uso: pnpm vistas
import { guardarVistas } from './lib.mjs';
import { jugador, patrullero, taxi, combi, bus } from './vehiculos.mjs';
import { mototaxi } from './mototaxi.mjs';
import { poste, semaforo, ficus, carrito, kiosko } from './mobiliario.mjs';
import { edificioA, edificioB } from './edificio.mjs';

export const PIEZAS = {
  jugador,
  patrullero,
  taxi,
  combi,
  mototaxi,
  bus,
  poste,
  'semaforo-rojo': () => semaforo('rojo'),
  'semaforo-ambar': () => semaforo('ambar'),
  'semaforo-verde': () => semaforo('verde'),
  ficus,
  carrito,
  kiosko,
  'edificio-a': edificioA,
  'edificio-b': edificioB,
};

for (const [id, dibujar] of Object.entries(PIEZAS)) {
  const { ruta, medidas } = guardarVistas(id, dibujar());
  console.log(`${id.padEnd(15)} ${medidas.ancho}×${medidas.largo}×${medidas.alto}  ${ruta}`);
}
