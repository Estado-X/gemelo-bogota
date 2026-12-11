/**
 * Rehace los dos índices con los que `npm run copias` ubica sin geocodificador, desde la copia de la ciudad:
 *
 *   npm run copias:lugares                       (la copia en ciudad/ o donde diga GEMELO_CIUDAD)
 *   npm run copias:lugares -- --ciudad=D:\ruta   (la copia en otra carpeta)
 *
 *  - `muestras/copias/lugares-conocidos.json`: nombres de lugares culturales, recreativos y públicos → punto.
 *    Sale de los nombres geográficos de IDECA (solo cultura, deporte y recreación, ambiente y transporte), los
 *    equipamientos culturales de IDARTES, los parques metropolitanos, zonales y regionales del IDRD y unos
 *    pocos nombres conocidos de la agenda cuyo punto se toma de esas mismas capas.
 *  - `muestras/copias/barrios.json`: el nombre de cada sector catastral → su centro y su localidad.
 *
 * Corre solo en el computador que tiene la copia de la ciudad y no hace tráfico. Un nombre que aparece en
 * sitios lejanos entre sí (más de 1 km) se descarta: mejor sin punto que con el punto equivocado.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { CARPETA_COPIAS } from "../src/ciudad-liviana";
import { cargarManifiestoCiudad, CARPETA_CIUDAD, leerCapa } from "../src/ciudad/lectura";
import type { CapaBajada } from "../src/ciudad/esquema";
import { RAIZ } from "../src/datos";
import type { Feature, Geometry, Posicion } from "../src/geometria";
import { normalizar, normalizarLugar } from "./copias/texto";
import { ARCHIVO_BARRIOS, ARCHIVO_LUGARES, type FuenteDeIndice, type IndiceBarrios, type IndiceLugares, type OrigenDeLugar } from "./copias/ubicar";

const carpetaCiudad = process.argv.find((a) => a.startsWith("--ciudad="))?.slice("--ciudad=".length) || CARPETA_CIUDAD;
const manifiesto = await cargarManifiestoCiudad(carpetaCiudad);
if (!manifiesto) {
  console.error(`No encuentro la copia de la ciudad en ${carpetaCiudad} (falta manifiesto.json). Pon la ruta con --ciudad= o con GEMELO_CIUDAD.`);
  process.exit(1);
}

const capa = (id: string): CapaBajada => {
  const c = manifiesto.capas.find((x) => x.id === id);
  if (!c) {
    console.error(`La copia de la ciudad no trae la capa «${id}».`);
    process.exit(1);
  }
  return c;
};
const fuenteDe = (c: CapaBajada): FuenteDeIndice => ({ fuente: c.fuente, capa: c.id, bajada: c.bajada });
const r5 = (n: number) => Math.round(n * 1e5) / 1e5;

// ─── Geometría pequeña: centro de un polígono y punto dentro de polígono ───

/** El centro de área del anillo exterior más grande (si el área es casi cero, el promedio de sus puntos). */
function centroDePoligono(g: Geometry | null): [number, number] | null {
  if (!g) return null;
  if (g.type === "Point") return [g.coordinates[0], g.coordinates[1]];
  const anillos: Posicion[][] = g.type === "Polygon" ? [g.coordinates[0] ?? []] : g.type === "MultiPolygon" ? g.coordinates.map((p) => p[0] ?? []) : [];
  let mejor: [number, number] | null = null;
  let mayor = 0;
  for (const anillo of anillos) {
    let a = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < anillo.length - 1; i++) {
      const [x0, y0] = anillo[i]!;
      const [x1, y1] = anillo[i + 1]!;
      const cruz = x0 * y1 - x1 * y0;
      a += cruz;
      cx += (x0 + x1) * cruz;
      cy += (y0 + y1) * cruz;
    }
    if (Math.abs(a) > mayor) {
      mayor = Math.abs(a);
      mejor = [cx / (3 * a), cy / (3 * a)];
    }
  }
  if (mejor) return mejor;
  const todos = anillos.flat();
  if (todos.length === 0) return null;
  return [todos.reduce((s, p) => s + p[0], 0) / todos.length, todos.reduce((s, p) => s + p[1], 0) / todos.length];
}

function enAnillo(x: number, y: number, anillo: readonly Posicion[]): boolean {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i]!;
    const [xj, yj] = anillo[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

function enPoligono(x: number, y: number, g: Geometry | null): boolean {
  if (!g) return false;
  const poligonos = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  return poligonos.some((p) => p.length > 0 && enAnillo(x, y, p[0]!) && !p.slice(1).some((hueco) => enAnillo(x, y, hueco)));
}

/** Distancia aproximada en metros entre dos puntos cercanos (en Bogotá basta la aproximación plana). */
const metros = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot((a[0] - b[0]) * 111_000 * Math.cos((4.6 * Math.PI) / 180), (a[1] - b[1]) * 111_000);

// ─── Lugares conocidos ───

/** Mientras más bajo, más se confía en el origen cuando un nombre sale en varias capas. */
const PRIORIDAD: Record<OrigenDeLugar, number> = { a: 0, e: 1, p: 2, n: 3 };
const candidatos = new Map<string, Array<{ punto: [number, number]; origen: OrigenDeLugar }>>();
const agregar = (nombre: string | null | undefined, punto: readonly [number, number] | null, origen: OrigenDeLugar) => {
  if (!nombre || !punto) return;
  const clave = normalizarLugar(nombre);
  if (clave.length < 4) return;
  const lista = candidatos.get(clave) ?? [];
  lista.push({ punto: [punto[0], punto[1]], origen });
  candidatos.set(clave, lista);
};
const puntoDe = (f: Feature): [number, number] | null => (f.geometry?.type === "Point" ? [f.geometry.coordinates[0], f.geometry.coordinates[1]] : centroDePoligono(f.geometry));
const texto = (f: Feature, campo: string): string | null => {
  const v = f.properties?.[campo];
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

const capaNombres = capa("nombres-geograficos");
const capaCultura = capa("equipamientos-culturales");
const capaParques = capa("parques");
const capaSectores = capa("sectores-catastrales");
const capaLocalidades = capa("localidades");

const nombres = await leerCapa(capaNombres, carpetaCiudad);
const cultura = await leerCapa(capaCultura, carpetaCiudad);
const parques = await leerCapa(capaParques, carpetaCiudad);

/** Cultura, deporte y recreación, ambiente y transporte. Las esculturas, placas y murales no son sitios de eventos. */
const CLASES_NOMBRES = new Set(["CULT", "DEP-REC", "AMBI", "TRANS"]);
const NO_ES_SITIO = /^(escultura|placa|mural|busto|conjunto escultorico|reloj|relieve|vitral|fuente|monolito|obelisco|parque (urbanizacion|urb|desarrollo|desarrollo urbanistico) )/;
for (const f of nombres) {
  const nombre = texto(f, "NGENOMBRE");
  if (!nombre || !CLASES_NOMBRES.has(texto(f, "NGECLASIFI") ?? "")) continue;
  if (NO_ES_SITIO.test(normalizar(nombre))) continue;
  agregar(nombre, puntoDe(f), "n");
}
for (const f of cultura) agregar(texto(f, "SEDE"), puntoDe(f), "e");
for (const f of parques) {
  const nombre = texto(f, "NOMBRE_PARQ");
  const tipo = texto(f, "TIPOPARQUE") ?? "";
  if (!nombre || !/METROPOLITANO$|ZONAL$|REGIONAL$/.test(tipo)) continue;
  const p = centroDePoligono(f.geometry);
  const base = normalizarLugar(nombre).replace(/^parque /, "");
  agregar(`parque ${base}`, p, "p");
  if (/METROPOLITANO/.test(tipo)) agregar(`parque metropolitano ${base}`, p, "p");
}

/**
 * Nombres con que la agenda llama a sitios frecuentes, distintos del nombre oficial de la capa. El punto no se
 * escribe aquí: se toma de la capa, y si la capa no trae ese sitio, el alias no entra.
 */
const ALIAS: Array<{ alias: string[]; capa: "nombres" | "cultura"; nombre: string }> = [
  { alias: ["Teatro Jorge Eliécer Gaitán", "Teatro Municipal Jorge Eliécer Gaitán"], capa: "cultura", nombre: "Teatro Municipal Jorge Eliécer Gaitán" },
  { alias: ["Planetario", "Planetario de Bogotá"], capa: "cultura", nombre: "Planetario de Bogotá" },
  { alias: ["Cinemateca", "Cinemateca de Bogotá", "Galería Cinemateca de Bogotá"], capa: "cultura", nombre: "Nueva Cinemateca de Bogotá" },
  { alias: ["Castillo de las Artes", "El Castillo de las Artes"], capa: "nombres", nombre: "Escenario Cultural-El Castillo de las Artes" },
  { alias: ["Media Torta", "La Media Torta", "Teatro al aire libre La Media Torta"], capa: "cultura", nombre: "Teatro Al Aire Libre La Media Torta" },
  { alias: ["Parque Metropolitano Simón Bolívar"], capa: "nombres", nombre: "Parque Simón Bolívar" },
  { alias: ["Movistar Arena"], capa: "nombres", nombre: "Movistar Arena" },
  { alias: ["Monserrate", "Cerro de Monserrate"], capa: "nombres", nombre: "Santuario de Monserrate" },
  { alias: ["Maloka"], capa: "nombres", nombre: "Maloka Ciencia y Tecnología Interactiva" },
  { alias: ["Biblioteca Virgilio Barco", "Biblioteca Pública Virgilio Barco"], capa: "nombres", nombre: "Biblioteca Pública Virgilio Barco" },
  { alias: ["Biblioteca El Tintal", "Biblioteca Pública El Tintal"], capa: "nombres", nombre: "Parque Biblioteca El Tintal" },
  { alias: ["Teatro Mayor Julio Mario Santo Domingo", "Teatro Julio Mario Santo Domingo"], capa: "cultura", nombre: "Teatro Julio Mario Santo Domingo" },
];
const sinAlias: string[] = [];
for (const a of ALIAS) {
  const lista = a.capa === "cultura" ? cultura : nombres;
  const campo = a.capa === "cultura" ? "SEDE" : "NGENOMBRE";
  const hallados = lista.filter((f) => normalizarLugar(texto(f, campo) ?? "") === normalizarLugar(a.nombre)).map(puntoDe).filter((p): p is [number, number] => p !== null);
  if (hallados.length === 0) {
    sinAlias.push(a.nombre);
    continue;
  }
  const punto: [number, number] = [hallados.reduce((s, p) => s + p[0], 0) / hallados.length, hallados.reduce((s, p) => s + p[1], 0) / hallados.length];
  for (const nombre of a.alias) agregar(nombre, punto, "a");
}

const lugares: IndiceLugares["lugares"] = {};
let ambiguos = 0;
for (const [clave, lista] of [...candidatos.entries()].sort((x, y) => x[0].localeCompare(y[0]))) {
  const mejorPrioridad = Math.min(...lista.map((c) => PRIORIDAD[c.origen]));
  const mejores = lista.filter((c) => PRIORIDAD[c.origen] === mejorPrioridad);
  const lejos = mejores.some((c) => mejores.some((d) => metros(c.punto, d.punto) > 1_000));
  if (lejos) {
    ambiguos++;
    continue;
  }
  const lon = mejores.reduce((s, c) => s + c.punto[0], 0) / mejores.length;
  const lat = mejores.reduce((s, c) => s + c.punto[1], 0) / mejores.length;
  lugares[clave] = [r5(lon), r5(lat), mejores[0]!.origen];
}

const generado = new Date().toISOString();
const indiceLugares: IndiceLugares = {
  version: 1,
  generado,
  nota: "Índice para ubicar los lugares de la agenda sin geocodificador. Sale de la copia de la ciudad (npm run copias:lugares); cada punto conserva la licencia de su fuente. Los nombres van sin tildes, en minúsculas y sin «de Bogotá».",
  fuentes: [fuenteDe(capaNombres), fuenteDe(capaCultura), fuenteDe(capaParques)],
  lugares,
};

// ─── Barrios (sectores catastrales) con su localidad ───

const localidades = (await leerCapa(capaLocalidades, carpetaCiudad)).map((f) => ({ nombre: normalizar(texto(f, "LOCNOMBRE") ?? ""), geometria: f.geometry }));
const barrios: IndiceBarrios["barrios"] = {};
let sinLocalidad = 0;
for (const f of await leerCapa(capaSectores, carpetaCiudad)) {
  const nombre = texto(f, "SCANOMBRE");
  const centro = centroDePoligono(f.geometry);
  if (!nombre || !centro) continue;
  const localidad = localidades.find((l) => enPoligono(centro[0], centro[1], l.geometria))?.nombre;
  if (!localidad) {
    sinLocalidad++;
    continue;
  }
  const clave = normalizar(nombre);
  (barrios[clave] ??= []).push([r5(centro[0]), r5(centro[1]), localidad]);
}
const indiceBarrios: IndiceBarrios = {
  version: 1,
  generado,
  nota: "Índice para ubicar los cortes de agua por barrio: el nombre de cada sector catastral (sin tildes, en minúsculas) con su centro y su localidad. Sale de la copia de la ciudad (npm run copias:lugares).",
  fuentes: [fuenteDe(capaSectores), fuenteDe(capaLocalidades)],
  barrios,
};

const carpeta = join(RAIZ, CARPETA_COPIAS);
await mkdir(carpeta, { recursive: true });
const textoLugares = `${JSON.stringify(indiceLugares)}\n`;
const textoBarrios = `${JSON.stringify(indiceBarrios)}\n`;
await writeFile(join(carpeta, ARCHIVO_LUGARES), textoLugares, "utf8");
await writeFile(join(carpeta, ARCHIVO_BARRIOS), textoBarrios, "utf8");

const kb = (t: string) => `${Math.round(Buffer.byteLength(t) / 1024)} KB`;
console.log(`✓ ${ARCHIVO_LUGARES}: ${Object.keys(lugares).length} nombres (${ambiguos} descartados por estar en sitios lejanos entre sí), ${kb(textoLugares)}.`);
if (sinAlias.length > 0) console.warn(`  · Estos sitios no están en la copia de la ciudad y su alias no entró: ${sinAlias.join(", ")}.`);
console.log(`✓ ${ARCHIVO_BARRIOS}: ${Object.keys(barrios).length} nombres de sectores catastrales${sinLocalidad ? ` (${sinLocalidad} sin localidad, fuera del índice)` : ""}, ${kb(textoBarrios)}.`);
