# Gemelo de Bogotá

**La ciudad, en datos, como es.** Toda Bogotá en 3D, abierta y liviana, en el computador y en el celular: cada construcción de Catastro, con el estrato de su manzana; los colegios, la salud (con las urgencias y los puntos de vacunación), la seguridad y las emergencias, la movilidad, la cultura y el wifi gratis, con su nombre oficial; el riesgo del POT y la Línea 1 del Metro para encender cuando quieras; los árboles, los parques y el agua siempre a la vista. En el celular, «Cerca de ti» te dice qué tienes más cerca. Y una parte «En vivo» con la lluvia, los ríos, las obras en las vías y las bicicletas compartidas, leída al momento de la fuente oficial. Y un conector para que los asistentes de IA le pregunten a la ciudad citando de dónde sale cada dato.

**[Míralo en la web](https://estado-x.github.io/gemelo-bogota/)**, sin instalar nada.

Versión 1.4 · Bien público digital propuesto · Datos abiertos de Bogotá · Licencia MIT · Propuesta de Estado X para Croma · no es un producto de Croma.

![Toda Bogotá en gris desde el Centro hacia Monserrate, con los lugares como puntos de color por bloque y el panel de bloques a la izquierda](docs/v1-inicio.jpg)

<sub>Así abre el visor: el Centro hacia Monserrate, con los bloques encendidos (la imagen es de la versión 1.0). Datos abiertos de Catastro, IDECA, el Jardín Botánico, el IDRD, la Secretaría de Educación, la Secretaría de Salud, la Secretaría de Seguridad, Bomberos, TransMilenio y el Metro de Bogotá. Copia fechada: lo único que se lee en vivo es lo de la sección «En vivo».</sub>

## Un bien común, para el Estado y para la gente

Estado X propone el gemelo como un bien público digital: una herramienta abierta, hecha con datos públicos, que le pertenece a todos. Lo preparó sobre los principios y la identidad de [Paradero](https://github.com/croma-labs/paradero), y se lo presenta a Croma. Si entra a los bienes públicos digitales de Croma lo decide Croma.

**Se pone a disposición de la Alcaldía de Bogotá y de las entidades del Distrito** que publican los datos que usa (Catastro e IDECA, el IDIGER, TransMilenio y las demás) para que lo adopten, lo publiquen con su nombre, lo mantengan y lo mejoren. Sin costo y sin condiciones: la licencia MIT ya lo permite. Quién acompaña la entrega a una entidad, y cómo, se decide con Croma.

Bogotá ya publica casi todo lo que hace falta para verse entera. Lo que falta es juntarlo con cuidado, en un lugar que cualquiera pueda abrir, y decir siempre de dónde sale cada cosa.

La propuesta la preparó Juan Camilo Pérez Cuervo, Head de Alianzas y Proyectos Estratégicos de Estado X. «Gemelo de Bogotá» es un nombre de trabajo.

## Por qué

Bogotá publica datos abiertos sobre casi cada pedazo de la ciudad: Catastro, el mapa de referencia, el Plan de Ordenamiento, el arbolado, los parques, los colegios, la salud, la seguridad, TransMilenio y los sensores del IDIGER. Pero cada entidad los publica a su manera, no siempre dice su licencia ni qué tan frescos están, y quien quiere cruzarlos empieza de cero cada vez.

Paradero demostró que con datos abiertos y cuidado se puede hacer una herramienta pública tan buena como la mejor privada. Este repositorio lleva esa idea a toda la ciudad: abres una pantalla, tocas un edificio y sabes qué es, qué funciona ahí y qué hay en su manzana, con la fuente de cada cosa.

La visión completa está en [`docs/VISION.md`](docs/VISION.md), y el marco de los siete sistemas urbanos, con lo que cubre esta versión y lo que no, en [`docs/MARCO.md`](docs/MARCO.md).

## Lo que prometemos

- **Sin cuenta.** Lo clonas, lo instalas y lo abres. Nadie te pide correo ni contraseña, ni en el visor ni en el conector.
- **Sin publicidad, nunca.**
- **Sin rastreo.** El visor no carga analítica ni mapas de terceros: la ciudad se dibuja con sus propios datos. Lo único que sale a internet son las consultas en vivo (en el visor, la lluvia, los ríos, las obras y las bicicletas; en el conector, los buses y los sensores), y van directo a la fuente oficial. A esas fuentes se les pide toda la ciudad, no tu zona: lo cercano se calcula en tu teléfono, así que no saben dónde estás.
- **Honestidad con el dato.** Cada lugar dice de dónde viene, bajo qué licencia y de qué fecha es. Cada dirección dice si casó con una placa de Catastro, si no casó o si la fuente no la trae. Una copia fechada nunca se presenta como dato en vivo (la agenda cultural, que se copia una vez al día, lo dice en su título), y un bus con un reporte de más de cinco minutos no pasa por actual.
- **Sin datos personales.** El gemelo es de la ciudad, no de la gente. Las fuentes que traen teléfonos o correos de contacto se bajan sin ellos.
- **Para todas las personas.** Español claro, como hablaría un vecino, lista alternativa al mapa, teclado, tema claro y oscuro, y pantallas desde 400 px. La meta es WCAG 2.2 AA, como pide la Resolución 1519 de 2020 a los servicios digitales del Estado. Todavía no la hemos medido, así que no decimos que se cumple.
- **Cuida tus datos.** Toda Bogotá cabe en cuatro archivos dentro del repositorio (más `servicios.json`, con las urgencias, la vacunación y el wifi), y el visor los lee por pedazos, solo lo que se ve. No hace falta bajar la copia completa de la ciudad para verla.
- **Cuida la fuente.** Si la entidad publica el archivo completo, se pide ese archivo una vez; si no, por páginas y con pausas.

## Estándar de Bienes Públicos Digitales

El gemelo se construye para cumplir los nueve indicadores del [Digital Public Goods Standard](https://digitalpublicgoods.net/standard/), como Paradero. Postularlo al registro de la Digital Public Goods Alliance lo decide Croma.

| Indicador | Cómo lo cumple |
| --- | --- |
| 1. Relevancia para los ODS | ODS 11, ciudades sostenibles (metas 11.2, 11.3, 11.6 y 11.7), y ODS 16.10, acceso a la información |
| 2. Licencia abierta | [MIT](LICENSE) |
| 3. Propiedad clara | Estado X y quienes contribuyen, declarado en la licencia. La gobernanza si Croma o una entidad lo adopta está por decidir |
| 4. Independencia de plataforma | TypeScript, MapLibre y PMTiles. Sin mapas de terceros, sin llaves ni cuentas |
| 5. Documentación | Este README, [`docs/`](docs/), [`AGENTS.md`](AGENTS.md), [`CONTRIBUTING.md`](CONTRIBUTING.md) y [`llms.txt`](llms.txt) |
| 6. Extracción de datos | Toda Bogotá en PMTiles y JSON, el catálogo en JSON y en DCAT-AP 3.0.1, el perfil europeo de catálogos de datos abiertos ([`catalogo/dcat-ap.jsonld`](catalogo/dcat-ap.jsonld)), y el conector responde JSON |
| 7. Privacidad y ley | No recolecta ni cruza datos personales. Pensado para la Ley 1581 de 2012 |
| 8. Estándares | WGS 84, PMTiles, Mapbox Vector Tiles, DCAT-AP 3.0.1 con los vocabularios de la Unión Europea, Model Context Protocol y la meta de WCAG 2.2 AA, todavía por medir |
| 9. No hacer daño | Sin anuncios, sin rastreo, sin datos personales y sin presentar datos viejos como actuales. Reporte privado de seguridad ([`SECURITY.md`](SECURITY.md)) y [código de conducta](CODE_OF_CONDUCT.md) |

Dónde está cada indicador hoy y qué falta antes de postular: [`docs/ESTANDAR_DPG.md`](docs/ESTANDAR_DPG.md).

## Correrlo

Para solo mirarlo no hace falta instalar nada: está en **https://estado-x.github.io/gemelo-bogota/**. Tu navegador lee la ciudad por pedazos, solo la parte que estás mirando.

Para correrlo en tu computador necesitas [Node.js](https://nodejs.org) 22 o más nuevo y git. El repositorio pesa unos 100 MB, casi todo la ciudad.

```bash
git clone https://github.com/Estado-X/gemelo-bogota
cd gemelo-bogota
npm install
npm run visor      # toda Bogotá en 3D: abre la dirección que muestra la terminal
```

El visor abre en el Centro, hacia Monserrate, con toda la ciudad en gris y los lugares encendidos como puntos de color, cada uno con el signo de su tipo. Los árboles, los parques, la estructura ecológica y el agua están siempre a la vista. En el panel de la izquierda apagas o enciendes cada bloque o cada tipo; al encender un bloque, también se pintan sus edificios. Más abajo, en «Capas de la ciudad», enciendes el estrato, el riesgo del POT y la Línea 1 del Metro. Toca un edificio o un punto y verás su ficha.

En el celular (pantallas de 720 px o menos) es la misma página: el mapa ocupa toda la pantalla y lo del panel va en una hoja que subes desde abajo, en tres alturas. Trae un buscador de lugares y, primero, «Cerca de ti»: el lugar más cercano de cada grupo que tengas encendido, con su distancia y su dirección, y un «Ver más». Después va lo mismo del panel y la ficha del edificio. Si das permiso, abre donde estás; fuera de Bogotá o sin permiso, abre en el Centro. Tu ubicación no sale del teléfono: no se guarda, no va en el enlace y no se manda a ningún lado. Flotan cuatro botones: mi ubicación, acercar y alejar, y norte. Tocar un edificio o un punto abre su ficha.

![La ficha de un colegio: altura, pisos, uso de Catastro y manzana de la construcción, lo que funciona ahí con su dirección revisada, y los lugares cercanos](docs/v1-ficha.jpg)

| Bloque | Tipos | Lugares |
| --- | --- | --- |
| Educación | Colegios | 2.211 |
| Salud | Instituciones prestadoras de salud (IPS) · urgencias · puntos de vacunación | 3.059 · 82 · 308 |
| Seguridad y emergencias | Estaciones de policía, CAI y estaciones de bomberos | 21 · 158 · 19 |
| Movilidad | Estaciones troncales de TransMilenio y estaciones del metro | 152 · 16 |
| Cultura | Equipamientos culturales | 11 |
| Servicios | Puntos de wifi gratis | 588 |
| Siempre a la vista | Árboles, parques, estructura ecológica y cuerpos de agua | 1.472.670 · 5.311 · 4.553 · 677 |

La capa de donde salieron las IPS ya no responde, y la copia que conserva el gemelo no trae dirección: 3.001 de las 3.059 llevan la placa de Catastro de su predio, y su ficha lo dice («Dirección según Catastro, la fuente no la publica»); 58 van sin dirección porque no hay placa en su lote ni a 30 m o menos. Las urgencias (82, Secretaría de Salud), los puntos de vacunación (308, Secretaría de Salud) y el wifi gratis (588, Secretaría General) llegan con la dirección como la publica cada fuente, sin revisar contra las placas de Catastro, y sin teléfonos ni correos. Son 6.625 lugares en total (5.647 más 978).

**En vivo.** El visor tiene una sección «En vivo» (una pastilla «En vivo · …» arriba, y una sección en la hoja o en el panel) que lee, al momento y directo de cada fuente oficial, sin guardar nada: la lluvia y el nivel de quebradas y ríos del Sistema de Alerta de Bogotá del IDIGER; las obras, los cierres y los desvíos vigentes con plan de manejo de tránsito de la Secretaría de Movilidad (SIMUR), dibujados en el mapa con líneas punteadas, y «cerca» quiere decir a 600 m o menos; y las estaciones de bicicletas compartidas, con bicis y puestos libres. A las fuentes se les pide toda la ciudad, no tu zona: lo cercano se calcula en tu teléfono, así que no saben dónde estás. Si una fuente no responde, la sección lo dice. Arranca sin esperar al mapa, así que funciona aunque el mapa 3D no se pueda dibujar. La lluvia minutal del IDIGER es de uso no comercial (CC BY-NC 4.0): se muestra y nunca se guarda; los niveles de los ríos van sin color de alerta, porque el IDIGER no publica cómo leer sus umbrales.

**Agenda cultural.** bogota.gov.co publica la agenda solo como páginas web, así que `npm run copias` la lee una vez al día (unas 50 páginas, con un segundo de pausa y el agente `GemeloDeBogota/1.3`) y escribe `muestras/copias/agenda.json`; un flujo de GitHub lo corre todos los días a las 5:30 a. m. de Bogotá y vuelve a publicar el visor. Los eventos se ubican con un índice pequeño sacado de la copia de la ciudad (`npm run copias:lugares`): el 10 de diciembre de 2026 se ubicaron 23 de 44. El visor muestra «Agenda cultural cerca» (a 3 km o menos) dentro de la parte en vivo, rotulada como copia diaria, no como dato en vivo. El sitio no declara licencia: cada evento enlaza a su página.

Los cortes de agua del Acueducto están en pausa: su página responde a los programas con una verificación de robots y no intentamos saltarla. El gemelo no los muestra hasta que el Acueducto publique datos abiertos; se está preparando una solicitud.

**Capas de la ciudad.** Debajo de los bloques, en el mismo panel, hay capas que abren apagadas y enciendes cuando las necesitas:

| Capa | Qué muestra | Cifras |
| --- | --- | --- |
| Estrato | Cada construcción con el estrato socioeconómico de su manzana según Planeación, de 0 a 6. El 0 quiere decir sin estrato asignado | 2.360.463 construcciones con estrato (97,4 %), en 39.600 manzanas |
| Riesgo del POT | Las cuatro amenazas del POT, cada una con su interruptor: inundación por desbordamiento, rompimiento de jarillón, movimiento en masa e incendio forestal. Pinta las zonas por categoría (baja, media y alta) y resalta las construcciones en amenaza alta | 229.249 construcciones en alguna amenaza alta: 570 por inundación, 198.428 por jarillón, 27.943 por movimiento en masa y 2.553 por incendio forestal |
| Línea 1 del Metro | El trazado de la línea sobre la ciudad | — |

Cuando el estrato o una amenaza pintan las construcciones, los bloques quedan solo como puntos, y la amenaza alta gana sobre el estrato. La ficha de cada construcción dice su estrato y en qué amenaza alta cae, con su fuente, y el enlace guarda las capas encendidas (`?capas=estrato,inundacion,metro`). La amenaza por encharcamiento no está: su fuente solo se publica como un archivo de 1,56 GB.

El detalle de cada cifra, y cómo casó cada dirección con las placas de Catastro, está en [`muestras/toda-bogota/LEEME.md`](muestras/toda-bogota/LEEME.md).

**Pregúntale a Bogotá**, el conector para asistentes de IA, viene listo en [`.mcp.json`](.mcp.json): abre el repositorio en Claude Code y apruébalo. Para Claude en el escritorio, Codex, Gemini CLI, Cursor o VS Code, el paso a paso está en [`docs/OTRAS_IA.md`](docs/OTRAS_IA.md). Para arrancarlo a mano:

```bash
npm run pregunta   # habla por la entrada estándar, como lo espera un cliente MCP
```

Antes de proponer un cambio: `npm run check` (tipos, catálogo y pruebas).

## Cómo funciona

```
Datos abiertos de Bogotá (Catastro, IDECA, Jardín Botánico, IDRD, Planeación, Acueducto, Secretarías, TransMilenio…)
  └─ catalogo/fuentes/*.json        una ficha verificada por fuente, con su licencia y su frescura
       ├─ npm run dcat               el catálogo en DCAT-AP 3.0.1, el perfil europeo → catalogo/dcat-ap.jsonld
       └─ npm run ciudad             la copia completa de la ciudad, una vez, fuera del repositorio
            └─ npm run ciudad-liviana  → muestras/toda-bogota/
                  ├─ bogota.pmtiles       las 2.422.631 construcciones, con altura, uso, manzana, estrato y amenaza alta
                  ├─ verde.pmtiles        árboles, parques, estructura ecológica y agua, siempre a la vista
                  ├─ capas.pmtiles        las cuatro amenazas del POT y la Línea 1 del Metro, para encender
                  ├─ equipamientos.json   los lugares por bloque, con su dirección revisada
                  └─ servicios.json       urgencias, vacunación y wifi, de los servicios de mapas de las entidades (npm run servicios)
  └─ npm run copias               la agenda cultural, una vez al día → muestras/copias/agenda.json

Con esos archivos:
                        ├─ visor/                  una pantalla, en computador y celular   npm run visor
                        │     └─ en vivo: lluvia y ríos (IDIGER), obras (SIMUR) y bicicletas, directo de la fuente y sin guardar
                        └─ mcp/servidor.ts         Pregúntale a Bogotá      npm run pregunta
                              └─ src/en-vivo/      buses y sensores, al momento y sin guardar
```

Lo pesado se calcula una vez, en el computador que tiene la copia de la ciudad. Al repositorio llega solo lo liviano, y el contrato entre los datos y el visor está en [`src/ciudad-liviana.ts`](src/ciudad-liviana.ts).

| Comando | Qué hace |
| --- | --- |
| `npm run visor` | El visor: toda Bogotá en una pantalla |
| `npm run visor:construir` | El visor listo para publicar en cualquier servidor de archivos, con sus datos al lado. Así se publica en GitHub Pages con cada cambio en `main` (`.github/workflows/publicar-visor.yml`) |
| `npm run pregunta` | Arranca «Pregúntale a Bogotá» |
| `npm run servicios` | Rehace `muestras/toda-bogota/servicios.json` (urgencias, vacunación y wifi) directo de los servicios de mapas de las entidades, sin teléfonos ni correos |
| `npm run copias` | Copia la agenda cultural de bogota.gov.co en `muestras/copias/agenda.json`: unas 50 páginas, con pausa. Corre sola cada día y solo guarda la copia cuando cambian los eventos |
| `npm run copias:lugares` | Arma `muestras/copias/lugares-conocidos.json`, el índice con el que se ubican los eventos de la agenda |
| `npm run check` | Tipos, catálogo y pruebas: tiene que pasar antes de cada cambio |
| `npm run catalogo` | Revisa el catálogo y reescribe [`docs/CATALOGO.md`](docs/CATALOGO.md) |
| `npm run dcat` | Escribe el catálogo en DCAT-AP 3.0.1, el perfil europeo, en [`catalogo/dcat-ap.jsonld`](catalogo/dcat-ap.jsonld): las 69 fuentes y los archivos que produce el gemelo, cada uno con las fuentes de las que sale. Se publica junto al visor, en https://estado-x.github.io/gemelo-bogota/catalogo/dcat-ap.jsonld |
| `npm run vigilar` | Pregunta, con una petición liviana, si cada fuente sigue respondiendo, y reescribe [`docs/VIGILANCIA.md`](docs/VIGILANCIA.md). Se corre a mano desde un computador en Colombia: varios servidores del Distrito y del DANE no les contestan a los de fuera del país |
| `npm run ciudad` | Baja la copia completa de la ciudad, unos gigas. Es tráfico a servidores públicos: pide permiso antes |
| `npm run ciudad-liviana` | Rehace, desde esa copia y sin tráfico, los cuatro archivos de toda Bogotá. Con `-- --solo-capas`, rehace solo `capas.pmtiles` |
| `npm run relieve` | Pide el relieve de los cerros a los servicios del Distrito |

| Herramienta del conector | Qué responde |
| --- | --- |
| `que_hay` | Cuántos lugares hay por bloque y por tipo, cómo quedaron sus direcciones y de qué fuentes salen |
| `buscar_lugares` | Lugares por palabras, por bloque y por tipo, con su dirección revisada y su manzana |
| `lugares_en_manzana` | Lo que hay en una manzana catastral |
| `lugares_cerca` | Lo que hay cerca de un punto, del más cercano al más lejano |
| `buscar_fuentes` · `describir_fuente` | El catálogo, con licencia, frescura y límites de cada fuente |
| `buses_en_vivo` | Los buses de TransMilenio en una zona, en vivo ([`docs/EN_VIVO.md`](docs/EN_VIVO.md)) |
| `sensores_en_vivo` | La lluvia y el nivel de las quebradas del Sistema de Alerta de Bogotá, en vivo y sin guardar nada |

TypeScript estricto · Zod · MapLibre · PMTiles · Vite · Model Context Protocol · con la identidad de Paradero (Geist y Geist Mono). Detalle en [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md).

## Lo que sigue

- **Los paraderos del SITP,** sin llenar el mapa de puntos.
- **Medir la accesibilidad** con lector de pantalla, teclado y contraste, y arreglar lo que falle.
- **Los cortes de agua del Acueducto,** cuando el Acueducto publique datos abiertos.
- **Confirmar con la Secretaría de Movilidad la licencia** de las obras, los desvíos y las bicicletas compartidas, que hoy no declaran ninguna.
- **Los buses en vivo en el visor.** TransMilenio no deja que una página lea su feed; hoy están solo en el conector.

La hoja de ruta completa está en [`docs/HOJA_DE_RUTA.md`](docs/HOJA_DE_RUTA.md).

## Contribuir

Lo construimos con la gente que vive la ciudad. Si diseñas, programas, haces UX, accesibilidad o seguridad, trabajas en una entidad que publica datos, o conoces tu barrio y viste un dato equivocado, abre un [issue](https://github.com/Estado-X/gemelo-bogota/issues). Hay formularios para un dato equivocado o viejo, una idea, un problema de accesibilidad y un error del visor.

- Español claro, como hablaría un vecino.
- Cada dato dice de dónde viene, bajo qué licencia y qué tan fresco es. No se inventan cifras.
- Nada de datos personales.
- `npm run check` en verde antes de cada cambio.
- Ningún secreto en el código, en un `.md`, en un issue ni en un mensaje de commit.

Cómo proponer un cambio: [`CONTRIBUTING.md`](CONTRIBUTING.md). Un fallo de seguridad no va en un issue: [`SECURITY.md`](SECURITY.md). Cómo nos tratamos: [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

El repositorio también está hecho para trabajar con asistentes de IA, no solo con Claude: las reglas para cualquier agente están en [`AGENTS.md`](AGENTS.md), el mapa del repositorio en [`llms.txt`](llms.txt) y cómo conectar el conector desde cada uno en [`docs/OTRAS_IA.md`](docs/OTRAS_IA.md).

## Licencia

[MIT](LICENSE). La elegimos porque es la forma más simple de que una entidad pública o sus contratistas adopten el código sin trámites, y porque un bien común no debería pedir permiso para usarse.

Los principios y la identidad visual vienen de [Paradero](https://github.com/croma-labs/paradero), de Croma, también con licencia MIT. El nombre de Croma es de Croma y aparece aquí solo porque esta es una propuesta para Croma. El logo de arriba del visor es el isotipo de Estado X, que hace la propuesta. El detalle está en [`CREDITOS.md`](CREDITOS.md).

Las fuentes Geist y Geist Mono vienen con la [SIL Open Font License 1.1](https://openfontlicense.org).

Los datos son de las entidades que los publican, cada uno con su licencia, tal como la dice su ficha en [`docs/CATALOGO.md`](docs/CATALOGO.md). Varias piden atribución y compartir igual (CC BY-SA 4.0): los archivos de `muestras/toda-bogota/` que salen de ellas siguen esa licencia. Los sensores del IDIGER tienen licencia no comercial: el gemelo los lee al momento y no los guarda.

---

**In English.** Gemelo de Bogotá 1.4 is an open digital twin of Bogotá. The whole city ships inside the repository in 3D: every Catastro building with its height, use and city block; schools, health providers, police stations, CAI, fire stations, TransMilenio and metro stations and cultural venues with their official names and addresses checked against Catastro's address plates (health providers, whose source no longer publishes an address, carry the plate of their own property, labeled as such); and every street tree, park, protected green area and body of water, always visible. Layers you can switch on show the socioeconomic stratum of each city block, the four hazard zones of the land-use plan (POT: river flooding, levee failure, landslides and forest fires) with the buildings in high-hazard areas, and the route of Metro Line 1. Version 1.3 added emergency rooms, vaccination points and free wifi, and a live section that reads rain, river levels, roadworks and shared bikes straight from the official sources, storing nothing and asking for the whole city so nobody learns where you are. A daily copy of the city's cultural agenda is labeled as a copy, not live. A one-screen viewer needs no account and no keys and runs in the browser at https://estado-x.github.io/gemelo-bogota/, with a phone layout (full-screen map, a bottom sheet and a "near you" list that stays on your phone), and an MCP connector lets AI assistants query the city and cite their sources. The catalogue of sources, and every file the twin produces with the sources it comes from, is also published in DCAT-AP 3.0.1, the European profile for open data catalogues, at https://estado-x.github.io/gemelo-bogota/catalogo/dcat-ap.jsonld. It is a proposal from Estado X to Croma, built on Paradero's principles; it is not a Croma product. Proposed as a digital public good and offered at no cost to the City of Bogotá's agencies to adopt. MIT licensed.
