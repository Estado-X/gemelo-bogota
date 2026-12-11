# Arquitectura

La versión 1.3 tiene tres piezas que se ven (el visor, el conector y el catálogo) y una que no: la copia completa de la ciudad, que vive fuera del repositorio y de la que sale todo lo demás. Antes hubo versiones de prueba, con zonas de muestra, indicadores por UPL y un visor más grande; la v1 se quedó con lo que sirve para ver y preguntar por toda Bogotá.

```
Fuentes oficiales de Bogotá (Catastro, IDECA, Jardín Botánico, IDRD, Planeación, Acueducto, Secretarías, TransMilenio, Metro, IDIGER…)
  │
  ├─ catalogo/fuentes/*.json       una ficha por fuente, con su sistema, validada con Zod (src/catalogo/esquema.ts)
  │     ├─ npm run catalogo         la revisa y escribe docs/CATALOGO.md
  │     └─ npm run vigilar          pregunta, con una petición liviana, si cada fuente sigue respondiendo (docs/VIGILANCIA.md)
  │
  ├─ catalogo/ciudad.json          las capas de toda Bogotá   → npm run ciudad   (archivos completos o por páginas)
  │     └─ ciudad/                 la copia de la ciudad, fuera del repositorio: NDJSON + manifiesto con huellas
  │           └─ npm run ciudad-liviana   (con --bajar, una sola vez, pide las direcciones y las placas de Catastro)
  │                 └─ muestras/toda-bogota/
  │                       ├─ bogota.pmtiles       las construcciones, con altura, uso, lugares, manzana, estrato y amenaza alta
  │                       ├─ verde.pmtiles        árboles, parques, estructura ecológica y agua
  │                       ├─ capas.pmtiles        las cuatro amenazas del POT y la Línea 1 del Metro
  │                       ├─ equipamientos.json   los lugares por bloque, con su dirección revisada
  │                       └─ servicios.json       urgencias, vacunación y wifi (npm run servicios, directo de los servicios de mapas de las entidades)
  │
  ├─ npm run copias                la agenda cultural, una vez al día → muestras/copias/agenda.json (npm run copias:lugares arma el índice para ubicar los eventos)
  │
  ├─ npm run relieve               una consulta al modelo de terreno de IDECA → muestras/relieve/ (los cerros)
  │
  ├─ visor/                        una pantalla en el navegador, en computador y celular (MapLibre + PMTiles)     npm run visor
  │     └─ en vivo: lluvia y ríos (IDIGER), obras (SIMUR) y bicicletas compartidas, directo de la fuente y sin guardar
  │
  └─ mcp/servidor.ts               «Pregúntale a Bogotá», ocho herramientas de solo lectura   npm run pregunta
        ├─ src/lugares-ciudad.ts   los lugares por bloque, por manzana y cerca de un punto
        ├─ src/consultas.ts        la búsqueda en el catálogo
        └─ src/en-vivo/            buses de TransMilenio y sensores del IDIGER, leídos al momento y sin guardar
```

## Las piezas

| Pieza | Qué hace | Dónde |
| --- | --- | --- |
| Esquema del catálogo | Qué debe decir cada fuente: entidad, sistema, acceso, licencia, frecuencia, verificación y límites. Una ficha que no cumple no entra | `src/catalogo/esquema.ts` |
| Copia de la ciudad | El plan de capas, el manifiesto con huellas y la lectura por partes de la copia completa (NDJSON, un elemento por línea). `npm run ciudad` la baja con un tope de 6 GB para toda la carpeta | `src/ciudad/`, `scripts/bajar-ciudad.ts`, `catalogo/ciudad.json` |
| Contrato de la ciudad liviana | Versión 1.1. Qué trae cada uno de los cuatro archivos de toda Bogotá, sus nombres, sus capas, los bloques y tipos de lugares, el estrato y las amenazas de cada construcción, las capas que se encienden en el panel y el tope de 95 MB por archivo de teselas | `src/ciudad-liviana.ts` |
| Ciudad liviana | Arma los cuatro archivos desde la copia: corta las construcciones, lo verde y las capas de la ciudad en teselas vectoriales con un cortador y un escritor de PMTiles propios y pequeños, pega cada lugar a su construcción, le pone su manzana y revisa su dirección contra las placas de Catastro. A cada construcción le pone el estrato de su manzana según Planeación y las amenazas altas del POT en las que cae. Cada PMTiles lleva sus fuentes en los metadatos. Escribe también su `LEEME.md` y su `resumen.json`. Con `--solo-capas`, rehace solo `capas.pmtiles` | `scripts/ciudad-liviana.ts`, `scripts/ciudad-liviana/` |
| Edificios | Qué tiene adentro cada construcción: el uso de su lote según la tabla «Predios» de Catastro, en 12 grupos, y la regla para pegar un lugar a la construcción que contiene su punto o a la más cercana a 30 m o menos | `src/edificios.ts` |
| Relieve | Una consulta al modelo digital de terreno 2025 de IDECA, convertida en 121 teselas terrain-RGB con la altura relativa a la sabana. Cubre los cerros orientales de Usme a Torca con su otra ladera, y los del sur y el suroccidente (`-74.2, 4.4, -73.95, 4.88`). El PNG se escribe sin librerías | `src/relieve.ts`, `scripts/relieve.ts`, `muestras/relieve/` |
| Visor | Una pantalla: toda Bogotá en 3D, en gris, que abre en el Centro hacia Monserrate. En el celular (720 px o menos) el mapa ocupa toda la pantalla y el panel es una hoja de tres alturas con buscador y «Cerca de ti» (`visor/src/hoja.ts`); la ubicación se pide con permiso y se calcula en el teléfono (`visor/src/ubicacion.ts`). Tiene una parte «En vivo»: sus fuentes se piden y se leen en `visor/src/en-vivo-datos.ts` y se pintan en `visor/src/en-vivo-vista.ts`, más la agenda cultural copiada cada día. A la izquierda, los cinco bloques de lugares y sus tipos, cada uno con su interruptor, su cuenta, su fecha, su fuente y su licencia; lo encendido queda en el enlace (`?ver=`). Debajo, «Capas de la ciudad», todo apagado al abrir: el estrato (en escala viridis, con su leyenda de 0 a 6), el riesgo del POT (un interruptor por cada una de las cuatro amenazas, con las zonas por categoría y las construcciones en amenaza alta resaltadas) y la Línea 1 del Metro; las capas encendidas también quedan en el enlace (`?capas=`). Si el estrato o una amenaza pintan las construcciones, los bloques quedan solo como puntos, y la amenaza alta gana sobre el estrato. Lo verde y el agua van siempre encendidos. Al tocar un edificio o un punto sale su ficha, que dice también su estrato y en qué amenaza alta cae. Tiene lista alternativa al mapa, teclado, tema claro y oscuro, y pantallas desde 400 px | `visor/` |
| Lugares | Las preguntas del conector sobre los lugares: buscar por palabras, bloque y tipo; los de una manzana; los cercanos a un punto, en línea recta; y el resumen por bloque y tipo | `src/lugares-ciudad.ts` |
| Servicios y copias | `servicios.json` (82 urgencias, 308 puntos de vacunación y 588 de wifi gratis) lo arma `scripts/servicios.ts`, directo de los servicios de mapas de las entidades, sin teléfonos ni correos. La agenda cultural la copia `scripts/copias.ts` en `muestras/copias/agenda.json`, y `scripts/copias-lugares.ts` arma el índice para ubicar sus eventos | `scripts/servicios.ts`, `scripts/copias.ts`, `scripts/copias-lugares.ts`, `muestras/copias/` |
| Publicación | `.github/workflows/publicar-visor.yml` publica el visor en GitHub Pages con cada cambio en `main`; `.github/workflows/copias-diarias.yml` copia la agenda cada día a las 5:30 a. m. de Bogotá y vuelve a publicarlo | `.github/workflows/` |
| Conector | Ocho herramientas MCP de solo lectura, cada respuesta con su procedencia | `mcp/servidor.ts` |
| Frescura | Dice si un dato está en vivo, al día, atrasado, sin plazo o sin fecha, en una frase lista para pantalla | `src/frescura.ts` |
| En vivo | Buses de TransMilenio (GTFS Realtime) y sensores del Sistema de Alerta de Bogotá, con caché compartida y la regla de frescura | `src/en-vivo/` |
| Sistemas | Los siete sistemas, su pregunta y lo que el conector lee en vivo de cada uno | `src/sistemas.ts` |
| Vigilancia | Pregunta, con una petición liviana, si cada fuente del catálogo sigue respondiendo | `src/vigilancia.ts`, `scripts/vigilar-fuentes.ts` |

## Decisiones

- **El mismo lenguaje que Paradero.** TypeScript estricto, Zod para validar todo lo que entra, MapLibre para los mapas. Quien conoce Paradero puede leer este código sin cambiar de cabeza.
- **El catálogo es dato, no código.** Agregar una fuente es agregar un archivo JSON y correr `npm run check`.
- **Toda Bogotá cabe en el repositorio.** Cuatro archivos: `bogota.pmtiles` (81,0 MB), `verde.pmtiles` (18,1 MB), `capas.pmtiles` (1,9 MB) y `equipamientos.json` (2,0 MB), en megabytes de 1.000.000 de bytes. Lo verde va aparte porque con los edificios no cabría bajo el tope de 95 MB por archivo, y GitHub no acepta archivos de más de 100 MB. Las amenazas y el metro van en `capas.pmtiles`, que se puede rehacer solo (`npm run ciudad-liviana -- --solo-capas`).
- **Lo pesado se calcula una vez.** La copia completa de la ciudad vive en el disco de quien mantiene el repositorio, no en el repositorio: pesa gigas y se rehace desde las fuentes. Al repositorio llega solo lo liviano, con su huella.
- **El visor lee por pedazos.** Un PMTiles se lee por rangos: el visor pide solo las teselas que se ven, nunca el archivo entero. Por eso `npm run visor:construir` lo deja listo para cualquier servidor de archivos que acepte rangos.
- **Cuidar la fuente.** Si la entidad publica el archivo completo (construcciones, predios, árboles, placas), se pide ese archivo una vez; si no, el servicio por páginas, ordenado y con pausas, y se comprueba que llegaron todos los elementos. Si el archivo oficial ya está en el disco, no se pide de nuevo.
- **La dirección se revisa, no se supone.** Cada dirección se compara con las placas domiciliarias de Catastro del mismo lote o a 30 m o menos, y la ficha dice si casó, si no casó o si la fuente no la trae.
- **Sin nada externo en el visor.** La ciudad se dibuja con sus propios datos abiertos, servidos junto al visor. No hay mapas de terceros, llaves, cuentas ni rastreo. La política de seguridad de la página solo deja pedir a su propio origen y, para lo en vivo, a `app.sab.gov.co`, `sig.simur.gov.co` y `bogota.publicbikesystem.net`.
- **Lo en vivo, aparte y sin guardar.** Salen a internet el conector (los buses y los sensores) y la parte «En vivo» del visor (lluvia, ríos, obras y bicicletas, directo de la fuente y pidiendo toda la ciudad, no tu zona). En el conector, caché compartida de pocos segundos, como en Paradero, para que la fuente reciba las mismas consultas con una persona que con cien mil.

## Correr cada pieza

```bash
npm install
npm run check            # tipos, catálogo y pruebas
npm run probar           # solo las pruebas
npm run visor            # el visor; abre la dirección que muestra la terminal
npm run visor:construir  # el visor listo para un servidor de archivos, en visor/dist/
npm run pregunta         # arranca «Pregúntale a Bogotá» por la entrada estándar
npm run catalogo         # revisa el catálogo y reescribe docs/CATALOGO.md
npm run vigilar          # pregunta si cada fuente sigue respondiendo y reescribe docs/VIGILANCIA.md
npm run ciudad           # baja la copia completa de la ciudad a ciudad/ (pide permiso antes: es tráfico a servidores públicos)
npm run ciudad-liviana   # rehace los cuatro archivos de toda Bogotá desde la copia, sin tráfico (con -- --solo-capas, solo capas.pmtiles)
npm run servicios        # rehace servicios.json: urgencias, vacunación y wifi, directo de los servicios de mapas de las entidades
npm run copias           # copia la agenda cultural en muestras/copias/agenda.json (unas 50 páginas, con pausa; corre solo cada día)
npm run copias:lugares   # arma muestras/copias/lugares-conocidos.json, el índice para ubicar los eventos
npm run relieve          # pide el relieve de los cerros al servicio de IDECA (una consulta)
```
