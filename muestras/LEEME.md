# Muestras

Lo que el gemelo guarda de la ciudad dentro del repositorio, para que quien lo clone la vea sin cuenta, sin llaves y sin bajar nada más. **No son datos en vivo:** son una copia fechada (la agenda de `copias/` se vuelve a copiar cada día), y cada archivo dice de qué fecha es cada fuente.

| Carpeta | Qué es | Cómo se hizo |
| --- | --- | --- |
| [`toda-bogota/`](toda-bogota/) | Toda Bogotá en 3D en cuatro archivos: `bogota.pmtiles` (las 2.422.631 construcciones de Catastro, con el estrato de su manzana y las amenazas altas en las que caen, 81,0 MB), `verde.pmtiles` (los árboles, los parques, la estructura ecológica y los cuerpos de agua, 18,1 MB), `capas.pmtiles` (las cuatro amenazas del POT y el trazado de la Línea 1 del Metro, 1,9 MB) y `equipamientos.json` (5.647 lugares con su dirección revisada, 2,0 MB). Desde la v1.3 trae también `servicios.json`: 82 urgencias, 308 puntos de vacunación y 588 de wifi gratis, con la dirección como la publica la fuente, sin revisar contra Catastro. Lo lee el visor y, los lugares, también el conector | `npm run ciudad-liviana`, desde la copia completa de la ciudad y sin tráfico; `npm run servicios` para `servicios.json`, directo de los servicios de mapas de las entidades |
| [`copias/`](copias/) | La agenda cultural de la ciudad en `agenda.json`, y `lugares-conocidos.json`, un índice pequeño sacado de la copia de la ciudad con el que se ubican los eventos. Lo lee el visor, que la muestra como «Agenda cultural cerca», rotulada como copia diaria, no como dato en vivo | `npm run copias` la lee de bogota.gov.co una vez al día (unas 50 páginas, con un segundo de pausa), y un flujo de GitHub lo corre cada día a las 5:30 a. m. de Bogotá; `npm run copias:lugares` arma el índice |
| [`relieve/`](relieve/) | El relieve de los cerros que se ven desde la ciudad, en 121 teselas terrain-RGB con su índice (`indice.json`). Lo lee el visor | `npm run relieve`, con una sola consulta al servicio de terreno de IDECA |

Qué trae cada archivo de `toda-bogota/`, de dónde sale, con qué licencia, sus límites y sus cifras exactas está en su [`LEEME.md`](toda-bogota/LEEME.md); las mismas cifras, para leerlas con un programa, en `toda-bogota/resumen.json`. El contrato entre esos archivos y el visor está en [`src/ciudad-liviana.ts`](../src/ciudad-liviana.ts).

## El relieve

`relieve/` sale del modelo digital de terreno 2025 de IDECA (Creative Commons Atribución 4.0, ficha `ideca-modelo-digital-terreno-2025`), pedido el 23 de noviembre de 2026. Cubre la caja `-74.2, 4.4, -73.95, 4.88`: los cerros orientales de Usme a Torca con su otra ladera, y los del sur y el suroccidente, a unos 50 m por píxel. La altura va relativa a la sabana (2.550 m) y redondeada al metro. Pesa 5,2 MB.

El modelo solo cubre Bogotá: el 51,7 % de la caja cae en los municipios vecinos y llega sin altura. Ahí se repite la de la ladera más cercana, solo para que el relieve no se corte en un barranco; no es una medición, y lo dice el índice en `limites`. Fuera de la caja todo queda plano, a la altura de la sabana. El índice trae también la huella de cada tesela.

## La agenda cultural

bogota.gov.co solo publica la agenda como páginas web, así que se copia una vez al día. El 10 de diciembre de 2026, 23 de 44 eventos quedaron ubicados en el mapa. El sitio no declara licencia: cada evento enlaza a su página. Lo que sí se lee en vivo (lluvia, ríos, obras y bicicletas) no se guarda aquí: el visor lo pide al momento y directo de la fuente.

## Las reglas

- **Cada archivo conserva la licencia de su fuente,** no la del código. Casi todo es Creative Commons Atribución 4.0. Los colegios, las estaciones de policía, los CAI y las estaciones de TransMilenio son Creative Commons Atribución-CompartirIgual 4.0: quien reutilice `bogota.pmtiles` o `equipamientos.json` comparte lo derivado con esa misma licencia.
- **Solo se pidió lo necesario.** De los lugares, el nombre, el tipo y la dirección: nunca teléfonos ni correos. De los árboles, la especie y la altura. De la tabla «Predios» de Catastro, el código de lote, el código de uso y su área. Nada identifica a una persona.
- **Las coordenadas de los lugares van en grados** (WGS 84).
- **Ningún archivo de teselas pasa de 95 MB,** para que quepa en GitHub.

## Para renovarlas

`npm run ciudad` baja la copia completa de la ciudad (una vez, con permiso de quien mantiene el repositorio: es tráfico a servidores públicos). Luego `npm run ciudad-liviana -- --bajar` pide, una sola vez, las direcciones y las placas que falten, y `npm run ciudad-liviana` rehace los cuatro archivos sin tráfico (con `-- --solo-capas`, solo `capas.pmtiles`). El relieve se rehace con `npm run relieve`. La copia completa de la ciudad no va al repositorio: vive en `ciudad/` o donde diga `GEMELO_CIUDAD`.

Los datos son de las entidades que los publican: Catastro Distrital (UAECD), IDECA, Jardín Botánico de Bogotá, IDRD, Secretaría Distrital de Planeación, Empresa de Acueducto y Alcantarillado de Bogotá, Secretaría Distrital de Salud, Secretaría de Educación del Distrito, Secretaría Distrital de Seguridad, Convivencia y Justicia, Bomberos de Bogotá, IDARTES, TRANSMILENIO S.A. y Empresa Metro de Bogotá.
