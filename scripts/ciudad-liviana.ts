/**
 * La ciudad liviana (v1.4): toda Bogotá en 3D dentro del repositorio, en cuatro archivos (`src/ciudad-liviana.ts`).
 *
 *  1. `muestras/toda-bogota/bogota.pmtiles`: las 2,4 millones de construcciones de Catastro, en teselas
 *     vectoriales de los niveles 11 a 15 (una capa, `construcciones`), con solo `a`, `c`, `u`, `e`, `m`, `s` y `x`.
 *  2. `muestras/toda-bogota/verde.pmtiles`: los árboles, los parques, la estructura ecológica y el agua
 *     (`scripts/ciudad-liviana/verde.ts`).
 *  3. `muestras/toda-bogota/capas.pmtiles`: las cuatro amenazas del POT y la Línea 1 del Metro
 *     (`scripts/ciudad-liviana/capas.ts`).
 *  4. `muestras/toda-bogota/equipamientos.json`: salud, colegios, policía, CAI, bomberos, cultura y las
 *     estaciones de TransMilenio y del metro, con su nombre oficial, su tipo (`subtipo`), su construcción, su
 *     manzana y su dirección revisada contra las placas de Catastro.
 *
 *   npm run ciudad-liviana              arma los cuatro archivos con la copia de la ciudad y lo ya bajado
 *   npm run ciudad-liviana -- --bajar   antes, baja las direcciones y las placas que falten (una sola vez)
 *   npm run ciudad-liviana -- --solo-teselas   solo el archivo de las construcciones
 *   npm run ciudad-liviana -- --solo-verde     solo el archivo de lo verde (se puede juntar con --solo-capas)
 *   npm run ciudad-liviana -- --solo-capas     solo el archivo de las amenazas y el metro
 *   npm run ciudad-liviana -- --solo-direcciones   solo las direcciones de `equipamientos.json` (v1.4)
 *
 * Con --solo-verde o --solo-capas se actualiza su parte de `resumen.json`; el LEEME se rehace con la corrida completa.
 * Con --solo-direcciones se reescribe solo `equipamientos.json`: los lugares, sus ids, su construcción y su manzana
 * quedan como están, y se vuelve a revisar su dirección contra las placas que ya están en `crudos/` (sin tráfico).
 * No toca los PMTiles, ni `resumen.json`, ni el LEEME: esos dos siguen hablando del archivo anterior hasta la
 * próxima corrida completa.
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
  ARCHIVO_CAPAS,
  ARCHIVO_EQUIPAMIENTOS,
  ARCHIVO_TESELAS,
  ARCHIVO_VERDE,
  BIT_AMENAZA,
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
import { revisarDirecciones, bajarDirecciones, PLACAS, SOLO_CATASTRO, type ResultadoDirecciones } from "./ciudad-liviana/direcciones-bajar";
import { escribirLeeme } from "./ciudad-liviana/leeme";
import { armarVerde, type ResumenVerde } from "./ciudad-liviana/verde";
import { CAPAS_EQUIPAMIENTO } from "./ciudad-liviana/lugares";
import { AMENAZAS, armarCapas, indicesDeAmenazaAlta, puntoEnHuella, type ResumenCapas } from "./ciudad-liviana/capas";
import { fuenteDeCapa, fuentesDeCapas } from "./ciudad-liviana/fuentes";

const BAJAR = process.argv.includes("--bajar");
const SOLO_TESELAS = process.argv.includes("--solo-teselas");
const SOLO_VERDE = process.argv.includes("--solo-verde");
const SOLO_CAPAS = process.argv.includes("--solo-capas");
const SOLO_DIRECCIONES = process.argv.includes("--solo-direcciones");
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

/** Escribe `equipamientos.json`: un lugar por línea, que se lee igual como JSON y deja ver los cambios por renglón. */
async function escribirEquipamientos(salida: ArchivoEquipamientos): Promise<string> {
  const cabeza = JSON.stringify({ ...salida, equipamientos: [] }).replace(/\]\}$/, "");
  const texto = `${cabeza}\n${salida.equipamientos.map((e) => JSON.stringify(e)).join(",\n")}\n]}\n`;
  JSON.parse(texto); // que siga siendo JSON
  await writeFile(join(CARPETA, ARCHIVO_EQUIPAMIENTOS), texto);
  return texto;
}

const huella = async (nombre: string) => createHash("sha256").update(await readFile(join(CARPETA, nombre))).digest("hex");

/** Cuántos lugares hay por bloque y por tipo, cómo quedaron pegados a su construcción y cómo quedó su dirección (para `resumen.json`). */
function contarLugares(lista: readonly Equipamiento[]) {
  const contar = (de: readonly Equipamiento[]) => {
    const cuenta = (f: (e: Equipamiento) => boolean) => de.filter(f).length;
    return { total: de.length, adentro: cuenta((e) => e.como === "adentro"), a_30_m: cuenta((e) => e.como === "a-30-m"), suelto: cuenta((e) => e.como === "suelto"), con_manzana: cuenta((e) => e.manzana !== null), casa: cuenta((e) => e.revision === "casa"), no_casa: cuenta((e) => e.revision === "no-casa"), solo_catastro: cuenta((e) => e.revision === "solo-catastro"), sin_dato: cuenta((e) => e.revision === "sin-dato") };
  };
  return {
    // Solo los bloques que tienen lugares en este archivo: «servicios» (v1.3) vive en `servicios.json`.
    por_categoria: Object.fromEntries((Object.keys(BIT_CATEGORIA) as IdCategoriaLiviana[]).filter((c) => lista.some((e) => e.categoria === c)).map((c) => [c, contar(lista.filter((e) => e.categoria === c))])),
    por_subtipo: Object.fromEntries(CAPAS_EQUIPAMIENTO.map(({ subtipo }) => [subtipo, contar(lista.filter((e) => e.subtipo === subtipo))])),
  };
}

/** Las fuentes que lista el LEEME, con su fecha y cómo se bajó cada una. */
function fuentesDelLeeme(fuentes: ArchivoEquipamientos["fuentes"], resumenDirecciones: ResultadoDirecciones["resumen"]) {
  const licencia = (id: string) => capaDe(id).licencia;
  const dirBajada = (capa: string) => {
    const c = (resumenDirecciones.capas as Record<string, { bajada: string }> | undefined)?.[capa];
    return c ? `; la dirección, el ${c.bajada.slice(0, 10)}` : "; la dirección no se pudo pedir";
  };
  const placas = resumenDirecciones.placas as { bajada: string; publicado: string } | undefined;
  const arbolado = capaDe("arbolado");
  return [
    { id: "catastro-construccion", nombre: "Construcciones (Catastro)", fecha: `publicada el ${capaDe("construcciones").origen.publicado ?? "[sin fecha]"}`, como: "El archivo completo del portal de datos abiertos (versión 10.26)", licencia: licencia("construcciones") },
    { id: "catastro-predios", nombre: "Predios: uso de cada predio (Catastro)", fecha: `publicada el ${capaDe("predios").origen.publicado ?? "[sin fecha]"}`, como: "El archivo completo del portal (versión 10.26): código de lote, uso y área", licencia: licencia("predios") },
    { id: "catastro-manzana", nombre: "Manzanas catastrales", fecha: `bajada el ${capaDe("manzanas").bajada.slice(0, 10)}`, como: "El servicio de mapas, por páginas", licencia: licencia("manzanas") },
    { id: "jbb-arbolado-urbano", nombre: "Arbolado urbano (Jardín Botánico)", fecha: `publicado el ${arbolado.origen.publicado ?? "[sin fecha]"}`, como: "El archivo completo del portal: especie y altura", licencia: licencia("arbolado") },
    { id: "idrd-parques", nombre: "Parques (IDRD)", fecha: `bajada el ${capaDe("parques").bajada.slice(0, 10)}`, como: "El servicio de mapas, por páginas: nombre y tipo", licencia: licencia("parques") },
    { id: "sdp-estructura-ecologica-principal", nombre: "Estructura ecológica principal (POT)", fecha: `bajada el ${capaDe("estructura-ecologica").bajada.slice(0, 10)}`, como: "El servicio de mapas, por páginas: componente, categoría, elemento y nombre", licencia: licencia("estructura-ecologica") },
    { id: "eaab-cuerpos-de-agua", nombre: "Cuerpos de agua (Acueducto)", fecha: `bajada el ${capaDe("cuerpos-de-agua").bajada.slice(0, 10)}`, como: "El servicio de mapas, por páginas: nombre y tipo (un código)", licencia: licencia("cuerpos-de-agua") },
    { id: "sdp-estratificacion-manzana", nombre: "Estratificación por manzana (Planeación)", fecha: `bajada el ${capaDe("estratificacion").bajada.slice(0, 10)}`, como: "El servicio de datos abiertos de Planeación, por páginas: solo el código de la manzana y su estrato, sin formas", licencia: licencia("estratificacion") },
    ...AMENAZAS.map((a) => ({
      id: capaDe(a.capa).fuente,
      nombre: `${capaDe(a.capa).nombre} (POT)`,
      fecha: `bajada el ${capaDe(a.capa).bajada.slice(0, 10)}`,
      como: "El servicio de mapas del POT, por páginas: la categoría de la amenaza (y la clase de suelo), con los bordes simplificados a unos 3 m por el servidor",
      licencia: licencia(a.capa),
    })),
    { id: "metro-linea1-trazado", nombre: "Trazado de la Línea 1 del Metro", fecha: `bajada el ${capaDe("metro-linea-1").bajada.slice(0, 10)}`, como: "El servicio de mapas de Catastro: la línea y su nombre", licencia: licencia("metro-linea-1") },
    ...CAPAS_EQUIPAMIENTO.map(({ capa, fuente, soloAdentro }) => ({
      id: fuente,
      nombre: fuentes.find((f) => f.id === fuente)?.nombre ?? fuente,
      fecha: `bajada el ${capaDe(capa).bajada.slice(0, 10)}${soloAdentro ? "" : SOLO_CATASTRO.includes(capa) ? "; la dirección, de las placas de Catastro" : dirBajada(capa)}`,
      como: soloAdentro
        ? "El servicio de mapas, por páginas: nombre y troncal o estado; la fuente no trae dirección"
        : SOLO_CATASTRO.includes(capa)
          ? "El servicio de mapas, por páginas: nombre, clase y naturaleza; la copia no trae dirección y la capa ya no responde, así que va la placa de Catastro de su predio"
          : "El servicio de mapas, por páginas: nombre y tipo; la dirección se pidió aparte, sola",
      licencia: licencia(capa),
    })),
    { id: PLACAS.fuente, nombre: "Placas domiciliarias (Catastro)", fecha: placas ? `publicada el ${placas.publicado}; bajada el ${placas.bajada.slice(0, 10)}` : "[no se ha bajado]", como: "El archivo completo del portal (versión 10.26), una sola vez", licencia: PLACAS.licencia },
  ];
}

// ───────── Solo las direcciones: equipamientos.json desde lo que ya está en el disco ─────────
if (SOLO_DIRECCIONES) {
  const ruta = join(CARPETA, ARCHIVO_EQUIPAMIENTOS);
  const anterior = JSON.parse(await readFile(ruta, "utf8")) as ArchivoEquipamientos;
  const capaDeFuente = new Map<string, string>(CAPAS_EQUIPAMIENTO.map(({ capa, fuente }) => [fuente, capa]));
  // El orden dentro de su capa: el archivo los trae por capa, en el orden de CAPAS_EQUIPAMIENTO y de la copia.
  const vistos = new Map<string, number>();
  const conOrden = anterior.equipamientos.map((e) => {
    const capa = capaDeFuente.get(e.fuente);
    if (!capa) throw new Error(`El lugar ${e.id} viene de «${e.fuente}», que no está en CAPAS_EQUIPAMIENTO.`);
    const orden = vistos.get(capa) ?? 0;
    vistos.set(capa, orden + 1);
    return { e, capa, orden };
  });
  // El código del lote de cada construcción con lugares: su línea en la copia de la ciudad (`edificio` = línea, desde 1).
  log("construcciones: el código del lote de las que tienen lugares");
  const faltan = new Set(anterior.equipamientos.flatMap((e) => (e.edificio !== null ? [e.edificio] : [])));
  const loteDe = new Map<number, string | null>();
  {
    let linea = 0;
    for await (const f of recorrerCapa(capaDe("construcciones"))) {
      linea += 1;
      if (!faltan.has(linea)) continue;
      const l = f.properties?.LOTECODIGO;
      loteDe.set(linea, typeof l === "string" && l.trim() !== "" ? l.trim() : null);
      faltan.delete(linea);
      if (faltan.size === 0) break;
    }
  }
  if (faltan.size > 0) throw new Error(`${miles(faltan.size)} construcciones de equipamientos.json no están en la copia de la ciudad: no es la misma copia. Corre la corrida completa.`);
  // Comprobación: la manzana de cada lugar suele ser los 9 primeros dígitos del lote de su construcción.
  const conLote = anterior.equipamientos.filter((e) => e.edificio !== null && loteDe.get(e.edificio));
  const casanManzana = conLote.filter((e) => e.manzana === loteDe.get(e.edificio!)!.slice(0, 9)).length;
  log(`construcciones: ${miles(loteDe.size)} con lugares; en ${miles(casanManzana)} de ${miles(conLote.length)} lugares con lote, la manzana es la de su lote`);
  if (conLote.length > 0 && casanManzana / conLote.length < 0.9) throw new Error("Las construcciones no cuadran con las manzanas de equipamientos.json: no es la misma copia de la ciudad.");

  const direcciones = await revisarDirecciones(
    conOrden.map(({ e, capa, orden }) => ({ capa, orden, lon: e.lon, lat: e.lat, lote: e.edificio !== null ? (loteDe.get(e.edificio) ?? null) : null })),
    log,
  );
  const cambios: Record<string, number> = {};
  const lista: Equipamiento[] = anterior.equipamientos.map((e, k) => {
    const d = direcciones.porEquipo[k]!;
    const nuevo: Equipamiento = { ...e, direccion_fuente: d.fuente, direccion_catastro: d.catastro, revision: d.revision };
    if (nuevo.direccion_fuente !== e.direccion_fuente || nuevo.direccion_catastro !== e.direccion_catastro || nuevo.revision !== e.revision) cambios[e.subtipo] = (cambios[e.subtipo] ?? 0) + 1;
    return nuevo;
  });
  const deDirecciones = new Set(direcciones.fuentes.map((f) => f.id));
  const fuentes = [...anterior.fuentes.filter((f) => !deDirecciones.has(f.id)), ...direcciones.fuentes];
  const generado = new Date().toISOString();
  const texto = await escribirEquipamientos({ version: 2, generado, fuentes, equipamientos: lista });
  const porRevision: Record<string, number> = {};
  for (const e of lista) porRevision[e.revision] = (porRevision[e.revision] ?? 0) + 1;
  log(`${ARCHIVO_EQUIPAMIENTOS}: ${miles(lista.length)} lugares; cambiaron ${JSON.stringify(cambios)}; revisión: ${JSON.stringify(porRevision)}`);
  // La parte de equipamientos de resumen.json y el LEEME, para que sigan hablando del archivo que hay. Lo demás
  // (construcciones, verde y capas) no cambió: se toma tal cual del resumen.
  const actual = JSON.parse(await readFile(join(CARPETA, "resumen.json"), "utf8")) as Record<string, Record<string, unknown>>;
  if (!actual.teselas || !actual.verde || !actual.capas || !actual.equipamientos) throw new Error("resumen.json no tiene sus cuatro partes: corre la corrida completa.");
  const equipamientos = { ...actual.equipamientos, bytes: Buffer.byteLength(texto), sha256: await huella(ARCHIVO_EQUIPAMIENTOS), total: lista.length, ...contarLugares(lista), direcciones: direcciones.resumen };
  await actualizarResumen({ equipamientos });
  const datosLeeme = { generado, teselas: actual.teselas, verde: actual.verde, capas: actual.capas, equipamientos, fuentes: fuentesDelLeeme(fuentes, direcciones.resumen), pisos_alta: PISOS_ALTA };
  await writeFile(join(CARPETA, "LEEME.md"), escribirLeeme(datosLeeme as unknown as Parameters<typeof escribirLeeme>[0]));
  log("resumen.json (su parte de equipamientos) y LEEME.md, al día");
  process.exit(0);
}

/** Con --solo-verde o --solo-capas: cambia solo esa parte de `resumen.json`, para que siga hablando de los archivos que hay. */
async function actualizarResumen(partes: Record<string, unknown>): Promise<void> {
  const ruta = join(CARPETA, "resumen.json");
  let actual: Record<string, unknown> = {};
  try {
    actual = JSON.parse(await readFile(ruta, "utf8")) as Record<string, unknown>;
  } catch {
    // Sin resumen todavía: se empieza uno.
  }
  await writeFile(ruta, `${JSON.stringify({ ...actual, ...partes }, null, 2)}\n`);
}

// ───────── Lo verde: árboles, parques, estructura ecológica y agua, en su propio archivo ─────────
let resumenVerde: ResumenVerde | null = null;
const soloArchivosChicos = SOLO_VERDE || SOLO_CAPAS;
if (!SOLO_TESELAS && (!soloArchivosChicos || SOLO_VERDE)) {
  log("lo verde: árboles, parques, estructura ecológica y agua");
  const { archivo: verde, resumen } = await armarVerde(capaDe, log);
  if (mib(verde.length) > TOPE_TESELAS_MB) throw new Error(`${ARCHIVO_VERDE} pesa ${mib(verde.length).toFixed(1)} MiB: pasa el tope de ${TOPE_TESELAS_MB} MB. Aligera los árboles de los niveles bajos (NIVELES_ARBOLES).`);
  await writeFile(join(CARPETA, ARCHIVO_VERDE), verde);
  resumenVerde = resumen;
  log(`${ARCHIVO_VERDE}: ${mib(verde.length).toFixed(1)} MiB`);
}

// ───────── Las amenazas del POT y el metro, en su propio archivo ─────────
let resumenCapas: ResumenCapas | null = null;
if (!SOLO_TESELAS && (!soloArchivosChicos || SOLO_CAPAS)) {
  log("capas: las cuatro amenazas del POT y la Línea 1 del Metro");
  const { archivo: capas, resumen } = await armarCapas(capaDe, log);
  if (mib(capas.length) > TOPE_TESELAS_MB) throw new Error(`${ARCHIVO_CAPAS} pesa ${mib(capas.length).toFixed(1)} MiB: pasa el tope de ${TOPE_TESELAS_MB} MB.`);
  await writeFile(join(CARPETA, ARCHIVO_CAPAS), capas);
  resumenCapas = resumen;
  log(`${ARCHIVO_CAPAS}: ${mib(capas.length).toFixed(1)} MiB`);
}
if (soloArchivosChicos) {
  await actualizarResumen({
    ...(resumenVerde ? { verde: { archivo: ARCHIVO_VERDE, ...resumenVerde } } : {}),
    ...(resumenCapas ? { capas: { archivo: ARCHIVO_CAPAS, ...resumenCapas } } : {}),
  });
  process.exit(0);
}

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

// ───────── El estrato de cada construcción (`s`), por su manzana ─────────
// La manzana de Planeación es el código de Catastro (9 dígitos) sin su 7.º carácter. Solo se traduce un código de
// 9 dígitos: la capa de manzanas trae algunos raros («null», uno de 8) que no casarían bien.
log("estrato: el de la manzana de cada construcción, según Planeación");
const estratoPorManzana = new Map<string, number>();
const revisionEstrato = { filas: 0, fuera_de_rango: 0, repetidas: 0 };
for await (const f of recorrerCapa(capaDe("estratificacion"))) {
  revisionEstrato.filas += 1;
  const codigo = String(f.properties?.CODIGO_MANZANA ?? "").trim();
  const e = numero(f.properties?.ESTRATO);
  if (e === null || !Number.isInteger(e) || e < 0 || e > 6 || codigo.length !== 8) {
    revisionEstrato.fuera_de_rango += 1;
    continue;
  }
  if (estratoPorManzana.has(codigo)) revisionEstrato.repetidas += 1;
  estratoPorManzana.set(codigo, e);
}
const ESTRATO = new Int8Array(N).fill(-1);
const cuentaEstrato = { casaron: 0, no_casaron: 0, codigo_raro: 0, sin_manzana: 0, por_estrato: { "0": 0, "1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0 } as Record<string, number> };
{
  const porCodigo = new Map<number, number>(); // índice de manzana → estrato (-1 = no casó, -2 = código raro)
  for (let b = 0; b < N; b++) {
    if (MANZANA[b]! < 0) {
      cuentaEstrato.sin_manzana += 1;
      continue;
    }
    let e = porCodigo.get(MANZANA[b]!);
    if (e === undefined) {
      const m = codigosDeManzana[MANZANA[b]!]!;
      e = /^\d{9}$/.test(m) ? (estratoPorManzana.get(m.slice(0, 6) + m.slice(7)) ?? -1) : -2;
      porCodigo.set(MANZANA[b]!, e);
    }
    if (e === -2) cuentaEstrato.codigo_raro += 1;
    else if (e === -1) cuentaEstrato.no_casaron += 1;
    else {
      ESTRATO[b] = e;
      cuentaEstrato.casaron += 1;
      cuentaEstrato.por_estrato[String(e)]! += 1;
    }
  }
}
const manzanasConEstrato = new Set<number>();
for (let b = 0; b < N; b++) if (ESTRATO[b]! >= 0) manzanasConEstrato.add(MANZANA[b]!);
log(`estrato: ${miles(cuentaEstrato.casaron)} construcciones casaron (${JSON.stringify(cuentaEstrato.por_estrato)}), ${miles(cuentaEstrato.no_casaron)} con una manzana que no está en la tabla, ${miles(cuentaEstrato.codigo_raro)} con un código raro y ${miles(cuentaEstrato.sin_manzana)} sin manzana; ${miles(manzanasConEstrato.size)} manzanas con estrato; tabla: ${JSON.stringify(revisionEstrato)}`);

// ───────── Las amenazas altas de cada construcción (`x`): un punto dentro de su huella ─────────
log("amenazas: en cuáles de categoría alta cae cada construcción");
const indicesAmenaza = await indicesDeAmenazaAlta(capaDe);
const AMENAZA = new Uint8Array(N);
const cuentaAmenaza = { alguna: 0, por_amenaza: Object.fromEntries(AMENAZAS.map((a) => [a.id, 0])) as Record<string, number> };
for (let b = 0; b < N; b++) {
  if (EDIFICIO[b + 1] === EDIFICIO[b]) continue;
  const p = EDIFICIO[b]!;
  const anillos: Float64Array[] = [];
  for (let r = POLIGONO[p]!; r < POLIGONO[p + 1]!; r++) anillos.push(C.subarray(2 * ANILLO[r]!, 2 * ANILLO[r + 1]!));
  if (anillos.length === 0 || anillos[0]!.length < 6) continue;
  const [mx, my] = puntoEnHuella(anillos);
  const [lon, lat] = deMercator(mx, my);
  for (const a of indicesAmenaza)
    if (a.indice.contiene(lon, lat)) {
      AMENAZA[b]! |= a.bit;
      cuentaAmenaza.por_amenaza[a.id]! += 1;
    }
  if (AMENAZA[b]! > 0) cuentaAmenaza.alguna += 1;
}
log(`amenazas: ${miles(cuentaAmenaza.alguna)} construcciones en alguna amenaza alta (${JSON.stringify(cuentaAmenaza.por_amenaza)})`);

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
        propiedades: {
          a: ALTURA[b]!,
          c: CATEGORIA[b]! > 0 ? CATEGORIA[b]! : undefined,
          u: USO[b]! >= 0 ? USO[b]! : undefined,
          e: conEquipo.has(b) ? idDe(b) : undefined,
          m: manzanaDeConstruccion(b) ?? undefined,
          s: ESTRATO[b]! >= 0 ? ESTRATO[b]! : undefined,
          x: AMENAZA[b]! > 0 ? AMENAZA[b]! : undefined,
        },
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
// Lo que usa este archivo: Catastro (forma, altura, uso, manzana), el estrato, las amenazas y los lugares que dan `c` y `e`.
const fuentesTeselas = await fuentesDeCapas([
  construcciones,
  capaDe("predios"),
  capaDe("manzanas"),
  capaDe("estratificacion"),
  ...AMENAZAS.map((a) => capaDe(a.capa)),
  ...CAPAS_EQUIPAMIENTO.map(({ capa }) => capaDe(capa)),
]);
const metadatos = {
  name: "Bogotá: todas las construcciones de Catastro",
  description: `Las construcciones de Bogotá en 3D para el gemelo digital. a: altura en metros (pisos × 3, mínimo 3); c: categorías de equipamiento en bits (1 salud, 2 educación, 4 seguridad y emergencias, 8 cultura, 16 movilidad); u: grupo de uso del lote según Catastro (índice en GRUPOS_DE_USO de src/edificios.ts); e: id de la construcción en equipamientos.json; m: código de la manzana catastral (sector y manzana), el mismo de equipamientos.json; s: estrato de su manzana según Planeación (1 a 6; 0 = la manzana no tiene estrato asignado; ausente = no casó); x: amenazas del POT de categoría alta en las que cae un punto de su huella, en bits (${Object.entries(BIT_AMENAZA)
    .map(([k, v]) => `${v} ${k}`)
    .join(", ")}; ausente = ninguna).`,
  attribution: "Catastro Bogotá (UAECD): construcciones, predios y manzanas; Secretaría Distrital de Planeación: estratificación y amenazas del POT; y las entidades de los lugares; datos abiertos",
  version: "1.1",
  type: "overlay",
  format: "pbf",
  generado: new Date().toISOString(),
  construcciones: { fuente: "catastro-construccion", publicado: fechaConstrucciones, total: N },
  fuentes: fuentesTeselas,
  niveles: porNivel,
  grupos_de_uso: GRUPOS_DE_USO.map((g) => g.id),
  vector_layers: [
    {
      id: CAPA_CONSTRUCCIONES,
      description: "Construcciones de Catastro",
      minzoom: NIVELES[0].z,
      maxzoom: NIVELES[NIVELES.length - 1]!.z,
      fields: { a: "Number", c: "Number", u: "Number", e: "Number", m: "String", s: "Number", x: "Number" },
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
const fuentes: ArchivoEquipamientos["fuentes"] = [];
for (const { capa, fuente } of CAPAS_EQUIPAMIENTO) fuentes.push({ ...(await fuenteDeCapa(capaDe(capa))), id: fuente });
fuentes.push(...direcciones.fuentes);
const salida: ArchivoEquipamientos = { version: 2, generado: new Date().toISOString(), fuentes, equipamientos: lista };
const textoEquipos = await escribirEquipamientos(salida);

// ───────── El resumen y el LEEME ─────────
const { por_categoria: porCategoria, por_subtipo: porSubtipo } = contarLugares(lista);
const generado = salida.generado;
if (!resumenVerde) throw new Error("Falta lo verde.");
if (!resumenCapas) throw new Error("Faltan las capas.");
const resumen = {
  generado,
  teselas: {
    archivo: ARCHIVO_TESELAS,
    bytes: (await stat(join(CARPETA, ARCHIVO_TESELAS))).size,
    sha256: await huella(ARCHIVO_TESELAS),
    construcciones: N,
    con_uso: conUso,
    con_categoria: conEquipo.size,
    con_manzana: N - revisionManzanaConstrucciones.ninguna,
    manzana: { ...revisionManzanaConstrucciones, manzanas: codigosDeManzana.length },
    estrato: { ...cuentaEstrato, manzanas_con_estrato: manzanasConEstrato.size, tabla: { ...revisionEstrato, manzanas: estratoPorManzana.size } },
    amenaza_alta: cuentaAmenaza,
    niveles: porNivel,
  },
  verde: { archivo: ARCHIVO_VERDE, ...resumenVerde, sha256: await huella(ARCHIVO_VERDE) },
  capas: { archivo: ARCHIVO_CAPAS, ...resumenCapas, sha256: await huella(ARCHIVO_CAPAS) },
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

const fuentesLeeme = fuentesDelLeeme(fuentes, direcciones.resumen);
await writeFile(
  join(CARPETA, "LEEME.md"),
  escribirLeeme({ generado, teselas: resumen.teselas, verde: resumen.verde, capas: resumen.capas, equipamientos: resumen.equipamientos, fuentes: fuentesLeeme, pisos_alta: PISOS_ALTA }),
);
log(`listo: ${JSON.stringify(porSubtipo)}`);
