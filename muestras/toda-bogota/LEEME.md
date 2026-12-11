# Toda Bogotá, liviana

Toda Bogotá en 3D en cuatro archivos, para que quien clone el repositorio la vea sin cuenta, sin llaves y sin bajar la copia completa de la ciudad. Los arma `npm run ciudad-liviana` (`scripts/ciudad-liviana.ts`) con la copia de la ciudad que baja `npm run ciudad`, y los lee el visor (`visor/`). El contrato entre los dos está en `src/ciudad-liviana.ts` (versión 1.4).

**No son datos en vivo.** Son una foto: las construcciones y los predios de Catastro de la versión 10.26 (publicada en noviembre de 2026), el censo del arbolado publicado en octubre de 2026, y los parques, la estructura ecológica, el agua, el estrato, las amenazas del POT, el trazado del metro, los lugares y sus direcciones bajados entre noviembre y diciembre de 2026. Este archivo se generó el 2026-12-11.

| Archivo | Qué es | Peso | Huella SHA-256 |
| --- | --- | --- | --- |
| `bogota.pmtiles` | Las 2.422.631 construcciones de Catastro en teselas vectoriales (PMTiles v3) | 81,0 MB | `c1f57e9de3abca06791b41cd94b6612644d8682a1098e9cf59f953cae11c940a` |
| `verde.pmtiles` | Los 1.472.670 árboles del Jardín Botánico, 5.311 parques del IDRD, 4.553 zonas de la estructura ecológica principal y 677 cuerpos de agua del Acueducto, en teselas vectoriales (PMTiles v3) | 18,1 MB | `f6b92d96148d1c26e9ede47c122d5119144f23ce12557828887aa4afc76458ba` |
| `capas.pmtiles` | Las cuatro amenazas del POT con su categoría y el trazado de la Línea 1 del Metro, las capas que se encienden en el panel, en teselas vectoriales (PMTiles v3) | 1,9 MB | `87f8cbf84c841856384411459605bb08b96ba7671a16acb65ba012bad15babeb` |
| `equipamientos.json` | 5.647 lugares de salud, educación, seguridad y emergencias, cultura y movilidad, con su tipo, su construcción, su manzana y su dirección revisada | 2,1 MB | `72c1b0aa8675762e5e224a595bdd3e83770e5d2d99069de4adb4cd0455175cff` |
| `resumen.json` | Las mismas cifras de este LEEME, para leerlas con un programa | — | — |

Los megabytes son de 1.000.000 de bytes.

## De dónde sale

| Fuente | Ficha del catálogo | Fecha | Cómo se tomó | Licencia |
| --- | --- | --- | --- | --- |
| Construcciones (Catastro) | `catastro-construccion` | publicada el 2026-11-04 | El archivo completo del portal de datos abiertos (versión 10.26) | Creative Commons Atribución 4.0 |
| Predios: uso de cada predio (Catastro) | `catastro-predios` | publicada el 2026-11-05 | El archivo completo del portal (versión 10.26): código de lote, uso y área | Creative Commons Atribución 4.0 |
| Manzanas catastrales | `catastro-manzana` | bajada el 2026-11-23 | El servicio de mapas, por páginas | Creative Commons Atribución 4.0 |
| Arbolado urbano (Jardín Botánico) | `jbb-arbolado-urbano` | publicado el 2026-10-27 | El archivo completo del portal: especie y altura | Creative Commons Atribución 4.0 |
| Parques (IDRD) | `idrd-parques` | bajada el 2026-11-23 | El servicio de mapas, por páginas: nombre y tipo | Creative Commons Atribución 4.0 |
| Estructura ecológica principal (POT) | `sdp-estructura-ecologica-principal` | bajada el 2026-11-23 | El servicio de mapas, por páginas: componente, categoría, elemento y nombre | Creative Commons Atribución 4.0 |
| Cuerpos de agua (Acueducto) | `eaab-cuerpos-de-agua` | bajada el 2026-11-23 | El servicio de mapas, por páginas: nombre y tipo (un código) | Creative Commons Atribución 4.0 |
| Estratificación por manzana (Planeación) | `sdp-estratificacion-manzana` | bajada el 2026-11-23 | El servicio de datos abiertos de Planeación, por páginas: solo el código de la manzana y su estrato, sin formas | Creative Commons Atribución 4.0 |
| Amenaza por inundación por desbordamiento (POT) | `pot-amenaza-inundacion-desbordamiento` | bajada el 2026-11-23 | El servicio de mapas del POT, por páginas: la categoría de la amenaza (y la clase de suelo), con los bordes simplificados a unos 3 m por el servidor | Creative Commons Atribución 4.0 |
| Amenaza por inundación por rompimiento de jarillón (POT) | `pot-amenaza-inundacion-rompimiento-jarillon` | bajada el 2026-11-23 | El servicio de mapas del POT, por páginas: la categoría de la amenaza (y la clase de suelo), con los bordes simplificados a unos 3 m por el servidor | Creative Commons Atribución 4.0 |
| Amenaza por movimiento en masa (POT) | `pot-amenaza-movimiento-masa-urbano` | bajada el 2026-11-23 | El servicio de mapas del POT, por páginas: la categoría de la amenaza (y la clase de suelo), con los bordes simplificados a unos 3 m por el servidor | Creative Commons Atribución 4.0 |
| Amenaza por incendio forestal (POT) | `pot-amenaza-incendio-forestal-urbano` | bajada el 2026-11-23 | El servicio de mapas del POT, por páginas: la categoría de la amenaza (y la clase de suelo), con los bordes simplificados a unos 3 m por el servidor | Creative Commons Atribución 4.0 |
| Trazado de la Línea 1 del Metro | `metro-linea1-trazado` | bajada el 2026-11-23 | El servicio de mapas de Catastro: la línea y su nombre | Creative Commons Atribución 4.0 |
| Instituciones prestadoras de salud | `sds-ips-salud` | bajada el 2026-11-23; la dirección, de las placas de Catastro | El servicio de mapas, por páginas: nombre, clase y naturaleza; la copia no trae dirección y la capa ya no responde, así que va la placa de Catastro de su predio | Creative Commons Atribución 4.0 |
| Colegios de Bogotá | `sed-colegios` | bajada el 2026-11-23; la dirección, el 2026-12-03 | El servicio de mapas, por páginas: nombre y tipo; la dirección se pidió aparte, sola | Creative Commons Atribución-CompartirIgual 4.0 |
| Estaciones de Policía (equipamientos de seguridad) | `scj-estaciones-policia` | bajada el 2026-11-23; la dirección, el 2026-12-03 | El servicio de mapas, por páginas: nombre y tipo; la dirección se pidió aparte, sola | Creative Commons Atribución-CompartirIgual 4.0 |
| Comandos de Atención Inmediata (CAI) | `scj-cai` | bajada el 2026-12-03; la dirección, el 2026-12-03 | El servicio de mapas, por páginas: nombre y tipo; la dirección se pidió aparte, sola | Creative Commons Atribución-CompartirIgual 4.0 |
| Estaciones de Bomberos | `bomberos-estaciones` | bajada el 2026-11-23; la dirección, el 2026-12-03 | El servicio de mapas, por páginas: nombre y tipo; la dirección se pidió aparte, sola | Creative Commons Atribución 4.0 |
| Equipamientos culturales del IDARTES | `idartes-equipamientos-culturales` | bajada el 2026-11-23; la dirección, el 2026-12-03 | El servicio de mapas, por páginas: nombre y tipo; la dirección se pidió aparte, sola | Creative Commons Atribución 4.0 |
| Estaciones troncales de TransMilenio | `transmilenio-estaciones-troncales` | bajada el 2026-11-23 | El servicio de mapas, por páginas: nombre y troncal o estado; la fuente no trae dirección | Creative Commons Atribución-CompartirIgual 4.0 |
| Estaciones de la Línea 1 del Metro de Bogotá | `metro-linea1-estaciones` | bajada el 2026-11-23 | El servicio de mapas, por páginas: nombre y troncal o estado; la fuente no trae dirección | Creative Commons Atribución 4.0 |
| Placas domiciliarias (Catastro) | `catastro-placa-domiciliaria` | publicada el 2026-11-05; bajada el 2026-12-03 | El archivo completo del portal (versión 10.26), una sola vez | Creative Commons Atribución 4.0 |

Cada archivo conserva la licencia de sus fuentes, no la del código. Casi todo es Creative Commons Atribución 4.0. Los colegios (Secretaría de Educación), las estaciones de policía y los CAI (Secretaría de Seguridad) y las estaciones de TransMilenio son Creative Commons Atribución-CompartirIgual 4.0: de ellos salen parte de las categorías `c` de las teselas y parte de `equipamientos.json`, así que quien reutilice esos dos archivos comparte lo derivado con esa misma licencia. `verde.pmtiles` y `capas.pmtiles` son todo Atribución 4.0. Cada PMTiles trae en sus metadatos la lista `fuentes` (ficha, nombre, día en que se bajó, licencia y dirección), que el visor muestra en «Fuentes y fechas».

Solo se pidió lo necesario. De los lugares, solo el nombre, el tipo y, aparte, el campo de dirección: nunca teléfonos ni correos (la capa de los CAI los trae, y no se piden). De los árboles, solo la especie y la altura. De la tabla «Predios», solo el código de lote, el código de uso y su área. De la estratificación, solo el código de la manzana y su estrato. Nada identifica a una persona. El estrato es una clasificación de los inmuebles de la manzana para cobrar los servicios públicos, no un dato de quienes viven allí: va como atributo de la manzana y no se cruza con datos de personas.

## `bogota.pmtiles`

Un solo archivo PMTiles v3 con teselas vectoriales (Mapbox Vector Tile 2.1, comprimidas con gzip) de los niveles 11 a 15, con una capa, `construcciones`. Más cerca del nivel 15, el visor amplía las del 15. Cada construcción lleva solo seis números y un código:

- `a`: la altura en metros, entera: los pisos sobre el suelo de Catastro (CONNPISOS) por 3, y como mínimo 3.
- `c`: las categorías de lugares como suma de bits: 1 salud, 2 educación, 4 seguridad y emergencias, 8 cultura, 16 movilidad. Ausente si no tiene ninguna.
- `u`: el grupo de uso principal de su lote según la tabla «Predios» de Catastro, como posición en `GRUPOS_DE_USO` de `src/edificios.ts` (0 vivienda, 1 comercio, 2 oficinas…). Ausente si su lote no casó con la tabla.
- `e`: solo en las que tienen un equipamiento: el id de la construcción (su línea en `construcciones.ndjson` de la copia de la ciudad, desde 1), para buscar sus equipamientos en `equipamientos.json` por el campo `edificio`.
- `m`: en todas las que caen en una manzana catastral: el código de la manzana (sector y manzana, 9 dígitos), el mismo del campo `manzana` de `equipamientos.json`, para que la ficha de cualquier construcción diga su manzana y liste lo que hay en ella. Es el código del lote de la construcción (los 9 primeros dígitos de LOTECODIGO) si está en la capa de manzanas de Catastro; si no, la manzana donde cae la construcción (el centro de su caja o, si ese queda afuera, uno de sus vértices).
- `s` (v1.1): el estrato de su manzana según la estratificación de la Secretaría de Planeación: de 1 a 6, o 0 si la manzana no tiene estrato asignado (por ejemplo, porque no es residencial). La manzana de Planeación es el código de Catastro sin su 7.º carácter (8 dígitos en vez de 9). Ausente si su manzana no casó con la tabla.
- `x` (v1.1): las amenazas del POT de categoría **alta** en las que cae la construcción, como suma de bits: 1 inundación por desbordamiento, 2 inundación por rompimiento de jarillón, 4 movimiento en masa, 8 incendio forestal. Se mira un solo punto de su huella: sobre la línea que cruza la mitad de su forma, el centro del tramo más ancho que queda adentro, así que el punto siempre cae dentro de la construcción. Ausente si no cae en ninguna amenaza alta.

De las 2.422.631 construcciones, 2.418.503 traen el uso de su lote y 4.434 tienen al menos un equipamiento. 2.400.075 tienen manzana, en 40.640 manzanas: 2.399.010 por el código de su lote y 1.065 por donde caen. Las otras 22.556 no caen en ninguna manzana de la capa y van sin `m`.

**El estrato.** La tabla de Planeación trae 43.765 manzanas. 2.360.463 construcciones casaron con un estrato (el 97,4 %), en 39.600 manzanas. 39.562 están en una manzana de Catastro que no aparece en la tabla, 50 en una manzana con un código que no tiene 9 dígitos (no se traduce) y 22.556 no tienen manzana: todas esas van sin `s`.

| Estrato | Construcciones |
| --- | --- |
| 0 (sin estrato asignado) | 31.478 |
| 1 | 249.926 |
| 2 | 991.093 |
| 3 | 848.326 |
| 4 | 145.379 |
| 5 | 59.512 |
| 6 | 34.749 |

**Las amenazas altas.** 229.249 construcciones caen en al menos una amenaza alta: 570 en inundación por desbordamiento, 198.428 en inundación por rompimiento de jarillón, 27.943 en movimiento en masa, 2.553 en incendio forestal. Una construcción puede estar en varias.

En el nivel 15 entran todas. Más lejos se quitan las pequeñas, que no alcanzan a verse; las que tienen un equipamiento entran siempre, y una construcción de 6 pisos o más entra con la cuarta parte del área mínima. Los bordes se simplifican menos de una unidad de la tesela (en el nivel 11, unos 5 m; en el 15, unos 15 cm). Una construcción con equipamiento tan pequeña que se deshace al redondear se dibuja como un cuadrito en su sitio.

| Nivel | Entran las de al menos | Construcciones | Teselas | Peso | La tesela más pesada |
| --- | --- | --- | --- | --- | --- |
| 11 | 200 m² | 90.094 | 14 | 1,4 MB | 1.130 KB |
| 12 | 100 m² | 251.983 | 33 | 4,4 MB | 1.153 KB |
| 13 | 60 m² | 639.835 | 80 | 11,6 MB | 1.101 KB |
| 14 | 20 m² | 1.324.148 | 230 | 23,4 MB | 643 KB |
| 15 | todas | 2.422.631 | 734 | 40,1 MB | 433 KB |

Lo escribe un escritor propio y pequeño de PMTiles v3 (`scripts/ciudad-liviana/pmtiles.ts`); `pruebas/ciudad-liviana.test.ts` lo lee de vuelta con la librería `pmtiles` y la tesela con `@mapbox/vector-tile`, la que usa MapLibre.

## `verde.pmtiles`

Un solo archivo PMTiles v3, como el de las construcciones, con cuatro capas. El visor lo muestra siempre: abre en el Centro en el nivel 15 e inclinado, y a lo lejos pide teselas de niveles más bajos, así que los árboles están desde el nivel 13 y los parques, la estructura ecológica y el agua desde el 11. Pesa 18,1 MB, lejos del tope de 95.

- `arboles`: cada árbol del censo del arbolado urbano del Jardín Botánico, como un punto, con `a` = su altura en metros, entera (la altura total de la fuente, redondeada, y al menos 1 m si la fuente dice más de 0). 1.472.667 traen altura y 3 no; la mayor es de 51 m. En el nivel 15 están todos. En los niveles más bajos se aligeran: en cada cuadrito queda solo el más alto (en el 13, cuadritos de unos 19 m de lado; en el 14, cuadritos de unos 4,8 m de lado).
- `parques`: los 5.311 parques del IDRD, con `n` = su nombre (5.311 lo traen) y `t` = su tipo (5.306), como «Parque vecinal» o «Parque de bolsillo».
- `estructura-ecologica`: las 4.553 zonas de la estructura ecológica principal del POT (Secretaría de Planeación), con `n` = su nombre (4.553) y `t` = su elemento según la fuente (4.553), como «Reservas Distritales de Humedal» o «Cuerpos de agua naturales». Casi todas son ríos, quebradas y lagunas del sistema hídrico.
- `agua` (v1.1): los 677 cuerpos de agua del Acueducto (según sus nombres, sobre todo lagunas, y también canales, ríos, lagos, humedales, quebradas y embalses, dibujados como polígonos), con `n` = su nombre (677 lo traen). No llevan `t`: la fuente da el tipo como un código (601: 76; 602: 88; 603: 454; 604: 24; 605: 10; 606: 21; 607: 4) y su tabla de valores no está en el catálogo ni en la copia de la ciudad, así que no se traduce.

Los tipos que la fuente escribe en mayúsculas («PARQUE VECINAL») van como frase («Parque vecinal»); los nombres van tal como los publica la fuente. Los bordes de los parques y de la estructura ecológica se simplifican igual que los de las construcciones.

| Nivel | Árboles | Pedazos de parque | Pedazos de estructura ecológica | Pedazos de agua | Teselas | Peso | La tesela más pesada |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 11 | 0 | 5.667 | 5.149 | 840 | 63 | 0,7 MB | 184 KB |
| 12 | 0 | 5.748 | 5.419 | 965 | 179 | 1,0 MB | 77 KB |
| 13 | 275.093 | 5.850 | 6.027 | 1.213 | 461 | 2,5 MB | 122 KB |
| 14 | 871.179 | 6.131 | 7.519 | 1.777 | 1.160 | 5,4 MB | 106 KB |
| 15 | 1.472.670 | 6.658 | 11.269 | 3.110 | 3.126 | 8,5 MB | 141 KB |

Un parque grande cae en varias teselas: por eso hay más pedazos que parques.

## `capas.pmtiles`

Un solo archivo PMTiles v3 (v1.1) con las capas que se encienden en el panel del visor y arrancan apagadas, de los niveles 11 a 15, con los bordes simplificados como los de lo verde. Pesa 1,9 MB.

- `amenaza-inundacion`: las zonas de amenaza por inundación por desbordamiento del POT, con `g` = su categoría (1 baja, 2 media, 3 alta).
- `amenaza-jarillon`: las zonas de amenaza por inundación por rompimiento de jarillón del POT, con `g` = su categoría (1 baja, 2 media, 3 alta).
- `amenaza-movimiento-masa`: las zonas de amenaza por movimiento en masa del POT, con `g` = su categoría (1 baja, 2 media, 3 alta).
- `amenaza-incendio`: las zonas de amenaza por incendio forestal del POT, con `g` = su categoría (1 baja, 2 media, 3 alta).
- `metro-linea-1`: el trazado de la Línea 1 del Metro, como línea, con `n` = su nombre según la fuente («EJE PRINCIPAL PRIMERA LINEA DEL METRO DE BOGOTÁ»).

La categoría sale de `CATEGORIZACION_AMENAZA`. Una zona con otro valor no entra al archivo: en incendio forestal la fuente trae un 13, que su ficha del catálogo describe como «Área no zonificable». En cada tesela, los pedazos de una misma categoría van juntos en un solo elemento.

| Amenaza | Zonas en la fuente | Baja (1) | Media (2) | Alta (3) | Fuera por otro valor | Polígonos |
| --- | --- | --- | --- | --- | --- | --- |
| Inundación por desbordamiento | 9 | 3 | 3 | 3 | 0 | 878 |
| Inundación por rompimiento de jarillón | 3 | 0 | 0 | 3 | 0 | 150 |
| Movimiento en masa | 8 | 4 | 2 | 2 | 0 | 3.442 |
| Incendio forestal | 8 | 2 | 2 | 2 | 2 (2 con 13) | 734 |

Cada zona de la fuente es un multipolígono (una categoría en una clase de suelo); sus polígonos se cortan uno por uno. El metro es una línea de 8.494 vértices.

| Nivel | Elementos de amenaza | Pedazos del metro | Teselas | Peso | La tesela más pesada |
| --- | --- | --- | --- | --- | --- |
| 11 | 46 | 2 | 5 | 0,2 MB | 102 KB |
| 12 | 94 | 4 | 13 | 0,3 MB | 117 KB |
| 13 | 202 | 7 | 35 | 0,4 MB | 54 KB |
| 14 | 453 | 12 | 108 | 0,5 MB | 22 KB |
| 15 | 1.139 | 26 | 371 | 0,6 MB | 8 KB |

## `equipamientos.json`

Versión 2. Cada lugar trae su bloque (`categoria`) y su tipo dentro del bloque (`subtipo`; la lista está en `SUBTIPOS` de `src/ciudad-liviana.ts`): el visor le da a cada uno su signo.

Cada lugar se pega con la regla del repositorio (`pegarEquipamiento` en `src/edificios.ts`): a la construcción que contiene su punto o, si no cae en ninguna, a la más cercana a 30 m o menos. Las estaciones de TransMilenio y del metro, en cambio, se pegan solo si su punto cae adentro de una construcción: una estación al lado de una casa no es esa casa. Las del metro son polígonos y se usa el centro de su caja. Si lo contienen varias (una torre sobre su plataforma), se queda con la más alta, que es la que se ve y se toca en 3D: pasó con 13. Si no hay ninguna tan cerca, queda suelto (`edificio`: null).

La manzana es el código del lote de su construcción (los 9 primeros dígitos de LOTECODIGO: sector y manzana), comprobado contra la capa de manzanas de Catastro: 5.260 casaron con una manzana de la capa que está a 30 m o menos del punto y 2 con una más lejana. En 76 el código del lote no está en la capa: esos, y los de una construcción sin código de lote, llevan la manzana donde cae su construcción, la misma `m` de las teselas (2). Los sueltos llevan la manzana que contiene su punto (59). 324 se quedaron sin manzana.

| Bloque | Lugares | Adentro | A 30 m o menos | Sueltos | Con manzana | Dirección: casa | No casa | Solo Catastro | Sin dato |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Salud | 3.059 | 2.128 | 846 | 85 | 2.990 | 0 | 0 | 3.001 | 58 |
| Educación | 2.211 | 911 | 1.256 | 44 | 2.119 | 1.662 | 547 | 0 | 2 |
| Seguridad y emergencias | 198 | 85 | 103 | 10 | 191 | 65 | 133 | 0 | 0 |
| Cultura | 11 | 4 | 5 | 2 | 9 | 7 | 4 | 0 | 0 |
| Movilidad | 168 | 1 | 0 | 167 | 14 | 0 | 0 | 0 | 168 |
| **Todos** | 5.647 | 3.129 | 2.210 | 308 | 5.323 | 1.734 | 684 | 3.001 | 228 |

Por tipo de lugar:

| Tipo (`subtipo`) | Lugares | Adentro | A 30 m o menos | Sueltos | Con manzana | Dirección: casa | No casa | Solo Catastro | Sin dato |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Instituciones de salud (IPS) (`ips`) | 3.059 | 2.128 | 846 | 85 | 2.990 | 0 | 0 | 3.001 | 58 |
| Sedes de colegio (`colegio`) | 2.211 | 911 | 1.256 | 44 | 2.119 | 1.662 | 547 | 0 | 2 |
| Estaciones de policía (`policia`) | 21 | 14 | 7 | 0 | 20 | 12 | 9 | 0 | 0 |
| CAI (`cai`) | 158 | 59 | 89 | 10 | 152 | 40 | 118 | 0 | 0 |
| Estaciones de bomberos (`bomberos`) | 19 | 12 | 7 | 0 | 19 | 13 | 6 | 0 | 0 |
| Equipamientos culturales (`cultural`) | 11 | 4 | 5 | 2 | 9 | 7 | 4 | 0 | 0 |
| Estaciones troncales de TransMilenio (`transmilenio`) | 152 | 1 | 0 | 151 | 12 | 0 | 0 | 0 | 152 |
| Estaciones de la Línea 1 del Metro (`metro`) | 16 | 0 | 0 | 16 | 2 | 0 | 0 | 0 | 16 |

### La revisión de la dirección

Las capas de lugares de la copia de la ciudad no traen dirección: se le volvió a pedir a cada servicio oficial solo ese campo, y se unió a cada equipamiento por su punto. Las placas domiciliarias de Catastro se bajaron una vez, completas, del portal de datos abiertos (1.804.263 placas de la versión publicada el 2026-11-05).

Las dos direcciones se llevan a una sola forma (`scripts/ciudad-liviana/direcciones.ts`): Calle, Cl y CL son CL; Carrera, Kr y Cra son KR; Avenida Calle y Avenida Carrera cuentan como calle y carrera del mismo número; #, No. y - separan; Bis y las letras se pegan a su número; Sur y Este van al final; la placa va sin ceros a la izquierda. Una «E» suelta puede ser la letra o Este, y se prueban las dos. Luego se compara con las placas del mismo lote y con las que están a 30 m o menos del punto:

- `casa`: una de esas placas dice lo mismo (1.558 con una placa del mismo lote y 176 con una a 30 m o menos). `direccion_catastro` trae esa placa: la vía (PDONVIAL) y el número (PDOTEXTO), con # y - para leerla.
- `no-casa`: la fuente trae dirección, pero ninguna placa cercana dice lo mismo. No quiere decir que esté mal: puede ser otra entrada del predio, una avenida con nombre («Avenida Chile») que no se traduce a número, una dirección escrita de otra forma o un cruce de vías. Casi todos los CAI quedan así: su dirección suele ser un cruce («KR 4 CL 187A»), no una placa. Se muestra con ese aviso.
- `solo-catastro` (v1.4): la fuente no publica dirección, así que no hay nada que revisar; `direccion_catastro` trae la placa de Catastro del predio y `direccion_fuente` va vacía. Es la placa del lote de su construcción (la más cercana al punto, si el lote tiene varias): 2.956; o, si el lote no tiene placa, la más cercana a 30 m o menos del punto: 45. Así quedan las IPS: la capa de donde salieron dejó de responder («Layer not found») en diciembre de 2026 y la copia que conserva el gemelo, del 23 de noviembre, no trae dirección. El visor lo dice: «Dirección según Catastro (la fuente no la publica)».
- `sin-dato`: no hay dirección. Las estaciones de TransMilenio y del metro quedan todas así: sus fuentes no publican dirección; tampoco 58 de salud, que no tienen placa en su lote ni a 30 m o menos.

## Límites

- La altura no es medida: son los pisos de Catastro por 3 m. Una construcción con 0 pisos queda de 3 m.
- Los paraderos del SITP no entran: son más de 7.000 puntos y llenarían el mapa. Quedan para después.
- La categoría sale de los puntos de lugares pegados a la construcción, no del uso de Catastro: tres ópticas en un centro comercial le dan «salud» a la construcción. El uso del lote va aparte, en `u`, para que el visor decida.
- No se extiende un equipamiento a las demás construcciones de su lote (la regla «mismo lote» no está en el contrato): en una sede con varias construcciones se pinta solo la que tiene el punto.
- No se pudo unir la dirección de 2 de colegios: su punto cambió entre la copia de la ciudad y el día en que se pidió la dirección. Quedan con `sin-dato`.
- Las placas del archivo (versión 10.26) no son la misma foto que el servicio de mapas (los límites de la ficha `catastro-placa-domiciliaria` dicen cuántas cuenta cada uno). Algunas placas no traen una dirección de la malla («MJ», «IN 8») y no se usan para comparar.
- La altura de los árboles es la que publica el Jardín Botánico en su censo; no se midió de nuevo.
- El estrato es el de la manzana, y lo llevan todas sus construcciones, también las que no son vivienda. La tabla del servicio de datos abiertos de Planeación trae 43.765 manzanas; la SDP publica otra versión en otro servidor con 44.260, según los límites de la ficha `sdp-estratificacion-manzana`.
- Las amenazas son del POT, a escala de ciudad: no sirven para decidir predio a predio (la de incendio forestal, por ejemplo, se capturó a escala 1:25.000 según su ficha). La de movimiento en masa y la de incendio forestal son las de suelo urbano y de expansión, como dicen sus fichas: el suelo rural no está. La amenaza por encharcamiento no está: la fuente solo se publica como un archivo de 1,56 GB.
- `x` mira un solo punto de cada construcción: una construcción grande que toca el borde de una zona puede quedar adentro o afuera según dónde caiga ese punto.
- El trazado del metro es el eje de la línea según la fuente; no dice en qué etapa de obra va cada tramo.
- La copia de la ciudad ordena cada capa de lugares por OBJECTID; si la entidad cambia su capa, los ids de `equipamientos.json` cambian con la próxima corrida. Lo mismo `e`: es la línea de la construcción en la copia de la ciudad.

Para renovarlos: `npm run ciudad` (una vez, con permiso de quien mantiene el repositorio), luego `npm run ciudad-liviana -- --bajar` (pide las direcciones y las placas que falten, una sola vez) y después `npm run ciudad-liviana` cada vez que se quiera rehacer sin tráfico.

Los datos son de quienes los publican: Catastro Distrital (UAECD), Jardín Botánico de Bogotá, IDRD, Secretaría Distrital de Planeación, Empresa de Acueducto y Alcantarillado de Bogotá, Secretaría Distrital de Salud, Secretaría de Educación del Distrito, Secretaría Distrital de Seguridad, Convivencia y Justicia, Bomberos de Bogotá, IDARTES, TRANSMILENIO S.A. y Empresa Metro de Bogotá.
