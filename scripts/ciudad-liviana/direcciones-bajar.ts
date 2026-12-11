/**
 * Las direcciones de los equipamientos y las placas domiciliarias de Catastro: bajarlas una vez y revisarlas.
 *
 *  - Las capas de equipamientos de la copia de la ciudad no traen dirección. Se vuelve a pedir a cada servicio
 *    oficial SOLO el campo de dirección (con el OBJECTID y el punto, para unirlo): nunca teléfonos ni correos.
 *    Por páginas, en orden y con pausas, como `npm run ciudad`.
 *  - Las placas domiciliarias de Catastro Bogotá se bajan como el archivo completo que publica Catastro en el
 *    portal de datos abiertos (una sola petición), y se guardan en la copia de la ciudad, en `crudos/`.
 *
 * Todo queda en `<copia de la ciudad>/crudos/`, con su manifiesto (`direcciones.json`): de dónde, cuándo y su huella.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import type { ArchivoEquipamientos, RevisionDireccion } from "../../src/ciudad-liviana";
import { CARPETA_CIUDAD } from "../../src/ciudad/lectura";
import { LIMITE_CERCANIA_M } from "../../src/edificios";
import { direccionDePlaca, direccionesCasan, indexarPlacas, placaDelPredio, placasCerca, type PlacaLeida } from "./direcciones";

const AGENTE = "gemelo-bogota/0.0.1 (repositorio abierto de datos de Bogota)";
const CRUDOS = join(CARPETA_CIUDAD, "crudos");
const MANIFIESTO = join(CRUDOS, "direcciones.json");
const PAUSA_MS = 1500;
const POR_PAGINA = 1000;

/** El archivo completo de placas que publica Catastro (versión 10.26, publicada el 2026-11-05). */
export const PLACAS = {
  fuente: "catastro-placa-domiciliaria",
  nombre: "Placa domiciliaria. Bogotá D.C.",
  url: "https://datosabiertos.bogota.gov.co/dataset/d4a31443-789c-478a-9db2-ff967e1d9a50/resource/12e0fd4d-33b6-4beb-b9df-5b7e1adc5b40/download/pdom.geojson.10.26.zip",
  publicado: "2026-11-05",
  licencia: "Creative Commons Atribución 4.0",
  campos: ["PDOTEXTO", "PDONVIAL", "PDOCLOTE", "PDOTIPO"],
} as const;

/**
 * El campo de dirección de cada capa de equipamientos, en su servicio oficial. Las estaciones de TransMilenio y del
 * metro no están: sus fuentes no traen dirección, y quedan `sin-dato` (`sin_campo_direccion` en el resumen). Las IPS
 * tampoco: ver `SOLO_CATASTRO`.
 */
export const DIRECCION_POR_CAPA = [
  { capa: "colegios", servicio: "https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/educacion/infraestructuraeducativa/MapServer/0", campo: "DIRECCION", id: "OBJECTID" },
  { capa: "estaciones-policia", servicio: "https://oaiee.scj.gov.co/agc/rest/services/Tematicos_NR/EquipamientoPMSDSCJ/MapServer/23", campo: "EPODIR_SITIO", id: "OBJECTID" },
  { capa: "cai", servicio: "https://oaiee.scj.gov.co/agc/rest/services/Tematicos_NR/EquipamientoPMSDSCJ/MapServer/22", campo: "CAIDIR_SIT", id: "OBJECTID" },
  { capa: "estaciones-bomberos", servicio: "https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/emergencias/bomberos/MapServer/0", campo: "DIRECCION", id: "OBJECTID_1" },
  { capa: "equipamientos-culturales", servicio: "https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/recreaciondeporte/culturaidartes/MapServer/1", campo: "DIRECCION", id: "OBJECTID" },
] as const;

/**
 * Las capas cuya fuente no publica dirección y que llevan la de la placa de Catastro de su predio, con
 * `revision: "solo-catastro"` (v1.4 del contrato). Hoy, solo las IPS: la capa 0 del servicio de instituciones de
 * salud (`sds-ips-salud`) responde «Layer not found» desde el 7 de diciembre de 2026, y la copia de la ciudad del
 * 23 de noviembre trae solo el nombre, la clase y la naturaleza del prestador, sin dirección. La placa es la del lote
 * de la construcción a la que quedó pegado el lugar (la más cercana al punto, si el lote tiene varias); si el lote
 * no tiene placa, la más cercana a 30 m o menos del punto; si no hay ninguna, queda `sin-dato`.
 */
export const SOLO_CATASTRO: readonly string[] = ["salud"];

interface ManifiestoDirecciones {
  placas?: { url: string; publicado: string; bajada: string; bytes: number; sha256: string; placas: number; archivo: string; sha256_ndjson: string };
  capas: Record<string, { url: string; bajada: string; elementos: number; archivo: string; sha256: string }>;
}

async function leerManifiesto(): Promise<ManifiestoDirecciones> {
  try {
    return JSON.parse(await readFile(MANIFIESTO, "utf8")) as ManifiestoDirecciones;
  } catch {
    return { capas: {} };
  }
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sha = (texto: string | Uint8Array) => createHash("sha256").update(texto).digest("hex");

async function huellaDeArchivo(ruta: string): Promise<{ bytes: number; sha256: string } | null> {
  try {
    const h = createHash("sha256");
    let bytes = 0;
    for await (const trozo of createReadStream(ruta)) {
      h.update(trozo as Buffer);
      bytes += (trozo as Buffer).byteLength;
    }
    return { bytes, sha256: h.digest("hex") };
  } catch {
    return null;
  }
}

async function primerArchivo(carpeta: string, patron: RegExp): Promise<string> {
  for (const e of await readdir(carpeta, { withFileTypes: true })) {
    const ruta = join(carpeta, e.name);
    if (e.isDirectory()) {
      const adentro = await primerArchivo(ruta, patron).catch(() => "");
      if (adentro) return adentro;
    } else if (patron.test(e.name)) return ruta;
  }
  throw new Error(`El archivo comprimido no trae ningún archivo ${patron.source}.`);
}

/** Baja las placas (si no están ya con la misma huella) y las deja como NDJSON con solo los campos que sirven. */
async function bajarPlacas(m: ManifiestoDirecciones, log: (t: string) => void): Promise<void> {
  const nombre = PLACAS.url.split("/").at(-1)!;
  const zip = join(CRUDOS, nombre);
  const enDisco = await huellaDeArchivo(zip);
  let original = enDisco && m.placas?.sha256 === enDisco.sha256 ? enDisco : null;
  if (original) log(`placas: ${nombre} ya está en el disco con la misma huella; no se pide de nuevo`);
  else {
    log(`placas: bajando ${nombre} (una sola petición)`);
    const res = await fetch(PLACAS.url, { headers: { "User-Agent": AGENTE }, signal: AbortSignal.timeout(60 * 60_000) });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} al pedir las placas`);
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(zip));
    original = await huellaDeArchivo(zip);
    if (!original) throw new Error("No quedó el archivo de placas.");
    log(`placas: ${(original.bytes / 1048576).toFixed(1)} MB bajados`);
  }
  const archivo = "placas.ndjson";
  if (m.placas?.sha256 === original.sha256 && (await huellaDeArchivo(join(CRUDOS, archivo)))?.sha256 === m.placas.sha256_ndjson) {
    log(`placas: crudos/${archivo} ya está armado con esa versión`);
    return;
  }
  const temporal = join(CRUDOS, "placas-descomprimido");
  await rm(temporal, { recursive: true, force: true });
  await mkdir(temporal, { recursive: true });
  const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "unzip";
  if (process.platform === "win32") execFileSync(tar, ["-xf", zip, "-C", temporal], { stdio: "inherit" });
  else execFileSync(tar, ["-q", zip, "-d", temporal], { stdio: "inherit" });
  const geojson = await primerArchivo(temporal, /\.(geo)?json$/i);
  const salida = createWriteStream(join(CRUDOS, archivo), { encoding: "utf8" });
  const h = createHash("sha256");
  let placas = 0;
  const lineas = createInterface({ input: createReadStream(geojson, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const cruda of lineas) {
    const linea = cruda.trim().replace(/,$/, "");
    if (!linea.startsWith('{ "type": "Feature"') && !linea.startsWith('{"type":"Feature"')) continue;
    const f = JSON.parse(linea) as { geometry: { type: string; coordinates: number[] } | null; properties: Record<string, unknown> };
    if (placas === 0) {
      const faltan = PLACAS.campos.filter((c) => !(c in f.properties));
      if (faltan.length > 0) throw new Error(`El archivo de placas no trae ${faltan.join(", ")}. Trae: ${Object.keys(f.properties).join(", ")}`);
    }
    const c = f.geometry?.type === "Point" ? f.geometry.coordinates : null;
    const fila = `${JSON.stringify({ lon: c ? Math.round(c[0]! * 1e6) / 1e6 : null, lat: c ? Math.round(c[1]! * 1e6) / 1e6 : null, ...Object.fromEntries(PLACAS.campos.map((k) => [k, f.properties[k] ?? null])) })}\n`;
    h.update(fila);
    if (!salida.write(fila)) await new Promise((r) => salida.once("drain", r));
    placas += 1;
  }
  await new Promise<void>((r, x) => salida.end((e?: Error | null) => (e ? x(e) : r())));
  await rm(temporal, { recursive: true, force: true });
  m.placas = { url: PLACAS.url, publicado: PLACAS.publicado, bajada: m.placas?.sha256 === original.sha256 ? m.placas.bajada : new Date().toISOString(), bytes: original.bytes, sha256: original.sha256, placas, archivo, sha256_ndjson: h.digest("hex") };
  log(`placas: ${placas.toLocaleString("es-CO")} placas en crudos/${archivo}`);
}

/** Pide a un servicio solo el campo de dirección, por páginas y con pausas. */
async function bajarDireccionesDeCapa(c: (typeof DIRECCION_POR_CAPA)[number], m: ManifiestoDirecciones, log: (t: string) => void): Promise<void> {
  const filas: string[] = [];
  for (let desde = 0; ; desde += POR_PAGINA) {
    const q = new URLSearchParams({
      where: "1=1",
      outFields: `${c.id},${c.campo}`,
      outSR: "4326",
      returnGeometry: "true",
      geometryPrecision: "6",
      orderByFields: c.id,
      resultOffset: String(desde),
      resultRecordCount: String(POR_PAGINA),
      f: "geojson",
    });
    const url = `${c.servicio}/query?${q}`;
    type Respuesta = { features?: { geometry: { coordinates: number[] } | null; properties: Record<string, unknown> }[]; error?: unknown };
    let datos: Respuesta | null = null;
    for (let intento = 1; intento <= 3 && !datos; intento++) {
      try {
        const res = await fetch(url, { headers: { "User-Agent": AGENTE, Accept: "application/json" }, signal: AbortSignal.timeout(120_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const j = (await res.json()) as Respuesta;
        if (j.error) throw new Error(JSON.stringify(j.error));
        datos = j;
      } catch (e) {
        log(`   ${c.capa}: intento ${intento} falló (${(e as Error).message}); espero`);
        await esperar(PAUSA_MS * 4 * intento);
      }
    }
    if (!datos) throw new Error(`No se pudo bajar la dirección de «${c.capa}».`);
    const lista = datos.features ?? [];
    for (const f of lista) {
      const p = f.geometry?.coordinates;
      filas.push(JSON.stringify({ id: f.properties[c.id] ?? null, lon: p ? p[0] : null, lat: p ? p[1] : null, direccion: f.properties[c.campo] ?? null }));
    }
    await esperar(PAUSA_MS);
    if (lista.length < POR_PAGINA) break;
  }
  const archivo = `direcciones-${c.capa}.ndjson`;
  const texto = filas.length > 0 ? `${filas.join("\n")}\n` : "";
  await writeFile(join(CRUDOS, archivo), texto);
  m.capas[c.capa] = { url: `${c.servicio}/query?outFields=${c.id},${encodeURIComponent(c.campo)}`, bajada: new Date().toISOString(), elementos: filas.length, archivo, sha256: sha(texto) };
  log(`direcciones: ${c.capa}, ${filas.length.toLocaleString("es-CO")} elementos`);
}

/** Baja lo que falte: las placas (archivo completo) y la dirección de cada capa de equipamientos. */
export async function bajarDirecciones(log: (t: string) => void): Promise<void> {
  await mkdir(CRUDOS, { recursive: true });
  const m = await leerManifiesto();
  await bajarPlacas(m, log);
  await writeFile(MANIFIESTO, `${JSON.stringify(m, null, 2)}\n`);
  for (const c of DIRECCION_POR_CAPA) {
    if (m.capas[c.capa]) {
      log(`direcciones: ${c.capa} ya está bajada (${m.capas[c.capa]!.bajada.slice(0, 10)}); no se pide de nuevo`);
      continue;
    }
    try {
      await bajarDireccionesDeCapa(c, m, log);
      await writeFile(MANIFIESTO, `${JSON.stringify(m, null, 2)}\n`);
    } catch (e) {
      log(`direcciones: ${c.capa} no se pudo bajar (${(e as Error).message}); se sigue con las demás y se reintenta la próxima vez`);
    }
  }
}

// ───────────────────────────── La revisión ─────────────────────────────

export interface EquipoParaRevisar {
  capa: string;
  /** El orden dentro de su capa en la copia de la ciudad (ordenada por OBJECTID). */
  orden: number;
  lon: number;
  lat: number;
  /** El código del lote de la construcción a la que quedó pegado, o null. */
  lote: string | null;
}

export interface ResultadoDirecciones {
  porEquipo: { fuente: string | null; catastro: string | null; revision: RevisionDireccion }[];
  fuentes: ArchivoEquipamientos["fuentes"];
  resumen: Record<string, unknown>;
}

export async function revisarDirecciones(equipos: readonly EquipoParaRevisar[], log: (t: string) => void): Promise<ResultadoDirecciones> {
  const m = await leerManifiesto();
  const vacio = (): ResultadoDirecciones => ({
    porEquipo: equipos.map(() => ({ fuente: null, catastro: null, revision: "sin-dato" })),
    fuentes: [],
    resumen: { nota: "No se han bajado las direcciones ni las placas: corre `npm run ciudad-liviana -- --bajar`." },
  });
  if (!m.placas) {
    log("direcciones: faltan las placas en crudos/ (npm run ciudad-liviana -- --bajar); todo queda «sin-dato»");
    return vacio();
  }

  // La dirección de cada equipamiento: se une por su punto (las dos bajadas usan 6 decimales); si dos comparten
  // punto, en el orden del OBJECTID.
  const direccionDe = new Map<string, (string | null)[]>();
  const sinUnir: Record<string, number> = {};
  const sinBajar = DIRECCION_POR_CAPA.filter((c) => !m.capas[c.capa]).map((c) => c.capa);
  if (sinBajar.length > 0) log(`direcciones: no están bajadas las de ${sinBajar.join(", ")}; quedan «sin-dato» y así se dice en el resumen`);
  for (const c of DIRECCION_POR_CAPA) {
    if (!m.capas[c.capa]) continue;
    const filas = (await readFile(join(CRUDOS, m.capas[c.capa]!.archivo), "utf8"))
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as { lon: number | null; lat: number | null; direccion: unknown });
    for (const f of filas) {
      if (typeof f.lon !== "number" || typeof f.lat !== "number") continue;
      const k = `${c.capa}|${f.lon.toFixed(6)}|${f.lat.toFixed(6)}`;
      const d = typeof f.direccion === "string" && f.direccion.trim() !== "" ? f.direccion.trim().replace(/\s+/g, " ") : null;
      const l = direccionDe.get(k);
      if (l) l.push(d);
      else direccionDe.set(k, [d]);
    }
  }

  // Las placas, por lote y en celdas de unos 50 m.
  const placas: PlacaLeida[] = [];
  const lineas = createInterface({ input: createReadStream(join(CRUDOS, m.placas.archivo), { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const l of lineas) {
    if (!l) continue;
    const p = JSON.parse(l) as { lon: number | null; lat: number | null; PDOTEXTO: unknown; PDONVIAL: unknown; PDOCLOTE: unknown };
    if (p.lon === null || p.lat === null) continue;
    const texto = direccionDePlaca(p.PDONVIAL, p.PDOTEXTO);
    if (!texto) continue;
    const lote = typeof p.PDOCLOTE === "string" && p.PDOCLOTE.trim() !== "" ? p.PDOCLOTE.trim() : null;
    placas.push({ lon: p.lon, lat: p.lat, texto, lote });
  }
  const indice = indexarPlacas(placas);
  log(`placas: ${placas.length.toLocaleString("es-CO")} con dirección, en ${indice.porLote.size.toLocaleString("es-CO")} lotes`);

  const usados = new Map<string, number>();
  const cuenta = { casa_mismo_lote: 0, casa_a_30_m: 0, no_casa: 0, solo_catastro_mismo_lote: 0, solo_catastro_a_30_m: 0, sin_dato: 0, sin_unir: 0, sin_placas_cerca: 0 };
  const conServicio = new Set<string>(DIRECCION_POR_CAPA.map((c) => c.capa));
  const soloCatastro = new Set(SOLO_CATASTRO);
  const sinCampo: Record<string, number> = {};
  const soloCatastroSinPlaca: Record<string, number> = {};
  const porEquipo = equipos.map((e) => {
    if (soloCatastro.has(e.capa)) {
      const placa = placaDelPredio(indice, e.lon, e.lat, e.lote, LIMITE_CERCANIA_M);
      if (!placa) {
        soloCatastroSinPlaca[e.capa] = (soloCatastroSinPlaca[e.capa] ?? 0) + 1;
        cuenta.sin_dato += 1;
        return { fuente: null, catastro: null, revision: "sin-dato" as const };
      }
      if (placa.como === "mismo-lote") cuenta.solo_catastro_mismo_lote += 1;
      else cuenta.solo_catastro_a_30_m += 1;
      return { fuente: null, catastro: placa.texto, revision: "solo-catastro" as const };
    }
    if (!conServicio.has(e.capa)) {
      sinCampo[e.capa] = (sinCampo[e.capa] ?? 0) + 1;
      cuenta.sin_dato += 1;
      return { fuente: null, catastro: null, revision: "sin-dato" as const };
    }
    const k = `${e.capa}|${e.lon.toFixed(6)}|${e.lat.toFixed(6)}`;
    const lista = direccionDe.get(k);
    const n = usados.get(k) ?? 0;
    usados.set(k, n + 1);
    if (!lista || n >= lista.length) {
      sinUnir[e.capa] = (sinUnir[e.capa] ?? 0) + 1;
      cuenta.sin_unir += 1;
      cuenta.sin_dato += 1;
      return { fuente: null, catastro: null, revision: "sin-dato" as const };
    }
    const fuente = lista[n] ?? null;
    if (!fuente) {
      cuenta.sin_dato += 1;
      return { fuente, catastro: null, revision: "sin-dato" as const };
    }
    // Las placas candidatas: las del mismo lote y las que están a 30 m o menos del punto.
    const candidatas: { i: number; mismoLote: boolean }[] = (e.lote ? (indice.porLote.get(e.lote) ?? []) : []).map((i) => ({ i, mismoLote: true }));
    for (const i of placasCerca(indice, e.lon, e.lat, LIMITE_CERCANIA_M)) candidatas.push({ i, mismoLote: false });
    if (candidatas.length === 0) cuenta.sin_placas_cerca += 1;
    const caso = candidatas.find((c) => direccionesCasan(fuente, placas[c.i]!.texto));
    if (caso) {
      if (caso.mismoLote) cuenta.casa_mismo_lote += 1;
      else cuenta.casa_a_30_m += 1;
      return { fuente, catastro: placas[caso.i]!.texto, revision: "casa" as const };
    }
    cuenta.no_casa += 1;
    return { fuente, catastro: null, revision: "no-casa" as const };
  });
  log(`direcciones: ${JSON.stringify(cuenta)}`);

  const fuentes: ArchivoEquipamientos["fuentes"] = [
    { id: PLACAS.fuente, nombre: PLACAS.nombre, bajada: m.placas.bajada.slice(0, 10), licencia: PLACAS.licencia, url: PLACAS.url },
  ];
  return {
    porEquipo,
    fuentes,
    resumen: {
      ...cuenta,
      sin_unir_por_capa: sinUnir,
      sin_campo_direccion: sinCampo,
      solo_catastro_capas: [...SOLO_CATASTRO],
      solo_catastro_sin_placa: soloCatastroSinPlaca,
      capas_sin_bajar: sinBajar,
      placas: { archivo: `crudos/${m.placas.archivo}`, placas: m.placas.placas, url: m.placas.url, publicado: m.placas.publicado, bajada: m.placas.bajada, sha256_zip: m.placas.sha256 },
      capas: m.capas,
    },
  };
}
