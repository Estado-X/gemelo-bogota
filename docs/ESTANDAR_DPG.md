# Estándar de bienes públicos digitales

El gemelo se construye para cumplir los nueve indicadores del [Digital Public Goods Standard](https://digitalpublicgoods.net/standard/), igual que Paradero. Esta tabla dice dónde está cada uno hoy, sin adelantarse. Es la misma del README, con una columna más: «Hoy».

Revisada el 3 de diciembre de 2026, con la versión 1.0. Los nombres de los indicadores se comprobaron ese día en la página del estándar.

| Indicador | Cómo lo cumple | Hoy |
| --- | --- | --- |
| 1. Relevancia para los ODS | ODS 11, ciudades sostenibles (metas 11.2 transporte, 11.3 planeación participativa, 11.5 desastres, 11.6 calidad del aire y 11.7 espacio público), y ODS 16.10, acceso a la información | Declarado |
| 2. Licencia abierta | MIT ([`LICENSE`](../LICENSE)). Las librerías que usa también son abiertas: MapLibre y PMTiles con BSD de 3 cláusulas, Zod y el SDK de MCP con MIT | Cumple |
| 3. Propiedad clara | Estado X y quienes contribuyen, declarado en la licencia. Paradero y la identidad de Croma, con su crédito en [`CREDITOS.md`](../CREDITOS.md). Quién lo mantiene y cómo se gobierna si Croma o una entidad lo adopta: lo decide Croma | Cumple; gobernanza por definir |
| 4. Independencia de plataforma | TypeScript, MapLibre, PMTiles y servicios abiertos. Sin mapas de terceros, sin llaves ni cuentas en el visor. Toda Bogotá viene en cuatro archivos dentro del repositorio, así que no depende de ningún servidor para verse | Cumple |
| 5. Documentación | [`README.md`](../README.md), [`docs/`](.), [`AGENTS.md`](../AGENTS.md), [`CONTRIBUTING.md`](../CONTRIBUTING.md), [`llms.txt`](../llms.txt) y cómo conectar el conector desde otros asistentes en [`OTRAS_IA.md`](OTRAS_IA.md) | Cumple |
| 6. Extracción de datos | Toda Bogotá en PMTiles y JSON, con su huella SHA-256 y sus cifras en [`muestras/toda-bogota/LEEME.md`](../muestras/toda-bogota/LEEME.md) y `resumen.json`; el relieve en PNG con su índice; el catálogo en JSON y en DCAT-AP 3.0.1, el perfil europeo ([`catalogo/dcat-ap.jsonld`](../catalogo/dcat-ap.jsonld)); y el conector responde JSON | Cumple |
| 7. Privacidad y ley | No recolecta datos de nadie y no trae datos de personas: de los lugares, solo el nombre, el tipo y la dirección, nunca teléfonos ni correos. Pensado para la Ley 1581 de 2012 | Cumple en esta versión |
| 8. Estándares y buenas prácticas | WGS 84, PMTiles, Mapbox Vector Tiles, GTFS-Realtime, DCAT-AP 3.0.1 con los vocabularios de la Unión Europea (sin errores en las validaciones básica, de tipos y de vocabularios del validador oficial de la Comisión Europea el 10 de diciembre de 2026), Model Context Protocol, pruebas automáticas en cada cambio (`npm run check`) y la meta de WCAG 2.2 AA que pide la Resolución 1519 de 2020 | Accesibilidad por medir |
| 9. No hacer daño | **9A, privacidad y seguridad de los datos:** sin cuentas, sin rastreo y sin datos de personas; los fallos de seguridad se reportan en privado ([`SECURITY.md`](../SECURITY.md)). **9B, contenido inapropiado o ilegal:** el gemelo no publica lo que escribe la gente; solo muestra datos oficiales, y los issues se moderan con el [código de conducta](../CODE_OF_CONDUCT.md). **9C, protección contra el acoso:** el [código de conducta](../CODE_OF_CONDUCT.md) dice qué no se acepta y cómo reportarlo en privado | Cumple en esta versión |

## Lo que falta antes de postular

- **Medir la accesibilidad** del visor con lector de pantalla, teclado, zoom y contraste, y escribir el resultado aquí. Hasta entonces, WCAG 2.2 AA es una meta, no un logro.
- **Definir la propiedad y la gobernanza:** quién mantiene el repositorio, quién responde los reportes privados de seguridad y de conducta, y cómo se entrega a una entidad que lo quiera adoptar. Lo decide Croma.
- **Postularlo** al registro de la Digital Public Goods Alliance. Si se postula, y cuándo, lo decide Croma.
