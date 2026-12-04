# Vigilancia de las fuentes

Lo genera `node node_modules/tsx/dist/cli.mjs scripts/vigilar-fuentes.ts` y no se edita a mano. Última revisión: 2026-11-22 18:47 (hora de Bogotá).

**53 fuentes** · 52 responden · 1 no responden · 0 dejaron de responder · 0 volvieron a responder.

Cada fuente se prueba con una petición liviana: la ficha JSON si es un servicio de mapas ArcGIS, y solo los encabezados (o un byte) si es una descarga. No se baja ningún dato. Hay una pausa de 1 s entre peticiones, un tiempo límite de 20 s y un reintento antes de dar una fuente por caída. Responder aquí no prueba que sus datos sean buenos ni frescos: eso lo dice el [catálogo](CATALOGO.md).

## Siguen sin responder

- **RMCAB: mediciones de calidad del aire (IBOCA, PM10, PM2.5, ozono)** (`rmcab-datos-calidad-aire`): No se pudo conectar con el servidor.

## Todas las fuentes

| Fuente | Prueba | Estado | HTTP | Tiempo | Ficha dice | Nota |
| --- | --- | --- | --- | --- | --- | --- |
| Estaciones de Bomberos · `bomberos-estaciones` | ficha ArcGIS | Responde | 200 | 317 ms | responde | Ficha JSON del servicio leída. |
| Número de pisos ponderado por manzana · `catastro-altura-media-manzana` | ficha ArcGIS | Responde | 200 | 92 ms | responde | Ficha JSON del servicio leída. |
| Construcciones · `catastro-construccion` | ficha ArcGIS | Responde | 200 | 93 ms | responde | Ficha JSON del servicio leída. |
| Lotes · `catastro-lote` | ficha ArcGIS | Responde | 200 | 92 ms | responde | Ficha JSON del servicio leída. |
| Manzanas catastrales · `catastro-manzana` | ficha ArcGIS | Responde | 200 | 101 ms | responde | Ficha JSON del servicio leída. |
| DANE: Marco Geoestadístico Nacional (manzana censal) y Censo 2018 · `dane-mgn-manzana-censal` | ficha ArcGIS | Responde | 200 | 136 ms | responde | Ficha JSON del servicio leída. |
| Pozos del alcantarillado sanitario (EAAB) · `eaab-alcantarillado-sanitario-pozos` | ficha ArcGIS | Responde | 200 | 182 ms | responde | Ficha JSON del servicio leída. |
| Corrientes de agua (EAAB) · `eaab-corrientes-de-agua` | ficha ArcGIS | Responde | 200 | 83 ms | responde | Ficha JSON del servicio leída. |
| Cuerpos de agua (EAAB) · `eaab-cuerpos-de-agua` | ficha ArcGIS | Responde | 200 | 79 ms | responde | Ficha JSON del servicio leída. |
| Equipamientos culturales del IDARTES · `idartes-equipamientos-culturales` | ficha ArcGIS | Responde | 200 | 299 ms | responde | Ficha JSON del servicio leída. |
| Calidad del aire en Colombia (IDEAM, SISAIRE) · `ideam-sisaire-calidad-aire` | encabezados | Responde | 200 | 1067 ms | responde | Encabezados recibidos. |
| Ciclorruta (IDU, en el Mapa de Referencia) · `ideca-ciclorrutas` | ficha ArcGIS | Responde | 200 | 260 ms | responde | Ficha JSON del servicio leída. |
| Mapa de referencia de Bogotá (IDECA) · `ideca-mapa-referencia` | ficha ArcGIS | Responde | 200 | 98 ms | responde | Ficha JSON del servicio leída. |
| Modelo digital de terreno de Bogotá 2025 (LiDAR) · `ideca-modelo-digital-terreno-2025` | ficha ArcGIS | Responde | 200 | 103 ms | responde | Ficha JSON del servicio leída. |
| Sistema de Alerta de Bogotá (SAB): sensores en tiempo real · `idiger-sab-sensores` | encabezados | Responde | 200 | 850 ms | responde | Encabezados recibidos. |
| Sistema Distrital de Parques y Escenarios Deportivos (IDRD) · `idrd-parques` | ficha ArcGIS | Responde | 200 | 79 ms | responde | Ficha JSON del servicio leída. |
| Censo del arbolado urbano (SIGAU) · `jbb-arbolado-urbano` | ficha ArcGIS | Responde | 200 | 319 ms | responde | Ficha JSON del servicio leída. |
| Estaciones de la Línea 1 del Metro de Bogotá · `metro-linea1-estaciones` | ficha ArcGIS | Responde | 200 | 266 ms | responde | Ficha JSON del servicio leída. |
| Trazado de la Línea 1 del Metro de Bogotá · `metro-linea1-trazado` | ficha ArcGIS | Responde | 200 | 94 ms | responde | Ficha JSON del servicio leída. |
| POT: amenaza de inundación por desbordamiento · `pot-amenaza-inundacion-desbordamiento` | ficha ArcGIS | Responde | 200 | 124 ms | responde | Ficha JSON del servicio leída. |
| POT: amenaza por movimiento en masa (suelo urbano y de expansión) · `pot-amenaza-movimiento-masa-urbano` | ficha ArcGIS | Responde | 200 | 27 ms | responde | Ficha JSON del servicio leída. |
| POT: áreas de actividad · `pot-areas-de-actividad` | ficha ArcGIS | Responde | 200 | 31 ms | responde | Ficha JSON del servicio leída. |
| POT: red de infraestructura vial arterial · `pot-red-infraestructura-vial-arterial` | ficha ArcGIS | Responde | 200 | 109 ms | responde | Ficha JSON del servicio leída. |
| POT: tratamiento urbanístico · `pot-tratamiento-urbanistico` | ficha ArcGIS | Responde | 200 | 29 ms | responde | Ficha JSON del servicio leída. |
| RMCAB: mediciones de calidad del aire (IBOCA, PM10, PM2.5, ozono) · `rmcab-datos-calidad-aire` | encabezados | No responde | — | — | no-responde | No se pudo conectar con el servidor. |
| Estaciones de Policía (equipamientos de seguridad) · `scj-estaciones-policia` | ficha ArcGIS | Responde | 200 | 52 ms | responde | Ficha JSON del servicio leída. |
| Estaciones de calidad del aire (ubicación) · `sda-estaciones-calidad-aire` | ficha ArcGIS | Responde | 200 | 43 ms | responde | Ficha JSON del servicio leída. |
| Mapa estratégico de ruido: diurno, jornada ordinaria · `sda-mapa-ruido-diurno-ordinario` | ficha ArcGIS | Responde | 200 | 17 ms | responde | Ficha JSON del servicio leída. |
| Cicloparqueaderos (SDM) · `sdm-cicloparqueaderos` | ficha ArcGIS | Responde | 200 | 65 ms | responde | Ficha JSON del servicio leída. |
| Red semafórica (SDM) · `sdm-red-semaforica` | ficha ArcGIS | Responde | 200 | 24 ms | responde | Ficha JSON del servicio leída. |
| Sensores de conteo de bicicletas (SDM) · `sdm-sensores-conteo-bicicleta` | ficha ArcGIS | Responde | 200 | 702 ms | responde | Ficha JSON del servicio leída. |
| Sensores de conteo de vehículos (CGT, SDM) · `sdm-sensores-conteo-vehiculos` | ficha ArcGIS | Responde | 200 | 331 ms | responde | Ficha JSON del servicio leída. |
| Siniestralidad vial georreferenciada (SIGAT) · `sdm-siniestralidad` | ficha ArcGIS | Responde | 200 | 60 ms | responde | Ficha JSON del servicio leída. |
| Velocidades Bitcarrier (SDM, 2019-2022) · `sdm-velocidades-bitcarrier` | ficha ArcGIS | Responde | 200 | 330 ms | responde | Ficha JSON del servicio leída. |
| Estaciones de telecomunicaciones (SDP) · `sdp-estaciones-telecomunicacion` | ficha ArcGIS | Responde | 200 | 119 ms | responde | Ficha JSON del servicio leída. |
| Estratificación socioeconómica por manzana · `sdp-estratificacion-manzana` | ficha ArcGIS | Responde | 200 | 24 ms | responde | Ficha JSON del servicio leída. |
| POT: Estructura Ecológica Principal · `sdp-estructura-ecologica-principal` | ficha ArcGIS | Responde | 200 | 27 ms | responde | Ficha JSON del servicio leída. |
| Localidades de Bogotá · `sdp-localidades` | ficha ArcGIS | Responde | 200 | 270 ms | responde | Ficha JSON del servicio leída. |
| Proyecciones y retroproyecciones de población 2005-2035 · `sdp-proyecciones-poblacion` | encabezados | Responde | 200 | 3916 ms | responde | Encabezados recibidos. |
| Red de gas natural (SDP) · `sdp-red-gas-natural` | ficha ArcGIS | Responde | 200 | 113 ms | responde | Ficha JSON del servicio leída. |
| Unidad de Planeamiento Local (UPL) · `sdp-unidad-planeamiento-local` | ficha ArcGIS | Responde | 200 | 259 ms | responde | Ficha JSON del servicio leída. |
| Instituciones prestadoras de salud · `sds-ips-salud` | ficha ArcGIS | Responde | 200 | 99 ms | responde | Ficha JSON del servicio leída. |
| Colegios de Bogotá · `sed-colegios` | ficha ArcGIS | Responde | 200 | 96 ms | responde | Ficha JSON del servicio leída. |
| Estaciones de TransMiCable · `transmicable-estaciones` | ficha ArcGIS | Responde | 200 | 271 ms | responde | Ficha JSON del servicio leída. |
| Pilonas de TransMiCable · `transmicable-pilonas` | ficha ArcGIS | Responde | 200 | 101 ms | responde | Ficha JSON del servicio leída. |
| Estaciones troncales de TransMilenio · `transmilenio-estaciones-troncales` | ficha ArcGIS | Responde | 200 | 98 ms | responde | Ficha JSON del servicio leída. |
| GTFS estático de TransMilenio y SITP · `transmilenio-gtfs-estatico` | encabezados | Responde | 200 | 327 ms | responde | Encabezados recibidos. |
| GTFS Realtime de TransMilenio (posiciones, actualizaciones de viaje y alertas) · `transmilenio-gtfs-realtime` | encabezados | Responde | 200 | 164 ms | responde | Encabezados recibidos. |
| Paraderos zonales del SITP · `transmilenio-paraderos-zonales` | ficha ArcGIS | Responde | 200 | 109 ms | responde | Ficha JSON del servicio leída. |
| Alumbrado público por UPZ (UAESP) · `uaesp-alumbrado-por-upz` | ficha ArcGIS | Responde | 200 | 271 ms | responde | Ficha JSON del servicio leída. |
| Cestas públicas de residuos (UAESP) · `uaesp-cestas` | ficha ArcGIS | Responde | 200 | 98 ms | responde | Ficha JSON del servicio leída. |
| Contenerización de residuos (UAESP) · `uaesp-contenerizacion` | ficha ArcGIS | Responde | 200 | 91 ms | responde | Ficha JSON del servicio leída. |
| Puntos críticos de arrojo clandestino de residuos (UAESP) · `uaesp-puntos-criticos-arrojo-clandestino` | ficha ArcGIS | Responde | 200 | 93 ms | responde | Ficha JSON del servicio leída. |
