import type { Sistema } from "./catalogo/esquema";
import { puntoEnPoligono, type Punto } from "./consultas";
import { coordenadas, type Feature, type Geometry } from "./geometria";

/**
 * Lo que hay dentro de cada construcción, dicho por dos fuentes distintas:
 *
 *  1. **La categoría** (`categoria`): la de los equipamientos cuyo punto cae dentro de la huella de la
 *     construcción (punto en polígono). Sale de las capas de salud, colegios, cultura, policía y bomberos.
 *  2. **El uso de Catastro** (`uso`): el uso principal de los predios del lote de la construcción, según la
 *     tabla «Predios» de Catastro (código PRECUSO), resumido en grupos por su descripción oficial.
 *
 * Son funciones puras: las usan `npm run calcular`, el conector y las pruebas.
 */

export interface CategoriaDeEquipamiento {
  id: "salud" | "educacion" | "cultura" | "seguridad" | "movilidad" | "servicios";
  nombre: string;
  sistema: Sistema;
  /** Las capas de la copia de la ciudad cuyos puntos dan esta categoría. */
  capas: readonly string[];
  fuentes: readonly string[];
}

/** En este orden se desempata cuando una construcción tiene adentro puntos de dos categorías con la misma cuenta. */
export const CATEGORIAS_EQUIPAMIENTO: readonly CategoriaDeEquipamiento[] = [
  { id: "salud", nombre: "Salud", sistema: "equipamientos", capas: ["salud"], fuentes: ["sds-ips-salud", "sds-ips-urgencias", "sds-ips-vacunacion"] },
  { id: "educacion", nombre: "Educación", sistema: "equipamientos", capas: ["colegios"], fuentes: ["sed-colegios"] },
  { id: "seguridad", nombre: "Seguridad y emergencias", sistema: "equipamientos", capas: ["estaciones-policia", "cai", "estaciones-bomberos"], fuentes: ["scj-estaciones-policia", "scj-cai", "bomberos-estaciones"] },
  { id: "cultura", nombre: "Cultura", sistema: "equipamientos", capas: ["equipamientos-culturales"], fuentes: ["idartes-equipamientos-culturales"] },
  { id: "movilidad", nombre: "Movilidad", sistema: "movilidad", capas: ["estaciones-transmilenio", "metro-estaciones"], fuentes: ["transmilenio-estaciones-troncales", "metro-linea1-estaciones"] },
  // v1.3: sin capa en la copia de la ciudad; sus lugares salen de `npm run servicios` (`servicios.json`).
  { id: "servicios", nombre: "Servicios", sistema: "servicios", capas: [], fuentes: ["sg-wifi-gratis"] },
];

export type IdCategoria = CategoriaDeEquipamiento["id"];

export function categoriaDeCapa(capa: string): IdCategoria | null {
  return CATEGORIAS_EQUIPAMIENTO.find((c) => c.capas.includes(capa))?.id ?? null;
}

export interface GrupoDeUso {
  id: string;
  nombre: string;
  sistema: Sistema;
  /** Los códigos PRECUSO de Catastro que entran en el grupo, con su descripción oficial (dominio D_UsoTUso). */
  codigos: Readonly<Record<string, string>>;
}

/**
 * Los 85 usos de Catastro (dominio D_UsoTUso del servicio catastro/lote/MapServer/3, leído el 2026-11-22),
 * agrupados por su descripción oficial. El grupo es una lectura del gemelo; el código y su descripción, no.
 */
export const GRUPOS_DE_USO: readonly GrupoDeUso[] = [
  {
    id: "vivienda",
    nombre: "Vivienda",
    sistema: "poblacion",
    codigos: { "001": "Habitacional menor o igual a 3 pisos en NPH", "002": "Habitacional mayor o igual a 4 pisos en NPH", "037": "Habitacional menor o igual a 3 pisos en PH", "038": "Habitacional mayor o igual a 4 pisos en PH" },
  },
  {
    id: "comercio",
    nombre: "Comercio, hoteles y restaurantes",
    sistema: "poblacion",
    codigos: {
      "003": "Comercio Puntual en NPH",
      "004": "Corredor Comercial en NPH",
      "005": "Estaciones de servicio",
      "006": "Centro Comercial Mediano NPH",
      "007": "Centro Comercial Grande NPH",
      "021": "Hoteles en NPH",
      "026": "Moteles Amoblado y Residencias en NPH",
      "027": "Moteles Amoblado y Residencias en PH",
      "039": "Comercio Puntual en PH",
      "040": "Corredor Comercial en PH",
      "041": "Centro Comercial Mediano en PH",
      "042": "Centro Comercial Grande en PH",
      "046": "Hoteles en PH",
      "056": "Restaurantes en NPH",
      "060": "Restaurantes en PH",
      "066": "Plazas de Mercado",
      "094": "Centro Comercial Pequeño en NPH",
      "095": "Centro Comercial Pequeño en PH",
    },
  },
  {
    id: "oficinas",
    nombre: "Oficinas",
    sistema: "poblacion",
    codigos: { "020": "Oficinas y Consultorios en NPH", "045": "Oficinas y Consultorios en PH", "080": "Oficinas en Bodegas y/o Industrias en NPH", "081": "Oficinas en Bodegas y/o Industrias en PH", "082": "Oficinas operativas (estaciones de servicio)" },
  },
  {
    id: "industria",
    nombre: "Industria y bodegas",
    sistema: "poblacion",
    codigos: {
      "008": "Bodega comercial NPH",
      "009": "Industria artesanal",
      "010": "Industria Mediana",
      "011": "Industria Grande",
      "019": "Industria artesanal en PH",
      "022": "Depositos de Almacenamiento en NPH",
      "025": "Bodega de Almacenamiento en NPH",
      "028": "Industria Mediana en PH",
      "033": "Bodega Economica",
      "034": "Industria Grande en PH",
      "051": "Deposito Lockers en PH",
      "091": "Bodega comercial en PH",
      "093": "Bodega de Almacenamiento en PH",
      "097": "Bodega Economica en PH",
      "098": "Deposito de Almacenamiento en PH",
    },
  },
  {
    id: "educacion",
    nombre: "Educación",
    sistema: "equipamientos",
    codigos: { "013": "Colegios y Universidades de 1 a 3 pisos", "016": "Colegios y Universidades de 4 pisos o mas", "035": "Colegios y Universidades de 1 a 3 pisos en PH", "064": "Aulas de Clases" },
  },
  { id: "salud", nombre: "Salud", sistema: "equipamientos", codigos: { "017": "Clinicas Hospitales Centro Medicos", "043": "Clinicas Hospitales Centro Medicos en PH" } },
  {
    id: "institucional",
    nombre: "Institucional y oficial",
    sistema: "equipamientos",
    codigos: { "012": "Institucional Puntual", "015": "Oficinas y Consultorios oficiales en NPH", "018": "Instalaciones Militares", "044": "Institucional Puntual en PH", "092": "Oficinas y Consultorios oficiales en PH" },
  },
  { id: "cultura", nombre: "Cultura", sistema: "equipamientos", codigos: { "023": "Teatros y Cinemas en NPH", "047": "Teatros y Cinemas en PH", "067": "Museos" } },
  { id: "culto", nombre: "Culto", sistema: "equipamientos", codigos: { "014": "Iglesias", "053": "Iglesias en PH", "058": "Culto Religioso en NPH", "059": "Culto Religioso en PH" } },
  {
    id: "recreacion",
    nombre: "Recreación y deporte",
    sistema: "equipamientos",
    codigos: { "029": "Parques de Diversion en NPH", "030": "Clubes de Mayor Extension", "031": "Piscinas en NPH", "032": "Coliseos", "036": "Parques de Diversion en PH", "052": "Piscinas en PH", "065": "Clubes Pequeños" },
  },
  {
    id: "parqueaderos",
    nombre: "Parqueaderos",
    sistema: "movilidad",
    codigos: { "024": "Edificio de Parqueo en NPH", "048": "Parqueo libre en PH", "049": "Parqueadero Cubierto en PH", "050": "Edificio de Parqueo en PH", "096": "Parqueadero Cubierto en NPH" },
  },
  {
    id: "otros",
    nombre: "Otros usos",
    sistema: "suelo",
    codigos: {
      "000": "Sin Uso",
      "055": "Cementerios",
      "057": "Área de Mezanine en PH",
      "062": "Pista Aeropuerto",
      "070": "Enrramadas Cobertizos Cayenes",
      "071": "Galpones Gallineros",
      "072": "Establos Pesebreras Caballerizas",
      "073": "Cocheras Marraneras Porquerizas",
      "074": "Beneficiadores",
      "075": "Secadores",
      "076": "Kioscos",
      "077": "Silos",
      "090": "Predios sin construir en PH",
    },
  },
];

const GRUPO_POR_CODIGO = new Map<string, string>(GRUPOS_DE_USO.flatMap((g) => Object.keys(g.codigos).map((c) => [c, g.id] as const)));

/** El grupo de un código de uso de Catastro (con o sin ceros a la izquierda), o null si no es uno de los 85. */
export function grupoDeUso(codigo: unknown): string | null {
  const texto = String(codigo ?? "").trim();
  if (!/^\d{1,3}$/.test(texto)) return null;
  return GRUPO_POR_CODIGO.get(texto.padStart(3, "0")) ?? null;
}

/**
 * Suma, por lote, el área de uso de sus predios en cada grupo. Se llama una vez por fila de la tabla «Predios».
 * Un predio sin área de uso cuenta igual, con área 0: entra a la cuenta de predios para desempatar.
 */
export interface UsosDelLote {
  area: Record<string, number>;
  predios: Record<string, number>;
}

export function sumarPredio(lote: UsosDelLote, grupo: string, area: number | null): void {
  lote.area[grupo] = (lote.area[grupo] ?? 0) + (area !== null && area > 0 ? area : 0);
  lote.predios[grupo] = (lote.predios[grupo] ?? 0) + 1;
}

/** El uso principal del lote: el grupo con más área de uso; si ninguno tiene área, el que tiene más predios. */
export function usoPrincipal(lote: UsosDelLote): string | null {
  const grupos = Object.keys(lote.predios);
  if (grupos.length === 0) return null;
  const orden = (g: string) => GRUPOS_DE_USO.findIndex((x) => x.id === g);
  return grupos.reduce((a, b) => {
    const da = lote.area[a] ?? 0;
    const db = lote.area[b] ?? 0;
    if (da !== db) return db > da ? b : a;
    const pa = lote.predios[a] ?? 0;
    const pb = lote.predios[b] ?? 0;
    if (pa !== pb) return pb > pa ? b : a;
    return orden(b) < orden(a) ? b : a;
  });
}

/**
 * Un índice de puntos en celdas de unos 100 m, para encontrar rápido qué puntos pueden caer dentro de
 * una construcción sin recorrer todos.
 */
export interface PuntoDeEquipamiento {
  punto: Punto;
  categoria: IdCategoria;
}

export interface IndiceDePuntos {
  celda: number;
  celdas: Map<string, number[]>;
  puntos: readonly PuntoDeEquipamiento[];
}

const claveDe = (x: number, y: number) => `${x}:${y}`;

export function indexarPuntos(puntos: readonly PuntoDeEquipamiento[], celdaGrados = 0.001): IndiceDePuntos {
  const celdas = new Map<string, number[]>();
  puntos.forEach((p, i) => {
    const k = claveDe(Math.floor(p.punto[0] / celdaGrados), Math.floor(p.punto[1] / celdaGrados));
    const lista = celdas.get(k);
    if (lista) lista.push(i);
    else celdas.set(k, [i]);
  });
  return { celda: celdaGrados, celdas, puntos };
}

/** Los índices de los puntos que caen dentro de la huella (punto en polígono, con sus huecos). */
export function puntosDentro(geometria: Geometry | null, indice: IndiceDePuntos): number[] {
  let oeste = Infinity;
  let sur = Infinity;
  let este = -Infinity;
  let norte = -Infinity;
  for (const [lon, lat] of coordenadas(geometria)) {
    if (lon < oeste) oeste = lon;
    if (lon > este) este = lon;
    if (lat < sur) sur = lat;
    if (lat > norte) norte = lat;
  }
  if (!Number.isFinite(oeste)) return [];
  const dentro: number[] = [];
  const c = indice.celda;
  for (let x = Math.floor(oeste / c); x <= Math.floor(este / c); x++)
    for (let y = Math.floor(sur / c); y <= Math.floor(norte / c); y++)
      for (const i of indice.celdas.get(claveDe(x, y)) ?? []) {
        const [lon, lat] = indice.puntos[i]!.punto;
        if (lon >= oeste && lon <= este && lat >= sur && lat <= norte && puntoEnPoligono(lon, lat, geometria)) dentro.push(i);
      }
  return dentro;
}

/** La categoría de la construcción: la que más puntos tiene adentro; si empatan, la primera de la lista. Null si no tiene ninguno. */
export function categoriaDeConstruccion(indices: readonly number[], indice: IndiceDePuntos): IdCategoria | null {
  if (indices.length === 0) return null;
  const cuenta = new Map<IdCategoria, number>();
  for (const i of indices) {
    const c = indice.puntos[i]!.categoria;
    cuenta.set(c, (cuenta.get(c) ?? 0) + 1);
  }
  let mejor: IdCategoria | null = null;
  for (const c of CATEGORIAS_EQUIPAMIENTO) {
    const n = cuenta.get(c.id) ?? 0;
    if (n > 0 && (mejor === null || n > (cuenta.get(mejor) ?? 0))) mejor = c.id;
  }
  return mejor;
}

export interface ConteoDeEdificios {
  construcciones: number;
  por_categoria: Record<string, number>;
  sin_categoria: number;
  por_uso: Record<string, number>;
  sin_uso: number;
}

/**
 * Cuántas construcciones hay de cada categoría y de cada uso, en una lista de construcciones. Las que no
 * traen `categoria` o `uso` cuentan como sin dato: si la capa entera no los trae (la caja de la v0.1),
 * eso lo dicen sus `campos` en el manifiesto, no este conteo.
 */
export function contarEdificios(construcciones: Iterable<Feature>): ConteoDeEdificios {
  const r: ConteoDeEdificios = {
    construcciones: 0,
    por_categoria: Object.fromEntries(CATEGORIAS_EQUIPAMIENTO.map((c) => [c.id, 0])),
    sin_categoria: 0,
    por_uso: Object.fromEntries(GRUPOS_DE_USO.map((g) => [g.id, 0])),
    sin_uso: 0,
  };
  for (const f of construcciones) {
    r.construcciones += 1;
    const p = f.properties ?? {};
    const c = typeof p.categoria === "string" ? p.categoria : null;
    if (c && c in r.por_categoria) r.por_categoria[c]! += 1;
    else r.sin_categoria += 1;
    const u = typeof p.uso === "string" ? p.uso : null;
    if (u && u in r.por_uso) r.por_uso[u]! += 1;
    else r.sin_uso += 1;
  }
  return r;
}

// ───────────────────────────── Pegar cada equipamiento a su edificio ─────────────────────────────
//
// Muchos puntos de equipamientos no caen dentro de la huella de su edificio: caen en el patio, en el andén
// o en el lote. Regla (decisión de Juan, 22 nov 2026): el punto pinta el edificio que lo contiene; si no
// cae en ninguno, el edificio más cercano a 30 m o menos; si no hay ninguno tan cerca, se queda suelto y
// lo dice. Las distancias son en línea recta, del punto al borde más cercano de la huella.

export const LIMITE_CERCANIA_M = 30;

/** Hasta dónde se mira para decir a cuántos metros queda el edificio más cercano de un equipamiento suelto. */
export const DISTANCIA_DE_VISTA_M = 100;

const M_LAT = 110_574;
const M_LON = 111_320;

function distanciaASegmento(lon: number, lat: number, a: readonly number[], b: readonly number[], kx: number): number {
  const bx = (b[0]! - a[0]!) * kx;
  const by = (b[1]! - a[1]!) * M_LAT;
  const px = (lon - a[0]!) * kx;
  const py = (lat - a[1]!) * M_LAT;
  const largo = bx * bx + by * by;
  const t = largo > 0 ? Math.max(0, Math.min(1, (px * bx + py * by) / largo)) : 0;
  return Math.hypot(px - t * bx, py - t * by);
}

/** Metros en línea recta del punto al borde más cercano de la huella; 0 si el punto cae adentro. */
export function distanciaAHuella(lon: number, lat: number, geometria: Geometry | null): number {
  if (!geometria) return Infinity;
  if (puntoEnPoligono(lon, lat, geometria)) return 0;
  const kx = M_LON * Math.cos(lat * (Math.PI / 180));
  const poligonos = geometria.type === "Polygon" ? [geometria.coordinates] : geometria.type === "MultiPolygon" ? geometria.coordinates : [];
  let minima = Infinity;
  for (const anillos of poligonos)
    for (const anillo of anillos)
      for (let i = 1; i < anillo.length; i++) minima = Math.min(minima, distanciaASegmento(lon, lat, anillo[i - 1]!, anillo[i]!, kx));
  return minima;
}

export type ComoSePego = "dentro" | "cercano" | "suelto";

export interface Pegado {
  como: ComoSePego;
  /** Los edificios (por su número en el recorrido) que el punto pinta. */
  edificios: number[];
  /** A cuántos metros queda el edificio más cercano, si no cayó adentro (null si no hay ninguno a la vista). */
  distancia_m: number | null;
}

/** La regla: adentro (todos los que lo contienen), o el más cercano dentro del límite, o suelto. */
export function pegarEquipamiento(dentroDe: readonly number[], masCercano: { edificio: number; distancia: number } | null, limite = LIMITE_CERCANIA_M): Pegado {
  if (dentroDe.length > 0) return { como: "dentro", edificios: [...dentroDe], distancia_m: null };
  if (masCercano && masCercano.distancia <= limite) return { como: "cercano", edificios: [masCercano.edificio], distancia_m: Math.round(masCercano.distancia * 10) / 10 };
  return { como: "suelto", edificios: [], distancia_m: masCercano ? Math.round(masCercano.distancia * 10) / 10 : null };
}

/** Dominios de la capa de colegios (SED), leídos del servicio el 2026-11-22. */
export const SECTOR_COLEGIO: Readonly<Record<number, string>> = { 1: "No oficial", 2: "Oficial" };
export const CLASE_COLEGIO: Readonly<Record<number, string>> = {
  1: "Distrital",
  2: "Distrital - Administración Contratada",
  3: "Oficial - Régimen Especial",
  4: "Privado",
  5: "Privado - Matrícula Contratada",
  6: "Privado - Régimen Especial",
};

/** El nombre y el tipo de un equipamiento, como los dice su capa. Nada de teléfonos ni correos. */
export function describirEquipamiento(capa: string, p: Record<string, unknown>): { nombre: string; tipo: string } {
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const numero = (v: unknown) => (typeof v === "number" ? v : Number(v));
  switch (capa) {
    case "salud":
    {
      const nombre = texto(p.NOMBRE) || "Institución de salud";
      const porNombre = tipoDeIpsPorNombre(nombre);
      return { nombre, tipo: ["Institución de salud (IPS)", texto(p.TIPO_DE_PR), porNombre ? `${porNombre}, según su nombre` : ""].filter(Boolean).join(" · ") };
    }
    case "colegios":
      return { nombre: texto(p.NOMBRE_SED) || "Sede de colegio", tipo: ["Sede de colegio", SECTOR_COLEGIO[numero(p.SECTOR)], CLASE_COLEGIO[numero(p.CLASE_TIPO)]].filter(Boolean).join(" · ") };
    case "equipamientos-culturales":
      return { nombre: texto(p.SEDE) || "Equipamiento cultural", tipo: ["Equipamiento cultural del IDARTES", texto(p.TIPO_SEDE)].filter(Boolean).join(" · ") };
    case "estaciones-policia":
      return { nombre: texto(p.EPONOMBRE) || "Estación de policía", tipo: "Estación de policía" };
    case "estaciones-bomberos":
      return { nombre: texto(p.NOMBRE) || "Estación de bomberos", tipo: ["Estación de bomberos", texto(p.ESTACION)].filter(Boolean).join(" ") };
    case "cai":
      return { nombre: texto(p.CAINOMBRE) || "CAI", tipo: "Comando de Atención Inmediata (CAI)" };
    case "estaciones-transmilenio":
      return { nombre: texto(p.nombre_estacion) || "Estación de TransMilenio", tipo: ["Estación troncal de TransMilenio", texto(p.troncal_estacion) ? `troncal ${texto(p.troncal_estacion)}` : ""].filter(Boolean).join(" · ") };
    case "metro-estaciones":
      return { nombre: texto(p.NOMBRE) || "Estación del metro", tipo: ["Estación de la Línea 1 del Metro", texto(p.ESTADO) ? `en ${texto(p.ESTADO).toLowerCase()}` : ""].filter(Boolean).join(" · ") };
    default:
      return { nombre: texto(p.nombre) || capa, tipo: capa };
  }
}

// ───────────────────────────── El edificio frente a lo que tiene adentro ─────────────────────────────

/**
 * Cuándo un edificio se pinta con el color de su equipamiento: solo si el uso de Catastro de su lote es de la
 * misma clase (un colegio en un lote de educación). Si no (tres ópticas en un centro comercial), el edificio
 * se pinta por su uso y los equipamientos van como etiqueta. Decisión de Juan, 22 nov 2026.
 */
export const USO_QUE_COINCIDE: Readonly<Record<IdCategoria, readonly string[]>> = {
  salud: ["salud"],
  educacion: ["educacion"],
  cultura: ["cultura", "culto"],
  seguridad: ["institucional"],
  // Las estaciones casi nunca caen dentro de una construcción de Catastro: van como punto, sin pintar edificio.
  movilidad: [],
  servicios: [],
};

export function equipamientoPropio(categoria: IdCategoria | null, uso: string | null): boolean {
  return categoria !== null && uso !== null && USO_QUE_COINCIDE[categoria].includes(uso);
}

/**
 * El tipo de una IPS según las palabras de su nombre: el registro de salud no trae qué servicio presta, así que
 * esto es una lectura del nombre y siempre se dice así («según su nombre»). En este orden; la primera que aparece.
 */
export const TIPOS_DE_IPS_POR_NOMBRE: readonly { tipo: string; palabras: readonly string[] }[] = [
  { tipo: "hospital", palabras: ["hospital"] },
  { tipo: "clínica", palabras: ["clinica"] },
  { tipo: "óptica", palabras: ["optica", "optometr", "oftalm"] },
  { tipo: "odontología", palabras: ["odonto", "dental", "dentis", "ortodon", "salud oral"] },
  { tipo: "laboratorio clínico", palabras: ["laboratorio"] },
  { tipo: "imágenes diagnósticas", palabras: ["imagen", "radiolog", "ecograf", "diagnost"] },
  { tipo: "rehabilitación y terapias", palabras: ["fisioter", "rehabilit", "terapia"] },
  { tipo: "salud mental", palabras: ["psicolog", "psiquiatr", "salud mental"] },
  { tipo: "centro médico", palabras: ["centro medico", "medic"] },
];

export function tipoDeIpsPorNombre(nombre: string): string | null {
  const n = nombre
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return TIPOS_DE_IPS_POR_NOMBRE.find((t) => t.palabras.some((p) => n.includes(p)))?.tipo ?? null;
}

/** Si un nombre oficial de IDECA es el de un centro comercial (así se nombra el edificio, no un equipamiento). */
export function esCentroComercial(nombre: string): boolean {
  const n = nombre
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
  return n.startsWith("centro comercial") || /^c\.\s?c\.?\s/.test(n);
}

// ───────────────────────────── El nombre oficial de los edificios institucionales ─────────────────────────────
//
// Catastro no publica el nombre de las construcciones. Para los edificios institucionales y dotacionales que no
// tienen un equipamiento propio, el nombre sale de «Nombre geográfico» de IDECA (NGENOMBRE), con esta regla
// (v0.4, 23 nov 2026):
//   1. El punto del nombre se pega con la misma regla de los equipamientos: a las construcciones que lo
//      contienen o, si no cae en ninguna, a la más cercana a 30 m o menos.
//   2. Solo cuenta si la clase del nombre (NGECLASIFI) va con el uso de Catastro del lote del edificio
//      (`CLASES_DE_NOMBRE_POR_USO`): «Senado de la República» (función pública) en un lote institucional sí;
//      un juzgado en un lote de educación, no.
//   3. No cuentan los nombres de objetos que hay en el edificio o en su fachada (esculturas, conjuntos
//      escultóricos, relojes, placas, campanas, luminarias…): `esNombreDeObjeto`.
//   4. Si el lote tiene varias construcciones, el nombre es del lote: lo llevan todas las del mismo lote.
//   5. Si quedan varios nombres para un edificio, el título es el primero (primero los que caen adentro, y en el
//      orden de la capa) y los demás van en `otros_nombres`. Nunca se arma ni se deduce un nombre.

/** Qué clases de «Nombre geográfico» van con cada grupo de uso de Catastro. */
export const CLASES_DE_NOMBRE_POR_USO: Readonly<Record<string, readonly string[]>> = {
  institucional: ["FUN-PUB", "SEG-JUS", "UNADM", "CULT", "EDUC", "SALUD"],
  educacion: ["EDUC", "CULT"],
  salud: ["SALUD"],
  cultura: ["CULT"],
  culto: ["CULT"],
  recreacion: ["DEP-REC"],
};

/** Las clases de «Nombre geográfico» que pueden nombrar un edificio institucional o dotacional. */
export const CLASES_DE_NOMBRE_INSTITUCIONAL: readonly string[] = [...new Set(Object.values(CLASES_DE_NOMBRE_POR_USO).flat())];

/** La primera palabra de los nombres que son de un objeto (una escultura en la plaza, el reloj de la torre), no del edificio. */
export const PALABRAS_DE_OBJETO: readonly string[] = [
  "escultura",
  "estatua",
  "busto",
  "monumento",
  "obelisco",
  "columna",
  "relieve",
  "mural",
  "placa",
  "lapida",
  "reloj",
  "campana",
  "campanas",
  "fuente",
  "pila",
  "vitral",
  "escudo",
  "cruz",
  "buzon",
  "coleccion",
  "pintura",
  "retablo",
  "mosaico",
  "luminaria",
  "luminarias",
  "farol",
  "faroles",
];

/** Los comienzos de nombre de más de una palabra que también son de un objeto. */
export const FRASES_DE_OBJETO: readonly string[] = ["conjunto escultorico"];

const sinTildes = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Si un nombre oficial de IDECA es el de un objeto («Escultura Rafael Núñez», «Reloj de la Catedral»), no el de un edificio. */
export function esNombreDeObjeto(nombre: string): boolean {
  const limpio = sinTildes(nombre);
  const primera = limpio.split(/[\s,.;:()]+/)[0] ?? "";
  return PALABRAS_DE_OBJETO.includes(primera) || FRASES_DE_OBJETO.some((frase) => limpio.startsWith(frase));
}

/** Si un nombre de IDECA de esa clase puede ser el título de un edificio de ese uso, según la regla de arriba. */
export function nombreVaConUso(clase: string, nombre: string, uso: string | null): boolean {
  if (!uso || nombre.trim() === "" || esNombreDeObjeto(nombre)) return false;
  return CLASES_DE_NOMBRE_POR_USO[uso]?.includes(clase) ?? false;
}

// ───────────────────────────── El mobiliario en el andén ─────────────────────────────
//
// Las fuentes dicen dónde está cada mueble, no hacia dónde mira ni su tamaño. Para dibujarlo se calcula aquí
// (v0.4, 23 nov 2026), con su manzana más cercana:
//   · `rumbo`: hacia dónde corre la calle junto al mueble, en grados desde el norte en el sentido del reloj, con
//     la calle a la derecha y la manzana a la izquierda. El frente del mueble mira a la calle (rumbo + 90).
//   · El andén: si el punto cae dentro de una manzana, o tan cerca de su borde que la figura la invadiría, la
//     figura se corre, perpendicular al borde, hasta quedar afuera con su holgura. Es un ajuste de dibujo, no
//     del dato: se declara cuántos metros se movió (`ajuste_m`).
//   · Separar: si dos figuras se enciman, la segunda se corre a lo largo de la calle hasta un sitio libre.

export interface BordeDeManzana {
  /** Metros del punto al borde: hacia adentro si cae dentro del polígono. */
  distancia: number;
  dentro: boolean;
  /** El punto del borde más cercano. */
  lon: number;
  lat: number;
  /** Hacia dónde queda afuera desde el borde, es decir, la calle (grados desde el norte). */
  afuera: number;
  /** Hacia dónde corre la calle, con el polígono a la izquierda (grados desde el norte). */
  rumbo: number;
}

const enGrados = (radianes: number) => ((((radianes * 180) / Math.PI) % 360) + 360) % 360;

/** El borde más cercano de un polígono (manzana o construcción) a un punto, con su rumbo y hacia dónde queda afuera. */
export function bordeMasCercano(lon: number, lat: number, geometria: Geometry | null): BordeDeManzana | null {
  if (!geometria) return null;
  const poligonos = geometria.type === "Polygon" ? [geometria.coordinates] : geometria.type === "MultiPolygon" ? geometria.coordinates : [];
  const kx = M_LON * Math.cos(lat * (Math.PI / 180));
  let mejor: { d: number; qx: number; qy: number; bx: number; by: number } | null = null;
  for (const anillos of poligonos)
    for (const anillo of anillos)
      for (let i = 1; i < anillo.length; i++) {
        const a = anillo[i - 1]!;
        const b = anillo[i]!;
        const bx = (b[0]! - a[0]!) * kx;
        const by = (b[1]! - a[1]!) * M_LAT;
        const px = (lon - a[0]!) * kx;
        const py = (lat - a[1]!) * M_LAT;
        const largo = bx * bx + by * by;
        if (largo === 0) continue;
        const t = Math.max(0, Math.min(1, (px * bx + py * by) / largo));
        const d = Math.hypot(px - t * bx, py - t * by);
        if (!mejor || d < mejor.d) mejor = { d, qx: a[0]! * kx + t * bx, qy: a[1]! * M_LAT + t * by, bx, by };
      }
  if (!mejor) return null;
  const dentro = puntoEnPoligono(lon, lat, geometria);
  const largo = Math.hypot(mejor.bx, mejor.by);
  // La normal del borde, hacia afuera: del borde al punto si el punto está afuera (o del punto al borde si está
  // adentro); si el punto está sobre el borde, la perpendicular al lado, hacia donde no hay polígono.
  let nx: number;
  let ny: number;
  if (mejor.d > 0.05) {
    const signo = dentro ? -1 : 1;
    nx = (signo * (lon * kx - mejor.qx)) / mejor.d;
    ny = (signo * (lat * M_LAT - mejor.qy)) / mejor.d;
  } else {
    nx = mejor.by / largo;
    ny = -mejor.bx / largo;
    if (puntoEnPoligono((mejor.qx + nx * 0.5) / kx, (mejor.qy + ny * 0.5) / M_LAT, geometria)) {
      nx = -nx;
      ny = -ny;
    }
  }
  const afuera = enGrados(Math.atan2(nx, ny));
  return { distancia: mejor.d, dentro, lon: mejor.qx / kx, lat: mejor.qy / M_LAT, afuera, rumbo: (afuera + 270) % 360 };
}

/** El punto a `metros` de otro, en la dirección `rumbo` (grados desde el norte). */
export function desplazar(lon: number, lat: number, rumbo: number, metros: number): [number, number] {
  const r = (rumbo * Math.PI) / 180;
  return [lon + (Math.sin(r) * metros) / (M_LON * Math.cos(lat * (Math.PI / 180))), lat + (Math.cos(r) * metros) / M_LAT];
}

/** Metros en línea recta entre dos puntos cercanos. */
export function metrosEntre(a: readonly [number, number], b: readonly [number, number]): number {
  return Math.hypot((b[0] - a[0]) * M_LON * Math.cos(a[1] * (Math.PI / 180)), (b[1] - a[1]) * M_LAT);
}

/**
 * Dónde se dibuja un mueble para que quede en el andén: si cae dentro del polígono o a menos de `holgura`
 * metros de su borde, sobre la perpendicular al borde, a `holgura` metros afuera. Si no, donde lo pone la fuente.
 */
export function enElAnden(lon: number, lat: number, borde: BordeDeManzana, holgura: number): { punto: [number, number]; movido: boolean } {
  if (!borde.dentro && borde.distancia >= holgura) return { punto: [lon, lat], movido: false };
  return { punto: desplazar(borde.lon, borde.lat, borde.afuera, holgura), movido: true };
}

/** Una figura en el suelo: un rectángulo con su centro (en metros), su rumbo, su medio largo (a lo largo de la calle) y su medio fondo. */
export interface Huella {
  x: number;
  y: number;
  rumbo: number;
  medioLargo: number;
  medioFondo: number;
}

/** Si dos rectángulos girados se tocan, con `aire` metros entre ellos, por ejes separadores. */
export function seEnciman(a: Huella, b: Huella, aire = 0.3): boolean {
  const ejes = (h: Huella): [readonly [number, number], readonly [number, number]] => {
    const r = (h.rumbo * Math.PI) / 180;
    return [
      [Math.sin(r), Math.cos(r)],
      [Math.cos(r), -Math.sin(r)],
    ];
  };
  const radio = (h: Huella, eje: readonly [number, number]) => {
    const [u, v] = ejes(h);
    return (h.medioLargo + aire / 2) * Math.abs(u[0] * eje[0] + u[1] * eje[1]) + (h.medioFondo + aire / 2) * Math.abs(v[0] * eje[0] + v[1] * eje[1]);
  };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (const eje of [...ejes(a), ...ejes(b)]) if (Math.abs(dx * eje[0] + dy * eje[1]) > radio(a, eje) + radio(b, eje)) return false;
  return true;
}

/**
 * Separa las figuras que se enciman: en orden, cada una busca el primer sitio libre corriéndose a lo largo de
 * su calle (0, +1, −1, +2, −2… pasos de su largo más el aire), hasta `maximo` metros. Si no lo encuentra, se queda
 * donde estaba y se dice que va encimada. `libre` puede rechazar un sitio (por ejemplo, si cae en una manzana).
 * Cambia `huellas` (cada una queda donde se puso) y devuelve cuántos metros se corrió cada figura y si quedó encimada.
 */
export function separarFiguras(
  huellas: Huella[],
  opciones: { maximo: number; aire?: number; libre?: (h: Huella, i: number) => boolean },
): { corrida_m: number; encimada: boolean }[] {
  const aire = opciones.aire ?? 0.3;
  const CELDA = 12;
  const celdas = new Map<string, number[]>();
  const puestas: Huella[] = [];
  const choca = (h: Huella) => {
    const cx = Math.floor(h.x / CELDA);
    const cy = Math.floor(h.y / CELDA);
    for (let x = cx - 1; x <= cx + 1; x++)
      for (let y = cy - 1; y <= cy + 1; y++) for (const j of celdas.get(`${x}:${y}`) ?? []) if (seEnciman(h, puestas[j]!, aire)) return true;
    return false;
  };
  return huellas.map((h, i) => {
    const paso = 2 * h.medioLargo + aire;
    const r = (h.rumbo * Math.PI) / 180;
    let elegida: Huella | null = null;
    let corrida = 0;
    for (let k = 0; k * paso <= opciones.maximo && !elegida; k++)
      for (const signo of k === 0 ? [1] : [1, -1]) {
        const c = { ...h, x: h.x + Math.sin(r) * paso * k * signo, y: h.y + Math.cos(r) * paso * k * signo };
        if (!choca(c) && (opciones.libre?.(c, i) ?? true)) {
          elegida = c;
          corrida = paso * k;
          break;
        }
      }
    const puesta = elegida ?? h;
    huellas[i] = puesta;
    const k = `${Math.floor(puesta.x / CELDA)}:${Math.floor(puesta.y / CELDA)}`;
    const lista = celdas.get(k);
    if (lista) lista.push(puestas.length);
    else celdas.set(k, [puestas.length]);
    puestas.push(puesta);
    return { corrida_m: Math.round(corrida * 10) / 10, encimada: elegida === null };
  });
}

/** El rumbo de una troncal en una estación (0 a 180 grados): de su vecina de un lado a la del otro, o hacia la más cercana. */
export function rumboDeTroncal(estacion: readonly [number, number], vecinas: readonly (readonly [number, number])[]): number | null {
  const kx = M_LON * Math.cos(estacion[1] * (Math.PI / 180));
  const v = vecinas
    .map((p) => ({ x: (p[0] - estacion[0]) * kx, y: (p[1] - estacion[1]) * M_LAT }))
    .map((p) => ({ ...p, d: Math.hypot(p.x, p.y) }))
    .filter((p) => p.d > 1)
    .sort((a, b) => a.d - b.d);
  const a = v[0];
  if (!a) return null;
  // La segunda vecina, si queda del otro lado: así el rumbo es el de la troncal que pasa por la estación.
  const b = v.slice(1).find((p) => p.x * a.x + p.y * a.y < 0);
  const [dx, dy] = b ? [a.x - b.x, a.y - b.y] : [a.x, a.y];
  return enGrados(Math.atan2(dx, dy)) % 180;
}

/** La diferencia entre dos rumbos de una línea (sin sentido), de 0 a 90 grados. */
export function diferenciaDeLinea(a: number, b: number): number {
  const d = Math.abs((((a - b) % 180) + 180) % 180);
  return Math.min(d, 180 - d);
}
