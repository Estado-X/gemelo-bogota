/**
 * El LEEME de `muestras/toda-bogota/`, escrito con las cifras de la corrida (nada a mano): de dónde sale, cuándo,
 * con qué licencia, sus huellas y sus límites.
 */
import { BIT_AMENAZA, CAPA_AMENAZA, CAPA_METRO, type IdAmenaza } from "../../src/ciudad-liviana";
import { LIMITE_CERCANIA_M } from "../../src/edificios";
import { AMENAZAS, type ResumenCapas } from "./capas";
import { NIVELES_ARBOLES, type ResumenVerde } from "./verde";

interface Conteo {
  total: number;
  adentro: number;
  a_30_m: number;
  suelto: number;
  casa: number;
  no_casa: number;
  /** v1.4: la fuente no publica dirección y va la placa de Catastro del predio. */
  solo_catastro: number;
  sin_dato: number;
  con_manzana: number;
}

export interface DatosLeeme {
  generado: string;
  teselas: {
    bytes: number;
    sha256: string;
    construcciones: number;
    con_uso: number;
    con_categoria: number;
    con_manzana: number;
    manzana: { por_lote: number; por_donde_cae: number; ninguna: number; manzanas: number };
    estrato: {
      casaron: number;
      no_casaron: number;
      codigo_raro: number;
      sin_manzana: number;
      por_estrato: Record<string, number>;
      manzanas_con_estrato: number;
      tabla: { filas: number; fuera_de_rango: number; repetidas: number; manzanas: number };
    };
    amenaza_alta: { alguna: number; por_amenaza: Record<string, number> };
    niveles: { z: number; area_min_m2: number; construcciones: number; teselas: number; bytes: number; tesela_mayor_kb: number }[];
  };
  verde: ResumenVerde;
  capas: ResumenCapas;
  equipamientos: {
    bytes: number;
    sha256: string;
    total: number;
    por_categoria: Record<string, Conteo>;
    por_subtipo: Record<string, Conteo>;
    manzana: { lote_y_capa: number; lote_lejos: number; lote_sin_manzana: number; por_construccion: number; por_punto: number; ninguna: number };
    direcciones: Record<string, unknown>;
    varias_construcciones: number;
  };
  fuentes: { id: string; nombre: string; fecha: string; como: string; licencia: string }[];
  pisos_alta: number;
}

const miles = (n: number) => n.toLocaleString("es-CO");
const mb = (b: number) => (b / 1_000_000).toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NOMBRE: Record<string, string> = { salud: "Salud", educacion: "Educación", seguridad: "Seguridad y emergencias", cultura: "Cultura", movilidad: "Movilidad" };
const NOMBRE_SUBTIPO: Record<string, string> = {
  ips: "Instituciones de salud (IPS)",
  colegio: "Sedes de colegio",
  policia: "Estaciones de policía",
  cai: "CAI",
  bomberos: "Estaciones de bomberos",
  cultural: "Equipamientos culturales",
  transmilenio: "Estaciones troncales de TransMilenio",
  metro: "Estaciones de la Línea 1 del Metro",
};
const fila = (nombre: string, v: Conteo) => `| ${nombre} | ${miles(v.total)} | ${miles(v.adentro)} | ${miles(v.a_30_m)} | ${miles(v.suelto)} | ${miles(v.con_manzana)} | ${miles(v.casa)} | ${miles(v.no_casa)} | ${miles(v.solo_catastro)} | ${miles(v.sin_dato)} |`;
const NOMBRE_AMENAZA: Record<IdAmenaza, string> = {
  inundacion: "Inundación por desbordamiento",
  jarillon: "Inundación por rompimiento de jarillón",
  movimiento: "Movimiento en masa",
  incendio: "Incendio forestal",
};
const pct = (n: number, de: number) => (de > 0 ? ((100 * n) / de).toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "0");
/** El lado de un cuadrito de `celda` unidades en el nivel `z`, en metros, en la latitud de Bogotá. */
const ladoEnMetros = (celda: number, z: number) => Math.round(((celda * 40_075_016 * Math.cos((4.6 * Math.PI) / 180)) / 2 ** z / 4096) * 10) / 10;

export function escribirLeeme(d: DatosLeeme): string {
  const cats = Object.entries(d.equipamientos.por_categoria);
  const suma = (k: keyof Conteo) => cats.reduce((s, [, v]) => s + v[k], 0);
  const dir = d.equipamientos.direcciones as {
    capas_sin_bajar?: string[];
    sin_unir?: number;
    sin_unir_por_capa?: Record<string, number>;
    casa_mismo_lote?: number;
    casa_a_30_m?: number;
    solo_catastro_mismo_lote?: number;
    solo_catastro_a_30_m?: number;
    solo_catastro_sin_placa?: Record<string, number>;
    placas?: { placas: number; publicado: string; bajada: string };
    capas?: Record<string, { bajada: string }>;
  };
  // El día en que se pidieron las direcciones (`--bajar`): el de la última que llegó. No el de esta corrida, que no las pide.
  const diaBajar = Object.values(dir.capas ?? {})
    .map((c) => c.bajada.slice(0, 10))
    .sort()
    .at(-1);
  const sinBajar = dir.capas_sin_bajar ?? [];
  const sinUnirOtras = Object.entries(dir.sin_unir_por_capa ?? {}).filter(([c]) => !sinBajar.includes(c));
  const aligerados = NIVELES_ARBOLES.filter((n) => n.celda > 0)
    .map((n) => `en el ${n.z}, cuadritos de unos ${ladoEnMetros(n.celda, n.z).toLocaleString("es-CO")} m de lado`)
    .join("; ");
  const l: string[] = [];
  l.push(
    "# Toda Bogotá, liviana",
    "",
    "Toda Bogotá en 3D en cuatro archivos, para que quien clone el repositorio la vea sin cuenta, sin llaves y sin bajar la copia completa de la ciudad. Los arma `npm run ciudad-liviana` (`scripts/ciudad-liviana.ts`) con la copia de la ciudad que baja `npm run ciudad`, y los lee el visor (`visor/`). El contrato entre los dos está en `src/ciudad-liviana.ts` (versión 1.4).",
    "",
    `**No son datos en vivo.** Son una foto: las construcciones y los predios de Catastro de la versión 10.26 (publicada en noviembre de 2026), el censo del arbolado publicado en octubre de 2026, y los parques, la estructura ecológica, el agua, el estrato, las amenazas del POT, el trazado del metro, los lugares y sus direcciones bajados entre noviembre y diciembre de 2026. Este archivo se generó el ${d.generado.slice(0, 10)}.`,
    "",
    "| Archivo | Qué es | Peso | Huella SHA-256 |",
    "| --- | --- | --- | --- |",
    `| \`bogota.pmtiles\` | Las ${miles(d.teselas.construcciones)} construcciones de Catastro en teselas vectoriales (PMTiles v3) | ${mb(d.teselas.bytes)} MB | \`${d.teselas.sha256}\` |`,
    `| \`verde.pmtiles\` | Los ${miles(d.verde.arboles.total)} árboles del Jardín Botánico, ${miles(d.verde.parques.total)} parques del IDRD, ${miles(d.verde.estructura.total)} zonas de la estructura ecológica principal y ${miles(d.verde.agua.total)} cuerpos de agua del Acueducto, en teselas vectoriales (PMTiles v3) | ${mb(d.verde.bytes)} MB | \`${d.verde.sha256}\` |`,
    `| \`capas.pmtiles\` | Las cuatro amenazas del POT con su categoría y el trazado de la Línea 1 del Metro, las capas que se encienden en el panel, en teselas vectoriales (PMTiles v3) | ${mb(d.capas.bytes)} MB | \`${d.capas.sha256}\` |`,
    `| \`equipamientos.json\` | ${miles(d.equipamientos.total)} lugares de salud, educación, seguridad y emergencias, cultura y movilidad, con su tipo, su construcción, su manzana y su dirección revisada | ${mb(d.equipamientos.bytes)} MB | \`${d.equipamientos.sha256}\` |`,
    "| `resumen.json` | Las mismas cifras de este LEEME, para leerlas con un programa | — | — |",
    "",
    "Los megabytes son de 1.000.000 de bytes.",
    "",
    "## De dónde sale",
    "",
    "| Fuente | Ficha del catálogo | Fecha | Cómo se tomó | Licencia |",
    "| --- | --- | --- | --- | --- |",
    ...d.fuentes.map((f) => `| ${f.nombre} | \`${f.id}\` | ${f.fecha} | ${f.como} | ${f.licencia} |`),
    "",
    "Cada archivo conserva la licencia de sus fuentes, no la del código. Casi todo es Creative Commons Atribución 4.0. Los colegios (Secretaría de Educación), las estaciones de policía y los CAI (Secretaría de Seguridad) y las estaciones de TransMilenio son Creative Commons Atribución-CompartirIgual 4.0: de ellos salen parte de las categorías `c` de las teselas y parte de `equipamientos.json`, así que quien reutilice esos dos archivos comparte lo derivado con esa misma licencia. `verde.pmtiles` y `capas.pmtiles` son todo Atribución 4.0. Cada PMTiles trae en sus metadatos la lista `fuentes` (ficha, nombre, día en que se bajó, licencia y dirección), que el visor muestra en «Fuentes y fechas».",
    "",
    "Solo se pidió lo necesario. De los lugares, solo el nombre, el tipo y, aparte, el campo de dirección: nunca teléfonos ni correos (la capa de los CAI los trae, y no se piden). De los árboles, solo la especie y la altura. De la tabla «Predios», solo el código de lote, el código de uso y su área. De la estratificación, solo el código de la manzana y su estrato. Nada identifica a una persona. El estrato es una clasificación de los inmuebles de la manzana para cobrar los servicios públicos, no un dato de quienes viven allí: va como atributo de la manzana y no se cruza con datos de personas.",
    "",
    "## `bogota.pmtiles`",
    "",
    "Un solo archivo PMTiles v3 con teselas vectoriales (Mapbox Vector Tile 2.1, comprimidas con gzip) de los niveles 11 a 15, con una capa, `construcciones`. Más cerca del nivel 15, el visor amplía las del 15. Cada construcción lleva solo seis números y un código:",
    "",
    "- `a`: la altura en metros, entera: los pisos sobre el suelo de Catastro (CONNPISOS) por 3, y como mínimo 3.",
    "- `c`: las categorías de lugares como suma de bits: 1 salud, 2 educación, 4 seguridad y emergencias, 8 cultura, 16 movilidad. Ausente si no tiene ninguna.",
    "- `u`: el grupo de uso principal de su lote según la tabla «Predios» de Catastro, como posición en `GRUPOS_DE_USO` de `src/edificios.ts` (0 vivienda, 1 comercio, 2 oficinas…). Ausente si su lote no casó con la tabla.",
    "- `e`: solo en las que tienen un equipamiento: el id de la construcción (su línea en `construcciones.ndjson` de la copia de la ciudad, desde 1), para buscar sus equipamientos en `equipamientos.json` por el campo `edificio`.",
    "- `m`: en todas las que caen en una manzana catastral: el código de la manzana (sector y manzana, 9 dígitos), el mismo del campo `manzana` de `equipamientos.json`, para que la ficha de cualquier construcción diga su manzana y liste lo que hay en ella. Es el código del lote de la construcción (los 9 primeros dígitos de LOTECODIGO) si está en la capa de manzanas de Catastro; si no, la manzana donde cae la construcción (el centro de su caja o, si ese queda afuera, uno de sus vértices).",
    "- `s` (v1.1): el estrato de su manzana según la estratificación de la Secretaría de Planeación: de 1 a 6, o 0 si la manzana no tiene estrato asignado (por ejemplo, porque no es residencial). La manzana de Planeación es el código de Catastro sin su 7.º carácter (8 dígitos en vez de 9). Ausente si su manzana no casó con la tabla.",
    `- \`x\` (v1.1): las amenazas del POT de categoría **alta** en las que cae la construcción, como suma de bits: ${Object.entries(BIT_AMENAZA)
      .map(([k, v]) => `${v} ${NOMBRE_AMENAZA[k as IdAmenaza].toLowerCase()}`)
      .join(", ")}. Se mira un solo punto de su huella: sobre la línea que cruza la mitad de su forma, el centro del tramo más ancho que queda adentro, así que el punto siempre cae dentro de la construcción. Ausente si no cae en ninguna amenaza alta.`,
    "",
    `De las ${miles(d.teselas.construcciones)} construcciones, ${miles(d.teselas.con_uso)} traen el uso de su lote y ${miles(d.teselas.con_categoria)} tienen al menos un equipamiento. ${miles(d.teselas.con_manzana)} tienen manzana, en ${miles(d.teselas.manzana.manzanas)} manzanas: ${miles(d.teselas.manzana.por_lote)} por el código de su lote y ${miles(d.teselas.manzana.por_donde_cae)} por donde caen. Las otras ${miles(d.teselas.manzana.ninguna)} no caen en ninguna manzana de la capa y van sin \`m\`.`,
    "",
    `**El estrato.** La tabla de Planeación trae ${miles(d.teselas.estrato.tabla.filas)} manzanas${d.teselas.estrato.tabla.fuera_de_rango > 0 ? ` (${miles(d.teselas.estrato.tabla.fuera_de_rango)} con un estrato o un código fuera de forma, que no se usan)` : ""}${d.teselas.estrato.tabla.repetidas > 0 ? ` y ${miles(d.teselas.estrato.tabla.repetidas)} códigos repetidos` : ""}. ${miles(d.teselas.estrato.casaron)} construcciones casaron con un estrato (el ${pct(d.teselas.estrato.casaron, d.teselas.construcciones)} %), en ${miles(d.teselas.estrato.manzanas_con_estrato)} manzanas. ${miles(d.teselas.estrato.no_casaron)} están en una manzana de Catastro que no aparece en la tabla, ${miles(d.teselas.estrato.codigo_raro)} en una manzana con un código que no tiene 9 dígitos (no se traduce) y ${miles(d.teselas.estrato.sin_manzana)} no tienen manzana: todas esas van sin \`s\`.`,
    "",
    "| Estrato | Construcciones |",
    "| --- | --- |",
    ...Object.entries(d.teselas.estrato.por_estrato).map(([e, n]) => `| ${e === "0" ? "0 (sin estrato asignado)" : e} | ${miles(n)} |`),
    "",
    `**Las amenazas altas.** ${miles(d.teselas.amenaza_alta.alguna)} construcciones caen en al menos una amenaza alta: ${AMENAZAS.map((a) => `${miles(d.teselas.amenaza_alta.por_amenaza[a.id] ?? 0)} en ${NOMBRE_AMENAZA[a.id].toLowerCase()}`).join(", ")}. Una construcción puede estar en varias.`,
    "",
    `En el nivel 15 entran todas. Más lejos se quitan las pequeñas, que no alcanzan a verse; las que tienen un equipamiento entran siempre, y una construcción de ${d.pisos_alta} pisos o más entra con la cuarta parte del área mínima. Los bordes se simplifican menos de una unidad de la tesela (en el nivel 11, unos 5 m; en el 15, unos 15 cm). Una construcción con equipamiento tan pequeña que se deshace al redondear se dibuja como un cuadrito en su sitio.`,
    "",
    "| Nivel | Entran las de al menos | Construcciones | Teselas | Peso | La tesela más pesada |",
    "| --- | --- | --- | --- | --- | --- |",
    ...d.teselas.niveles.map((n) => `| ${n.z} | ${n.area_min_m2 === 0 ? "todas" : `${miles(n.area_min_m2)} m²`} | ${miles(n.construcciones)} | ${miles(n.teselas)} | ${mb(n.bytes)} MB | ${miles(n.tesela_mayor_kb)} KB |`),
    "",
    "Lo escribe un escritor propio y pequeño de PMTiles v3 (`scripts/ciudad-liviana/pmtiles.ts`); `pruebas/ciudad-liviana.test.ts` lo lee de vuelta con la librería `pmtiles` y la tesela con `@mapbox/vector-tile`, la que usa MapLibre.",
    "",
    "## `verde.pmtiles`",
    "",
    `Un solo archivo PMTiles v3, como el de las construcciones, con cuatro capas. El visor lo muestra siempre: abre en el Centro en el nivel 15 e inclinado, y a lo lejos pide teselas de niveles más bajos, así que los árboles están desde el nivel ${d.verde.arboles_minzoom} y los parques, la estructura ecológica y el agua desde el ${d.verde.poligonos_minzoom}. Pesa ${mb(d.verde.bytes)} MB, lejos del tope de 95.`,
    "",
    `- \`arboles\`: cada árbol del censo del arbolado urbano del Jardín Botánico, como un punto, con \`a\` = su altura en metros, entera (la altura total de la fuente, redondeada, y al menos 1 m si la fuente dice más de 0). ${miles(d.verde.arboles.con_altura)} traen altura y ${miles(d.verde.arboles.sin_altura)} no; la mayor es de ${miles(d.verde.arboles.altura_max)} m. En el nivel 15 están todos. En los niveles más bajos se aligeran: en cada cuadrito queda solo el más alto (${aligerados}).`,
    `- \`parques\`: los ${miles(d.verde.parques.total)} parques del IDRD, con \`n\` = su nombre (${miles(d.verde.parques.con_nombre)} lo traen) y \`t\` = su tipo (${miles(d.verde.parques.con_tipo)}), como «Parque vecinal» o «Parque de bolsillo».`,
    `- \`estructura-ecologica\`: las ${miles(d.verde.estructura.total)} zonas de la estructura ecológica principal del POT (Secretaría de Planeación), con \`n\` = su nombre (${miles(d.verde.estructura.con_nombre)}) y \`t\` = su elemento según la fuente (${miles(d.verde.estructura.con_tipo)}), como «Reservas Distritales de Humedal» o «Cuerpos de agua naturales». Casi todas son ríos, quebradas y lagunas del sistema hídrico.`,
    `- \`agua\` (v1.1): los ${miles(d.verde.agua.total)} cuerpos de agua del Acueducto (según sus nombres, sobre todo lagunas, y también canales, ríos, lagos, humedales, quebradas y embalses, dibujados como polígonos), con \`n\` = su nombre (${miles(d.verde.agua.con_nombre)} lo traen). No llevan \`t\`: la fuente da el tipo como un código (${Object.entries(d.verde.agua.por_codigo_tipo)
      .map(([k, n]) => `${k}: ${miles(n)}`)
      .join("; ")}) y su tabla de valores no está en el catálogo ni en la copia de la ciudad, así que no se traduce.`,
    "",
    "Los tipos que la fuente escribe en mayúsculas («PARQUE VECINAL») van como frase («Parque vecinal»); los nombres van tal como los publica la fuente. Los bordes de los parques y de la estructura ecológica se simplifican igual que los de las construcciones.",
    "",
    "| Nivel | Árboles | Pedazos de parque | Pedazos de estructura ecológica | Pedazos de agua | Teselas | Peso | La tesela más pesada |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...d.verde.niveles.map((n) => `| ${n.z} | ${miles(n.arboles)} | ${miles(n.parques)} | ${miles(n.estructura)} | ${miles(n.agua)} | ${miles(n.teselas)} | ${mb(n.bytes)} MB | ${miles(n.tesela_mayor_kb)} KB |`),
    "",
    "Un parque grande cae en varias teselas: por eso hay más pedazos que parques.",
    "",
    "## `capas.pmtiles`",
    "",
    `Un solo archivo PMTiles v3 (v1.1) con las capas que se encienden en el panel del visor y arrancan apagadas, de los niveles ${d.capas.minzoom} a ${d.capas.maxzoom}, con los bordes simplificados como los de lo verde. Pesa ${mb(d.capas.bytes)} MB.`,
    "",
    ...AMENAZAS.map((a) => `- \`${CAPA_AMENAZA[a.id]}\`: las zonas de amenaza por ${NOMBRE_AMENAZA[a.id].toLowerCase()} del POT, con \`g\` = su categoría (1 baja, 2 media, 3 alta).`),
    `- \`${CAPA_METRO}\`: el trazado de la Línea 1 del Metro, como línea, con \`n\` = su nombre según la fuente${d.capas.metro.nombre ? ` («${d.capas.metro.nombre}»)` : ""}.`,
    "",
    "La categoría sale de `CATEGORIZACION_AMENAZA`. Una zona con otro valor no entra al archivo: en incendio forestal la fuente trae un 13, que su ficha del catálogo describe como «Área no zonificable». En cada tesela, los pedazos de una misma categoría van juntos en un solo elemento.",
    "",
    "| Amenaza | Zonas en la fuente | Baja (1) | Media (2) | Alta (3) | Fuera por otro valor | Polígonos |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...AMENAZAS.map((a) => {
      const r = d.capas.amenazas[a.id];
      const fuera = r.fuera > 0 ? `${miles(r.fuera)} (${Object.entries(r.valores_fuera).map(([v, n]) => `${miles(n)} con ${v}`).join(", ")})` : "0";
      return `| ${NOMBRE_AMENAZA[a.id]} | ${miles(r.zonas)} | ${miles(r.por_categoria[1])} | ${miles(r.por_categoria[2])} | ${miles(r.por_categoria[3])} | ${fuera} | ${miles(r.poligonos)} |`;
    }),
    "",
    `Cada zona de la fuente es un multipolígono (una categoría en una clase de suelo); sus polígonos se cortan uno por uno. El metro es ${d.capas.metro.lineas === 1 ? "una línea" : `${miles(d.capas.metro.lineas)} líneas`} de ${miles(d.capas.metro.vertices)} vértices.`,
    "",
    "| Nivel | Elementos de amenaza | Pedazos del metro | Teselas | Peso | La tesela más pesada |",
    "| --- | --- | --- | --- | --- | --- |",
    ...d.capas.niveles.map((n) => `| ${n.z} | ${miles(n.amenazas)} | ${miles(n.metro)} | ${miles(n.teselas)} | ${mb(n.bytes)} MB | ${miles(n.tesela_mayor_kb)} KB |`),
    "",
    "## `equipamientos.json`",
    "",
    "Versión 2. Cada lugar trae su bloque (`categoria`) y su tipo dentro del bloque (`subtipo`; la lista está en `SUBTIPOS` de `src/ciudad-liviana.ts`): el visor le da a cada uno su signo.",
    "",
    `Cada lugar se pega con la regla del repositorio (\`pegarEquipamiento\` en \`src/edificios.ts\`): a la construcción que contiene su punto o, si no cae en ninguna, a la más cercana a ${LIMITE_CERCANIA_M} m o menos. Las estaciones de TransMilenio y del metro, en cambio, se pegan solo si su punto cae adentro de una construcción: una estación al lado de una casa no es esa casa. Las del metro son polígonos y se usa el centro de su caja. Si lo contienen varias (una torre sobre su plataforma), se queda con la más alta, que es la que se ve y se toca en 3D: pasó con ${miles(d.equipamientos.varias_construcciones)}. Si no hay ninguna tan cerca, queda suelto (\`edificio\`: null).`,
    "",
    `La manzana es el código del lote de su construcción (los 9 primeros dígitos de LOTECODIGO: sector y manzana), comprobado contra la capa de manzanas de Catastro: ${miles(d.equipamientos.manzana.lote_y_capa)} casaron con una manzana de la capa que está a ${LIMITE_CERCANIA_M} m o menos del punto y ${miles(d.equipamientos.manzana.lote_lejos)} con una más lejana. En ${miles(d.equipamientos.manzana.lote_sin_manzana)} el código del lote no está en la capa: esos, y los de una construcción sin código de lote, llevan la manzana donde cae su construcción, la misma \`m\` de las teselas (${miles(d.equipamientos.manzana.por_construccion)}). Los sueltos llevan la manzana que contiene su punto (${miles(d.equipamientos.manzana.por_punto)}). ${miles(d.equipamientos.manzana.ninguna)} se quedaron sin manzana.`,
    "",
    "| Bloque | Lugares | Adentro | A 30 m o menos | Sueltos | Con manzana | Dirección: casa | No casa | Solo Catastro | Sin dato |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...cats.map(([c, v]) => fila(NOMBRE[c] ?? c, v)),
    `| **Todos** | ${miles(suma("total"))} | ${miles(suma("adentro"))} | ${miles(suma("a_30_m"))} | ${miles(suma("suelto"))} | ${miles(suma("con_manzana"))} | ${miles(suma("casa"))} | ${miles(suma("no_casa"))} | ${miles(suma("solo_catastro"))} | ${miles(suma("sin_dato"))} |`,
    "",
    "Por tipo de lugar:",
    "",
    "| Tipo (`subtipo`) | Lugares | Adentro | A 30 m o menos | Sueltos | Con manzana | Dirección: casa | No casa | Solo Catastro | Sin dato |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...Object.entries(d.equipamientos.por_subtipo).map(([t, v]) => fila(`${NOMBRE_SUBTIPO[t] ?? t} (\`${t}\`)`, v)),
    "",
    "### La revisión de la dirección",
    "",
    `Las capas de lugares de la copia de la ciudad no traen dirección: se le volvió a pedir a cada servicio oficial solo ese campo, y se unió a cada equipamiento por su punto. Las placas domiciliarias de Catastro se bajaron una vez, completas, del portal de datos abiertos (${miles(dir.placas?.placas ?? 0)} placas de la versión publicada el ${dir.placas?.publicado ?? "[sin fecha]"}).`,
    "",
    `Las dos direcciones se llevan a una sola forma (\`scripts/ciudad-liviana/direcciones.ts\`): Calle, Cl y CL son CL; Carrera, Kr y Cra son KR; Avenida Calle y Avenida Carrera cuentan como calle y carrera del mismo número; #, No. y - separan; Bis y las letras se pegan a su número; Sur y Este van al final; la placa va sin ceros a la izquierda. Una «E» suelta puede ser la letra o Este, y se prueban las dos. Luego se compara con las placas del mismo lote y con las que están a ${LIMITE_CERCANIA_M} m o menos del punto:`,
    "",
    `- \`casa\`: una de esas placas dice lo mismo (${miles(dir.casa_mismo_lote ?? 0)} con una placa del mismo lote y ${miles(dir.casa_a_30_m ?? 0)} con una a ${LIMITE_CERCANIA_M} m o menos). \`direccion_catastro\` trae esa placa: la vía (PDONVIAL) y el número (PDOTEXTO), con # y - para leerla.`,
    "- `no-casa`: la fuente trae dirección, pero ninguna placa cercana dice lo mismo. No quiere decir que esté mal: puede ser otra entrada del predio, una avenida con nombre («Avenida Chile») que no se traduce a número, una dirección escrita de otra forma o un cruce de vías. Casi todos los CAI quedan así: su dirección suele ser un cruce («KR 4 CL 187A»), no una placa. Se muestra con ese aviso.",
    `- \`solo-catastro\` (v1.4): la fuente no publica dirección, así que no hay nada que revisar; \`direccion_catastro\` trae la placa de Catastro del predio y \`direccion_fuente\` va vacía. Es la placa del lote de su construcción (la más cercana al punto, si el lote tiene varias): ${miles(dir.solo_catastro_mismo_lote ?? 0)}; o, si el lote no tiene placa, la más cercana a ${LIMITE_CERCANIA_M} m o menos del punto: ${miles(dir.solo_catastro_a_30_m ?? 0)}. Así quedan las IPS: la capa de donde salieron dejó de responder («Layer not found») en diciembre de 2026 y la copia que conserva el gemelo, del 23 de noviembre, no trae dirección. El visor lo dice: «Dirección según Catastro (la fuente no la publica)».`,
    `- \`sin-dato\`: no hay dirección. Las estaciones de TransMilenio y del metro quedan todas así: sus fuentes no publican dirección${Object.keys(dir.solo_catastro_sin_placa ?? {}).length > 0 ? `; tampoco ${Object.entries(dir.solo_catastro_sin_placa ?? {}).map(([c, n]) => `${miles(n)} de ${c}`).join(" ni ")}, que no tienen placa en su lote ni a ${LIMITE_CERCANIA_M} m o menos` : ""}.`,
    "",
    "## Límites",
    "",
    "- La altura no es medida: son los pisos de Catastro por 3 m. Una construcción con 0 pisos queda de 3 m.",
    "- Los paraderos del SITP no entran: son más de 7.000 puntos y llenarían el mapa. Quedan para después.",
    "- La categoría sale de los puntos de lugares pegados a la construcción, no del uso de Catastro: tres ópticas en un centro comercial le dan «salud» a la construcción. El uso del lote va aparte, en `u`, para que el visor decida.",
    "- No se extiende un equipamiento a las demás construcciones de su lote (la regla «mismo lote» no está en el contrato): en una sede con varias construcciones se pinta solo la que tiene el punto.",
    ...(sinBajar.length > 0
      ? [
          `- **Sin dirección de ${sinBajar.map((c) => (c === "salud" ? "salud" : c)).join(", ")}.** ${diaBajar ? `El ${diaBajar}, cuando se pidieron las direcciones,` : "Cuando se pidieron las direcciones,"} el servicio de mapas de esa capa no respondió ninguna consulta (ni siquiera contar), y el archivo que está en su ficha del portal trae teléfonos y correos, así que no se bajó. Sus equipamientos quedan con \`sin-dato\` aunque la fuente sí publica dirección: hay que volver a correr \`npm run ciudad-liviana -- --bajar\` cuando responda.`,
        ]
      : []),
    ...(sinUnirOtras.length > 0 ? [`- No se pudo unir la dirección de ${sinUnirOtras.map(([c, n]) => `${miles(n)} de ${c}`).join(" y ")}: su punto cambió entre la copia de la ciudad y el día en que se pidió la dirección. Quedan con \`sin-dato\`.`] : []),
    "- Las placas del archivo (versión 10.26) no son la misma foto que el servicio de mapas (los límites de la ficha `catastro-placa-domiciliaria` dicen cuántas cuenta cada uno). Algunas placas no traen una dirección de la malla («MJ», «IN 8») y no se usan para comparar.",
    "- La altura de los árboles es la que publica el Jardín Botánico en su censo; no se midió de nuevo.",
    `- El estrato es el de la manzana, y lo llevan todas sus construcciones, también las que no son vivienda. La tabla del servicio de datos abiertos de Planeación trae ${miles(d.teselas.estrato.tabla.filas)} manzanas; la SDP publica otra versión en otro servidor con 44.260, según los límites de la ficha \`sdp-estratificacion-manzana\`.`,
    "- Las amenazas son del POT, a escala de ciudad: no sirven para decidir predio a predio (la de incendio forestal, por ejemplo, se capturó a escala 1:25.000 según su ficha). La de movimiento en masa y la de incendio forestal son las de suelo urbano y de expansión, como dicen sus fichas: el suelo rural no está. La amenaza por encharcamiento no está: la fuente solo se publica como un archivo de 1,56 GB.",
    "- `x` mira un solo punto de cada construcción: una construcción grande que toca el borde de una zona puede quedar adentro o afuera según dónde caiga ese punto.",
    "- El trazado del metro es el eje de la línea según la fuente; no dice en qué etapa de obra va cada tramo.",
    "- La copia de la ciudad ordena cada capa de lugares por OBJECTID; si la entidad cambia su capa, los ids de `equipamientos.json` cambian con la próxima corrida. Lo mismo `e`: es la línea de la construcción en la copia de la ciudad.",
    "",
    "Para renovarlos: `npm run ciudad` (una vez, con permiso de quien mantiene el repositorio), luego `npm run ciudad-liviana -- --bajar` (pide las direcciones y las placas que falten, una sola vez) y después `npm run ciudad-liviana` cada vez que se quiera rehacer sin tráfico.",
    "",
    "Los datos son de quienes los publican: Catastro Distrital (UAECD), Jardín Botánico de Bogotá, IDRD, Secretaría Distrital de Planeación, Empresa de Acueducto y Alcantarillado de Bogotá, Secretaría Distrital de Salud, Secretaría de Educación del Distrito, Secretaría Distrital de Seguridad, Convivencia y Justicia, Bomberos de Bogotá, IDARTES, TRANSMILENIO S.A. y Empresa Metro de Bogotá.",
    "",
  );
  return l.join("\n");
}
