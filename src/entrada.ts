/** Teclado (WASD / flechas, Espacio, R, P) y mando (Gamepad API). */
import type { Mando } from './fisica';

const TECLAS_JUEGO = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyP']);

export class Entrada {
  private readonly abajo = new Set<string>();
  private reinicio = false;
  private pausa = false;
  private botonesAntes: boolean[] = [];
  mandoConectado = false;

  constructor(destino: Window) {
    destino.addEventListener('keydown', (e) => {
      if (TECLAS_JUEGO.has(e.code)) e.preventDefault();
      if (!e.repeat && e.code === 'KeyR') this.reinicio = true;
      if (!e.repeat && e.code === 'KeyP') this.pausa = true;
      this.abajo.add(e.code);
    });
    destino.addEventListener('keyup', (e) => this.abajo.delete(e.code));
    destino.addEventListener('blur', () => this.abajo.clear());
  }

  private tecla(...codigos: string[]): boolean {
    return codigos.some((c) => this.abajo.has(c));
  }

  /** Lee el mando del jugador (teclado + primer gamepad). */
  leer(): Mando {
    let acel = (this.tecla('KeyW', 'ArrowUp') ? 1 : 0) - (this.tecla('KeyS', 'ArrowDown') ? 1 : 0);
    let giro = (this.tecla('KeyD', 'ArrowRight') ? 1 : 0) - (this.tecla('KeyA', 'ArrowLeft') ? 1 : 0);
    let freno = this.tecla('Space');

    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = [...pads].find((p) => p && p.connected) ?? null;
    this.mandoConectado = !!pad;
    if (pad) {
      const eje = pad.axes[0] ?? 0;
      if (Math.abs(eje) > 0.15) giro = Math.max(-1, Math.min(1, giro + eje));
      const gatillo = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
      if (Math.abs(gatillo) > 0.05) acel = gatillo;
      else if (Math.abs(pad.axes[1] ?? 0) > 0.3) acel = -(pad.axes[1] ?? 0);
      freno ||= !!(pad.buttons[0]?.pressed || pad.buttons[1]?.pressed || pad.buttons[5]?.pressed);
      const ahora = pad.buttons.map((b) => b.pressed);
      if (ahora[9] && !this.botonesAntes[9]) this.reinicio = true; // Start
      if (ahora[8] && !this.botonesAntes[8]) this.pausa = true; // Select
      this.botonesAntes = ahora;
    }
    return { acel, giro, freno };
  }

  /** Devuelve true una vez por pulsación de R (o Start). */
  pidioReinicio(): boolean {
    const r = this.reinicio;
    this.reinicio = false;
    return r;
  }
  pidioPausa(): boolean {
    const p = this.pausa;
    this.pausa = false;
    return p;
  }
}
