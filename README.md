# Gemelo de Bogotá

**La ciudad, en datos, como es.** Toda Bogotá en 3D, abierta y liviana: cada construcción de Catastro, con el estrato de su manzana; los colegios, la salud, la seguridad y las emergencias, la movilidad y la cultura con su nombre oficial y su dirección revisada; el riesgo del POT y la Línea 1 del Metro para encender cuando quieras; los árboles, los parques y el agua siempre a la vista. Y un conector para que los asistentes de IA le pregunten a la ciudad citando de dónde sale cada dato.

**[Míralo en la web](https://estado-x.github.io/gemelo-bogota/)**, sin instalar nada.

Versión 1.1 · Bien público digital propuesto · Datos abiertos de Bogotá · Licencia MIT · Propuesta de Estado X para Croma · no es un producto de Croma.

![Toda Bogotá en gris desde el Centro hacia Monserrate, con los lugares como puntos de color por bloque y el panel de bloques a la izquierda](docs/v1-inicio.jpg)

<sub>Así abre el visor: el Centro hacia Monserrate, con los cinco bloques encendidos. Datos abiertos de Catastro, IDECA, el Jardín Botánico, el IDRD, la Secretaría de Educación, la Secretaría de Salud, la Secretaría de Seguridad, Bomberos, TransMilenio y el Metro de Bogotá. Copia fechada, no son datos en vivo.</sub>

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
- **Sin rastreo.** El visor no carga analítica ni mapas de terceros: la ciudad se dibuja con sus propios datos, desde tu computador. Lo único que sale a internet son las consultas en vivo del conector (buses y sensores), y van directo a la fuente oficial.
- **Honestidad con el dato.** Cada lugar dice de dónde viene, bajo qué licencia y de qué fecha es. Cada dirección dice si casó con una placa de Catastro, si no casó o si la fuente no la trae. Una copia fechada nunca se presenta como dato en vivo, y un bus con un reporte de más de cinco minutos no pasa por actual.
- **Sin datos personales.** El gemelo es de la ciudad, no de la gente. Las fuentes que traen teléfonos o correos de contacto se bajan sin ellos.
- **Para todas las personas.** Español claro, como hablaría un vecino, lista alternativa al mapa, teclado, tema claro y oscuro, y pantallas desde 400 px. La meta es WCAG 2.2 AA, como pide la Resolución 1519 de 2020 a los servicios digitales del Estado. Todavía no la hemos medido, así que no decimos que se cumple.
- **Cuida tus datos.** Toda Bogotá cabe en cuatro archivos dentro del repositorio, y el visor los lee por pedazos, solo lo que se ve. No hace falta bajar la copia completa de la ciudad para verla.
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
| 6. Extracción de datos | Toda Bogotá en PMTiles y JSON, el catálogo en JSON, y el conector responde JSON |
| 7. Privacidad y ley | No recolecta ni cruza datos personales. Pensado para la Ley 1581 de 2012 |
| 8. Estándares | WGS 84, PMTiles, Mapbox Vector Tiles, Model Context Protocol y la meta de WCAG 2.2 AA, todavía por medir |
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

En el celular es la misma página: el mapa ocupa toda la pantalla y lo del panel va en una hoja que subes desde abajo, con un buscador y «Cerca de ti». Si das permiso, abre donde estás; tu ubicación no sale del teléfono: no se guarda, no va en el enlace y no se manda a ningún lado.

![La ficha de un colegio: altura, pisos, uso de Catastro y manzana de la construcción, lo que funciona ahí con su dirección revisada, y los lugares cercanos](docs/v1-ficha.jpg)

| Bloque | Tipos | Lugares |
| --- | --- | --- |
| Educación | Colegios | 2.211 |
| Salud | Instituciones prestadoras de salud (IPS) | 3.059 |
| Seguridad y emergencias | Estaciones de policía, CAI y estaciones de bomberos | 21 · 158 · 19 |
| Movilidad | Estaciones troncales de TransMilenio y estaciones del metro | 152 · 16 |
| Cultura | Equipamientos culturales | 11 |
| Siempre a la vista | Árboles, parques, estructura ecológica y cuerpos de agua | 1.472.670 · 5.311 · 4.553 · 677 |

Las IPS van sin dirección por ahora: el servicio que la publica responde con error.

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
       └─ npm run ciudad             la copia completa de la ciudad, una vez, fuera del repositorio
            └─ npm run ciudad-liviana  → muestras/toda-bogota/
                  ├─ bogota.pmtiles       las 2.422.631 construcciones, con altura, uso, manzana, estrato y amenaza alta
                  ├─ verde.pmtiles        árboles, parques, estructura ecológica y agua, siempre a la vista
                  ├─ capas.pmtiles        las cuatro amenazas del POT y la Línea 1 del Metro, para encender
                  └─ equipamientos.json   los lugares por bloque, con su dirección revisada
                        ├─ visor/                  una pantalla             npm run visor
                        └─ mcp/servidor.ts         Pregúntale a Bogotá      npm run pregunta
                              └─ src/en-vivo/      buses y sensores, al momento y sin guardar
```

Lo pesado se calcula una vez, en el computador que tiene la copia de la ciudad. Al repositorio llega solo lo liviano, y el contrato entre los datos y el visor está en [`src/ciudad-liviana.ts`](src/ciudad-liviana.ts).

| Comando | Qué hace |
| --- | --- |
| `npm run visor` | El visor: toda Bogotá en una pantalla |
| `npm run visor:construir` | El visor listo para publicar en cualquier servidor de archivos, con sus datos al lado. Así se publica en GitHub Pages con cada cambio en `main` (`.github/workflows/publicar-visor.yml`) |
| `npm run pregunta` | Arranca «Pregúntale a Bogotá» |
| `npm run check` | Tipos, catálogo y pruebas: tiene que pasar antes de cada cambio |
| `npm run catalogo` | Revisa el catálogo y reescribe [`docs/CATALOGO.md`](docs/CATALOGO.md) |
| `npm run vigilar` | Pregunta, con una petición liviana, si cada fuente sigue respondiendo |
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

- **La dirección de las IPS,** cuando su servicio vuelva a responder.
- **Los paraderos del SITP,** sin llenar el mapa de puntos.
- **Medir la accesibilidad** con lector de pantalla, teclado y contraste, y arreglar lo que falle.
- **Lo en vivo en el visor** (buses y sensores), no solo en el conector.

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

**In English.** Gemelo de Bogotá 1.1 is an open digital twin of Bogotá. The whole city ships inside the repository in 3D: every Catastro building with its height, use and city block; schools, health providers, police stations, CAI, fire stations, TransMilenio and metro stations and cultural venues with their official names and addresses checked against Catastro's address plates; and every street tree, park, protected green area and body of water, always visible. Layers you can switch on show the socioeconomic stratum of each city block, the four hazard zones of the land-use plan (POT: river flooding, levee failure, landslides and forest fires) with the buildings in high-hazard areas, and the route of Metro Line 1. A one-screen viewer needs no account and no keys and runs in the browser at https://estado-x.github.io/gemelo-bogota/, and an MCP connector lets AI assistants query the city and cite their sources. It is a proposal from Estado X to Croma, built on Paradero's principles; it is not a Croma product. Proposed as a digital public good and offered at no cost to the City of Bogotá's agencies to adopt. MIT licensed.
