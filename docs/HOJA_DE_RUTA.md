# Hoja de ruta

El gemelo crece por los siete sistemas de [`MARCO.md`](MARCO.md). Antes de la versión 1.0 hubo versiones de prueba, entre noviembre y diciembre de 2026; de ellas quedaron el catálogo, lo en vivo y la forma de trabajar.

## v1.0 · Toda Bogotá, liviana y abierta (3 dic 2026)

- **Toda Bogotá en 3D dentro del repositorio,** en tres archivos de `muestras/toda-bogota/` con su contrato en `src/ciudad-liviana.ts`: las 2.422.631 construcciones de Catastro con su altura, su uso y su manzana (`bogota.pmtiles`, 80,1 MB); los 1.472.670 árboles, los 5.311 parques y las 4.553 zonas de la estructura ecológica (`verde.pmtiles`, 16,5 MB); y 5.647 lugares con su nombre oficial, su construcción, su manzana y su dirección revisada contra las placas de Catastro (`equipamientos.json`).
- **Un visor de una pantalla** (`npm run visor`): abre en el Centro hacia Monserrate, con cinco bloques de lugares (Educación, Salud, Seguridad y emergencias, Movilidad y Cultura), lo verde siempre encendido, la ficha completa de cada edificio y de cada punto, lo encendido guardado en el enlace, lista alternativa al mapa, teclado, tema claro y oscuro, pantallas desde 400 px y nada externo.
- **«Pregúntale a Bogotá»** con ocho herramientas de solo lectura: los lugares por bloque, por manzana y cerca de un punto; el catálogo; y los buses de TransMilenio y los sensores del IDIGER en vivo.
- **Un catálogo de 61 fuentes** con su licencia, su frescura y sus límites, y un vigilante que pregunta si cada una sigue respondiendo.
- **La casa abierta:** licencia MIT, plantillas de issues y de pull requests, `CONTRIBUTING.md`, `SECURITY.md`, código de conducta, reglas para cualquier agente de IA (`AGENTS.md`, `llms.txt`) y cómo conectar el conector desde otros asistentes (`docs/OTRAS_IA.md`).

## Lo que sigue después de la v1

### Datos que faltan

- **La dirección de las IPS.** Su servicio de mapas no respondió el día en que se pidió, así que las 3.059 van sin dirección. Hay que volver a correr `npm run ciudad-liviana -- --bajar` cuando responda.
- **Los paraderos del SITP.** Son más de 7.000 puntos y llenarían el mapa: falta decidir cómo mostrarlos sin taparlo todo (por ejemplo, solo al acercarse). Es un issue pendiente.
- **Más bloques:** los parques como lugares que se buscan y se tocan, no solo como verde de fondo; las bibliotecas; y después el deporte y el cuidado.

### Lo que el visor todavía no muestra

- **El riesgo en el visor:** las amenazas del POT (movimiento en masa, inundación, incendio forestal) y la respuesta sísmica, con sus límites dichos.
- **Lo en vivo en el visor:** los buses de TransMilenio y los sensores del IDIGER, que hoy solo están en el conector, con la misma regla de frescura y sin guardar nada.
- **Distancias por las calles,** no en línea recta, para preguntar qué tan lejos queda de verdad un colegio, un centro de salud o un paradero.

### Para todas las personas

- **Medir WCAG 2.2 AA** con lector de pantalla, solo teclado, zoom y contraste, escribir el resultado en [`ESTANDAR_DPG.md`](ESTANDAR_DPG.md) y arreglar lo que falle. Hasta entonces es una meta, no un logro.
- **Publicarlo en la web,** para quien no quiera clonar nada: `npm run visor:construir` ya lo deja listo para cualquier servidor de archivos que acepte pedidos por rangos. Dónde y con qué nombre se publica lo decide Croma.

### Con Croma

- La API de Croma para los buses y las llegadas a los paraderos, por el mismo camino de lo en vivo ([`EN_VIVO.md`](EN_VIVO.md)).
- «Pregúntale a Bogotá» dentro de Paradero y de cualquier app que lo quiera usar.
- Quién mantiene el repositorio, cómo se gobierna y si se postula como bien público digital. Lo decide Croma.

## Después · Escenarios

- El primer «qué pasaría si», empezando por la Línea 1 del Metro, con sus supuestos escritos y separados de los datos observados.

## Siempre

- Cumplir los nueve indicadores del estándar de bienes públicos digitales ([`ESTANDAR_DPG.md`](ESTANDAR_DPG.md)).
- Español claro, accesibilidad como diseño y ningún dato personal.
