/**
 * Ubicar sin geocodificador: los lugares de la agenda y los barrios de los cortes se buscan en dos índices
 * pequeños que salen de la copia de la ciudad (`npm run copias:lugares`) y viven en `muestras/copias/`.
 * Así `npm run copias` corre en GitHub sin la copia de la ciudad, sin llaves y sin pagarle a nadie.
 */
import { normalizar, normalizarLugar } from "./texto";

export const ARCHIVO_LUGARES = "lugares-conocidos.json";
export const ARCHIVO_BARRIOS = "barrios.json";

/** De qué capa salió cada lugar del índice, dicho para la ficha del evento. */
export const ORIGEN_DE_LUGAR = {
  a: "nombre conocido, revisado contra la copia de la ciudad",
  e: "equipamiento cultural de IDARTES",
  p: "parque del IDRD",
  n: "nombre geográfico de IDECA",
} as const;
export type OrigenDeLugar = keyof typeof ORIGEN_DE_LUGAR;

export interface FuenteDeIndice {
  /** La ficha del catálogo. */
  fuente: string;
  /** La capa de la copia de la ciudad. */
  capa: string;
  bajada: string;
}

export interface IndiceLugares {
  version: 1;
  generado: string;
  nota: string;
  fuentes: FuenteDeIndice[];
  /** Nombre normalizado (sin tildes, en minúsculas, sin «de Bogotá») → [lon, lat, origen]. */
  lugares: Record<string, [number, number, OrigenDeLugar]>;
}

export interface IndiceBarrios {
  version: 1;
  generado: string;
  nota: string;
  fuentes: FuenteDeIndice[];
  /** Nombre del sector catastral normalizado → sus puntos [lon, lat, localidad normalizada] (hay nombres repetidos). */
  barrios: Record<string, [number, number, string][]>;
}

export interface Ubicacion {
  lon: number;
  lat: number;
  ubicado: string;
}

/** Palabras con las que la agenda empieza un lugar sin que sean parte del nombre. */
const PREFIJOS_SUELTOS = /^(frente (a|al) (la |el )?|en (el|la|los|las) |junto (a|al) (la |el )?|alrededores (de|del) (la |el )?)/;

/** Los pedazos de un lugar que pueden ser un nombre: «Muelle de la FUGA / Esquina Redonda» da dos. */
function pedazos(lugar: string): string[] {
  return lugar
    .split(/\s+\/\s+|[;|(),]|\s+[-–—]\s+/)
    .map((p) => normalizarLugar(p.replace(/\.\s*\.\s*\.|…/g, " ")))
    .map((p) => p.replace(PREFIJOS_SUELTOS, "").trim())
    .filter((p) => p.length >= 3);
}

/**
 * Busca un lugar de la agenda en el índice. Primero el nombre exacto de cada pedazo; si no, el nombre más
 * largo del índice que aparezca entero dentro del lugar («Frente a la Biblioteca Luis Ángel Arango» contiene
 * «biblioteca luis angel arango»). Solo cuentan nombres de dos palabras o más, para no casar «parque» con
 * cualquier parque. Si nada casa, null: mejor sin punto que con el punto equivocado.
 */
export function ubicarLugar(lugar: string | null, indice: IndiceLugares): Ubicacion | null {
  if (!lugar) return null;
  const partes = pedazos(lugar);
  const conPunto = (clave: string): Ubicacion | null => {
    const v = indice.lugares[clave];
    return v ? { lon: v[0], lat: v[1], ubicado: ORIGEN_DE_LUGAR[v[2]] } : null;
  };
  for (const p of partes) {
    const exacto = conPunto(p);
    if (exacto) return exacto;
  }
  let mejor: string | null = null;
  for (const p of partes) {
    const rodeado = ` ${p} `;
    for (const clave of Object.keys(indice.lugares)) {
      if (clave.length < 8 || !clave.includes(" ")) continue;
      if (mejor !== null && clave.length <= mejor.length) continue;
      if (rodeado.includes(` ${clave} `)) mejor = clave;
    }
    if (mejor) break;
  }
  return mejor ? conPunto(mejor) : null;
}

/** Las formas de escribir un barrio que vale la pena probar: «Chicó Norte II Sector» → «chico norte ii sector», «chico norte ii», «chico norte». */
export function variantesDeBarrio(barrio: string): string[] {
  const base = normalizar(barrio).replace(/^(urbanizacion|urb|barrio) /, "");
  const salida = new Set<string>([base]);
  let actual = base;
  for (let i = 0; i < 3; i++) {
    const siguiente = actual.replace(/ (sector|etapa|i{1,3}|iv|v|vi{0,3}|\d+)$/, "").trim();
    if (siguiente === actual || siguiente.length < 3) break;
    salida.add(siguiente);
    actual = siguiente;
  }
  return [...salida].filter((v) => v.length >= 3);
}

const redondear5 = (n: number) => Math.round(n * 1e5) / 1e5;

/**
 * Ubica una fila de cortes por sus barrios: busca cada barrio entre los sectores catastrales de esa misma
 * localidad y devuelve el centro de los que encontró. Si la localidad no es de Bogotá (Soacha, por ejemplo)
 * o ningún barrio casa, null.
 */
export function ubicarBarrios(barrios: string, localidad: string, indice: IndiceBarrios): { lon: number; lat: number; encontrados: string[] } | null {
  const loc = normalizar(localidad);
  const puntos: [number, number][] = [];
  const encontrados: string[] = [];
  for (const crudo of barrios.split(/,|;|\s+y\s+/)) {
    const nombre = crudo.trim();
    if (nombre.length < 3) continue;
    for (const v of variantesDeBarrio(nombre)) {
      const enLaLocalidad = (indice.barrios[v] ?? []).filter((p) => p[2] === loc);
      if (enLaLocalidad.length === 0) continue;
      const [lon, lat] = enLaLocalidad[0]!;
      puntos.push([lon, lat]);
      encontrados.push(nombre);
      break;
    }
  }
  if (puntos.length === 0) return null;
  const lon = puntos.reduce((s, p) => s + p[0], 0) / puntos.length;
  const lat = puntos.reduce((s, p) => s + p[1], 0) / puntos.length;
  return { lon: redondear5(lon), lat: redondear5(lat), encontrados };
}
