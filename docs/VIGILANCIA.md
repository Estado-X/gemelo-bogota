# Vigilancia de las fuentes

Lo genera `node node_modules/tsx/dist/cli.mjs scripts/vigilar-fuentes.ts` y no se edita a mano. Última revisión: 2026-12-11 01:54 (hora de Bogotá).

Se corre a mano desde un computador en Colombia (`npm run vigilar`), no en GitHub: varios servidores del Distrito y del DANE no les contestan a servidores de fuera del país.

**69 fuentes** · 58 responden · 11 no responden · 10 dejaron de responder · 1 volvieron a responder.

Cada fuente se prueba con una petición liviana: la ficha JSON si es un servicio de mapas ArcGIS, y solo los encabezados (o un byte) si es una descarga. No se baja ningún dato. Hay una pausa de 1 s entre peticiones, un tiempo límite de 20 s y un reintento antes de dar una fuente por caída. Responder aquí no prueba que sus datos sean buenos ni frescos: eso lo dice el [catálogo](CATALOGO.md).

## Dejaron de responder

- **POT: amenaza por incendios forestales (suelo urbano y de expansión)** (`pot-amenaza-incendio-forestal-urbano`): No se pudo conectar con el servidor.
- **POT: amenaza de inundación por desbordamiento** (`pot-amenaza-inundacion-desbordamiento`): No se pudo conectar con el servidor.
- **POT: amenaza de inundación por rompimiento de jarillón** (`pot-amenaza-inundacion-rompimiento-jarillon`): No se pudo conectar con el servidor.
- **POT: amenaza por movimiento en masa (suelo urbano y de expansión)** (`pot-amenaza-movimiento-masa-urbano`): No se pudo conectar con el servidor.
- **POT: áreas de actividad** (`pot-areas-de-actividad`): No se pudo conectar con el servidor.
- **POT: tratamiento urbanístico** (`pot-tratamiento-urbanistico`): No se pudo conectar con el servidor.
- **Estaciones de telecomunicaciones (SDP)** (`sdp-estaciones-telecomunicacion`): No se pudo conectar con el servidor.
- **POT: Estructura Ecológica Principal** (`sdp-estructura-ecologica-principal`): No se pudo conectar con el servidor.
- **Red de gas natural (SDP)** (`sdp-red-gas-natural`): No se pudo conectar con el servidor.
- **Instituciones prestadoras de salud** (`sds-ips-salud`): ArcGIS devolvió el error 404: Layer not found.

## Volvieron a responder

Hay que revisar su ficha y volver a verificarla.

- **Programación de cortes de agua** (`eaab-cortes-programados`)

## Siguen sin responder

- **RMCAB: mediciones de calidad del aire (IBOCA, PM10, PM2.5, ozono)** (`rmcab-datos-calidad-aire`): No se pudo conectar con el servidor.

## Todas las fuentes

| Fuente | Prueba | Estado | HTTP | Tiempo | Ficha dice | Nota |
| --- | --- | --- | --- | --- | --- | --- |
| Agenda cultural de Bogotá · `alcaldia-agenda-cultural` | encabezados | Responde | 200 | 427 ms | responde | Encabezados recibidos. |
| Estaciones de Bomberos · `bomberos-estaciones` | ficha ArcGIS | Responde | 200 | 393 ms | responde | Ficha JSON del servicio leída. |
| Número de pisos ponderado por manzana · `catastro-altura-media-manzana` | ficha ArcGIS | Responde | 200 | 345 ms | responde | Ficha JSON del servicio leída. |
| Construcciones · `catastro-construccion` | ficha ArcGIS | Responde | 200 | 131 ms | responde | Ficha JSON del servicio leída. |
| Lotes · `catastro-lote` | ficha ArcGIS | Responde | 200 | 128 ms | responde | Ficha JSON del servicio leída. |
| Manzanas catastrales · `catastro-manzana` | ficha ArcGIS | Responde | 200 | 151 ms | responde | Ficha JSON del servicio leída. |
| Placa domiciliaria · `catastro-placa-domiciliaria` | encabezados | Responde | 200 | 5480 ms | responde | Encabezados recibidos. |
| Predios · `catastro-predios` | encabezados | Responde | 200 | 6072 ms | responde | Encabezados recibidos. |
| DANE: Marco Geoestadístico Nacional (manzana censal) y Censo 2018 · `dane-mgn-manzana-censal` | ficha ArcGIS | Responde | 200 | 283 ms | responde | Ficha JSON del servicio leída. |
| Pozos del alcantarillado sanitario (EAAB) · `eaab-alcantarillado-sanitario-pozos` | ficha ArcGIS | Responde | 200 | 1853 ms | responde | Ficha JSON del servicio leída. |
| Corrientes de agua (EAAB) · `eaab-corrientes-de-agua` | ficha ArcGIS | Responde | 200 | 140 ms | responde | Ficha JSON del servicio leída. |
| Programación de cortes de agua · `eaab-cortes-programados` | encabezados | Responde | 200 | 278 ms | no-responde | Encabezados recibidos. |
| Cuerpos de agua (EAAB) · `eaab-cuerpos-de-agua` | ficha ArcGIS | Responde | 200 | 311 ms | responde | Ficha JSON del servicio leída. |
| Equipamientos culturales del IDARTES · `idartes-equipamientos-culturales` | ficha ArcGIS | Responde | 200 | 332 ms | responde | Ficha JSON del servicio leída. |
| Calidad del aire en Colombia (IDEAM, SISAIRE) · `ideam-sisaire-calidad-aire` | encabezados | Responde | 200 | 1148 ms | responde | Encabezados recibidos. |
| Ciclorruta (IDU, en el Mapa de Referencia) · `ideca-ciclorrutas` | ficha ArcGIS | Responde | 200 | 123 ms | responde | Ficha JSON del servicio leída. |
| Mapa de referencia de Bogotá (IDECA) · `ideca-mapa-referencia` | ficha ArcGIS | Responde | 200 | 120 ms | responde | Ficha JSON del servicio leída. |
| Modelo digital de terreno de Bogotá 2025 (LiDAR) · `ideca-modelo-digital-terreno-2025` | ficha ArcGIS | Responde | 200 | 180 ms | responde | Ficha JSON del servicio leída. |
| Respuesta sísmica (microzonificación sísmica de Bogotá) · `idiger-respuesta-sismica` | ficha ArcGIS | Responde | 200 | 145 ms | responde | Ficha JSON del servicio leída. |
| Sistema de Alerta de Bogotá (SAB): sensores en tiempo real · `idiger-sab-sensores` | encabezados | Responde | 200 | 894 ms | responde | Encabezados recibidos. |
| Sistema Distrital de Parques y Escenarios Deportivos (IDRD) · `idrd-parques` | ficha ArcGIS | Responde | 200 | 419 ms | responde | Ficha JSON del servicio leída. |
| Censo del arbolado urbano (SIGAU) · `jbb-arbolado-urbano` | ficha ArcGIS | Responde | 200 | 568 ms | responde | Ficha JSON del servicio leída. |
| Estaciones de la Línea 1 del Metro de Bogotá · `metro-linea1-estaciones` | ficha ArcGIS | Responde | 200 | 351 ms | responde | Ficha JSON del servicio leída. |
| Trazado de la Línea 1 del Metro de Bogotá · `metro-linea1-trazado` | ficha ArcGIS | Responde | 200 | 127 ms | responde | Ficha JSON del servicio leída. |
| POT: amenaza de inundación por encharcamiento (suelo urbano y de expansión) · `pot-amenaza-encharcamiento` | encabezados | Responde | 200 | 3533 ms | responde | Encabezados recibidos. |
| POT: amenaza por incendios forestales (suelo urbano y de expansión) · `pot-amenaza-incendio-forestal-urbano` | ficha ArcGIS | No responde | — | — | responde | No se pudo conectar con el servidor. |
| POT: amenaza de inundación por desbordamiento · `pot-amenaza-inundacion-desbordamiento` | ficha ArcGIS | No responde | — | — | responde | No se pudo conectar con el servidor. |
| POT: amenaza de inundación por rompimiento de jarillón · `pot-amenaza-inundacion-rompimiento-jarillon` | ficha ArcGIS | No responde | — | — | responde | No se pudo conectar con el servidor. |
| POT: amenaza por movimiento en masa (suelo urbano y de expansión) · `pot-amenaza-movimiento-masa-urbano` | ficha ArcGIS | No responde | — | — | responde | No se pudo conectar con el servidor. |
| POT: áreas de actividad · `pot-areas-de-actividad` | ficha ArcGIS | No responde | — | — | responde | No se pudo conectar con el servidor. |
| POT: red de infraestructura vial arterial · `pot-red-infraestructura-vial-arterial` | ficha ArcGIS | Responde | 200 | 211 ms | responde | Ficha JSON del servicio leída. |
| POT: tratamiento urbanístico · `pot-tratamiento-urbanistico` | ficha ArcGIS | No responde | — | — | responde | No se pudo conectar con el servidor. |
| RMCAB: mediciones de calidad del aire (IBOCA, PM10, PM2.5, ozono) · `rmcab-datos-calidad-aire` | encabezados | No responde | — | — | no-responde | No se pudo conectar con el servidor. |
| Comandos de Atención Inmediata (CAI) · `scj-cai` | ficha ArcGIS | Responde | 200 | 128 ms | responde | Ficha JSON del servicio leída. |
| Estaciones de Policía (equipamientos de seguridad) · `scj-estaciones-policia` | ficha ArcGIS | Responde | 200 | 44 ms | responde | Ficha JSON del servicio leída. |
| Estaciones de calidad del aire (ubicación) · `sda-estaciones-calidad-aire` | ficha ArcGIS | Responde | 200 | 353 ms | responde | Ficha JSON del servicio leída. |
| Mapa estratégico de ruido: diurno, jornada ordinaria · `sda-mapa-ruido-diurno-ordinario` | ficha ArcGIS | Responde | 200 | 62 ms | responde | Ficha JSON del servicio leída. |
| Dinámica empresarial: empresas con matrícula vigente por localidad · `sdde-dinamica-empresarial` | ficha ArcGIS | Responde | 200 | 353 ms | responde | Ficha JSON del servicio leída. |
| Cicloparqueaderos (SDM) · `sdm-cicloparqueaderos` | ficha ArcGIS | Responde | 200 | 120 ms | responde | Ficha JSON del servicio leída. |
| Desvíos por obra · `sdm-desvios-obra` | ficha ArcGIS | Responde | 200 | 73 ms | responde | Ficha JSON del servicio leída. |
| Planes de manejo de tránsito vigentes: tramos de vía con obra · `sdm-pmt-vigentes` | ficha ArcGIS | Responde | 200 | 59 ms | responde | Ficha JSON del servicio leída. |
| Red semafórica (SDM) · `sdm-red-semaforica` | ficha ArcGIS | Responde | 200 | 73 ms | responde | Ficha JSON del servicio leída. |
| Sensores de conteo de bicicletas (SDM) · `sdm-sensores-conteo-bicicleta` | ficha ArcGIS | Responde | 200 | 711 ms | responde | Ficha JSON del servicio leída. |
| Sensores de conteo de vehículos (CGT, SDM) · `sdm-sensores-conteo-vehiculos` | ficha ArcGIS | Responde | 200 | 234 ms | responde | Ficha JSON del servicio leída. |
| Siniestralidad vial georreferenciada (SIGAT) · `sdm-siniestralidad` | ficha ArcGIS | Responde | 200 | 37 ms | responde | Ficha JSON del servicio leída. |
| Velocidades Bitcarrier (SDM, 2019-2022) · `sdm-velocidades-bitcarrier` | ficha ArcGIS | Responde | 200 | 452 ms | responde | Ficha JSON del servicio leída. |
| Estaciones de telecomunicaciones (SDP) · `sdp-estaciones-telecomunicacion` | ficha ArcGIS | No responde | — | — | responde | No se pudo conectar con el servidor. |
| Estratificación socioeconómica por manzana · `sdp-estratificacion-manzana` | ficha ArcGIS | Responde | 200 | 208 ms | responde | Ficha JSON del servicio leída. |
| POT: Estructura Ecológica Principal · `sdp-estructura-ecologica-principal` | ficha ArcGIS | No responde | — | — | responde | No se pudo conectar con el servidor. |
| Localidades de Bogotá · `sdp-localidades` | ficha ArcGIS | Responde | 200 | 342 ms | responde | Ficha JSON del servicio leída. |
| Proyecciones y retroproyecciones de población 2005-2035 · `sdp-proyecciones-poblacion` | encabezados | Responde | 200 | 3423 ms | responde | Encabezados recibidos. |
| Red de gas natural (SDP) · `sdp-red-gas-natural` | ficha ArcGIS | No responde | — | — | responde | No se pudo conectar con el servidor. |
| Unidad de Planeamiento Local (UPL) · `sdp-unidad-planeamiento-local` | ficha ArcGIS | Responde | 200 | 394 ms | responde | Ficha JSON del servicio leída. |
| Instituciones prestadoras de salud · `sds-ips-salud` | ficha ArcGIS | No responde | 200 | 115 ms | no-responde | ArcGIS devolvió el error 404: Layer not found. |
| Instituciones de salud con servicios de urgencias · `sds-ips-urgencias` | ficha ArcGIS | Responde | 200 | 595 ms | responde | Ficha JSON del servicio leída. |
| Instituciones prestadoras de salud con servicio de vacunación · `sds-ips-vacunacion` | ficha ArcGIS | Responde | 200 | 176 ms | responde | Ficha JSON del servicio leída. |
| Colegios de Bogotá · `sed-colegios` | ficha ArcGIS | Responde | 200 | 158 ms | responde | Ficha JSON del servicio leída. |
| Conectividad pública gratuita a internet · `sg-wifi-gratis` | ficha ArcGIS | Responde | 200 | 132 ms | responde | Ficha JSON del servicio leída. |
| Bicicletas compartidas: estaciones y disponibilidad (GBFS) · `tembici-bicis-compartidas` | encabezados | Responde | 200 | 644 ms | responde | Encabezados recibidos. |
| Estaciones de TransMiCable · `transmicable-estaciones` | ficha ArcGIS | Responde | 200 | 336 ms | responde | Ficha JSON del servicio leída. |
| Pilonas de TransMiCable · `transmicable-pilonas` | ficha ArcGIS | Responde | 200 | 101 ms | responde | Ficha JSON del servicio leída. |
| Estaciones troncales de TransMilenio · `transmilenio-estaciones-troncales` | ficha ArcGIS | Responde | 200 | 115 ms | responde | Ficha JSON del servicio leída. |
| GTFS estático de TransMilenio y SITP · `transmilenio-gtfs-estatico` | encabezados | Responde | 200 | 481 ms | responde | Encabezados recibidos. |
| GTFS Realtime de TransMilenio (posiciones, actualizaciones de viaje y alertas) · `transmilenio-gtfs-realtime` | encabezados | Responde | 200 | 162 ms | responde | Encabezados recibidos. |
| Paraderos zonales del SITP · `transmilenio-paraderos-zonales` | ficha ArcGIS | Responde | 200 | 105 ms | responde | Ficha JSON del servicio leída. |
| Alumbrado público por UPZ (UAESP) · `uaesp-alumbrado-por-upz` | ficha ArcGIS | Responde | 200 | 372 ms | responde | Ficha JSON del servicio leída. |
| Cestas públicas de residuos (UAESP) · `uaesp-cestas` | ficha ArcGIS | Responde | 200 | 141 ms | responde | Ficha JSON del servicio leída. |
| Contenerización de residuos (UAESP) · `uaesp-contenerizacion` | ficha ArcGIS | Responde | 200 | 131 ms | responde | Ficha JSON del servicio leída. |
| Puntos críticos de arrojo clandestino de residuos (UAESP) · `uaesp-puntos-criticos-arrojo-clandestino` | ficha ArcGIS | Responde | 200 | 134 ms | responde | Ficha JSON del servicio leída. |
