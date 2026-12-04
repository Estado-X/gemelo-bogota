/**
 * La ciudad liviana (v1): toda Bogotá en 3D dentro del repositorio, en tres archivos (`src/ciudad-liviana.ts`).
 *
 *  1. `muestras/toda-bogota/bogota.pmtiles`: las 2,4 millones de construcciones de Catastro, en teselas
 *     vectoriales de los niveles 11 a 15 (una capa, `construcciones`), con solo `a`, `c`, `u` y `e`.
 *  2. `muestras/toda-bogota/verde.pmtiles`: los árboles, los parques y la estructura ecológica
 *     (`scripts/ciudad-liviana/verde.ts`).
 *  3. `muestras/toda-bogota/equipamientos.json`: salud, colegios, policía, CAI, bomberos, cultura y las
 *     estaciones de TransMilenio y del metro, con su nombre oficial, su tipo (`subtipo`), su construcción, su
 *     manzana y su dirección revisada contra las placas de Catastro.
 *
 *   npm run ciudad-liviana              arma los tres archivos con la copia de la ciudad y lo ya bajado
 *   npm run ciudad-liviana -- --bajar   antes, baja las direcciones y las placas que falten (una sola vez)
 *   npm run ciudad-liviana -- --solo-teselas   solo el archivo de las construcciones
 *   npm run ciudad-liviana -- --solo-verde     solo el archivo de lo verde
 *
 * Usa lo que ya hace el repositorio: el uso del lote sale de la tabla «Predios» (`src/edificios.ts`, como en
 * `npm run calcular`) y cada equipamiento se pega a la construcción que lo contiene o a la más cercana a 30 m
 * o menos (`pegarEquipamiento`). Las estaciones de movilidad se pegan solo si caen adentro. Sin `--bajar` no
 * hace tráfico: todo sale del disco.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { RAIZ } from "../src/datos";
import { CARPETA_CIUDAD, cargarManifiestoCiudad, leerCapa, recorrerCapa } from "../src/ciudad/lectura";
import type { CapaBajada } from "../src/ciudad/esquema";
import {
  ARCHIVO_EQUIPAMIENTOS,
  ARCHIVO_TESELAS,
  ARCHIVO_VERDE,
  BIT_CATEGORIA,
  CAPA_CONSTRUCCIONES,
  CARPETA_CIUDAD_LIVIANA,
  TOPE_TESELAS_MB,
  type ArchivoEquipamientos,
  type ComoSePego,
  type Equipamiento,
  type IdCategoriaLiviana,
  type Subtipo,
} from "../src/ciudad-liviana";
import {
  categoriaDeCapa,
  describirEquipamiento,
  distanciaAHuella,
  GRUPOS_DE_USO,
  grupoDeUso,
  indexarPuntos,
  LIMITE_CERCANIA_M,
  pegarEquipamiento,
  sumarPredio,
  usoPrincipal,
  type PuntoDeEquipamiento,
  type UsosDelLote,
} from "../src/edificios";
import { puntoEnPoligono } from "../src/consultas";
import { coordenadas, numero, puntoRepresentativo, type Feature, type Geometry } from "../src/geometria";
import { CENTRO, envolver } from "../src/zona";
import { aMercator, cortarPoligonos, escribirTesela, type ElementoDeTesela, type Poligono } from "./ciudad-liviana/mvt";
import { escribirPmtiles, type TeselaParaArchivo } from "./ciudad-liviana/pmtiles";
import { ListaF64, ListaI32 } from "./ciudad-liviana/memoria";
import { revisarDirecciones, bajarDirecciones, PLACAS, type ResultadoDirecciones } from "./ciudad-liviana/direcciones-bajar";
import { escribirLeeme } from "./ciudad-liviana/leeme";
import { armarVerde, type ResumenVerde } from "./ciudad-liviana/verde";
import { CAPAS_EQUIPAMIENTO } from "./ciudad-liviana/lugares";

const BAJAR = process.argv.includes("--bajar");
const SOLO_TESELAS = process.argv.includes("--solo-teselas");
const SOLO_VERDE = process.argv.includes("--solo-verde");
const log = (texto: string) => console.log(`${new Date().toISOString().slice(11, 19)} ${texto}`);
const miles = (n: number) => n.toLocaleString("es-CO");
const CARPETA = join(RAIZ, CARPETA_CIUDAD_LIVIANA);

/**
 * Qué construcciones entran en cada nivel. En el 15 entran todas; más lejos se quitan las pequeñas, que no
 * alcanzan a verse (en el nivel 11 un píxel mide unos 38 m). Las que tienen un equipamiento entran siempre.
 * Una construcción alta (6 pisos o más) entra con la cuarta parte del área.
 */
export const NIVELES = [
  { z: 11, area_min_m2: 200, tolerancia: 1 },
  { z: 12, area_min_m2: 100, tolerancia: 1 },
  { z: 13, area_min_m2: 60, tolerancia: 1 },
  { z: 14, area_min_m2: 20, tolerancia: 1 },
  { z: 15, area_min_m2: 0, tolerancia: 0.5 },
] as const;
const PISOS_ALTA = 6;
const EXTENSION = 4096;
const MARGEN = 64;

const ciudad = await cargarManifiestoCiudad();
if (!ciudad) {
  console.error("No hay copia de la ciudad en este computador. Bájala primero con `npm run ciudad`.");
  process.exit(1);
}
const capaDe = (id: string): CapaBajada => {
  const c = ciudad.capas.find((x) => x.id === id);
  if (!c) throw new Error(`Falta la capa «${id}» en la copia de la ciudad.`);
  return c;
};
await mkdir(CARPETA, { recursive: true });
const mib = (bytes: number) => bytes / 1024 / 1024;

// ───────── Lo verde: árboles, parques y estructura ecológica, en su propio archivo ─────────
let resumenVerde: ResumenVerde | null = null;
if (!SOLO_TESELAS) {
  log("lo verde: árboles, parques y estructura ecológica");
  const { archivo: verde, resumen } = await armarVerde(capaDe, log);
  if (mib(verde.length) > TOPE_TESELAS_MB) throw new Error(`${ARCHIVO_VERDE} pesa ${mib(verde.length).toFixed(1)} MiB: pasa el tope de ${TOPE_TESELAS_MB} MB. Aligera los árboles de los niveles bajos (NIVELES_ARBOLES).`);
  await writeFile(join(CARPETA, ARCHIVO_VERDE), verde);
  resumenVerde = resumen;
  log(`${ARCHIVO_VERDE}: ${mib(verde.length).toFixed(1)} MiB`);
}
if (SOLO_VERDE) process.exit(0);

// ───────── El uso de cada lote, de la tabla «Predios» de Catastro (como en npm run calcular) ─────────
log("predios de Catastro: el uso principal de cada lote");
const usoPorLote = new Map<string, number>();
{
  const usos = new Map<string, UsosDelLote>();
  for await (const f of recorrerCapa(capaDe("predios"))) {
    const p = f.properties ?? {};
    const lote = typeof p.BARMANPRE === "string" ? p.BARMANPRE.trim() : "";
    const grupo = grupoDeUso(p.PRECUSO);
    if (!lote || !grupo) continue;
    let u = usos.get(lote);
    if (!u) {
      u = { area: {}, predios: {} };
      usos.set(lote, u);
    }
    sumarPredio(u, grupo, numero(p.PREAUSO));
  }
  for (const [lote, u] of usos) {
    const g = usoPrincipal(u);
    if (g) usoPorLote.set(lote, GRUPOS_DE_USO.findIndex((x) => x.id === g));
  }
}
log(`predios: ${miles(usoPorLote.size)} lotes con uso`);

// ───────── Los equipamientos ─────────
interface EquipoCrudo {
  capa: string;
  fuente: string;
  categoria: IdCategoriaLiviana;
  subtipo: Subtipo;
  soloAdentro: boolean;
  nombre: string;
  tipo: string | null;
  lon: number;
  lat: number;
  /** El orden dentro de su capa (la copia de la ciudad la bajó ordenada por OBJECTID). */
  orden: number;
}
const texto = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim().replace(/\s+/g, " ") : null);
const equipos: EquipoCrudo[] = [];
for (const { capa, fuente, subtipo, soloAdentro } of CAPAS_EQUIPAMIENTO) {
  const lista = await leerCapa(capaDe(capa));
  lista.forEach((f, orden) => {
    // Un punto, o el centro de la caja de un polígono (las estaciones del metro).
    const p = puntoRepresentativo(f.geometry);
    if (!p) return;
    const props = f.properties ?? {};
    const d = describirEquipamiento(capa, props);
    // El tipo según la fuente: en salud, la clase y la naturaleza tal como las publica el registro (sin el tipo que
    // se lee del nombre, que no es de la fuente); en las demás, lo que arma `describirEquipamiento` con sus campos.
    const tipo = capa === "salud" ? [texto(props.CLASE_DE_P), texto(props.TIPO_DE_PR)].filter(Boolean).join(" · ") || null : d.tipo;
    equipos.push({ capa, fuente, categoria: categoriaDeCapa(capa)!, subtipo, soloAdentro, nombre: texto(d.nombre) ?? d.nombre, tipo, lon: p[0], lat: p[1], orden });
  });
}
const indiceEquipos = indexarPuntos(equipos.map((e): PuntoDeEquipamiento => ({ punto: [e.lon, e.lat], categoria: e.categoria })));
log(`equipamientos: ${miles(equipos.length)} puntos`);

// ───────── Las construcciones: una pasada, guardando la forma en Mercator y lo que lleva cada una ─────────
log("construcciones: leyendo la forma, la altura, el uso de su lote y los equipamientos cercanos");
const coords = new ListaF64(); // x, y en Mercator del mundo
const inicioAnillo = new ListaI32(); // por anillo: dónde empieza en coords (en vértices)
const inicioPoligono = new ListaI32(); // por polígono: su primer anillo
const inicioEdificio = new ListaI32(); // por construcción: su primer polígono
const alturaL = new ListaI32();
const usoL = new ListaI32();
const areaL = new ListaF64();
const cajaL = new ListaF64(); // x0, y0, x1, y1 en Mercator
const lotes: (string | null)[] = [];
const dentroDe: number[][] = equipos.map(() => []);
const masCercano: ({ edificio: number; distancia: number } | null)[] = equipos.map(() => null);
const M_LAT = 110_574;
const M_LON = 111_320;
let sinGeometria = 0;
let conUso = 0;
{
  let b = -1;
  for await (const f of recorrerCapa(capaDe("construcciones"))) {
    b += 1;
    const g = f.geometry;
    const lote = typeof f.properties?.LOTECODIGO === "string" && f.properties.LOTECODIGO.trim() !== "" ? f.properties.LOTECODIGO.trim() : null;
    lotes.push(lote);
    const pisos = numero(f.properties?.CONNPISOS);
    alturaL.agregar(Math.max(3, Math.round((pisos !== null && pisos > 0 ? pisos : 0) * 3)));
    const u = lote ? usoPorLote.get(lote) : undefined;
    usoL.agregar(u ?? -1);
    if (u !== undefined) conUso += 1;
    inicioEdificio.agregar(inicioPoligono.largo);
    const poligonos = g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : [];
    let area = 0;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    let [o, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const pol of poligonos) {
      inicioPoligono.agregar(inicioAnillo.largo);
      pol.forEach((anillo, r) => {
        inicioAnillo.agregar(coords.largo / 2);
        const cerrado = anillo.length > 1 && anillo[0]![0] === anillo[anillo.length - 1]![0] && anillo[0]![1] === anillo[anillo.length - 1]![1];
        const hasta = cerrado ? anillo.length - 1 : anillo.length;
        let suma = 0;
        for (let i = 0; i < hasta; i++) {
          const [lon, lat] = anillo[i]!;
          const [x, y] = aMercator(lon!, lat!);
          coords.agregar(x);
          coords.agregar(y);
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
          if (lon! < o) o = lon!;
          if (lon! > e) e = lon!;
          if (lat! < s) s = lat!;
          if (lat! > n) n = lat!;
          const sig = anillo[(i + 1) % hasta]!;
          suma += lon! * sig[1]! - sig[0]! * lat!;
        }
        const m2 = Math.abs(suma / 2) * M_LAT * M_LON * Math.cos((anillo[0]![1]! * Math.PI) / 180);
        area += r === 0 ? m2 : -m2;
      });
    }
    areaL.agregar(Math.max(0, area));
    cajaL.agregar(x0);
    cajaL.agregar(y0);
    cajaL.agregar(x1);
    cajaL.agregar(y1);
    if (!Number.isFinite(o)) {
      sinGeometria += 1;
      continue;
    }
    // Los equipamientos que caen adentro o cerca (se mira hasta el límite de 30 m, como en npm run calcular).
    const dLat = LIMITE_CERCANIA_M / M_LAT;
    const dLon = LIMITE_CERCANIA_M / (M_LON * Math.cos(((s + n) / 2) * (Math.PI / 180)));
    const c = indiceEquipos.celda;
    for (let cx = Math.floor((o - dLon) / c); cx <= Math.floor((e + dLon) / c); cx++)
      for (let cy = Math.floor((s - dLat) / c); cy <= Math.floor((n + dLat) / c); cy++)
        for (const k of indiceEquipos.celdas.get(`${cx}:${cy}`) ?? []) {
          const eq = equipos[k]!;
          if (eq.lon < o - dLon || eq.lon > e + dLon || eq.lat < s - dLat || eq.lat > n + dLat) continue;
          const d = distanciaAHuella(eq.lon, eq.lat, g as Geometry);
          if (d === 0) dentroDe[k]!.push(b);
          else if (d <= LIMITE_CERCANIA_M && (masCercano[k] === null || d < masCercano[k]!.distancia)) masCercano[k] = { edificio: b, distancia: d };
        }
    if ((b + 1) % 500_000 === 0) log(`  ${miles(b + 1)} construcciones`);
  }
  inicioEdificio.agregar(inicioPoligono.largo);
  inicioPoligono.agregar(inicioAnillo.largo);
  inicioAnillo.agregar(coords.largo / 2);
}
const N = lotes.length;
const C = coords.final();
const ANILLO = inicioAnillo.final();
const POLIGONO = inicioPoligono.final();
const EDIFICIO = inicioEdificio.final();
const ALTURA = alturaL.final();
const USO = usoL.final();
const AREA = areaL.final();
const CAJA = cajaL.final();
log(`construcciones: ${miles(N)} (${miles(sinGeometria)} sin forma), ${miles(C.length / 2)} vértices; ${miles(conUso)} con el uso de su lote`);

// ───────── Pegar cada equipamiento a una sola construcción ─────────
// La regla del repositorio (`pegarEquipamiento`): las que lo contienen, o la más cercana a 30 m o menos. Si lo
// contienen varias (una torre sobre su plataforma), se queda con la más alta: es la que se ve y se toca en 3D.
const CATEGORIA = new Uint8Array(N);
const conEquipo = new Set<number>();
const pegadoA: { edificio: number | null; como: ComoSePego; distancia_m: number | null }[] = equipos.map((_, k) => {
  const pg = pegarEquipamiento(dentroDe[k]!, masCercano[k]!);
  if (pg.como === "suelto" || (pg.como !== "dentro" && equipos[k]!.soloAdentro)) return { edificio: null, como: "suelto", distancia_m: pg.distancia_m };
  const elegido = pg.edificios.reduce((a, b) => (ALTURA[b]! > ALTURA[a]! ? b : a));
  CATEGORIA[elegido]! |= BIT_CATEGORIA[equipos[k]!.categoria];
  conEquipo.add(elegido);
  return { edificio: elegido, como: pg.como === "dentro" ? "adentro" : "a-30-m", distancia_m: pg.distancia_m };
});
log(`equipamientos: ${miles(pegadoA.filter((p) => p.como === "adentro").length)} adentro, ${miles(pegadoA.filter((p) => p.como === "a-30-m").length)} a ${LIMITE_CERCANIA_M} m o menos, ${miles(pegadoA.filter((p) => p.como === "suelto").length)} sueltos; ${miles(conEquipo.size)} construcciones con categoría`);
/** El id de la construcción en las teselas (`e`) y en equipamientos.json (`edificio`): su línea en construcciones.ndjson, desde 1. */
const idDe = (b: number) => b + 1;

// ───────── La manzana de cada construcción (`m`) ─────────
// El código del lote (sus 9 primeros dígitos: sector y manzana) si está en la capa de manzanas de Catastro; si no,
// la manzana que contiene la construcción (el centro de su caja o, si ese cae afuera, uno de sus vértices).
log("manzanas: la de cada construcción, por el código de su lote o por dónde cae");
const manzanas = await leerCapa(capaDe("manzanas"));
const codigosManzana = new Set(manzanas.map((m) => String(m.properties?.MANCODIGO ?? "")));
const indiceManzanas = new Map<string, number[]>();
const CELDA = 0.001;
manzanas.forEach((m, i) => {
  const caja = envolver(coordenadas(m.geometry));
  if (!caja) return;
  for (let x = Math.floor(caja[0] / CELDA); x <= Math.floor(caja[2] / CELDA); x++)
    for (let y = Math.floor(caja[1] / CELDA); y <= Math.floor(caja[3] / CELDA); y++) {
      const k = `${x}:${y}`;
      const l = indiceManzanas.get(k);
      if (l) l.push(i);
      else indiceManzanas.set(k, [i]);
    }
});
const manzanaEn = (lon: number, lat: number): Feature | null => {
  for (const i of indiceManzanas.get(`${Math.floor(lon / CELDA)}:${Math.floor(lat / CELDA)}`) ?? []) if (puntoEnPoligono(lon, lat, manzanas[i]!.geometry)) return manzanas[i]!;
  return null;
};
const porCodigoManzana = new Map(manzanas.map((m) => [String(m.properties?.MANCODIGO ?? ""), m] as const));
const deMercator = (x: number, y: number): [number, number] => [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];
const codigosDeManzana: string[] = [];
const indiceDeCodigo = new Map<string, number>();
const MANZANA = new Int32Array(N).fill(-1);
const revisionManzanaConstrucciones = { por_lote: 0, por_donde_cae: 0, ninguna: 0 };
for (let b = 0; b < N; b++) {
  const lote = lotes[b];
  let codigo: string | null = lote && lote.length >= 9 && codigosManzana.has(lote.slice(0, 9)) ? lote.slice(0, 9) : null;
  if (codigo) revisionManzanaConstrucciones.por_lote += 1;
  else if (EDIFICIO[b + 1]! > EDIFICIO[b]!) {
    const candidatos: [number, number][] = [deMercator((CAJA[4 * b]! + CAJA[4 * b + 2]!) / 2, (CAJA[4 * b + 1]! + CAJA[4 * b + 3]!) / 2)];
    const r = POLIGONO[EDIFICIO[b]!]!;
    for (let v = ANILLO[r]!; v < ANILLO[r + 1]!; v++) candidatos.push(deMercator(C[2 * v]!, C[2 * v + 1]!));
    for (const [lon, lat] of candidatos) {
      const m = manzanaEn(lon, lat);
      if (m) {
        codigo = String(m.properties?.MANCODIGO);
        break;
      }
    }
    if (codigo) revisionManzanaConstrucciones.por_donde_cae += 1;
  }
  if (!codigo) {
    revisionManzanaConstrucciones.ninguna += 1;
    continue;
  }
  let i = indiceDeCodigo.get(codigo);
  if (i === undefined) {
    i = codigosDeManzana.length;
    codigosDeManzana.push(codigo);
    indiceDeCodigo.set(codigo, i);
  }
  MANZANA[b] = i;
}
const manzanaDeConstruccion = (b: number): string | null => (MANZANA[b]! >= 0 ? codigosDeManzana[MANZANA[b]!]! : null);
log(`manzanas: ${miles(N - revisionManzanaConstrucciones.ninguna)} construcciones con manzana (${JSON.stringify(revisionManzanaConstrucciones)}), en ${miles(codigosDeManzana.length)} manzanas`);

// ───────── Las teselas ─────────
const columna = (x: number, z: number) => Math.min(2 ** z - 1, Math.max(0, Math.floor(x * 2 ** z)));
function poligonosDe(b: number): Poligono[] {
  const salida: Poligono[] = [];
  for (let p = EDIFICIO[b]!; p < EDIFICIO[b + 1]!; p++) {
    const pol: Poligono = [];
    for (let r = POLIGONO[p]!; r < POLIGONO[p + 1]!; r++) pol.push(Array.from(C.subarray(2 * ANILLO[r]!, 2 * ANILLO[r + 1]!)));
    salida.push(pol);
  }
  return salida;
}
const teselas: TeselaParaArchivo[] = [];
const porNivel: { z: number; area_min_m2: number; construcciones: number; teselas: number; bytes: number; tesela_mayor_kb: number }[] = [];
const margenMundo = (z: number) => MARGEN / EXTENSION / 2 ** z;
for (const nivel of NIVELES) {
  const { z } = nivel;
  const entra = (b: number) => CATEGORIA[b]! > 0 || AREA[b]! >= nivel.area_min_m2 || (ALTURA[b]! >= PISOS_ALTA * 3 && AREA[b]! >= nivel.area_min_m2 / 4);
  const porTesela = new Map<number, number[]>();
  let elegidas = 0;
  for (let b = 0; b < N; b++) {
    if (EDIFICIO[b + 1] === EDIFICIO[b] || !entra(b)) continue;
    elegidas += 1;
    const m = margenMundo(z);
    for (let x = columna(CAJA[4 * b]! - m, z); x <= columna(CAJA[4 * b + 2]! + m, z); x++)
      for (let y = columna(CAJA[4 * b + 1]! - m, z); y <= columna(CAJA[4 * b + 3]! + m, z); y++) {
        const k = x * 2 ** z + y;
        const l = porTesela.get(k);
        if (l) l.push(b);
        else porTesela.set(k, [b]);
      }
  }
  let bytes = 0;
  let mayor = 0;
  let escritas = 0;
  for (const [k, lista] of porTesela) {
    const x = Math.floor(k / 2 ** z);
    const y = k % 2 ** z;
    const elementos: ElementoDeTesela[] = [];
    for (const b of lista) {
      const poligonos = cortarPoligonos(poligonosDe(b), z, x, y, { extension: EXTENSION, margen: MARGEN, tolerancia: nivel.tolerancia, nuncaQuitar: CATEGORIA[b]! > 0 || z === 15 });
      if (poligonos.length === 0) continue;
      elementos.push({
        poligonos,
        propiedades: { a: ALTURA[b]!, c: CATEGORIA[b]! > 0 ? CATEGORIA[b]! : undefined, u: USO[b]! >= 0 ? USO[b]! : undefined, e: conEquipo.has(b) ? idDe(b) : undefined, m: manzanaDeConstruccion(b) ?? undefined },
      });
    }
    if (elementos.length === 0) continue;
    const datos = new Uint8Array(gzipSync(escribirTesela(CAPA_CONSTRUCCIONES, elementos, EXTENSION), { level: 9 }));
    teselas.push({ z, x, y, datos });
    bytes += datos.length;
    mayor = Math.max(mayor, datos.length);
    escritas += 1;
  }
  porNivel.push({ z, area_min_m2: nivel.area_min_m2, construcciones: elegidas, teselas: escritas, bytes, tesela_mayor_kb: Math.round(mayor / 1024) });
  log(`nivel ${z}: ${miles(elegidas)} construcciones en ${miles(escritas)} teselas, ${(bytes / 1e6).toFixed(1)} MB (la mayor, ${Math.round(mayor / 1024)} KB)`);
}

// La caja de lo que hay, en grados.
let [oeste, sur, este, norte] = [Infinity, Infinity, -Infinity, -Infinity];
for (let b = 0; b < N; b++) {
  if (EDIFICIO[b + 1] === EDIFICIO[b]) continue;
  const lon0 = CAJA[4 * b]! * 360 - 180;
  const lon1 = CAJA[4 * b + 2]! * 360 - 180;
  const lat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
  oeste = Math.min(oeste, lon0);
  este = Math.max(este, lon1);
  norte = Math.max(norte, lat(CAJA[4 * b + 1]!));
  sur = Math.min(sur, lat(CAJA[4 * b + 3]!));
}
const construcciones = capaDe("construcciones");
const fechaConstrucciones = construcciones.origen.publicado ?? construcciones.bajada.slice(0, 10);
const metadatos = {
  name: "Bogotá: todas las construcciones de Catastro",
  description:
    "Las construcciones de Bogotá en 3D para el gemelo digital. a: altura en metros (pisos × 3, mínimo 3); c: categorías de equipamiento en bits (1 salud, 2 educación, 4 seguridad y emergencias, 8 cultura, 16 movilidad); u: grupo de uso del lote según Catastro (índice en GRUPOS_DE_USO de src/edificios.ts); e: id de la construcción en equipamientos.json; m: código de la manzana catastral (sector y manzana), el mismo de equipamientos.json.",
  attribution: "Catastro Bogotá (UAECD), datos abiertos: construcciones y predios",
  version: "1",
  type: "overlay",
  format: "pbf",
  generado: new Date().toISOString(),
  construcciones: { fuente: "catastro-construccion", publicado: fechaConstrucciones, total: N },
  niveles: porNivel,
  grupos_de_uso: GRUPOS_DE_USO.map((g) => g.id),
  vector_layers: [
    {
      id: CAPA_CONSTRUCCIONES,
      description: "Construcciones de Catastro",
      minzoom: NIVELES[0].z,
      maxzoom: NIVELES[NIVELES.length - 1]!.z,
      fields: { a: "Number", c: "Number", u: "Number", e: "Number", m: "String" },
    },
  ],
};
const archivo = escribirPmtiles(teselas, {
  tipo: 1,
  compresionTeselas: 2,
  caja: [oeste, sur, este, norte],
  centro: [(CENTRO.caja[0] + CENTRO.caja[2]) / 2, (CENTRO.caja[1] + CENTRO.caja[3]) / 2, 15],
  metadatos,
});
const mb = archivo.length / 1024 / 1024;
if (mb > TOPE_TESELAS_MB) throw new Error(`bogota.pmtiles pesa ${mb.toFixed(1)} MiB: pasa el tope de ${TOPE_TESELAS_MB} MB. Sube las áreas mínimas de los niveles bajos.`);
await writeFile(join(CARPETA, ARCHIVO_TESELAS), archivo);
log(`${ARCHIVO_TESELAS}: ${mb.toFixed(1)} MiB, ${miles(teselas.length)} teselas`);
if (SOLO_TESELAS) process.exit(0);

// ───────── Los equipamientos, con su manzana y su dirección revisada ─────────
log("manzanas: la de cada equipamiento, la misma de su construcción");
const revisionManzana = { lote_y_capa: 0, lote_lejos: 0, lote_sin_manzana: 0, por_construccion: 0, por_punto: 0, ninguna: 0 };
const manzanaDe = equipos.map((eq, k) => {
  const b = pegadoA[k]!.edificio;
  const lote = b !== null ? lotes[b] : null;
  const codigo = lote && lote.length >= 9 ? lote.slice(0, 9) : null;
  if (codigo && codigosManzana.has(codigo)) {
    // Se comprueba que la manzana del código esté donde está el equipamiento (adentro o a 30 m o menos).
    const d = distanciaAHuella(eq.lon, eq.lat, porCodigoManzana.get(codigo)!.geometry);
    if (d <= LIMITE_CERCANIA_M) revisionManzana.lote_y_capa += 1;
    else revisionManzana.lote_lejos += 1;
    return codigo;
  }
  if (codigo) revisionManzana.lote_sin_manzana += 1;
  // La de su construcción, por donde cae (así `manzana` es siempre la misma `m` de la tesela); si está suelto, la de su punto.
  const deConstruccion = b !== null ? manzanaDeConstruccion(b) : null;
  if (deConstruccion) {
    revisionManzana.por_construccion += 1;
    return deConstruccion;
  }
  const m = manzanaEn(eq.lon, eq.lat);
  if (m) {
    revisionManzana.por_punto += 1;
    return String(m.properties?.MANCODIGO);
  }
  revisionManzana.ninguna += 1;
  return null;
});
log(`manzanas: ${JSON.stringify(revisionManzana)}`);

if (BAJAR) await bajarDirecciones(log);
const direcciones: ResultadoDirecciones = await revisarDirecciones(
  equipos.map((eq, k) => ({ capa: eq.capa, orden: eq.orden, lon: eq.lon, lat: eq.lat, lote: pegadoA[k]!.edificio !== null ? lotes[pegadoA[k]!.edificio!] ?? null : null })),
  log,
);

const lista: Equipamiento[] = equipos.map((eq, k) => ({
  id: k + 1,
  categoria: eq.categoria,
  subtipo: eq.subtipo,
  nombre: eq.nombre,
  tipo: eq.tipo,
  fuente: eq.fuente,
  lon: eq.lon,
  lat: eq.lat,
  edificio: pegadoA[k]!.edificio !== null ? idDe(pegadoA[k]!.edificio!) : null,
  como: pegadoA[k]!.como,
  manzana: manzanaDe[k] ?? null,
  direccion_fuente: direcciones.porEquipo[k]!.fuente,
  direccion_catastro: direcciones.porEquipo[k]!.catastro,
  revision: direcciones.porEquipo[k]!.revision,
}));
const fichaDe = async (id: string) => JSON.parse(await readFile(join(RAIZ, "catalogo", "fuentes", `${id}.json`), "utf8")) as { nombre: string; licencia: { nombre: string }; url_ficha?: string; url?: string };
const fuentes: ArchivoEquipamientos["fuentes"] = [];
for (const { capa, fuente } of CAPAS_EQUIPAMIENTO) {
  const ficha = await fichaDe(fuente);
  const c = capaDe(capa);
  fuentes.push({ id: fuente, nombre: ficha.nombre, bajada: c.bajada.slice(0, 10), licencia: c.licencia, url: c.origen.url.split("/query")[0]! });
}
fuentes.push(...direcciones.fuentes);
const salida: ArchivoEquipamientos = { version: 2, generado: new Date().toISOString(), fuentes, equipamientos: lista };
// Un equipamiento por línea: se lee igual como JSON y los cambios se ven por renglón.
const cabeza = JSON.stringify({ ...salida, equipamientos: [] }).replace(/\]\}$/, "");
const textoEquipos = `${cabeza}\n${lista.map((e) => JSON.stringify(e)).join(",\n")}\n]}\n`;
JSON.parse(textoEquipos); // que siga siendo JSON
await writeFile(join(CARPETA, ARCHIVO_EQUIPAMIENTOS), textoEquipos);

// ───────── El resumen y el LEEME ─────────
const huella = async (nombre: string) => createHash("sha256").update(await readFile(join(CARPETA, nombre))).digest("hex");
const contar = (de: readonly Equipamiento[]) => {
  const cuenta = (f: (e: Equipamiento) => boolean) => de.filter(f).length;
  return { total: de.length, adentro: cuenta((e) => e.como === "adentro"), a_30_m: cuenta((e) => e.como === "a-30-m"), suelto: cuenta((e) => e.como === "suelto"), con_manzana: cuenta((e) => e.manzana !== null), casa: cuenta((e) => e.revision === "casa"), no_casa: cuenta((e) => e.revision === "no-casa"), sin_dato: cuenta((e) => e.revision === "sin-dato") };
};
const porCategoria = Object.fromEntries((Object.keys(BIT_CATEGORIA) as IdCategoriaLiviana[]).map((c) => [c, contar(lista.filter((e) => e.categoria === c))]));
const porSubtipo = Object.fromEntries(CAPAS_EQUIPAMIENTO.map(({ subtipo }) => [subtipo, contar(lista.filter((e) => e.subtipo === subtipo))]));
const generado = salida.generado;
if (!resumenVerde) throw new Error("Falta lo verde.");
const resumen = {
  generado,
  teselas: { archivo: ARCHIVO_TESELAS, bytes: (await stat(join(CARPETA, ARCHIVO_TESELAS))).size, sha256: await huella(ARCHIVO_TESELAS), construcciones: N, con_uso: conUso, con_categoria: conEquipo.size, con_manzana: N - revisionManzanaConstrucciones.ninguna, manzana: { ...revisionManzanaConstrucciones, manzanas: codigosDeManzana.length }, niveles: porNivel },
  verde: { archivo: ARCHIVO_VERDE, ...resumenVerde, sha256: await huella(ARCHIVO_VERDE) },
  equipamientos: {
    archivo: ARCHIVO_EQUIPAMIENTOS,
    bytes: Buffer.byteLength(textoEquipos),
    sha256: await huella(ARCHIVO_EQUIPAMIENTOS),
    total: lista.length,
    varias_construcciones: equipos.filter((_, k) => dentroDe[k]!.length > 1).length,
    por_categoria: porCategoria,
    por_subtipo: porSubtipo,
    manzana: revisionManzana,
    direcciones: direcciones.resumen,
  },
};
await writeFile(join(CARPETA, "resumen.json"), `${JSON.stringify(resumen, null, 2)}
`);

const licencia = (id: string) => capaDe(id).licencia;
const dirBajada = (capa: string) => {
  const c = (direcciones.resumen.capas as Record<string, { bajada: string }> | undefined)?.[capa];
  return c ? `; la dirección, el ${c.bajada.slice(0, 10)}` : "; la dirección no se pudo pedir";
};
const placas = direcciones.resumen.placas as { bajada: string; publicado: string } | undefined;
const arbolado = capaDe("arbolado");
const fuentesLeeme = [
  { id: "catastro-construccion", nombre: "Construcciones (Catastro)", fecha: `publicada el ${capaDe("construcciones").origen.publicado ?? "[sin fecha]"}`, como: "El archivo completo del portal de datos abiertos (versión 10.26)", licencia: licencia("construcciones") },
  { id: "catastro-predios", nombre: "Predios: uso de cada predio (Catastro)", fecha: `publicada el ${capaDe("predios").origen.publicado ?? "[sin fecha]"}`, como: "El archivo completo del portal (versión 10.26): código de lote, uso y área", licencia: licencia("predios") },
  { id: "catastro-manzana", nombre: "Manzanas catastrales", fecha: `bajada el ${capaDe("manzanas").bajada.slice(0, 10)}`, como: "El servicio de mapas, por páginas", licencia: licencia("manzanas") },
  { id: "jbb-arbolado-urbano", nombre: "Arbolado urbano (Jardín Botánico)", fecha: `publicado el ${arbolado.origen.publicado ?? "[sin fecha]"}`, como: "El archivo completo del portal: especie y altura", licencia: licencia("arbolado") },
  { id: "idrd-parques", nombre: "Parques (IDRD)", fecha: `bajada el ${capaDe("parques").bajada.slice(0, 10)}`, como: "El servicio de mapas, por páginas: nombre y tipo", licencia: licencia("parques") },
  { id: "sdp-estructura-ecologica-principal", nombre: "Estructura ecológica principal (POT)", fecha: `bajada el ${capaDe("estructura-ecologica").bajada.slice(0, 10)}`, como: "El servicio de mapas, por páginas: componente, categoría, elemento y nombre", licencia: licencia("estructura-ecologica") },
  ...CAPAS_EQUIPAMIENTO.map(({ capa, fuente, soloAdentro }) => ({
    id: fuente,
    nombre: fuentes.find((f) => f.id === fuente)?.nombre ?? fuente,
    fecha: `bajada el ${capaDe(capa).bajada.slice(0, 10)}${soloAdentro ? "" : dirBajada(capa)}`,
    como: soloAdentro ? "El servicio de mapas, por páginas: nombre y troncal o estado; la fuente no trae dirección" : "El servicio de mapas, por páginas: nombre y tipo; la dirección se pidió aparte, sola",
    licencia: licencia(capa),
  })),
  { id: PLACAS.fuente, nombre: "Placas domiciliarias (Catastro)", fecha: placas ? `publicada el ${placas.publicado}; bajada el ${placas.bajada.slice(0, 10)}` : "[no se ha bajado]", como: "El archivo completo del portal (versión 10.26), una sola vez", licencia: PLACAS.licencia },
];
await writeFile(
  join(CARPETA, "LEEME.md"),
  escribirLeeme({ generado, teselas: resumen.teselas, verde: resumen.verde, equipamientos: resumen.equipamientos, fuentes: fuentesLeeme, pisos_alta: PISOS_ALTA }),
);
log(`listo: ${JSON.stringify(porSubtipo)}`);
