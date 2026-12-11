# Marco del gemelo: Bogotá por sistemas urbanos

Un gemelo digital no es un mapa con muchas capas. Es la ciudad entendida como un conjunto de **sistemas** que se tocan: el suelo y lo construido, los servicios que llegan a cada casa, la forma de moverse, el ambiente, los riesgos, los equipamientos y la gente. Este marco ordena el repositorio así, para que cada fuente nueva tenga un lugar y cada pregunta sepa qué sistemas cruza.

El marco es más grande que la versión 1.3. Aquí está, sistema por sistema, lo que la v1.3 cubre de verdad y lo que no.

## Niveles de madurez

Cada sistema puede avanzar por cinco niveles. Pasar de uno a otro tiene un criterio que se puede comprobar.

| Nivel | Qué significa | Para pasar a este nivel |
| --- | --- | --- |
| **1. Catálogo** | Se sabe qué datos existen y dónde | Una ficha verificada por fuente: entidad, acceso, licencia tal como la dice la ficha, frecuencia y límites |
| **2. Muestra** | Se ve en el mapa y se puede preguntar | Una capa fechada con su huella, sin datos de personas |
| **3. En vivo** | Muestra el estado de hoy | Conexión con la fuente, caché compartida de pocos segundos y la regla de frescura: nada viejo pasa por actual |
| **4. Cruces** | Responde preguntas que mezclan sistemas | Al menos una pregunta que cruza con otro sistema, con su prueba automática |
| **5. Escenarios** | Permite preguntar «qué pasaría si» | Un escenario con sus supuestos escritos y separados de los datos observados |

En la v1 la madurez no se calcula sola. Las versiones de prueba la calculaban contando las capas de sus zonas de muestra, y esas zonas ya no están en el repositorio. El cuadro de abajo dice lo que hay, sin ponerle número.

## Qué cubre la versión 1.3

Las fuentes de cada sistema, y cuántas están verificadas (responden y tienen la licencia confirmada en su ficha), salen de `npm run catalogo` en [`CATALOGO.md`](CATALOGO.md). Las cifras de lo que se ve salen de [`muestras/toda-bogota/LEEME.md`](../muestras/toda-bogota/LEEME.md).

| Sistema | Fuentes (verificadas) | En el visor | En el conector |
| --- | --- | --- | --- |
| Suelo y construcción | 12 (12) | Las construcciones de toda la ciudad en 3D, con su altura, su uso y su manzana; el relieve de los cerros | La manzana de cada lugar |
| Servicios públicos y redes | 7 (5) | El wifi gratis (588 puntos); los cortes de agua del Acueducto están en pausa | El wifi gratis, y de las redes solo el catálogo |
| Movilidad | 16 (13) | Las estaciones troncales de TransMilenio y las de la Línea 1 del Metro, y el trazado del metro para encender; en vivo, las obras y los desvíos vigentes y las bicicletas compartidas | Las mismas estaciones, y los buses de TransMilenio en vivo |
| Ambiente y estructura ecológica | 8 (7) | Los árboles, la estructura ecológica y los cuerpos de agua, siempre a la vista | Solo el catálogo |
| Riesgo | 7 (7) | Las cuatro amenazas del POT con su categoría, y las construcciones en amenaza alta, cada amenaza con su interruptor; en vivo, la lluvia y el nivel de quebradas y ríos | La lluvia y el nivel de las quebradas, en vivo |
| Equipamientos y espacio público | 7 (7) | Colegios, IPS, urgencias, puntos de vacunación, estaciones de policía, CAI, bomberos y cultura; los parques, siempre a la vista | Los mismos lugares, por bloque, por manzana y cerca de un punto |
| Población y economía | 4 (4) | El estrato de cada manzana según Planeación, pintado en sus construcciones, para encender | Solo el catálogo |

Los números de fuentes del cuadro son los de la v1.1: las ocho fichas nuevas de la v1.3 (urgencias, vacunación, wifi, obras, desvíos, bicicletas, agenda y cortes de agua) todavía no están contadas ahí; el catálogo, con sus 69 fuentes, está en [`CATALOGO.md`](CATALOGO.md).

En pocas palabras: la v1.3 cubre **equipamientos (con urgencias y vacunación), movilidad y ambiente en el visor**, sobre lo construido de toda la ciudad, con **el estrato y el riesgo del POT** para encender, y **lo en vivo**: la lluvia, los ríos, las obras y las bicicletas en el visor, y los buses y los sensores en el conector. De los servicios públicos solo está el wifi gratis; las redes se quedan, por ahora, en el catálogo, y los cortes de agua esperan a que el Acueducto publique datos abiertos.

## Los siete sistemas

### 1. Suelo y construcción

- **Preguntas:** ¿cómo es lo construido aquí? ¿qué tan alto? ¿qué permite construir el POT?
- **Fuentes:** `catastro-construccion`, `catastro-lote`, `catastro-predios`, `catastro-manzana`, `catastro-placa-domiciliaria`, `catastro-altura-media-manzana`, `ideca-mapa-referencia`, `ideca-modelo-digital-terreno-2025`, `pot-tratamiento-urbanistico`, `pot-areas-de-actividad`, `sdp-unidad-planeamiento-local` y `sdp-localidades`.
- **En la v1:** las 2.422.631 construcciones de Catastro en 3D. Cada una lleva su altura (los pisos de Catastro por 3 m, así que es aproximada), el uso principal de su lote según la tabla «Predios» (2.418.503 lo traen, en 12 grupos) y su manzana catastral (2.400.075, en 40.640 manzanas). El relieve de los cerros sale del modelo digital de terreno 2025 de IDECA. Las 1.804.263 placas domiciliarias de Catastro sirven para revisar la dirección de cada lugar.
- **No está:** el tratamiento urbanístico y las áreas de actividad del POT, las UPL y las localidades como capas del mapa.
- **Estándar:** CityJSON para los edificios en 3D. Lo que dibuja el visor equivale a un LOD1: la huella extruida, con la altura estimada como pisos × 3 m.

### 2. Servicios públicos y redes

- **Preguntas:** ¿qué redes pasan por esta cuadra? ¿dónde está la cesta o el contenedor más cercano? ¿qué redes quedan expuestas a una amenaza?
- **Fuentes:** `uaesp-alumbrado-por-upz`, `uaesp-cestas`, `uaesp-contenerizacion` y `uaesp-puntos-criticos-arrojo-clandestino` (Creative Commons Atribución-CompartirIgual), `eaab-alcantarillado-sanitario-pozos`, `sdp-red-gas-natural` y `sdp-estaciones-telecomunicacion`.
- **En la v1:** el catálogo y, desde la v1.3, el wifi gratis: 588 puntos de la Secretaría General (`sg-wifi-gratis`), con la dirección como la publica la fuente, sin revisar contra Catastro. Los cortes de agua programados del Acueducto (`eaab-cortes-programados`) están en pausa: su página responde a los programas con una verificación de robots y no intentamos saltarla; el gemelo no los muestra hasta que el Acueducto publique datos abiertos.
- **Límites:** los pozos de alcantarillado de la EAAB son de uso no comercial, y la red de gas y las estaciones de telecomunicaciones no declaran licencia: se quedan en el catálogo hasta aclararlo. Energía eléctrica no tiene ninguna red oficial abierta.
- **Cómo se llenaría lo que falta:** datos oficiales abiertos primero; donde la red oficial no esté abierta, OpenStreetMap, como hace Open Infrastructure Map, en capas propias, con la licencia de OpenStreetMap y diciendo siempre que no son la red oficial.
- **Nunca:** datos de clientes, consumos de un hogar ni nada que identifique a una persona.
- **Estándar:** los modelos de datos por sector de Smart Data Models (agua, alumbrado y residuos). Sus nombres exactos y su licencia están sin confirmar.

### 3. Movilidad

- **Preguntas:** ¿qué pasa por aquí? ¿qué tan conectado está este lugar? ¿dónde hay siniestros?
- **Fuentes (16):** TransMilenio (GTFS estático y en tiempo real, estaciones troncales, paraderos zonales, estaciones y pilonas de TransMiCable), Metro (trazado y estaciones de la Línea 1), Secretaría de Movilidad (siniestralidad, red semafórica, cicloparqueaderos, sensores de conteo de bicicletas y vehículos, velocidades), ciclorrutas de IDECA y red vial arterial del POT.
- **En la v1:** el bloque Movilidad del visor y del conector, con las 152 estaciones troncales de TransMilenio y las 16 de la Línea 1 del Metro. Sus fuentes no publican dirección. Desde la v1.1, el trazado de la Línea 1 del Metro se enciende en «Capas de la ciudad». Desde la v1.3, en la parte «En vivo» del visor van las obras, los cierres y los desvíos vigentes con plan de manejo de tránsito de la Secretaría de Movilidad (`sdm-pmt-vigentes` y `sdm-desvios-obra`, con «cerca» a 600 m o menos) y las estaciones de bicicletas compartidas con sus bicis y puestos libres (`tembici-bicis-compartidas`); no declaran licencia, y falta confirmarla con la Secretaría de Movilidad. En el conector, los buses de TransMilenio en vivo (`buses_en_vivo`), con la regla de Paradero: un reporte de más de cinco minutos no se presenta como en vivo ([`EN_VIVO.md`](EN_VIVO.md)).
- **No está:** los paraderos del SITP (son más de 7.000 puntos y llenarían el mapa; está pendiente cómo mostrarlos), las ciclorrutas y los buses en vivo en el visor (TransMilenio no deja que una página lea su feed).
- **Límite:** la siniestralidad describe a personas lesionadas: se queda en el catálogo.
- **Estándar:** GTFS y GTFS-Realtime.

### 4. Ambiente y estructura ecológica

- **Preguntas:** ¿cuánto verde hay? ¿cuántos árboles? ¿por dónde corre el agua?
- **Fuentes:** `jbb-arbolado-urbano`, `sdp-estructura-ecologica-principal`, `eaab-cuerpos-de-agua`, `eaab-corrientes-de-agua`, `sda-mapa-ruido-diurno-ordinario`, `sda-estaciones-calidad-aire`, `ideam-sisaire-calidad-aire` y `rmcab-datos-calidad-aire`.
- **En la v1:** lo verde va siempre encendido en el visor: los 1.472.670 árboles del censo del Jardín Botánico, con su altura, y las 4.553 zonas de la estructura ecológica principal del POT, casi todas ríos, quebradas y lagunas. Los parques del IDRD se ven con ellos (su ficha es del sistema de equipamientos). Desde la v1.1, también los 677 cuerpos de agua del Acueducto; su tipo viene en un código sin tabla, así que no se muestra.
- **No está:** el ruido y la calidad del aire (ni en vivo ni guardada).
- **Estándar:** OGC SensorThings para las mediciones en vivo; Smart Data Models para la calidad del aire.

### 5. Riesgo

- **Preguntas:** ¿qué amenaza hay aquí? ¿qué queda expuesto? ¿está lloviendo o subiendo una quebrada ahora?
- **Fuentes:** amenaza por movimiento en masa, por inundación por desbordamiento, por rompimiento de jarillón, por incendio forestal y por encharcamiento (POT, Decreto 555 de 2021), zonas de respuesta sísmica del IDIGER y los sensores del Sistema de Alerta de Bogotá.
- **En la v1:** desde la v1.1, en el visor, las cuatro amenazas del POT (inundación por desbordamiento, rompimiento de jarillón, movimiento en masa e incendio forestal) con su categoría baja, media o alta, cada una con su interruptor en «Capas de la ciudad», y las construcciones que caen en una amenaza alta resaltadas: 229.249 en alguna (570 por inundación, 198.428 por jarillón, 27.943 por movimiento en masa y 2.553 por incendio forestal). En el conector, y desde la v1.3 también en la parte «En vivo» del visor, la lluvia y el nivel de las quebradas y ríos (`sensores_en_vivo`); los niveles van sin color de alerta, porque el IDIGER no publica cómo leer sus umbrales. Por la licencia no comercial de la ficha de lluvia minutal, el gemelo los lee al momento, dice su licencia y no los guarda ni los redistribuye.
- **No está:** la amenaza por encharcamiento y la respuesta sísmica en el visor.
- **Límites:** la amenaza por encharcamiento solo se publica como un archivo de 1,56 GB que no se bajó. El gemelo no dice qué tan peligrosa es cada zona sísmica.
- **Estándar:** OGC SensorThings para los sensores.

### 6. Equipamientos y espacio público

- **Preguntas:** ¿qué hay aquí? ¿qué tan cerca queda un colegio, un centro de salud o un parque?
- **Fuentes:** `sed-colegios`, `sds-ips-salud`, `sds-ips-urgencias`, `sds-ips-vacunacion`, `scj-estaciones-policia`, `scj-cai`, `bomberos-estaciones`, `idartes-equipamientos-culturales` e `idrd-parques`.
- **En la v1:** el corazón del visor y del conector. Los bloques Educación (2.211 colegios), Salud (3.059 IPS y, desde la v1.3, 82 urgencias y 308 puntos de vacunación de la Secretaría de Salud, con la dirección sin revisar contra Catastro), Seguridad y emergencias (21 estaciones de policía, 158 CAI y 19 estaciones de bomberos) y Cultura (11 equipamientos culturales), con su nombre oficial, su construcción, su manzana y su dirección revisada contra las placas de Catastro. Los 5.311 parques del IDRD se ven siempre, con su nombre y su tipo.
- **No está:** la dirección de las IPS (su servicio respondió con error el día en que se pidió), los parques como lugares que se buscan y se tocan, las bibliotecas, el deporte y el cuidado, y las distancias por las calles.
- **Límite:** colegios, salud y CAI traen teléfonos y correos en la fuente; no se bajan.

### 7. Población y economía

- **Preguntas:** ¿cuánta gente vive aquí? ¿cómo es el estrato de las manzanas? ¿qué actividad económica hay?
- **Fuentes:** `dane-mgn-manzana-censal` (Censo 2018 por manzana), `sdp-proyecciones-poblacion` (por UPZ), `sdp-estratificacion-manzana` y `sdde-dinamica-empresarial`.
- **En la v1:** desde la v1.1, el estrato socioeconómico de cada manzana según Planeación, pintado en sus construcciones al encenderlo en «Capas de la ciudad». Lo traen 2.360.463 construcciones (97,4 %), en 39.600 manzanas; el 0 quiere decir sin estrato asignado. Lo demás, solo en el catálogo.
- **Regla:** si llega al mapa, solo cifras agregadas por manzana, UPL o localidad; nunca datos de personas.

## Cruces que ya hace la v1

El valor de un gemelo aparece cuando dos sistemas se cruzan. Estos cruces corren en `scripts/ciudad-liviana.ts`, cuando se arman los archivos, y se leen en el visor y en el conector (el estrato y el riesgo, por ahora solo en el visor).

| Pregunta | Sistemas | Cómo |
| --- | --- | --- |
| ¿Qué funciona en esta construcción? | Suelo × Equipamientos | Cada lugar se pega a la construcción que contiene su punto o, si no cae en ninguna, a la más cercana a 30 m o menos (`pegarEquipamiento` en `src/edificios.ts`). Las estaciones de TransMilenio y del metro, solo si caen adentro. 4.434 construcciones tienen al menos un lugar |
| ¿Qué hay en esta manzana y en las vecinas? | Suelo × Equipamientos × Movilidad | Cada lugar lleva el código de su manzana catastral. El visor lista los de la misma manzana y los que quedan a 250 m o menos; el conector, los de una manzana (`lugares_en_manzana`) |
| ¿Esta dirección es la de Catastro? | Equipamientos × Suelo | La dirección de la fuente se compara con las placas de Catastro del mismo lote o a 30 m o menos: 1.734 casan, 684 no casan y 3.229 no tienen dirección para revisar |
| ¿Qué hay cerca de este punto? | Equipamientos × Movilidad | `lugares_cerca` en el conector, en línea recta, no por calles |
| ¿Esta construcción está en una amenaza alta del POT? | Suelo × Riesgo | Desde la v1.1, cada construcción lleva las amenazas altas en las que cae, mirando un punto que siempre queda dentro de su huella. 229.249 caen en alguna |
| ¿Qué estrato tiene esta construcción? | Suelo × Población | Desde la v1.1, cada construcción lleva el estrato de su manzana según Planeación. Lo traen 2.360.463 (97,4 %) |

## Cruces que faltan

| Pregunta | Sistemas | Qué hace falta |
| --- | --- | --- |
| ¿Qué tan lejos queda el paradero más cercano de cada manzana? | Suelo × Movilidad | Los paraderos del SITP en el gemelo |
| ¿Qué tan lejos queda la salud, el colegio y el parque, caminando? | Suelo × Equipamientos | Distancias por las calles (urbanity y city2graph son las referencias) |
| ¿Cuánto verde y cuántos árboles hay por persona? | Ambiente × Población | La población por manzana en el gemelo |
| ¿Qué redes de servicios pasan por zonas de amenaza? | Servicios × Riesgo | Las redes de agua, gas y energía no están abiertas como capas |
| ¿Cómo cambia la ciudad alrededor de la Línea 1 del Metro? | Suelo × Movilidad | Nivel 5: un escenario con supuestos escritos |

## Estándares

| Estándar | Para qué | Estado |
| --- | --- | --- |
| WGS 84 | Las coordenadas de los lugares y de las teselas | En uso |
| PMTiles v3 y Mapbox Vector Tile 2.1 | Toda Bogotá en teselas vectoriales, en un archivo que se lee por pedazos | En uso |
| Terrain-RGB | El relieve de los cerros | En uso |
| GTFS-Realtime | Los buses de TransMilenio en vivo | En uso en el conector |
| GBFS | Las bicicletas compartidas en vivo | En uso en el visor |
| GTFS | Transporte público | En el catálogo |
| CityJSON | Edificios en 3D con niveles de detalle | Referencia; especificación CC0 |
| OGC SensorThings API | Sensores en vivo (lluvia, nivel, aire) | Referencia; licencia sin confirmar |
| Smart Data Models (FIWARE) | Modelos de datos por sector, sobre todo servicios públicos | Referencia; licencia sin confirmar |
| Model Context Protocol | «Pregúntale a Bogotá» | En uso |

## Referencias del atlas de repositorios

Repositorios que sirven para pensar cómo hacer mejor el gemelo, no necesariamente para meterlos en la app. Licencia y actividad revisadas en GitHub el 22 nov 2026.

| Repositorio | Licencia | Qué aporta al método |
| --- | --- | --- |
| openinframap/openinframap | BSD-3-Clause | Cómo mostrar redes de energía, telecomunicaciones, agua y gas desde OpenStreetMap |
| winstonyym/urbanity | MIT | La ciudad como redes, para medir cercanía y complejidad urbana |
| c2g-dev/city2graph | BSD-3-Clause | Convertir datos urbanos en grafos para analizar conexiones |
| arktwin/arktwin | Apache-2.0 | Mensajería para conectar simuladores con gemelos urbanos (nivel 5) |
| le5le-com/meta2d.js | MIT | Esquemas en vivo de redes, al estilo de una sala de control |
| WHU-USI3DV/SpatialLLM | MIT | Investigación sobre razonamiento espacial urbano con modelos de lenguaje |
| datagouv/datagouv-mcp | MIT | Un conector de IA para todo un portal de datos abiertos (el de Francia) |
| duckdb/duckdb-wasm | MIT | Consultas que cruzan sistemas dentro del navegador |
| visgl/deck.gl | MIT | Capas pesadas y animadas sobre el mismo mapa |
| motis-project/motis | MIT | Rutas multimodales con GTFS |
| maplibre/martin | Apache-2.0 | Servir teselas desde un servidor, si algún día un archivo no alcanza |

Solo para leer, no para adoptar: ThingsBoard (licencia sin confirmar) y Awesome Urban LLM Agents (sin licencia).

## Reglas que valen para todos los sistemas

1. Cada dato dice de dónde viene, bajo qué licencia y qué tan fresco está.
2. Nada de datos personales. Lo social va agregado.
3. Lo que no está verificado se dice, en «Límites» o en el texto.
4. Se cuida la fuente: el archivo completo una sola vez o, si no lo hay, por páginas y con pausas.
5. Las capas de OpenStreetMap o de otra fuente no oficial dicen que no son la fuente oficial.

## Cómo crece el marco

- **Cada ficha declara su `sistema`,** y el esquema lo valida. Una fuente nueva entra al catálogo y, cuando llega al visor o al conector, a este documento.
- **Lo que sigue** está en [`HOJA_DE_RUTA.md`](HOJA_DE_RUTA.md).
