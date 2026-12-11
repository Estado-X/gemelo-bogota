# Hoja de ruta

El gemelo crece por los siete sistemas de [`MARCO.md`](MARCO.md). Antes de la versión 1.0 hubo versiones de prueba, entre noviembre y diciembre de 2026; de ellas quedaron el catálogo, lo en vivo y la forma de trabajar.

## v1.4 · La dirección de las IPS y la casa en orden (11 dic 2026)

- **La dirección de las IPS, desde las placas de Catastro.** La capa de donde salieron las 3.059 IPS ya no responde («Layer not found», visto el 7 de diciembre de 2026 y comprobado el 11) y la copia que conserva el gemelo, del 23 de noviembre, no trae dirección. Ahora cada IPS lleva la placa de Catastro de su predio: la del lote de su construcción (2.956) o, si el lote no tiene placa, la más cercana a 30 m o menos (45). Van con un valor nuevo del contrato, `revision: "solo-catastro"`, porque no es una dirección revisada sino la del predio, y la ficha del visor lo dice: «Dirección según Catastro (la fuente no la publica)». 58 quedan sin dirección. No se usan las capas viejas de la Secretaría de Salud (2021 y 2024).
- **`npm run ciudad-liviana -- --solo-direcciones`** rehace solo las direcciones de `equipamientos.json`, y su parte de `resumen.json` y del LEEME de los datos, con lo que ya está en el disco y sin internet, en unos segundos. Los PMTiles no se tocan.
- **El vigilante de las fuentes se corre desde un computador en Colombia** (`npm run vigilar`), ya no los lunes en GitHub: el 11 de diciembre, desde los servidores de GitHub, 16 fuentes del Distrito y del DANE salían «sin conexión» mientras desde Bogotá respondían en menos de un segundo.
- **La copia diaria de la agenda solo se guarda cuando cambian los eventos,** no cada día por la hora de la copia. El visor dice cuándo cambió por última vez.
- El Acueducto aparece con un solo nombre en el catálogo (EAAB-ESP).

## El catálogo en el estándar europeo (dic 2026)

- **DCAT-AP 3.0.1** en `catalogo/dcat-ap.jsonld` (`npm run dcat`), publicado junto al visor: las 69 fuentes, cada una con su entidad, su forma de acceso, su licencia, su frecuencia y sus límites, y los siete archivos que produce el gemelo (los tres PMTiles, los lugares, los servicios, el relieve y la copia de la agenda), cada uno con las fuentes de las que sale, leídas del propio archivo, y su tamaño y huella cuando no cambian cada día. Los códigos de formato, tema, frecuencia, idioma y licencia son los de los vocabularios de la Unión Europea. Una licencia sin confirmar no se presenta como licencia: va como aviso.
- **Validado el 10 de diciembre de 2026** con el validador oficial de la Comisión Europea: sin errores en las validaciones básica, de tipos y de vocabularios. La validación completa marca once errores que el validador también da con un catálogo mínimo de prueba, porque vienen de su propio conocimiento de fondo, y recomendaciones que las fichas no pueden llenar (contacto de cada entidad, periodo que cubren los datos).
- Es el formato que piden los gemelos digitales locales de la Unión Europea para catalogar sus datos y conectarse entre sí.

## v1.3 · En vivo, urgencias, vacunación, wifi y agenda (10 dic 2026)

- **Lugares nuevos** en `muestras/toda-bogota/servicios.json`, que arma `npm run servicios` directo de los servicios de mapas de las entidades, sin teléfonos ni correos: 82 urgencias (IPS con servicio de urgencias, Secretaría de Salud) y 308 puntos de vacunación (Secretaría de Salud), en el bloque Salud, y 588 puntos de wifi gratis (Secretaría General), en un sexto bloque, «Servicios». Sus direcciones van como las publica la fuente, sin revisar contra las placas de Catastro. En total son 6.625 lugares (5.647 más 978).
- **«En vivo» en el visor:** una pastilla «En vivo · …» y una sección en la hoja o en el panel, leída al momento y directo de cada fuente oficial, sin guardar nada. La lluvia y el nivel de quebradas y ríos del Sistema de Alerta de Bogotá del IDIGER (la lluvia minutal es de uso no comercial, CC BY-NC 4.0, y solo se muestra; la clasificación diaria oficial va de sin lluvia a muy alta; los ríos van sin color de alerta porque el IDIGER no publica cómo leer sus umbrales). Las obras, los cierres y los desvíos vigentes con plan de manejo de tránsito de la Secretaría de Movilidad (SIMUR), dibujados con líneas punteadas, con «cerca» a 600 m o menos. Las estaciones de bicicletas compartidas, con bicis y puestos libres. A las fuentes se les pide toda la ciudad, no tu zona: lo cercano se calcula en el teléfono, así que no saben dónde estás. Si una fuente no responde, la sección lo dice, y lo en vivo arranca sin esperar al mapa.
- **Agenda cultural, en copia diaria.** bogota.gov.co solo la publica como páginas web: `npm run copias` las lee una vez al día (unas 50, con un segundo de pausa y el agente `GemeloDeBogota/1.3`) y escribe `muestras/copias/agenda.json`, y el flujo `.github/workflows/copias-diarias.yml` lo corre cada día a las 5:30 a. m. de Bogotá y vuelve a publicar el visor. Los lugares se ubican con un índice pequeño de la copia de la ciudad (`npm run copias:lugares`): el 10 de diciembre, 23 de 44 eventos. El visor la muestra como «Agenda cultural cerca» (a 3 km o menos), rotulada como copia diaria, no como dato en vivo. El sitio no declara licencia: cada evento enlaza a su página.
- **Cortes de agua del Acueducto: en pausa.** Su página responde a los programas con una verificación de robots y no intentamos saltarla. No se muestran hasta que el Acueducto publique datos abiertos; se está preparando una solicitud.
- **Catálogo de 69 fuentes,** con fichas nuevas: `sds-ips-urgencias`, `sds-ips-vacunacion`, `sg-wifi-gratis`, `sdm-pmt-vigentes`, `sdm-desvios-obra`, `tembici-bicis-compartidas`, `alcaldia-agenda-cultural` y `eaab-cortes-programados`. Las obras, los desvíos y las bicicletas no declaran licencia: falta confirmarla con la Secretaría de Movilidad.
- **La política de seguridad de la página** deja conexiones solo a `app.sab.gov.co`, `sig.simur.gov.co` y `bogota.publicbikesystem.net`.
- **136 pruebas:** 134 pasan y 2 se saltan.

## v1.2 · El gemelo en el celular (10 dic 2026)

- **La misma página, en pantallas de 720 px o menos:** el mapa ocupa toda la pantalla y el panel pasa a una hoja que se sube desde abajo, en tres alturas.
- **La hoja trae** un buscador de lugares; «Cerca de ti» primero (el lugar más cercano de cada grupo encendido, con su distancia y su dirección, y un «Ver más»); lo mismo que el panel; y la ficha del edificio.
- **Abre donde estás,** si das permiso; fuera de Bogotá o sin permiso, abre en el Centro. La ubicación no sale del teléfono: no se guarda, no va en el enlace y no se manda a ningún lado.
- **Botones flotantes:** mi ubicación, acercar, alejar y norte. Tocar un edificio o un punto abre su ficha.

## v1.1 · Estrato, riesgo, agua y metro (4 dic 2026)

- **Cuatro archivos en vez de tres,** con el contrato en su versión 1.1 (`src/ciudad-liviana.ts`): `bogota.pmtiles` (81,0 MB), `verde.pmtiles` (18,1 MB), el nuevo `capas.pmtiles` (1,9 MB) y `equipamientos.json` (2,0 MB, sin cambios), en megabytes de 1.000.000 de bytes. Cada PMTiles trae sus fuentes en los metadatos.
- **El estrato de cada construcción,** el de su manzana según Planeación (`sdp-estratificacion-manzana`). Lo traen 2.360.463 construcciones (97,4 %), en 39.600 manzanas: estrato 0, 31.478; estrato 1, 249.926; estrato 2, 991.093; estrato 3, 848.326; estrato 4, 145.379; estrato 5, 59.512; y estrato 6, 34.749. El 0 quiere decir sin estrato asignado.
- **El riesgo del POT en el visor:** las cuatro amenazas (inundación por desbordamiento, rompimiento de jarillón, movimiento en masa e incendio forestal), con su categoría baja, media o alta, y las construcciones en amenaza alta resaltadas. Son 229.249 en alguna amenaza alta: 570 por inundación, 198.428 por jarillón, 27.943 por movimiento en masa y 2.553 por incendio forestal. La amenaza por encharcamiento no está: su fuente solo se publica como un archivo de 1,56 GB.
- **El agua siempre a la vista:** los 677 cuerpos de agua del Acueducto (`eaab-cuerpos-de-agua`), junto con lo verde. Su tipo viene en un código sin tabla, así que no se muestra.
- **El trazado de la Línea 1 del Metro** (`metro-linea1-trazado`).
- **«Capas de la ciudad» en el panel,** todo apagado al abrir: Estrato (con su leyenda de 0 a 6), Riesgo del POT (un interruptor por amenaza) y Línea 1 del Metro. Si el estrato o una amenaza pintan las construcciones, los bloques quedan solo como puntos, y la amenaza alta gana sobre el estrato. La ficha de una construcción dice su estrato y en qué amenaza alta cae, y el enlace guarda las capas encendidas (`?capas=estrato,inundacion,metro`).
- **112 pruebas:** 110 pasan y 2 se saltan. `npm run ciudad-liviana -- --solo-capas` rehace solo `capas.pmtiles`.

## v1.0 · Toda Bogotá, liviana y abierta (3 dic 2026)

- **Toda Bogotá en 3D dentro del repositorio,** en tres archivos de `muestras/toda-bogota/` con su contrato en `src/ciudad-liviana.ts`: las 2.422.631 construcciones de Catastro con su altura, su uso y su manzana (`bogota.pmtiles`, 80,1 MB); los 1.472.670 árboles, los 5.311 parques y las 4.553 zonas de la estructura ecológica (`verde.pmtiles`, 16,5 MB); y 5.647 lugares con su nombre oficial, su construcción, su manzana y su dirección revisada contra las placas de Catastro (`equipamientos.json`).
- **Un visor de una pantalla** (`npm run visor`): abre en el Centro hacia Monserrate, con cinco bloques de lugares (Educación, Salud, Seguridad y emergencias, Movilidad y Cultura), lo verde siempre encendido, la ficha completa de cada edificio y de cada punto, lo encendido guardado en el enlace, lista alternativa al mapa, teclado, tema claro y oscuro, pantallas desde 400 px y nada externo.
- **«Pregúntale a Bogotá»** con ocho herramientas de solo lectura: los lugares por bloque, por manzana y cerca de un punto; el catálogo; y los buses de TransMilenio y los sensores del IDIGER en vivo.
- **Un catálogo de 61 fuentes** con su licencia, su frescura y sus límites, y un vigilante que pregunta si cada una sigue respondiendo.
- **La casa abierta:** licencia MIT, plantillas de issues y de pull requests, `CONTRIBUTING.md`, `SECURITY.md`, código de conducta, reglas para cualquier agente de IA (`AGENTS.md`, `llms.txt`) y cómo conectar el conector desde otros asistentes (`docs/OTRAS_IA.md`).

## Lo que sigue después de la v1

### Datos que faltan

- **Una fuente viva para las IPS.** Hoy van con la copia del 23 de noviembre de 2026 y la placa de Catastro de su predio. Falta encontrar dónde publica ahora la Secretaría de Salud su capa de IPS con dirección, sin teléfonos ni correos.
- **Revisar contra Catastro las direcciones de las urgencias, la vacunación y el wifi,** que hoy van como las publica la fuente.
- **Los cortes de agua del Acueducto,** cuando el Acueducto publique datos abiertos.
- **Confirmar con la Secretaría de Movilidad la licencia** de las obras, los desvíos y las bicicletas compartidas.
- **Los paraderos del SITP.** Son más de 7.000 puntos y llenarían el mapa: falta decidir cómo mostrarlos sin taparlo todo (por ejemplo, solo al acercarse). Es un issue pendiente.
- **Más bloques:** los parques como lugares que se buscan y se tocan, no solo como verde de fondo; las bibliotecas; y después el deporte y el cuidado.

### Lo que el visor todavía no muestra

- **El resto del riesgo en el visor:** la amenaza por encharcamiento, cuando su fuente se pueda leer sin bajar un archivo de 1,56 GB, y la respuesta sísmica, con sus límites dichos. Las cuatro amenazas del POT ya están desde la v1.1.
- **Los buses de TransMilenio en vivo en el visor.** La lluvia, los ríos, las obras y las bicicletas ya están desde la v1.3; los buses siguen solo en el conector porque TransMilenio no deja que una página lea su feed.
- **Distancias por las calles,** no en línea recta, para preguntar qué tan lejos queda de verdad un colegio, un centro de salud o un paradero.

### Para todas las personas

- **Medir WCAG 2.2 AA** con lector de pantalla, solo teclado, zoom y contraste, escribir el resultado en [`ESTANDAR_DPG.md`](ESTANDAR_DPG.md) y arreglar lo que falle. Hasta entonces es una meta, no un logro.
- ~~**Publicarlo en la web**~~ hecho el 3 dic 2026: https://estado-x.github.io/gemelo-bogota/, en GitHub Pages desde este mismo repositorio. Un dominio propio, si se quiere, se decide con Croma.

### Con Croma

- La API de Croma para los buses y las llegadas a los paraderos, por el mismo camino de lo en vivo ([`EN_VIVO.md`](EN_VIVO.md)).
- «Pregúntale a Bogotá» dentro de Paradero y de cualquier app que lo quiera usar.
- Quién mantiene el repositorio, cómo se gobierna y si se postula como bien público digital. Lo decide Croma.

## Después · Escenarios

- El primer «qué pasaría si», empezando por la Línea 1 del Metro, con sus supuestos escritos y separados de los datos observados.

## Siempre

- Cumplir los nueve indicadores del estándar de bienes públicos digitales ([`ESTANDAR_DPG.md`](ESTANDAR_DPG.md)).
- Español claro, accesibilidad como diseño y ningún dato personal.
