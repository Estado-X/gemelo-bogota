# En vivo: buses, lluvia, ríos, obras y bicicletas

Lo que el gemelo lee en vivo: **dónde van los buses de TransMilenio ahora**, leído del GTFS Realtime oficial, y **la lluvia y el nivel de las quebradas**, leídos del Sistema de Alerta de Bogotá del IDIGER, cada uno con su fuente y su hora. Esas dos están en el conector «Pregúntale a Bogotá» (la lluvia y los ríos, también en el visor desde la v1.3). Las obras, los desvíos y las bicicletas compartidas están solo en el visor. Más abajo, en «En vivo en el visor», va lo que hace la página. Lo demás del gemelo es una copia fechada.

## Los buses: qué responde

La herramienta `buses_en_vivo` del conector, con una zona opcional como `[oeste, sur, este, norte]` en grados; si no se da, la caja del Centro. Responde:

- **Cuántos buses hay en la zona**: `en_vivo` (último reporte de cinco minutos o menos) y `con_reporte_viejo` (más de cinco minutos: se cuentan aparte y no se presentan como en vivo).
- **Cada bus en vivo**, con su vehículo, su ruta, su posición y la hora de su último reporte en hora de Bogotá (`2026-11-22T18:36:59-05:00`), más «hace 1 minuto» en palabras.
- **La hora del feed** y **la hora en que el gemelo lo leyó**.
- **Una frase de procedencia** que dice quién publica el dato, si está en vivo o atrasado y que el gemelo no lo guarda.

La primera llamada real, el 22 de noviembre de 2026 a las 6:37 p. m., vio en el Centro **53 buses en vivo y 2 con reporte viejo**, con el feed de las 6:37:37 p. m.

## Cómo funciona

```
TransMilenio: positions.pb (se renueva cada unos 26 s)
  └─ src/en-vivo/transmilenio.ts   lo pide con mesura, tiempo límite y tope de tamaño, y lo lee en memoria
       └─ src/en-vivo/compartida.ts   caché compartida de 3 s y gracia de 90 s, como Paradero
            └─ src/en-vivo/buses.ts   filtra por zona, aplica la regla de los cinco minutos y escribe la procedencia
                 └─ mcp/servidor.ts   buses_en_vivo
```

1. **La URL sale del catálogo.** El módulo lee la ficha `catalogo/fuentes/transmilenio-gtfs-realtime.json`, validada con el esquema; de ahí salen la dirección, la entidad y la licencia de la frase de procedencia.
2. **Mesura.** El gemelo nunca le pide el feed a TransMilenio más de una vez cada 15 segundos. Si llega otra pregunta antes, responde con la última lectura buena. Si la última consulta falló y no hay lectura reciente, lo dice («para cuidar la fuente, el gemelo espera N segundos») en vez de insistir.
3. **Caché compartida de 3 segundos.** Todas las personas que preguntan en el mismo momento comparten una sola respuesta, y quien llega mientras va una consulta en camino se une a ella. Es la función `cached` de Paradero (`src/server/croma.ts`, licencia MIT), en español.
4. **Gracia de 90 segundos.** Si la fuente falla, la última lectura buena sigue sirviendo hasta 90 segundos, siempre con su hora y con una nota que dice que es la última buena. Después, el gemelo dice que no hay dato.
5. **Tiempo límite de 8 segundos** y un tope de 25 MB: si la fuente tarda o manda algo que no es el feed, se dice con un código claro (`tiempo_agotado`, `feed_muy_grande`, `feed_ilegible`, `sin_conexion`).
6. **La regla de los cinco minutos, dos veces.** Se aplica al feed entero (por la hora de su encabezado, con `frescura()` y frecuencia `tiempo-real`) y a cada bus (por la hora de su reporte), porque el feed trae buses cuyo último reporte tiene semanas.
7. **Filtro por zona** con las cajas de `src/zona.ts`. Una zona que no queda en Bogotá se rechaza.

El decodificador es `gtfs-realtime-bindings` 2.2.0 de MobilityData (Apache-2.0), con la forma oficial del mensaje. Se escogió la 2.2.0 porque la 3.0.0 tenía menos de dos semanas de publicada.

## Lo que el gemelo no hace con este dato

- **No lo guarda ni lo republica.** La licencia del tiempo real no está indicada ni en el comunicado ni en el manifiesto de TransMilenio. Por eso el feed solo se lee en memoria para mostrarlo en vivo, con su fuente y su hora. No va a `muestras/`, a ningún archivo ni a las pruebas: las pruebas arman sus propios feeds a mano.
- **No muestra la placa.** El feed la trae; el gemelo no la necesita y la deja por fuera.
- **No presenta como en vivo un dato viejo.**

## Límites

- **La ruta es el número interno del GTFS** (`route_id`, por ejemplo `11705`), no el código que se ve en el bus. Para el código hace falta cruzarlo con el GTFS estático o usar la API de Croma, que ya lo trae.
- **Cada conector tiene su propia mesura.** Cada copia del conector que esté abierta hace hasta una consulta cada 15 segundos: diez personas con el conector abierto pueden hacer hasta diez. Si lo en vivo llega a una página en internet, debe ir detrás de un solo servidor que comparta la caché.
- **La caja se recorta después.** El feed de TransMilenio viene entero (unos 380 KB y más de 3.000 buses el 22 de noviembre); el gemelo lo baja completo y filtra en su lado.
- **Sin las actualizaciones de viaje ni las alertas.** El feed también publica `tripupdates.pb` y `alerts.pb`; quedan para después.
- **La ficha del catálogo sigue diciendo que el contenido no se verificó.** Ya se comprobó que el feed trae, para cada bus, posición, ruta, hora y etiqueta; actualizar la ficha le toca a quien junte el catálogo.

## Correrlo

```bash
npm run pregunta                # el conector, con buses_en_vivo y sensores_en_vivo
npm run probar                  # todas las pruebas; la de humo se salta
GEMELO_HUMO=1 node node_modules/tsx/dist/cli.mjs --test pruebas/en-vivo-humo.test.ts
```

En PowerShell, la prueba de humo es `$env:GEMELO_HUMO=1; node node_modules/tsx/dist/cli.mjs --test pruebas/en-vivo-humo.test.ts`. Hace **una** consulta real al feed; úsala con mesura.

No necesita llaves ni cuentas: el feed de TransMilenio y los sensores del IDIGER se leen sin ellas.

## Los sensores del Sistema de Alerta de Bogotá

La segunda fuente en vivo: **la lluvia y el nivel de quebradas y ríos**, leídos del Sistema de Alerta de Bogotá (SAB) del IDIGER, con la herramienta `sensores_en_vivo` del conector.

- **Qué responde:** los pluviómetros (`tipo: "lluvia"`) o los sensores de nivel (`tipo: "nivel"`) de una zona o de toda Bogotá, cada uno con su estación, su lectura, su acumulado del día, su localidad y la hora de su reporte en hora de Bogotá. Dice cuántos están en vivo, cuántos atrasados y, en lluvia, cuántos marcan lluvia ahora.
- **La regla:** una lectura de más de 15 minutos no se cuenta como en vivo (los sensores reportan cada minuto).
- **Mesura:** caché compartida de 30 segundos y gracia de 5 minutos, con la misma función de Paradero; tiempo límite de 10 segundos y tope de 2 MB.
- **No se guarda.** La ficha de lluvia minutal del SAB tiene licencia Creative Commons Atribución-NoComercial 4.0. El gemelo lee al momento, dice la licencia en cada respuesta y no escribe nada en disco ni en las pruebas (las pruebas arman sus propias respuestas a mano).
- **Límites:** el servicio (`ServletTipoSensores`) no está documentado como API y puede cambiar; si cambia, el gemelo lo dice con un código (`sab_ilegible`). La licencia se leyó para la lluvia minutal; los otros tipos de sensor no tienen ficha propia. La hora del reporte se lee como hora de Bogotá.
- **Primera llamada real:** el 22 de noviembre de 2026 a las 8:12 p. m., 69 pluviómetros (64 en vivo y 5 atrasados, ninguno con lluvia en ese momento) y 17 sensores de nivel (12 en vivo y 5 atrasados).

El módulo es `src/en-vivo/idiger.ts`, con sus pruebas en `pruebas/en-vivo-idiger.test.ts`.

## En vivo en el visor (desde la v1.3)

El visor tiene una pastilla «En vivo · …» y una sección en la hoja (celular) o en el panel (computador). Lee, en el navegador de cada persona, directo de cada fuente oficial, y **no guarda nada**. Arranca sin esperar al mapa: funciona aunque el mapa 3D no se pueda dibujar.

| Qué | De dónde | Cada cuánto |
| --- | --- | --- |
| Lluvia y nivel de quebradas y ríos | Sistema de Alerta de Bogotá (SAB) del IDIGER, `app.sab.gov.co` | Cada 2 minutos |
| Estaciones de bicicletas compartidas, con bicis y puestos libres | El GBFS del operador del sistema, `bogota.publicbikesystem.net` | Cada minuto |
| Obras, cierres y desvíos vigentes con plan de manejo de tránsito | Secretaría de Movilidad, SIMUR, `sig.simur.gov.co` | Cada 30 minutos |

Solo se pide mientras la página está a la vista: si cambias de pestaña, se detiene.

- **Qué se muestra.** La lluvia con la clasificación diaria oficial (sin lluvia, baja, moderada, alta o muy alta); los niveles de quebradas y ríos; las obras, los cierres y los desvíos, dibujados en el mapa con líneas punteadas, y los que quedan «cerca», a 600 m o menos; y las estaciones de bicicletas con sus bicis y puestos libres.
- **Toda la ciudad, no tu zona.** A las fuentes se les pide Bogotá entera. Lo que queda cerca de ti se calcula en tu teléfono, así que las fuentes no saben dónde estás.
- **Sin guardar.** La lluvia minutal del SAB es de uso no comercial (Creative Commons Atribución-NoComercial 4.0): se muestra y nunca se guarda ni se redistribuye.
- **Si una fuente no responde,** la sección lo dice, sin inventar un valor.
- **La política de seguridad de la página** solo deja conexiones a `app.sab.gov.co`, `sig.simur.gov.co` y `bogota.publicbikesystem.net`. Se publica con GitHub Pages, sin servidor propio: no hay caché compartida, así que cada navegador consulta la fuente a su ritmo, y por eso los ritmos de arriba son pausados.

Límites:

- **Los niveles de los ríos van sin color de alerta.** El IDIGER no publica cómo leer sus umbrales, y el gemelo no los inventa.
- **Las obras, los desvíos y las bicicletas no declaran licencia.** Falta confirmarla con la Secretaría de Movilidad.
- **Los buses no están en el visor.** TransMilenio no deja que una página lea su feed; siguen solo en el conector.

Los módulos están en `visor/src/en-vivo-datos.ts` (pedir y leer cada fuente) y `visor/src/en-vivo-vista.ts` (lo que se ve).

### La agenda cultural: una copia diaria, no en vivo

La agenda cultural de la ciudad (bogota.gov.co) solo se publica como páginas web. Por eso **no es en vivo**: `npm run copias` la lee una vez al día (unas 50 páginas, con un segundo de pausa y el agente `GemeloDeBogota/1.3`) y escribe `muestras/copias/agenda.json`. El flujo `.github/workflows/copias-diarias.yml` lo corre todos los días a las 5:30 a. m. de Bogotá y vuelve a publicar el visor.

Los eventos se ubican con un índice pequeño sacado de la copia de la ciudad (`npm run copias:lugares`, que escribe `muestras/copias/lugares-conocidos.json`): el 10 de diciembre de 2026 se ubicaron 23 de 44 eventos. El visor los muestra como «Agenda cultural cerca» (a 3 km o menos) dentro de la parte en vivo, con un rótulo que dice que es una copia diaria. El sitio no declara licencia: cada evento enlaza a su página.

### Los cortes de agua: en pausa

La página del Acueducto responde a los programas con una verificación de robots (Radware) y no intentamos saltarla. El gemelo no muestra los cortes programados hasta que el Acueducto publique datos abiertos; se está preparando una solicitud.

## Lo que sigue

- **Los buses en el visor.** Los buses de TransMilenio siguen solo en el conector. Llevarlos a una página exige que TransMilenio permita leer su feed desde el navegador, o un servidor que comparta la caché entre todas las personas, para que la fuente reciba las mismas consultas con una persona que con cien mil.
- **Los cortes de agua,** cuando el Acueducto publique datos abiertos.
- **La API de Croma.** El código abierto de Paradero muestra cómo se conecta (dirección, encabezado de la llave, el endpoint `vehicles` y la forma de sus respuestas). En la v1 no hay adaptador. Cuando lo haya, deberá cumplir la misma forma que el lector de TransMilenio (`Lector` en `src/en-vivo/transmilenio.ts`), así cambiarlo no toca el conector; leer la llave solo de una variable de entorno, nunca del código ni de un mensaje; validar con Zod cada respuesta; usar el código de ruta de Croma (`route_code`) en vez del `route_id`; y sumar llegadas a paraderos y alertas con la misma regla de los cinco minutos. Si se usa, y cómo, lo decide Croma.
- **Las actualizaciones de viaje y las alertas** del GTFS Realtime de TransMilenio.
