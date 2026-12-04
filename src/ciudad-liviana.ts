/**
 * Contrato de la ciudad liviana (v1).
 *
 * Toda Bogotá en 3D cabe en tres archivos dentro del repositorio, para que quien lo clone la vea
 * sin cuenta, sin llaves y sin la copia completa de la ciudad:
 *
 *  - `bogota.pmtiles`: todas las construcciones de Catastro en teselas vectoriales (un solo archivo
 *    PMTiles v3, leído con la librería `pmtiles`). Cada construcción lleva solo lo que el visor pinta.
 *  - `verde.pmtiles`: lo verde de toda Bogotá, que el visor muestra siempre: los árboles del
 *    Jardín Botánico, los parques del IDRD y la estructura ecológica principal del POT.
 *  - `equipamientos.json`: los lugares por bloques (educación, salud, seguridad y emergencias,
 *    movilidad, cultura) con su nombre oficial, su tipo, su dirección revisada contra las placas
 *    de Catastro y su manzana. El visor los dibuja como puntos de color y pinta su edificio.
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
} as const;
export type IdCategoriaLiviana = keyof typeof BIT_CATEGORIA;

/**
 * El tipo de lugar dentro de cada bloque. El visor le da a cada uno su signo en el panel y en el mapa
 * (por ejemplo, en Seguridad: estación de policía, CAI y estación de bomberos).
 */
export const SUBTIPOS = {
  salud: ["ips"],
  educacion: ["colegio"],
  seguridad: ["policia", "cai", "bomberos"],
  cultura: ["cultural"],
  movilidad: ["transmilenio", "metro"],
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
 */
export interface PropiedadesConstruccion {
  a: number;
  c?: number;
  u?: number;
  e?: number;
  m?: string;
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
  | "sin-dato";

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
  /** La dirección de la placa de Catastro que casó, o null. */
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
