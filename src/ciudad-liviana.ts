/**
 * Contrato de la ciudad liviana (v1.4).
 *
 * Toda Bogotá en 3D cabe en cuatro archivos dentro del repositorio, para que quien lo clone la vea
 * sin cuenta, sin llaves y sin la copia completa de la ciudad:
 *
 *  - `bogota.pmtiles`: todas las construcciones de Catastro en teselas vectoriales (un solo archivo
 *    PMTiles v3, leído con la librería `pmtiles`). Cada construcción lleva solo lo que el visor pinta,
 *    también el estrato de su manzana y las amenazas altas del POT en las que cae (v1.1).
 *  - `verde.pmtiles`: lo verde y el agua de toda Bogotá, que el visor muestra siempre: los árboles del
 *    Jardín Botánico, los parques del IDRD, la estructura ecológica principal del POT y, desde la v1.1,
 *    los cuerpos de agua del Acueducto.
 *  - `capas.pmtiles` (v1.1): las capas que se encienden en el panel y arrancan apagadas: las cuatro
 *    amenazas del POT con su categoría y el trazado de la Línea 1 del Metro.
 *  - `equipamientos.json`: los lugares por bloques (educación, salud, seguridad y emergencias,
 *    movilidad, cultura) con su nombre oficial, su tipo, su dirección revisada contra las placas
 *    de Catastro y su manzana. El visor los dibuja como puntos de color y pinta su edificio. Desde la
 *    v1.4, los lugares cuya fuente no publica dirección (hoy, las IPS) llevan la de la placa de Catastro
 *    de su predio, con `revision: "solo-catastro"`.
 *
 * Los tres PMTiles traen en sus metadatos `fuentes`: una lista de
 * `{ id, nombre, bajada, licencia, url }` (la forma de `ArchivoEquipamientos.fuentes`), con cada
 * fuente del catálogo que usa el archivo. El visor la muestra en «Fuentes y fechas».
 *
 * Lo escribe `scripts/ciudad-liviana.ts` (npm run ciudad-liviana) y lo lee `visor/`.
 * Si cambia algo aquí, cambia en los dos lados.
 */

/** Carpeta, relativa a la raíz del repositorio. */
export const CARPETA_CIUDAD_LIVIANA = "muestras/toda-bogota";
export const ARCHIVO_TESELAS = "bogota.pmtiles";
export const ARCHIVO_EQUIPAMIENTOS = "equipamientos.json";

/** Lo verde, aparte: con los edificios no cabría bajo el tope. */
export const ARCHIVO_VERDE = "verde.pmtiles";

/** El tope de cada archivo de teselas: GitHub no acepta archivos de más de 100 MB. */
export const TOPE_TESELAS_MB = 95;

/** El nombre de la capa dentro de cada tesela (`source-layer` en MapLibre). */
export const CAPA_CONSTRUCCIONES = "construcciones";

/** Las capas dentro de `verde.pmtiles`. */
export const CAPA_ARBOLES = "arboles";
export const CAPA_PARQUES = "parques";
export const CAPA_ESTRUCTURA = "estructura-ecologica";
/** v1.1: los cuerpos de agua del Acueducto (humedales, lagos, canales), siempre visibles, con `PropiedadesVerde`. */
export const CAPA_AGUA = "agua";

/** v1.1: las capas que se encienden en el panel (arrancan apagadas), en su propio archivo. */
export const ARCHIVO_CAPAS = "capas.pmtiles";

/**
 * v1.3: más lugares, con la misma forma de `equipamientos.json` (`ArchivoEquipamientos`), tomados directo de los
 * servicios de mapas de las entidades con `npm run servicios` (sin la copia de la ciudad): urgencias y
 * vacunación (bloque Salud) y wifi gratis (bloque Servicios). Van sueltos (`como: "suelto"`, sin construcción
 * ni manzana), con `revision: "sin-revisar"`, y sus `id` empiezan en `ID_SERVICIOS` para no chocar con los de
 * `equipamientos.json`. El visor y el conector los leen juntos. Nunca traen teléfonos ni correos.
 */
export const ARCHIVO_SERVICIOS = "servicios.json";
export const ID_SERVICIOS = 100_000;

/**
 * v1.3: las copias diarias que deja el flujo `.github/workflows/copias-diarias.yml` (`npm run copias`), en
 * `muestras/copias/`: la agenda cultural de bogota.gov.co y los cortes de agua programados del Acueducto. Son
 * fotos del día, no datos en vivo: cada archivo dice cuándo se copió y de dónde.
 */
export const CARPETA_COPIAS = "muestras/copias";
export const ARCHIVO_AGENDA = "agenda.json";
export const ARCHIVO_CORTES = "cortes-agua.json";

/** De dónde salió una copia diaria: la página, cuándo se copió y la nota de uso. */
export interface OrigenDeCopia {
  fuente: string;
  nombre: string;
  url: string;
  copiada: string;
  nota: string;
}

/** Un evento de la agenda. `lon` y `lat` son los del lugar si se pudo ubicar; si no, null (va solo en la lista). */
export interface EventoAgenda {
  titulo: string;
  /** Fecha y hora como las escribe la página, y la fecha de inicio en ISO si se pudo leer. */
  cuando: string;
  inicio: string | null;
  fin: string | null;
  lugar: string | null;
  gratis: boolean | null;
  url: string;
  lon: number | null;
  lat: number | null;
  /** Cómo se ubicó el lugar (por ejemplo, «nombre geográfico de IDECA»), o null si no se ubicó. */
  ubicado: string | null;
}

export interface ArchivoAgenda {
  version: 1;
  origen: OrigenDeCopia;
  eventos: EventoAgenda[];
}

/** Un corte de agua programado, por barrio. `lon` y `lat` son los del barrio (sector catastral) si se ubicó. */
export interface CorteDeAgua {
  localidad: string;
  barrios: string;
  /** Fecha y horario como los publica el Acueducto, y la fecha en ISO si se pudo leer. */
  cuando: string;
  fecha: string | null;
  motivo: string | null;
  lon: number | null;
  lat: number | null;
}

export interface ArchivoCortes {
  version: 1;
  origen: OrigenDeCopia;
  cortes: CorteDeAgua[];
}

/**
 * Las cuatro amenazas del POT que trae la copia de la ciudad, como bits (una construcción puede caer en
 * varias). El encharcamiento no está: la fuente solo se publica como un archivo de 1,56 GB.
 */
export const BIT_AMENAZA = {
  inundacion: 1,
  jarillon: 2,
  movimiento: 4,
  incendio: 8,
} as const;
export type IdAmenaza = keyof typeof BIT_AMENAZA;

/** La capa de cada amenaza dentro de `capas.pmtiles`. */
export const CAPA_AMENAZA: Record<IdAmenaza, string> = {
  inundacion: "amenaza-inundacion",
  jarillon: "amenaza-jarillon",
  movimiento: "amenaza-movimiento-masa",
  incendio: "amenaza-incendio",
};

/**
 * Cada zona de amenaza en `capas.pmtiles`.
 *  - `g`: la categoría del POT, 1 baja, 2 media o 3 alta (dominio leído del servicio). Una zona con
 *    otro valor en la fuente no entra al archivo; cuántas quedaron fuera se dice en el LEEME.
 */
export interface PropiedadesAmenaza {
  g: 1 | 2 | 3;
}

/** El trazado de la Línea 1 del Metro, como línea, en `capas.pmtiles`, con `n` = su nombre según la fuente. */
export const CAPA_METRO = "metro-linea-1";
export interface PropiedadesMetro {
  n?: string;
}

/**
 * Cada árbol de `verde.pmtiles` (capa `arboles`). Nombres de una letra para que pese poco.
 *  - `a`: altura en metros, entera, como la publica el Jardín Botánico; ausente = sin dato
 *    (el visor le pone una altura modesta y lo dice).
 */
export interface PropiedadesArbol {
  a?: number;
}

/**
 * Cada parque (capa `parques`) o zona de la estructura ecológica (capa `estructura-ecologica`).
 *  - `n`: el nombre oficial, si la fuente lo trae.
 *  - `t`: el tipo según la fuente (por ejemplo «Parque vecinal» o «Humedal»), si lo trae.
 */
export interface PropiedadesVerde {
  n?: string;
  t?: string;
}

/**
 * Los bloques de lugares, como bits: una construcción puede tener varios
 * (una sede con un colegio y un puesto de salud lleva 1 | 2 = 3).
 * Los ids coinciden con `CATEGORIAS_EQUIPAMIENTO` de `src/edificios.ts`.
 */
export const BIT_CATEGORIA = {
  salud: 1,
  educacion: 2,
  seguridad: 4,
  cultura: 8,
  movilidad: 16,
  /** v1.3: servicios para la gente que no son un edificio público de los otros bloques (hoy, el wifi gratis). */
  servicios: 32,
} as const;
export type IdCategoriaLiviana = keyof typeof BIT_CATEGORIA;

/**
 * El tipo de lugar dentro de cada bloque. El visor le da a cada uno su signo en el panel y en el mapa
 * (por ejemplo, en Seguridad: estación de policía, CAI y estación de bomberos).
 */
export const SUBTIPOS = {
  salud: ["ips", "urgencias", "vacunacion"],
  educacion: ["colegio"],
  seguridad: ["policia", "cai", "bomberos"],
  cultura: ["cultural"],
  movilidad: ["transmilenio", "metro"],
  servicios: ["wifi"],
} as const satisfies Record<IdCategoriaLiviana, readonly string[]>;
export type Subtipo = (typeof SUBTIPOS)[IdCategoriaLiviana][number];

/**
 * Las propiedades de cada construcción en `bogota.pmtiles`. Nombres de una letra para que pese poco.
 *  - `a`: altura en metros, entera (pisos sobre el suelo × 3, mínimo 3).
 *  - `c`: categorías como suma de bits (`BIT_CATEGORIA`); 0 o ausente = ninguna.
 *  - `u`: grupo de uso principal del lote según Catastro, como índice en `GRUPOS_DE_USO`
 *    de `src/edificios.ts` (0, 1, 2…); ausente = sin dato.
 *  - `e`: solo en las que tienen equipamiento: el id de la construcción, para buscar
 *    sus equipamientos en `equipamientos.json` (campo `edificio`).
 *  - `m`: en todas las que caen en una manzana catastral: su código (el mismo de `Equipamiento.manzana`),
 *    para que la ficha de cualquier construcción diga su manzana y liste lo que hay en ella (v1).
 *  - `s` (v1.1): el estrato socioeconómico de su manzana según Planeación (1 a 6); 0 = la manzana
 *    no tiene estrato asignado (por ejemplo, no residencial); ausente = no casó con la estratificación.
 *    La manzana de Planeación es el código de Catastro sin su 7.º carácter.
 *  - `x` (v1.1): las amenazas del POT con categoría **alta** en las que cae la construcción (un punto
 *    dentro de su huella), como suma de bits `BIT_AMENAZA`; ausente = ninguna alta.
 */
export interface PropiedadesConstruccion {
  a: number;
  c?: number;
  u?: number;
  e?: number;
  m?: string;
  s?: number;
  x?: number;
}

/** Cómo quedó pegado un equipamiento a su construcción. */
export type ComoSePego = "adentro" | "a-30-m" | "suelto";

/** Qué pasó al revisar la dirección de la fuente contra las placas de Catastro. */
export type RevisionDireccion =
  /** La dirección de la fuente es la de una placa de Catastro del mismo lote o a 30 m o menos. */
  | "casa"
  /** Hay dirección en la fuente, pero ninguna placa cercana dice lo mismo. Se muestra con ese aviso. */
  | "no-casa"
  /** La fuente no trae dirección. */
  | "sin-dato"
  /** v1.3: la fuente trae dirección, pero no se revisó contra las placas (los lugares de `servicios.json`). */
  | "sin-revisar"
  /**
   * v1.4: la fuente no publica dirección; es la placa de Catastro del predio. `direccion_fuente` es null y
   * `direccion_catastro` trae la placa del lote de su construcción (la más cercana al punto, si hay varias) o, si el
   * lote no tiene placa, la más cercana a 30 m o menos del punto. Si no hay ninguna, el lugar queda `sin-dato`.
   * Hoy la llevan las IPS (`sds-ips-salud`): la copia que conserva el gemelo no trae dirección y la capa ya no responde.
   */
  | "solo-catastro";

export interface Equipamiento {
  /** Id estable dentro del archivo. */
  id: number;
  categoria: IdCategoriaLiviana;
  /** El tipo de lugar dentro del bloque (`SUBTIPOS`). */
  subtipo: Subtipo;
  /** El nombre oficial, tal como lo publica la fuente. */
  nombre: string;
  /** El tipo según la fuente (por ejemplo «Instituciones Prestadoras de Servicios de Salud - IPS»), o null. */
  tipo: string | null;
  /** El id de la ficha del catálogo de donde sale (por ejemplo «sds-ips-salud»). */
  fuente: string;
  lon: number;
  lat: number;
  /** El id de la construcción (`e` en las teselas), o null si quedó suelto. */
  edificio: number | null;
  como: ComoSePego;
  /** Código de la manzana catastral (sector + manzana del código del lote), o null si no cae en ninguna. */
  manzana: string | null;
  /** La dirección como la publica la fuente, o null. */
  direccion_fuente: string | null;
  /** La dirección de la placa de Catastro que casó (`casa`) o la del predio (`solo-catastro`), o null. */
  direccion_catastro: string | null;
  revision: RevisionDireccion;
}

export interface ArchivoEquipamientos {
  version: 2;
  generado: string;
  /** Por fuente: de dónde salió, cuándo se bajó y con qué licencia. Honestidad con el dato. */
  fuentes: { id: string; nombre: string; bajada: string; licencia: string; url: string }[];
  equipamientos: Equipamiento[];
}
