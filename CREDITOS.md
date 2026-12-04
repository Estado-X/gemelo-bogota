# Créditos

## Paradero y Croma

Este repositorio toma como punto de partida los principios, la forma de trabajar y la identidad visual de **[Paradero](https://github.com/croma-labs/paradero)**, la app abierta de Croma para moverse en Bogotá, publicada con licencia MIT:

> Copyright (c) 2026 Croma and the Paradero contributors

- La paleta clara y oscura, la escala de señales y las reglas de diseño vienen de `src/theme/palettes.ts` y `docs/DESIGN.md` de Paradero.
- El ritmo del movimiento del visor (500 ms al aparecer, 200 ms al salir, 420 ms con una subida de 8 px para lo que llega, curva `bezier(0.22, 1, 0.36, 1)`) viene de `src/theme/motion.ts` de Paradero.
- La regla de honestidad con el dato, la caché compartida y la forma de documentar siguen su README.
- El nombre de Croma es de Croma. Aparece aquí solo porque este repositorio es una propuesta para Croma, y no implica que Croma lo haya hecho ni aprobado. El símbolo de Croma ya no se usa: desde el 4 de diciembre de 2026, arriba del visor va el isotipo de Estado X (`visor/src/marca.ts`), tomado de los logos maestros de Estado X.

## Tipografías

- **Geist** y **Geist Mono**, de Vercel, con la [SIL Open Font License 1.1](https://openfontlicense.org), servidas desde los paquetes `@fontsource/geist` y `@fontsource/geist-mono`.
- **Victor Mono**, de Rubjo, con la SIL Open Font License 1.1, está entre las dependencias (`@fontsource/victor-mono`); el visor de la versión 1.0 no la usa.
- Monoblock, la letra de etiquetas de Croma, no se incluye porque su licencia no permite redistribuirla, como explica Paradero.

## Código abierto

- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) (licencia BSD de 3 cláusulas) para el mapa 3D.
- [Zod](https://github.com/colinhacks/zod) (MIT) para validar cada dato.
- [Model Context Protocol SDK](https://github.com/modelcontextprotocol/typescript-sdk) (MIT) para «Pregúntale a Bogotá».
- [Vite](https://github.com/vitejs/vite) y [tsx](https://github.com/privatenumber/tsx) (MIT) para el visor y los scripts.
- [PMTiles](https://github.com/protomaps/PMTiles) (licencia BSD de 3 cláusulas), versión 4.5.0, para que el visor lea toda Bogotá por pedazos, y para que las pruebas lean de vuelta los archivos que escribe `npm run ciudad-liviana`. Las teselas y el archivo PMTiles los escribe un código propio y pequeño (`scripts/ciudad-liviana/`).
- [gtfs-realtime-bindings](https://github.com/MobilityData/gtfs-realtime-bindings) de MobilityData (Apache-2.0), versión 2.2.0, para leer los buses de TransMilenio en vivo.
- [@maplibre/geojson-vt](https://github.com/maplibre/geojson-vt) (ISC) y [@maplibre/vt-pbf](https://github.com/maplibre/vt-pbf) (MIT) están entre las dependencias de desarrollo y solo las usa una prueba.

## Datos

Los datos son de las entidades que los publican, cada uno con su licencia. La lista completa, con la licencia tal como la dice cada ficha, está en [`docs/CATALOGO.md`](docs/CATALOGO.md). Los archivos de toda Bogotá traen sus fuentes, sus fechas, sus licencias y sus huellas en [`muestras/toda-bogota/LEEME.md`](muestras/toda-bogota/LEEME.md) y en `resumen.json`; el relieve, en `muestras/relieve/indice.json`.
