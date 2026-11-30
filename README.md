<p align="center"><img src="docs/codigo-abierto.svg" alt="Código abierto, licencia MIT" width="260"></p>

<h1 align="center">🚓 Código Fuga</h1>

<p align="center">Persecución nocturna en Lima. 45 segundos para escapar.</p>

<p align="center">
  <a href="https://codigo-fuga.vercel.app"><img src="https://img.shields.io/badge/▶_Jugar_ahora-1fb5a5?style=for-the-badge" alt="Jugar ahora"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Canvas_2D-E34F26?style=flat-square&logo=html5&logoColor=white" alt="Canvas 2D">
  <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest">
  <img src="https://img.shields.io/badge/pnpm-F69220?style=flat-square&logo=pnpm&logoColor=white" alt="pnpm">
  <img src="https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel">
  <img src="https://img.shields.io/badge/licencia-MIT-green?style=flat-square" alt="Licencia MIT">
</p>

<p align="center"><img src="docs/juego.gif" alt="Persecución en el juego" width="620"></p>

Juego pixel 3D para el navegador, **sin motor 3D ni dependencias en tiempo de ejecución**.

## Cómo se desarrolló

Lo construimos con agentes de IA.

1. **Arte por código.** Cada pieza (carros, combi, mototaxi, árboles, edificios) se dibuja en vistas planas: [`arte/fuentes/`](arte/fuentes) → [`arte/vistas/`](arte/vistas).
2. **De vistas a volumen.** Un agente de IA, conectado por MCP a un editor de pixel art, convirtió esas vistas en pilas de cortes: [`public/arte/`](public/arte).
3. **Sprite stacking.** Cada pieza se apila y se hornea en 64 ángulos al cargar; luego cada objeto es un solo `drawImage`: [`src/cache.ts`](src/cache.ts).
4. **Juego.** Manejo arcade con derrapes, patrullas, mapa con salida, explosiones y llovizna.
5. **Pruebas** de física, patrullas, caché, efectos y escape: [`test/`](test).

| Archivo | Qué hace |
|---|---|
| [`src/fisica.ts`](src/fisica.ts) | Manejo, freno de mano y trompos |
| [`src/ia.ts`](src/ia.ts) | Patrullas y tráfico |
| [`src/mundo.ts`](src/mundo.ts) | Mapa de Lima, límites y salida |
| [`src/juego.ts`](src/juego.ts) | Reglas, choques, cámara y dibujo |
| [`src/efectos.ts`](src/efectos.ts) | Fuego, humo, luces y garúa |
| [`src/hud.ts`](src/hud.ts) | Marcador y texto pixel |

## Controles

Flechas o WASD para manejar, espacio para derrapar, R para reiniciar. Se juega con teclado (todavía no hay controles táctiles ni sonido).

## Correrlo

```bash
pnpm install
pnpm dev     # jugar
pnpm test    # pruebas
pnpm build   # versión para publicar, en dist/
```

## Créditos y licencia

Técnica de apilado y manejo basada en [sprite-stacking](https://github.com/danielwh2/sprite-stacking) (MIT) de
Daniel White; el aviso completo está en [public/licencias.md](public/licencias.md).

Código y arte bajo licencia [MIT](LICENSE).
