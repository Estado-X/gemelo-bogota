import { NOMBRE_DOMINIO, type Dominio, type Fuente } from "./catalogo/esquema";
import { frescura, type Frescura } from "./frescura";
import { coordenadas, numero, puntoRepresentativo, type Feature, type FeatureCollection, type Geometry, type Posicion } from "./geometria";
import type { CapaMuestra } from "./muestras/esquema";
import { envolver, seCruzan, type Caja } from "./zona";

/**
 * Un elemento está en la zona si la toca, no solo si su centro cae adentro. Así una amenaza o una
 * línea del Metro que atraviesa la zona cuenta, como cuenta el propio servidor («intersecta»).
 * Se compara la caja del elemento: rápido y suficiente para una zona de muestra.
 */
function tocaLaZona(f: Feature, caja: Caja): boolean {
  const propia = envolver(coordenadas(f.geometry));
  return propia !== null && seCruzan(propia, caja);
}

/**
 * Las preguntas que el gemelo sabe responder, como funciones puras. El conector de IA, el visor y
 * las pruebas usan estas mismas funciones, así que todos responden lo mismo.
 */

export interface FuenteConFrescura extends Fuente {
  frescura: Frescura;
}

function sinTildes(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Busca por palabras en el nombre, la entidad, la descripción y el dominio, sin importar tildes ni mayúsculas. */
export function buscarFuentes(fuentes: Fuente[], filtro: { texto?: string; dominio?: Dominio }, ahora = new Date()): FuenteConFrescura[] {
  const palabras = sinTildes(filtro.texto ?? "")
    .split(/\s+/)
    .filter((p) => p.length > 1);
  return fuentes
    .filter((f) => !filtro.dominio || f.dominio === filtro.dominio)
    .filter((f) => {
      if (palabras.length === 0) return true;
      const pajar = sinTildes([f.id, f.nombre, f.entidad, f.descripcion, NOMBRE_DOMINIO[f.dominio]].join(" "));
      return palabras.every((p) => pajar.includes(p));
    })
    .map((f) => ({ ...f, frescura: frescura(f.actualizacion.ultima, f.actualizacion.frecuencia, ahora) }));
}

export interface ElementoEnZona {
  lon: number;
  lat: number;
  propiedades: Record<string, unknown>;
}

/** Los elementos de una capa que tocan la caja, hasta `limite`, cada uno con un punto para ubicarlo. */
export function elementosEnZona(datos: FeatureCollection, caja: Caja, limite: number): { total: number; elementos: ElementoEnZona[] } {
  let total = 0;
  const elementos: ElementoEnZona[] = [];
  for (const f of datos.features) {
    const punto = puntoRepresentativo(f.geometry);
    if (!punto || !tocaLaZona(f, caja)) continue;
    total += 1;
    if (elementos.length < limite) elementos.push({ lon: punto[0], lat: punto[1], propiedades: f.properties ?? {} });
  }
  return { total, elementos };
}

export interface ResumenDeCapa {
  capa: string;
  nombre: string;
  elementos: number;
  altura: { campo: string; unidad: "pisos" | "metros" | null; promedio: number; maximo: number; conDato: number } | null;
  procedencia: string;
}

/** Cuántos elementos de cada capa hay en la zona y, si la capa trae altura o pisos, su promedio y su máximo. */
export function resumirCapa(capa: CapaMuestra, datos: FeatureCollection, caja: Caja): ResumenDeCapa {
  let elementos = 0;
  let suma = 0;
  let maximo = -Infinity;
  let conDato = 0;
  for (const f of datos.features) {
    if (!tocaLaZona(f, caja)) continue;
    elementos += 1;
    if (capa.campo_altura) {
      const valor = numero(f.properties?.[capa.campo_altura]);
      if (valor !== null && valor > 0) {
        suma += valor;
        conDato += 1;
        if (valor > maximo) maximo = valor;
      }
    }
  }
  return {
    capa: capa.id,
    nombre: capa.nombre,
    elementos,
    altura:
      capa.campo_altura && conDato > 0
        ? { campo: capa.campo_altura, unidad: capa.unidad_altura, promedio: Math.round((suma / conDato) * 10) / 10, maximo: Math.round(maximo * 10) / 10, conDato }
        : null,
    procedencia: procedencia(capa),
  };
}

/** La frase que acompaña cada respuesta hecha con una muestra: de dónde salió y que no es en vivo. */
export function procedencia(capa: CapaMuestra): string {
  // El día en Bogotá, no en UTC: una copia bajada a las 8 p. m. del 22 de noviembre es del 22, no del 23.
  const fecha = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", dateStyle: "short" }).format(new Date(capa.bajada));
  const recorte = capa.recortada ? " La fuente tenía más elementos de los que se bajaron." : "";
  if (capa.metodo === "recorte-de-la-ciudad") {
    const origen = capa.publicado ? `del archivo oficial publicado el ${capa.publicado}` : "del servicio de mapas oficial";
    return `Recorte de la copia completa de «${capa.fuente}» ${origen}, bajada el ${fecha} (${capa.licencia}). No es un dato en vivo.${recorte}`;
  }
  if (capa.metodo === "calculada") {
    const otras = capa.fuentes_cruzadas ?? [];
    const cruce = otras.length > 0 ? ` cruzándola con ${otras.map((f) => `«${f}»`).join(", ")}` : "";
    return `Calculada el ${fecha} con la copia completa de «${capa.fuente}»${cruce}, cada una con su licencia (la de la capa base: ${capa.licencia}). No es un dato en vivo.${recorte}`;
  }
  return `Muestra fechada de «${capa.fuente}», bajada el ${fecha} (${capa.licencia}). No es un dato en vivo.${recorte}`;
}

// ───────────────────────────── Cruces entre sistemas (nivel 4) ─────────────────────────────
//
// Funciones puras que responden preguntas que mezclan dos o más sistemas. Las usan el conector, el
// visor y `scripts/calcular-ciudad.ts` (que las corre sobre toda la ciudad), y las cubre
// `pruebas/cruces.test.ts`. Las distancias son en línea recta, no por las calles.

export type Punto = readonly [number, number];

const M_LAT = 110_574;
const M_LON = 111_320;

/** Distancia en metros entre dos puntos, con la aproximación plana (de sobra a escala de ciudad). */
export function distanciaMetros(a: Punto, b: Punto): number {
  const latMedia = ((a[1] + b[1]) / 2) * (Math.PI / 180);
  const dx = (b[0] - a[0]) * M_LON * Math.cos(latMedia);
  const dy = (b[1] - a[1]) * M_LAT;
  return Math.hypot(dx, dy);
}

function dentroDeAnillos(lon: number, lat: number, anillos: Posicion[][]): boolean {
  let adentro = false;
  for (const anillo of anillos) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [xi, yi] = anillo[i]!;
      const [xj, yj] = anillo[j]!;
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) adentro = !adentro;
    }
  }
  return adentro;
}

/** Si un punto cae dentro de un polígono (con sus huecos), por la regla par-impar. */
export function puntoEnPoligono(lon: number, lat: number, geometria: Geometry | null): boolean {
  if (!geometria) return false;
  if (geometria.type === "Polygon") return dentroDeAnillos(lon, lat, geometria.coordinates);
  if (geometria.type === "MultiPolygon") return geometria.coordinates.some((p) => dentroDeAnillos(lon, lat, p));
  if (geometria.type === "GeometryCollection") return geometria.geometries.some((g) => puntoEnPoligono(lon, lat, g));
  return false;
}

function areaDeAnillo(anillo: Posicion[], lat0: number): number {
  const kx = M_LON * Math.cos(lat0 * (Math.PI / 180));
  let suma = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i]!;
    const [xj, yj] = anillo[j]!;
    suma += xj * kx * (yi * M_LAT) - xi * kx * (yj * M_LAT);
  }
  return Math.abs(suma) / 2;
}

/** Área de un polígono en m²: el anillo exterior menos sus huecos, proyectado alrededor de su latitud. */
export function areaMetros2(geometria: Geometry | null): number {
  if (!geometria) return 0;
  const poligonos = geometria.type === "Polygon" ? [geometria.coordinates] : geometria.type === "MultiPolygon" ? geometria.coordinates : [];
  let total = 0;
  for (const anillos of poligonos) {
    const exterior = anillos[0];
    if (!exterior || exterior.length < 4) continue;
    const lat0 = exterior.reduce((s, p) => s + p[1], 0) / exterior.length;
    total += areaDeAnillo(exterior, lat0);
    for (const hueco of anillos.slice(1)) total -= areaDeAnillo(hueco, lat0);
  }
  return Math.max(0, total);
}

export const CATEGORIAS_AMENAZA = ["alta", "media", "baja"] as const;
export type CategoriaAmenaza = (typeof CATEGORIAS_AMENAZA)[number];
/** Gravedad de cada categoría, para que gane la más grave cuando dos polígonos se tocan. */
export const GRAVEDAD: Record<CategoriaAmenaza, number> = { alta: 3, media: 2, baja: 1 };

/**
 * El dominio «cdom_nivel_amenaza» de las capas de amenaza del POT (Decreto 555 de 2021), leído del
 * propio servicio el 2026-11-22: el campo CATEGORIZACION_AMENAZA trae códigos, no palabras.
 * Ojo: 1 es baja y 3 es alta. Los demás códigos del dominio (sin amenaza, muy alta, cuerpo de agua…)
 * no se cuentan como ninguna de las tres.
 */
export const NIVEL_AMENAZA_POT: Readonly<Record<number, CategoriaAmenaza>> = { 1: "baja", 2: "media", 3: "alta" };

/** La categoría de amenaza normalizada, venga como código del POT (1, 2, 3) o como palabra («Alta», «AMENAZA MEDIA»). */
export function categoriaDeAmenaza(valor: unknown): CategoriaAmenaza | null {
  if (typeof valor === "number") return NIVEL_AMENAZA_POT[valor] ?? null;
  if (typeof valor !== "string") return null;
  if (/^\d+$/.test(valor.trim())) return NIVEL_AMENAZA_POT[Number(valor)] ?? null;
  const t = sinTildes(valor);
  if (/\bmuy\b/.test(t)) return null;
  if (/\balta\b/.test(t)) return "alta";
  if (/\bmedia\b/.test(t)) return "media";
  if (/\bbaja\b/.test(t)) return "baja";
  return null;
}

export type Clasificador = (lon: number, lat: number) => CategoriaAmenaza | null;

/**
 * Un clasificador de amenaza con los polígonos a la mano (para una zona). Si un punto cae en dos
 * polígonos, gana la categoría más grave. Para toda la ciudad se usa la malla (`src/malla.ts`).
 */
export function clasificadorPorPoligonos(amenazas: readonly Feature[], campo: string): Clasificador {
  const conCaja = amenazas.flatMap((f) => {
    const categoria = categoriaDeAmenaza(f.properties?.[campo]);
    const caja = envolver(coordenadas(f.geometry));
    return categoria && caja ? [{ f, categoria, caja }] : [];
  });
  return (lon, lat) => {
    let mejor: CategoriaAmenaza | null = null;
    for (const { f, categoria, caja } of conCaja) {
      if (lon < caja[0] || lon > caja[2] || lat < caja[1] || lat > caja[3]) continue;
      if (mejor && GRAVEDAD[mejor] >= GRAVEDAD[categoria]) continue;
      if (puntoEnPoligono(lon, lat, f.geometry)) mejor = categoria;
    }
    return mejor;
  };
}

export interface ConstruccionesEnAmenaza {
  construcciones: number;
  enAmenaza: number;
  porCategoria: Record<CategoriaAmenaza, number>;
  sinAmenaza: number;
}

/**
 * Cuántas construcciones quedan en zona de amenaza (Suelo × Riesgo). Cada construcción se ubica por el
 * centro de su huella; si ese punto cae en un polígono de amenaza, cuenta en su categoría.
 */
export function construccionesEnAmenaza(construcciones: Iterable<Feature>, clasificar: Clasificador): ConstruccionesEnAmenaza {
  const porCategoria: Record<CategoriaAmenaza, number> = { alta: 0, media: 0, baja: 0 };
  let total = 0;
  for (const f of construcciones) {
    const p = puntoRepresentativo(f.geometry);
    if (!p) continue;
    total += 1;
    const c = clasificar(p[0], p[1]);
    if (c) porCategoria[c] += 1;
  }
  const enAmenaza = porCategoria.alta + porCategoria.media + porCategoria.baja;
  return { construcciones: total, enAmenaza, porCategoria, sinAmenaza: total - enAmenaza };
}

/** Los puntos con que se mide la distancia a un elemento: el punto mismo, o cada vértice de su contorno. */
export function puntosDeContorno(features: readonly Feature[]): Punto[] {
  const puntos: Punto[] = [];
  for (const f of features) for (const p of coordenadas(f.geometry)) puntos.push(p);
  return puntos;
}

/**
 * La distancia en línea recta de cada origen al destino más cercano, en metros (Suelo × Equipamientos).
 * Usa un índice en celdas de `celdaMetros` y busca en anillos hasta estar segura. Si no hay destinos,
 * devuelve null para cada origen.
 */
export function distanciasAlMasCercano(origenes: readonly Punto[], destinos: readonly Punto[], celdaMetros = 250): (number | null)[] {
  if (destinos.length === 0) return origenes.map(() => null);
  const lat0 = destinos.reduce((s, p) => s + p[1], 0) / destinos.length;
  const gx = celdaMetros / (M_LON * Math.cos(lat0 * (Math.PI / 180)));
  const gy = celdaMetros / M_LAT;
  const indice = new Map<string, Punto[]>();
  let cMin = Infinity;
  let cMax = -Infinity;
  let fMin = Infinity;
  let fMax = -Infinity;
  for (const p of destinos) {
    const c = Math.floor(p[0] / gx);
    const f = Math.floor(p[1] / gy);
    cMin = Math.min(cMin, c);
    cMax = Math.max(cMax, c);
    fMin = Math.min(fMin, f);
    fMax = Math.max(fMax, f);
    const clave = `${c},${f}`;
    const lista = indice.get(clave);
    if (lista) lista.push(p);
    else indice.set(clave, [p]);
  }
  return origenes.map((o) => {
    const c0 = Math.floor(o[0] / gx);
    const f0 = Math.floor(o[1] / gy);
    // El anillo más lejano que hace falta mirar: el que alcanza la última celda con destinos, aunque el origen quede afuera.
    const radioMaximo = Math.max(Math.abs(c0 - cMin), Math.abs(c0 - cMax), Math.abs(f0 - fMin), Math.abs(f0 - fMax)) + 1;
    let mejor = Infinity;
    for (let r = 0; r <= radioMaximo; r++) {
      // Todo lo que está en el anillo r queda al menos a (r - 1) celdas del origen.
      if ((r - 1) * celdaMetros > mejor) break;
      for (let c = c0 - r; c <= c0 + r; c++) {
        for (let f = f0 - r; f <= f0 + r; f++) {
          if (Math.max(Math.abs(c - c0), Math.abs(f - f0)) !== r) continue;
          for (const p of indice.get(`${c},${f}`) ?? []) {
            const d = distanciaMetros(o, p);
            if (d < mejor) mejor = d;
          }
        }
      }
    }
    return Number.isFinite(mejor) ? Math.round(mejor) : null;
  });
}

/** La mediana de una lista de números, o null si está vacía. */
export function mediana(valores: readonly number[]): number | null {
  if (valores.length === 0) return null;
  const orden = [...valores].sort((a, b) => a - b);
  const mitad = Math.floor(orden.length / 2);
  return orden.length % 2 === 1 ? orden[mitad]! : (orden[mitad - 1]! + orden[mitad]!) / 2;
}

export interface FilaUpl {
  codigo: string;
  nombre: string;
  valores: Record<string, number | null>;
}

export interface Comparacion {
  indicador: string;
  orden: "mayor" | "menor";
  filas: { puesto: number; codigo: string; nombre: string; valor: number }[];
  sinDato: string[];
}

/** Ordena las UPL por un indicador (Suelo × Ambiente × Riesgo × Equipamientos × Movilidad). Las que no tienen el dato no se inventan: van aparte. */
export function compararUpl(filas: readonly FilaUpl[], indicador: string, orden: "mayor" | "menor" = "mayor", limite = 33): Comparacion {
  const conDato = filas.flatMap((f) => {
    const v = f.valores[indicador];
    return typeof v === "number" && Number.isFinite(v) ? [{ codigo: f.codigo, nombre: f.nombre, valor: v }] : [];
  });
  conDato.sort((a, b) => (orden === "mayor" ? b.valor - a.valor : a.valor - b.valor) || a.nombre.localeCompare(b.nombre));
  return {
    indicador,
    orden,
    filas: conDato.slice(0, limite).map((f, i) => ({ puesto: i + 1, ...f })),
    sinDato: filas.filter((f) => !conDato.some((c) => c.codigo === f.codigo)).map((f) => f.nombre),
  };
}
