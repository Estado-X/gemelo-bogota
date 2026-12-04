/**
 * Lo verde de toda Bogotá en `verde.pmtiles` (contrato en `src/ciudad-liviana.ts`): los árboles del Jardín Botánico,
 * los parques del IDRD y la estructura ecológica principal del POT, en tres capas de teselas vectoriales.
 *
 * El visor muestra lo verde siempre. Abre en el Centro en el nivel 15 e inclinado, así que a lo lejos pide teselas
 * de niveles más bajos: los árboles están del 13 al 15 (en el 13 y el 14, aligerados: el más alto de cada cuadrito)
 * y los parques y la estructura ecológica, del 11 al 15, con los bordes simplificados como las construcciones.
 */
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

import type { CapaBajada } from "../../src/ciudad/esquema";
import { leerCapa, recorrerCapa } from "../../src/ciudad/lectura";
import { CAPA_ARBOLES, CAPA_ESTRUCTURA, CAPA_PARQUES, type PropiedadesArbol, type PropiedadesVerde } from "../../src/ciudad-liviana";
import { numero, type Feature } from "../../src/geometria";
import { CENTRO } from "../../src/zona";
import { ListaF64, ListaI32 } from "./memoria";
import { aMercator, cortarPoligonos, escribirCapas, type CapaDeTesela, type ElementoDeTesela, type Poligono } from "./mvt";
import { escribirPmtiles, type TeselaParaArchivo } from "./pmtiles";

const EXTENSION = 4096;
const MARGEN = 64;

/**
 * Los árboles por nivel. `celda`: en unidades de la tesela (4096 por lado), el lado del cuadrito donde se deja
 * solo el árbol más alto; 0 = todos. En el 13 una unidad mide 1,2 m en Bogotá; en el 14, 0,6 m.
 */
export const NIVELES_ARBOLES = [
  { z: 13, celda: 16 },
  { z: 14, celda: 8 },
  { z: 15, celda: 0 },
] as const;

/** Los parques y la estructura ecológica por nivel: la tolerancia de simplificación, en unidades de la tesela. */
export const NIVELES_POLIGONOS = [
  { z: 11, tolerancia: 1 },
  { z: 12, tolerancia: 1 },
  { z: 13, tolerancia: 1 },
  { z: 14, tolerancia: 1 },
  { z: 15, tolerancia: 0.5 },
] as const;

/** La altura de un árbol como la guarda la tesela: metros enteros, al menos 1 si la fuente trae una altura mayor que 0. */
export function alturaDeArbol(v: unknown): number | undefined {
  const a = numero(v);
  if (a === null || !(a > 0)) return undefined;
  return Math.max(1, Math.round(a));
}

/**
 * Un texto de la fuente, sin espacios de más. Con `comoFrase`, si viene todo en mayúsculas («PARQUE VECINAL»), va
 * como frase: «Parque vecinal». Solo para los tipos: los nombres van como los publica la fuente.
 */
export function textoVerde(v: unknown, comoFrase = false): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim().replace(/\s+/g, " ");
  if (t === "" || /^null$/i.test(t)) return undefined;
  if (comoFrase && t === t.toUpperCase() && t !== t.toLowerCase()) return t.charAt(0) + t.slice(1).toLowerCase();
  return t;
}

/** Las propiedades de un parque o de una zona de la estructura ecológica, según la capa de la copia de la ciudad. */
export function propiedadesVerde(capa: "parques" | "estructura-ecologica", p: Record<string, unknown>): PropiedadesVerde {
  const r: PropiedadesVerde = capa === "parques" ? { n: textoVerde(p.NOMBRE_PARQ), t: textoVerde(p.TIPOPARQUE, true) } : { n: textoVerde(p.NOMBRE_TOTAL), t: textoVerde(p.ELEMENTO, true) };
  if (r.n === undefined) delete r.n;
  if (r.t === undefined) delete r.t;
  return r;
}

/**
 * Aligera los puntos de una tesela: en cada cuadrito de `celda` unidades deja solo el de mayor altura (sin altura
 * cuenta como 0; si empatan, el primero). Con `celda` 0 los deja todos. Devuelve las posiciones que quedan, en orden.
 */
export function aligerarPuntos(xs: ArrayLike<number>, ys: ArrayLike<number>, alturas: ArrayLike<number>, celda: number): number[] {
  const n = xs.length;
  if (celda <= 0) return Array.from({ length: n }, (_, i) => i);
  const mejor = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const k = Math.floor(xs[i]! / celda) * 65_536 + Math.floor(ys[i]! / celda);
    const j = mejor.get(k);
    if (j === undefined || alturas[i]! > alturas[j]!) mejor.set(k, i);
  }
  return [...mejor.values()].sort((a, b) => a - b);
}

export interface NivelVerde {
  z: number;
  arboles: number;
  parques: number;
  estructura: number;
  teselas: number;
  bytes: number;
  tesela_mayor_kb: number;
}

export interface ResumenVerde {
  bytes: number;
  sha256: string;
  arboles: { total: number; con_altura: number; sin_altura: number; sin_punto: number; altura_max: number };
  parques: { total: number; sin_forma: number; con_nombre: number; con_tipo: number };
  estructura: { total: number; sin_forma: number; con_nombre: number; con_tipo: number };
  niveles: NivelVerde[];
  arboles_minzoom: number;
  poligonos_minzoom: number;
  caja: [number, number, number, number];
}

interface FiguraVerde {
  poligonos: Poligono[];
  caja: [number, number, number, number];
  propiedades: PropiedadesVerde;
}

const columna = (x: number, z: number) => Math.min(2 ** z - 1, Math.max(0, Math.floor(x * 2 ** z)));

/** Lleva los polígonos de un elemento a Mercator del mundo, como listas planas, con su caja. */
function figurasDe(lista: readonly Feature[], capa: "parques" | "estructura-ecologica", caja: number[]): { figuras: FiguraVerde[]; sinForma: number } {
  const figuras: FiguraVerde[] = [];
  let sinForma = 0;
  for (const f of lista) {
    const g = f.geometry;
    const crudos = g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : [];
    const poligonos: Poligono[] = [];
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const pol of crudos) {
      const nuevo: Poligono = [];
      for (const anillo of pol) {
        const cerrado = anillo.length > 1 && anillo[0]![0] === anillo[anillo.length - 1]![0] && anillo[0]![1] === anillo[anillo.length - 1]![1];
        const hasta = cerrado ? anillo.length - 1 : anillo.length;
        const plano: number[] = [];
        for (let i = 0; i < hasta; i++) {
          const [lon, lat] = anillo[i]!;
          const [x, y] = aMercator(lon!, lat!);
          plano.push(x, y);
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
          if (lon! < caja[0]!) caja[0] = lon!;
          if (lat! < caja[1]!) caja[1] = lat!;
          if (lon! > caja[2]!) caja[2] = lon!;
          if (lat! > caja[3]!) caja[3] = lat!;
        }
        if (plano.length >= 6) nuevo.push(plano);
      }
      if (nuevo.length > 0) poligonos.push(nuevo);
    }
    if (poligonos.length === 0) {
      sinForma += 1;
      continue;
    }
    figuras.push({ poligonos, caja: [x0, y0, x1, y1], propiedades: propiedadesVerde(capa, f.properties ?? {}) });
  }
  return { figuras, sinForma };
}

/** Reparte figuras por tesela en el nivel `z` (por su caja, con el margen) y las corta. */
function poligonosPorTesela(figuras: readonly FiguraVerde[], z: number, tolerancia: number): Map<number, ElementoDeTesela[]> {
  const salida = new Map<number, ElementoDeTesela[]>();
  const m = MARGEN / EXTENSION / 2 ** z;
  for (const fig of figuras)
    for (let x = columna(fig.caja[0] - m, z); x <= columna(fig.caja[2] + m, z); x++)
      for (let y = columna(fig.caja[1] - m, z); y <= columna(fig.caja[3] + m, z); y++) {
        const poligonos = cortarPoligonos(fig.poligonos, z, x, y, { extension: EXTENSION, margen: MARGEN, tolerancia, nuncaQuitar: false });
        if (poligonos.length === 0) continue;
        const k = x * 2 ** z + y;
        const el: ElementoDeTesela = { poligonos, propiedades: { ...fig.propiedades } };
        const l = salida.get(k);
        if (l) l.push(el);
        else salida.set(k, [el]);
      }
  return salida;
}

/** Arma `verde.pmtiles` con la copia de la ciudad. No hace tráfico. */
export async function armarVerde(capaDe: (id: string) => CapaBajada, log: (t: string) => void): Promise<{ archivo: Uint8Array; resumen: ResumenVerde }> {
  const miles = (n: number) => n.toLocaleString("es-CO");
  const caja = [Infinity, Infinity, -Infinity, -Infinity];

  // ───────── Los árboles: una pasada, en Mercator, con su altura ─────────
  const ax = new ListaF64();
  const ay = new ListaF64();
  const aa = new ListaI32();
  const cuentaArboles = { total: 0, con_altura: 0, sin_altura: 0, sin_punto: 0, altura_max: 0 };
  for await (const f of recorrerCapa(capaDe("arbolado"))) {
    cuentaArboles.total += 1;
    const g = f.geometry;
    if (g?.type !== "Point") {
      cuentaArboles.sin_punto += 1;
      continue;
    }
    const [lon, lat] = g.coordinates;
    const [x, y] = aMercator(lon!, lat!);
    ax.agregar(x);
    ay.agregar(y);
    const a = alturaDeArbol(f.properties?.Altura_Total);
    aa.agregar(a ?? 0);
    if (a === undefined) cuentaArboles.sin_altura += 1;
    else {
      cuentaArboles.con_altura += 1;
      cuentaArboles.altura_max = Math.max(cuentaArboles.altura_max, a);
    }
    if (lon! < caja[0]!) caja[0] = lon!;
    if (lat! < caja[1]!) caja[1] = lat!;
    if (lon! > caja[2]!) caja[2] = lon!;
    if (lat! > caja[3]!) caja[3] = lat!;
  }
  const AX = ax.final();
  const AY = ay.final();
  const AA = aa.final();
  log(`árboles: ${miles(cuentaArboles.total)} (${miles(cuentaArboles.sin_altura)} sin altura, ${miles(cuentaArboles.sin_punto)} sin punto)`);

  // ───────── Los parques y la estructura ecológica ─────────
  const parques = figurasDe(await leerCapa(capaDe("parques")), "parques", caja);
  const estructura = figurasDe(await leerCapa(capaDe("estructura-ecologica")), "estructura-ecologica", caja);
  const cuenta = (figs: readonly FiguraVerde[], sinForma: number) => ({
    total: figs.length + sinForma,
    sin_forma: sinForma,
    con_nombre: figs.filter((f) => f.propiedades.n !== undefined).length,
    con_tipo: figs.filter((f) => f.propiedades.t !== undefined).length,
  });
  log(`parques: ${miles(parques.figuras.length)}; estructura ecológica: ${miles(estructura.figuras.length)}`);

  // ───────── Las teselas, nivel por nivel ─────────
  const teselas: TeselaParaArchivo[] = [];
  const niveles: NivelVerde[] = [];
  const zs = [...new Set([...NIVELES_ARBOLES.map((n) => n.z), ...NIVELES_POLIGONOS.map((n) => n.z)])].sort((a, b) => a - b);
  for (const z of zs) {
    const nivelArboles = NIVELES_ARBOLES.find((n) => n.z === z);
    const nivelPoligonos = NIVELES_POLIGONOS.find((n) => n.z === z);
    const lado = 2 ** z;
    // Los árboles de cada tesela (sin margen: un punto va en una sola tesela).
    const arbolesPorTesela = new Map<number, number[]>();
    if (nivelArboles)
      for (let i = 0; i < AX.length; i++) {
        const k = columna(AX[i]!, z) * lado + columna(AY[i]!, z);
        const l = arbolesPorTesela.get(k);
        if (l) l.push(i);
        else arbolesPorTesela.set(k, [i]);
      }
    const parquesPorTesela = nivelPoligonos ? poligonosPorTesela(parques.figuras, z, nivelPoligonos.tolerancia) : new Map<number, ElementoDeTesela[]>();
    const estructuraPorTesela = nivelPoligonos ? poligonosPorTesela(estructura.figuras, z, nivelPoligonos.tolerancia) : new Map<number, ElementoDeTesela[]>();
    const claves = new Set([...arbolesPorTesela.keys(), ...parquesPorTesela.keys(), ...estructuraPorTesela.keys()]);
    const nivel: NivelVerde = { z, arboles: 0, parques: 0, estructura: 0, teselas: 0, bytes: 0, tesela_mayor_kb: 0 };
    let mayor = 0;
    for (const k of claves) {
      const tx = Math.floor(k / lado);
      const ty = k % lado;
      const arboles: ElementoDeTesela[] = [];
      const indices = arbolesPorTesela.get(k);
      if (indices && nivelArboles) {
        const xs = indices.map((i) => Math.min(EXTENSION - 1, Math.max(0, Math.floor(AX[i]! * lado * EXTENSION - tx * EXTENSION))));
        const ys = indices.map((i) => Math.min(EXTENSION - 1, Math.max(0, Math.floor(AY[i]! * lado * EXTENSION - ty * EXTENSION))));
        const alturas = indices.map((i) => AA[i]!);
        const quedan = aligerarPuntos(xs, ys, alturas, nivelArboles.celda);
        // En orden de filas, para que las diferencias entre puntos seguidos sean pequeñas.
        quedan.sort((a, b) => (ys[a]! >> 6) - (ys[b]! >> 6) || xs[a]! - xs[b]! || ys[a]! - ys[b]!);
        for (const j of quedan) {
          const propiedades: PropiedadesArbol = alturas[j]! > 0 ? { a: alturas[j]! } : {};
          arboles.push({ puntos: [xs[j]!, ys[j]!], propiedades: { ...propiedades } });
        }
      }
      const capas: CapaDeTesela[] = [
        { nombre: CAPA_ESTRUCTURA, elementos: estructuraPorTesela.get(k) ?? [] },
        { nombre: CAPA_PARQUES, elementos: parquesPorTesela.get(k) ?? [] },
        { nombre: CAPA_ARBOLES, elementos: arboles },
      ];
      if (capas.every((c) => c.elementos.length === 0)) continue;
      const datos = new Uint8Array(gzipSync(escribirCapas(capas, EXTENSION), { level: 9 }));
      teselas.push({ z, x: tx, y: ty, datos });
      nivel.arboles += arboles.length;
      nivel.parques += parquesPorTesela.get(k)?.length ?? 0;
      nivel.estructura += estructuraPorTesela.get(k)?.length ?? 0;
      nivel.teselas += 1;
      nivel.bytes += datos.length;
      mayor = Math.max(mayor, datos.length);
    }
    nivel.tesela_mayor_kb = Math.round(mayor / 1024);
    niveles.push(nivel);
    log(`verde, nivel ${z}: ${miles(nivel.arboles)} árboles; ${miles(nivel.parques)} pedazos de parque y ${miles(nivel.estructura)} de estructura ecológica; ${miles(nivel.teselas)} teselas, ${(nivel.bytes / 1e6).toFixed(1)} MB (la mayor, ${nivel.tesela_mayor_kb} KB)`);
  }

  const arbolado = capaDe("arbolado");
  const minArboles = Math.min(...NIVELES_ARBOLES.map((n) => n.z));
  const maxArboles = Math.max(...NIVELES_ARBOLES.map((n) => n.z));
  const minPoligonos = Math.min(...NIVELES_POLIGONOS.map((n) => n.z));
  const maxPoligonos = Math.max(...NIVELES_POLIGONOS.map((n) => n.z));
  const metadatos = {
    name: "Bogotá: lo verde",
    description:
      "Lo verde de Bogotá para el gemelo digital, en tres capas. arboles: cada árbol del censo del Jardín Botánico, con a = altura en metros (entera; ausente = sin dato); en los niveles 13 y 14 solo el más alto de cada cuadrito. parques: los parques del IDRD; estructura-ecologica: la estructura ecológica principal del POT; las dos con n = nombre y t = tipo según la fuente, si los trae.",
    attribution: "Jardín Botánico de Bogotá (arbolado urbano), IDRD (parques) y Secretaría Distrital de Planeación (estructura ecológica principal), datos abiertos",
    version: "1",
    type: "overlay",
    format: "pbf",
    generado: new Date().toISOString(),
    arboles: { fuente: "jbb-arbolado-urbano", publicado: arbolado.origen.publicado ?? arbolado.bajada.slice(0, 10), total: cuentaArboles.total },
    parques: { fuente: "idrd-parques", bajada: capaDe("parques").bajada.slice(0, 10), total: parques.figuras.length },
    estructura_ecologica: { fuente: "sdp-estructura-ecologica-principal", bajada: capaDe("estructura-ecologica").bajada.slice(0, 10), total: estructura.figuras.length },
    niveles,
    vector_layers: [
      { id: CAPA_ESTRUCTURA, description: "Estructura ecológica principal (POT)", minzoom: minPoligonos, maxzoom: maxPoligonos, fields: { n: "String", t: "String" } },
      { id: CAPA_PARQUES, description: "Parques del IDRD", minzoom: minPoligonos, maxzoom: maxPoligonos, fields: { n: "String", t: "String" } },
      { id: CAPA_ARBOLES, description: "Árboles del Jardín Botánico", minzoom: minArboles, maxzoom: maxArboles, fields: { a: "Number" } },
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
  return {
    archivo,
    resumen: {
      bytes: archivo.length,
      sha256: createHash("sha256").update(archivo).digest("hex"),
      arboles: cuentaArboles,
      parques: cuenta(parques.figuras, parques.sinForma),
      estructura: cuenta(estructura.figuras, estructura.sinForma),
      niveles,
      arboles_minzoom: minArboles,
      poligonos_minzoom: minPoligonos,
      caja: cajaFinal,
    },
  };
}
