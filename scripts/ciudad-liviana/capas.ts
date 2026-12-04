/**
 * Las capas que se encienden en el panel (v1.1), en `capas.pmtiles` (contrato en `src/ciudad-liviana.ts`): las cuatro
 * amenazas del POT con su categoría y el trazado de la Línea 1 del Metro. Arrancan apagadas en el visor.
 *
 * También el índice con que se sabe en qué amenazas **altas** cae cada construcción (`x` en `bogota.pmtiles`).
 */
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

import type { CapaBajada } from "../../src/ciudad/esquema";
import { leerCapa } from "../../src/ciudad/lectura";
import { BIT_AMENAZA, CAPA_AMENAZA, CAPA_METRO, type IdAmenaza, type PropiedadesAmenaza, type PropiedadesMetro } from "../../src/ciudad-liviana";
import type { Feature } from "../../src/geometria";
import { CENTRO } from "../../src/zona";
import { fuentesDeCapas, type FuenteDeArchivo } from "./fuentes";
import { aMercator, cortarLineas, escribirCapas, type CapaDeTesela, type ElementoDeTesela, type Linea, type Poligono } from "./mvt";
import { escribirPmtiles, type TeselaParaArchivo } from "./pmtiles";
import { figurasDe, NIVELES_POLIGONOS, poligonosPorTesela, textoVerde } from "./verde";

const EXTENSION = 4096;
const MARGEN = 64;

/** Cada amenaza: su capa en la copia de la ciudad. La ficha del catálogo sale del manifiesto de la copia. */
export const AMENAZAS: readonly { id: IdAmenaza; capa: string }[] = [
  { id: "inundacion", capa: "amenaza-inundacion" },
  { id: "jarillon", capa: "amenaza-rompimiento-jarillon" },
  { id: "movimiento", capa: "amenaza-movimiento-en-masa" },
  { id: "incendio", capa: "amenaza-incendio-forestal" },
];

/**
 * La categoría del POT (`CATEGORIZACION_AMENAZA`): 1 baja, 2 media, 3 alta. Cualquier otro valor (en incendio aparece
 * 13, «Área no zonificable» según su ficha del catálogo) devuelve null: esa zona no entra y se cuenta aparte.
 */
export function categoriaAmenaza(v: unknown): PropiedadesAmenaza["g"] | null {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return n === 1 || n === 2 || n === 3 ? n : null;
}

// ───────────────────────────── ¿Cae este punto en la amenaza? ─────────────────────────────

/**
 * Los polígonos de una amenaza (en grados), para preguntar si un punto cae adentro. Los bordes van por franjas
 * horizontales: un rayo hacia el este solo cruza los bordes de la franja del punto. La regla par-impar se cuenta
 * polígono por polígono (el de afuera con sus huecos), así que dos polígonos que se tocan no se anulan.
 */
export class IndicePoligonos {
  private readonly franja: number;
  private readonly sur: number;
  private readonly franjas: Map<number, number[]> = new Map();
  /** Por borde: x0, y0, x1, y1. */
  private readonly bordes: number[] = [];
  private readonly poligonoDeBorde: number[] = [];
  private readonly paridad: Uint8Array;
  readonly poligonos: number;

  constructor(poligonos: readonly (readonly (readonly (readonly number[])[])[])[], franja = 0.0002) {
    this.franja = franja;
    let sur = Infinity;
    for (const pol of poligonos) for (const anillo of pol) for (const p of anillo) sur = Math.min(sur, p[1]!);
    this.sur = Number.isFinite(sur) ? sur : 0;
    poligonos.forEach((pol, ip) => {
      for (const anillo of pol)
        for (let i = 0; i < anillo.length; i++) {
          const a = anillo[i]!;
          const b = anillo[(i + 1) % anillo.length]!;
          if (a[1] === b[1]) continue; // un borde horizontal no cruza el rayo
          const k = this.bordes.length / 4;
          this.bordes.push(a[0]!, a[1]!, b[0]!, b[1]!);
          this.poligonoDeBorde.push(ip);
          const f0 = Math.floor((Math.min(a[1]!, b[1]!) - this.sur) / franja);
          const f1 = Math.floor((Math.max(a[1]!, b[1]!) - this.sur) / franja);
          for (let f = f0; f <= f1; f++) {
            const l = this.franjas.get(f);
            if (l) l.push(k);
            else this.franjas.set(f, [k]);
          }
        }
    });
    this.poligonos = poligonos.length;
    this.paridad = new Uint8Array(poligonos.length);
  }

  /** Si el punto cae adentro de alguno de los polígonos. */
  contiene(lon: number, lat: number): boolean {
    const lista = this.franjas.get(Math.floor((lat - this.sur) / this.franja));
    if (!lista) return false;
    const tocados: number[] = [];
    for (const k of lista) {
      const y0 = this.bordes[4 * k + 1]!;
      const y1 = this.bordes[4 * k + 3]!;
      if (y0 > lat === y1 > lat) continue;
      const x0 = this.bordes[4 * k]!;
      const x1 = this.bordes[4 * k + 2]!;
      if ((x1 - x0) * (lat - y0) / (y1 - y0) + x0 > lon) {
        const p = this.poligonoDeBorde[k]!;
        if (this.paridad[p] === 0) tocados.push(p);
        this.paridad[p] = this.paridad[p]! ^ 1;
      }
    }
    let adentro = false;
    for (const p of tocados) {
      if (this.paridad[p] === 1) adentro = true;
      this.paridad[p] = 0;
    }
    return adentro;
  }
}

/** Los polígonos (en grados) de los elementos que cumplen `elige`, cada uno con sus huecos. */
function poligonosDe(lista: readonly Feature[], elige: (f: Feature) => boolean): (readonly (readonly (readonly number[])[])[])[] {
  const salida: (readonly (readonly (readonly number[])[])[])[] = [];
  for (const f of lista) {
    if (!elige(f)) continue;
    const g = f.geometry;
    if (g?.type === "Polygon") salida.push(g.coordinates);
    else if (g?.type === "MultiPolygon") salida.push(...g.coordinates);
  }
  return salida;
}

/** Un índice por amenaza, solo con sus zonas de categoría alta (3). */
export async function indicesDeAmenazaAlta(capaDe: (id: string) => CapaBajada): Promise<{ id: IdAmenaza; bit: number; indice: IndicePoligonos }[]> {
  const salida: { id: IdAmenaza; bit: number; indice: IndicePoligonos }[] = [];
  for (const a of AMENAZAS) {
    const lista = await leerCapa(capaDe(a.capa));
    salida.push({ id: a.id, bit: BIT_AMENAZA[a.id], indice: new IndicePoligonos(poligonosDe(lista, (f) => categoriaAmenaza(f.properties?.CATEGORIZACION_AMENAZA) === 3)) });
  }
  return salida;
}

/**
 * Un punto que cae adentro de una huella (anillos en Mercator del mundo, como listas planas; el primero es el de
 * afuera): por la línea horizontal que pasa por la mitad de la caja del anillo de afuera, el centro del tramo más
 * ancho que queda adentro (contando los huecos). Si la huella está deshecha, su primer vértice.
 */
export function puntoEnHuella(anillos: readonly ArrayLike<number>[]): [number, number] {
  const afuera = anillos[0]!;
  let [y0, y1] = [Infinity, -Infinity];
  for (let i = 1; i < afuera.length; i += 2) {
    y0 = Math.min(y0, afuera[i]!);
    y1 = Math.max(y1, afuera[i]!);
  }
  const y = (y0 + y1) / 2;
  const cortes: number[] = [];
  for (const a of anillos) {
    const n = a.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ay = a[2 * i + 1]!;
      const by = a[2 * j + 1]!;
      if (ay > y === by > y) continue;
      const ax = a[2 * i]!;
      const bx = a[2 * j]!;
      cortes.push(ax + ((bx - ax) * (y - ay)) / (by - ay));
    }
  }
  cortes.sort((p, q) => p - q);
  let mejor: [number, number] | null = null;
  let ancho = -1;
  for (let i = 0; i + 1 < cortes.length; i += 2)
    if (cortes[i + 1]! - cortes[i]! > ancho) {
      ancho = cortes[i + 1]! - cortes[i]!;
      mejor = [(cortes[i]! + cortes[i + 1]!) / 2, y];
    }
  return mejor ?? [afuera[0]!, afuera[1]!];
}

// ───────────────────────────── El archivo ─────────────────────────────

export interface ResumenAmenaza {
  capa: string;
  fuente: string;
  /** Las zonas de la fuente (elementos de la capa). */
  zonas: number;
  /** Las que entraron, por categoría: 1 baja, 2 media, 3 alta. */
  por_categoria: Record<"1" | "2" | "3", number>;
  /** Las que no entraron por traer otro valor, con el valor y cuántas. */
  fuera: number;
  valores_fuera: Record<string, number>;
  /** Los polígonos que entraron (un multipolígono de la fuente son varios). */
  poligonos: number;
}

export interface NivelCapas {
  z: number;
  amenazas: number;
  metro: number;
  teselas: number;
  bytes: number;
  tesela_mayor_kb: number;
}

export interface ResumenCapas {
  bytes: number;
  sha256: string;
  amenazas: Record<IdAmenaza, ResumenAmenaza>;
  metro: { capa: string; fuente: string; lineas: number; vertices: number; nombre: string | null };
  niveles: NivelCapas[];
  minzoom: number;
  maxzoom: number;
  caja: [number, number, number, number];
}

const columna = (x: number, z: number) => Math.min(2 ** z - 1, Math.max(0, Math.floor(x * 2 ** z)));

/**
 * En una tesela, junta en un solo elemento los pedazos con la misma categoría: la capa de una amenaza queda con tres
 * elementos como mucho (multipolígonos), no con un elemento por cada pedazo de la fuente.
 */
function juntarPorCategoria(elementos: readonly ElementoDeTesela[]): ElementoDeTesela[] {
  const porG = new Map<number, { poligonos: Poligono[]; propiedades: { g: number } }>();
  for (const el of elementos) {
    if (!el.poligonos) continue;
    const g = el.propiedades.g as PropiedadesAmenaza["g"];
    const ya = porG.get(g);
    if (ya) ya.poligonos.push(...el.poligonos);
    else porG.set(g, { poligonos: [...el.poligonos], propiedades: { g } });
  }
  return [...porG.keys()].sort((a, b) => a - b).map((g) => porG.get(g)!);
}

/** Arma `capas.pmtiles` con la copia de la ciudad. No hace tráfico. */
export async function armarCapas(capaDe: (id: string) => CapaBajada, log: (t: string) => void): Promise<{ archivo: Uint8Array; resumen: ResumenCapas; fuentes: FuenteDeArchivo[] }> {
  const miles = (n: number) => n.toLocaleString("es-CO");
  const caja = [Infinity, Infinity, -Infinity, -Infinity];

  // ───────── Las amenazas: cada polígono aparte, con su categoría ─────────
  const figurasAmenaza = new Map<IdAmenaza, ReturnType<typeof figurasDe>["figuras"]>();
  const amenazas = {} as Record<IdAmenaza, ResumenAmenaza>;
  for (const a of AMENAZAS) {
    const c = capaDe(a.capa);
    const lista = await leerCapa(c);
    const r: ResumenAmenaza = { capa: a.capa, fuente: c.fuente, zonas: lista.length, por_categoria: { 1: 0, 2: 0, 3: 0 }, fuera: 0, valores_fuera: {}, poligonos: 0 };
    const entran = lista.filter((f) => {
      const v = f.properties?.CATEGORIZACION_AMENAZA;
      const g = categoriaAmenaza(v);
      if (g === null) {
        r.fuera += 1;
        r.valores_fuera[String(v)] = (r.valores_fuera[String(v)] ?? 0) + 1;
        return false;
      }
      r.por_categoria[g] += 1;
      return true;
    });
    const { figuras } = figurasDe(entran, (p): PropiedadesAmenaza => ({ g: categoriaAmenaza(p.CATEGORIZACION_AMENAZA)! }), caja, true);
    r.poligonos = figuras.length;
    figurasAmenaza.set(a.id, figuras);
    amenazas[a.id] = r;
    log(`${a.capa}: ${miles(lista.length)} zonas (${JSON.stringify(r.por_categoria)}; fuera: ${r.fuera}${r.fuera > 0 ? ` ${JSON.stringify(r.valores_fuera)}` : ""}), ${miles(figuras.length)} polígonos`);
  }

  // ───────── El metro: la línea en Mercator del mundo ─────────
  const capaMetro = capaDe("metro-linea-1");
  const metroCrudo = await leerCapa(capaMetro);
  const lineasMetro: { lineas: Linea[]; caja: [number, number, number, number]; propiedades: PropiedadesMetro }[] = [];
  let vertices = 0;
  for (const f of metroCrudo) {
    const g = f.geometry;
    const crudas = g?.type === "LineString" ? [g.coordinates] : g?.type === "MultiLineString" ? g.coordinates : [];
    const lineas: Linea[] = [];
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const l of crudas) {
      const plano: number[] = [];
      for (const [lon, lat] of l) {
        const [x, y] = aMercator(lon!, lat!);
        plano.push(x, y);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        caja[0] = Math.min(caja[0]!, lon!);
        caja[1] = Math.min(caja[1]!, lat!);
        caja[2] = Math.max(caja[2]!, lon!);
        caja[3] = Math.max(caja[3]!, lat!);
      }
      if (plano.length >= 4) lineas.push(plano);
      vertices += plano.length / 2;
    }
    const n = textoVerde(f.properties?.NOMBRE);
    if (lineas.length > 0) lineasMetro.push({ lineas, caja: [x0, y0, x1, y1], propiedades: n === undefined ? {} : { n } });
  }
  log(`metro: ${miles(lineasMetro.length)} línea(s), ${miles(vertices)} vértices`);

  // ───────── Las teselas ─────────
  const teselas: TeselaParaArchivo[] = [];
  const niveles: NivelCapas[] = [];
  for (const { z, tolerancia } of NIVELES_POLIGONOS) {
    const lado = 2 ** z;
    const porAmenaza = new Map<IdAmenaza, Map<number, ElementoDeTesela[]>>();
    for (const a of AMENAZAS) porAmenaza.set(a.id, poligonosPorTesela(figurasAmenaza.get(a.id)!, z, tolerancia));
    const metroPorTesela = new Map<number, ElementoDeTesela[]>();
    const m = MARGEN / EXTENSION / lado;
    for (const l of lineasMetro)
      for (let x = columna(l.caja[0] - m, z); x <= columna(l.caja[2] + m, z); x++)
        for (let y = columna(l.caja[1] - m, z); y <= columna(l.caja[3] + m, z); y++) {
          const lineas = cortarLineas(l.lineas, z, x, y, { extension: EXTENSION, margen: MARGEN, tolerancia });
          if (lineas.length === 0) continue;
          const k = x * lado + y;
          const el: ElementoDeTesela = { lineas, propiedades: { ...l.propiedades } };
          const lista = metroPorTesela.get(k);
          if (lista) lista.push(el);
          else metroPorTesela.set(k, [el]);
        }
    const claves = new Set<number>([...metroPorTesela.keys()]);
    for (const mapa of porAmenaza.values()) for (const k of mapa.keys()) claves.add(k);
    const nivel: NivelCapas = { z, amenazas: 0, metro: 0, teselas: 0, bytes: 0, tesela_mayor_kb: 0 };
    let mayor = 0;
    for (const k of [...claves].sort((a, b) => a - b)) {
      const capas: CapaDeTesela[] = AMENAZAS.map((a) => ({ nombre: CAPA_AMENAZA[a.id], elementos: juntarPorCategoria(porAmenaza.get(a.id)!.get(k) ?? []) }));
      capas.push({ nombre: CAPA_METRO, elementos: metroPorTesela.get(k) ?? [] });
      if (capas.every((c) => c.elementos.length === 0)) continue;
      const datos = new Uint8Array(gzipSync(escribirCapas(capas, EXTENSION), { level: 9 }));
      teselas.push({ z, x: Math.floor(k / lado), y: k % lado, datos });
      nivel.amenazas += capas.slice(0, AMENAZAS.length).reduce((s, c) => s + c.elementos.length, 0);
      nivel.metro += metroPorTesela.get(k)?.length ?? 0;
      nivel.teselas += 1;
      nivel.bytes += datos.length;
      mayor = Math.max(mayor, datos.length);
    }
    nivel.tesela_mayor_kb = Math.round(mayor / 1024);
    niveles.push(nivel);
    log(`capas, nivel ${z}: ${miles(nivel.amenazas)} zonas de amenaza y ${miles(nivel.metro)} pedazos del metro; ${miles(nivel.teselas)} teselas, ${(nivel.bytes / 1e6).toFixed(1)} MB (la mayor, ${nivel.tesela_mayor_kb} KB)`);
  }

  const fuentes = await fuentesDeCapas([...AMENAZAS.map((a) => capaDe(a.capa)), capaMetro]);
  const minzoom = Math.min(...NIVELES_POLIGONOS.map((n) => n.z));
  const maxzoom = Math.max(...NIVELES_POLIGONOS.map((n) => n.z));
  const NOMBRE_AMENAZA: Record<IdAmenaza, string> = {
    inundacion: "Amenaza de inundación por desbordamiento (POT)",
    jarillon: "Amenaza de inundación por rompimiento de jarillón (POT)",
    movimiento: "Amenaza por movimiento en masa (POT)",
    incendio: "Amenaza por incendio forestal (POT)",
  };
  const metadatos = {
    name: "Bogotá: amenazas del POT y Línea 1 del Metro",
    description:
      "Las capas que se encienden en el panel del gemelo digital. amenaza-inundacion, amenaza-jarillon, amenaza-movimiento-masa y amenaza-incendio: las zonas de cada amenaza del POT con g = categoría (1 baja, 2 media, 3 alta); las zonas con otro valor en la fuente no entran. metro-linea-1: el trazado de la Línea 1 del Metro como línea, con n = su nombre según la fuente.",
    attribution: "Secretaría Distrital de Planeación (amenazas del POT) y Empresa Metro de Bogotá (trazado de la Línea 1, publicado por Catastro), datos abiertos",
    version: "1.1",
    type: "overlay",
    format: "pbf",
    generado: new Date().toISOString(),
    amenazas,
    metro: { fuente: capaMetro.fuente, bajada: capaMetro.bajada.slice(0, 10), lineas: lineasMetro.length },
    fuentes,
    niveles,
    vector_layers: [
      ...AMENAZAS.map((a) => ({ id: CAPA_AMENAZA[a.id], description: NOMBRE_AMENAZA[a.id], minzoom, maxzoom, fields: { g: "Number" } })),
      { id: CAPA_METRO, description: "Trazado de la Línea 1 del Metro", minzoom, maxzoom, fields: { n: "String" } },
    ],
  };
  const cajaFinal: [number, number, number, number] = [caja[0]!, caja[1]!, caja[2]!, caja[3]!];
  const archivo = escribirPmtiles(teselas, {
    tipo: 1,
    compresionTeselas: 2,
    caja: cajaFinal,
    centro: [(CENTRO.caja[0] + CENTRO.caja[2]) / 2, (CENTRO.caja[1] + CENTRO.caja[3]) / 2, 15],
    metadatos,
  });
  const nombre = lineasMetro[0]?.propiedades.n ?? null;
  return {
    archivo,
    resumen: {
      bytes: archivo.length,
      sha256: createHash("sha256").update(archivo).digest("hex"),
      amenazas,
      metro: { capa: "metro-linea-1", fuente: capaMetro.fuente, lineas: lineasMetro.length, vertices, nombre },
      niveles,
      minzoom,
      maxzoom,
      caja: cajaFinal,
    },
    fuentes,
  };
}
