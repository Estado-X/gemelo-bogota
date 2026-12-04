/**
 * Baja la copia completa de la ciudad que describe `catalogo/ciudad.json`, a `ciudad/` (o a la carpeta
 * de `GEMELO_CIUDAD`). No va al repositorio: pesa gigas.
 *
 *   npm run ciudad                          todas las capas que falten
 *   npm run ciudad -- --capa parques,salud  solo esas (las vuelve a bajar)
 *
 * Cuida la fuente: si la entidad publica el archivo completo, se pide ese archivo una sola vez; si no,
 * el servicio de mapas por páginas y con pausas. Cada capa queda como NDJSON (un elemento por línea)
 * con su huella en `ciudad/manifiesto.json`. Hay un tope de 6 GB para toda la carpeta.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import type { Fuente } from "../src/catalogo/esquema";
import { capaBajada, manifiestoCiudad, planDeCiudad, type CapaBajada, type CapaDeCiudad } from "../src/ciudad/esquema";
import { CARPETA_CIUDAD, cargarManifiestoCiudad } from "../src/ciudad/lectura";
import { cargarCatalogo, RAIZ } from "../src/datos";
import { redondear, type Feature, type Geometry } from "../src/geometria";

const TOPE_BYTES = 6 * 1024 ** 3;
const PAUSA_MS = 400;
const ESPERA_MS = 120_000;
const AGENTE = "gemelo-bogota/0.0.1 (repositorio abierto de datos de Bogota)";
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;

const pedidas = (() => {
  const i = process.argv.indexOf("--capa");
  return i >= 0 ? new Set((process.argv[i + 1] ?? "").split(",").filter(Boolean)) : null;
})();

async function pedirJson(url: string): Promise<unknown> {
  for (let intento = 1; ; intento++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": AGENTE, Accept: "application/json" }, signal: AbortSignal.timeout(ESPERA_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      if (intento >= 4) throw error;
      await dormir(3000 * intento);
    }
  }
}

async function pesoDe(carpeta: string): Promise<number> {
  let total = 0;
  let entradas;
  try {
    entradas = await readdir(carpeta, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entradas) {
    const ruta = join(carpeta, e.name);
    total += e.isDirectory() ? await pesoDe(ruta) : (await stat(ruta)).size;
  }
  return total;
}

function tipoDeGeometria(g: Geometry | null): Fuente["geometria"] | null {
  if (!g) return null;
  if (g.type === "Point" || g.type === "MultiPoint") return "punto";
  if (g.type === "LineString" || g.type === "MultiLineString") return "linea";
  if (g.type === "Polygon" || g.type === "MultiPolygon") return "poligono";
  return null;
}

/** Escribe elementos como NDJSON y lleva la cuenta, la huella y el tipo de geometría. */
class Escritor {
  private readonly salida;
  private readonly huella = createHash("sha256");
  elementos = 0;
  bytes = 0;
  sinGeometria = 0;
  geometria: Fuente["geometria"] | null = null;

  constructor(
    ruta: string,
    private readonly plan: CapaDeCiudad,
  ) {
    this.salida = createWriteStream(ruta, { encoding: "utf8" });
  }

  async escribir(f: { geometry: Geometry | null; properties: Record<string, unknown> | null }): Promise<void> {
    if (!f.geometry && !this.plan.solo_atributos) {
      this.sinGeometria += 1;
      return;
    }
    const propiedades: Record<string, unknown> = {};
    for (const campo of this.plan.campos) {
      const nombre = this.plan.renombrar?.[campo] ?? campo;
      propiedades[nombre] = f.properties?.[campo] ?? null;
    }
    const geometria = this.plan.solo_atributos ? null : redondear(f.geometry);
    const linea = `${JSON.stringify({ type: "Feature", geometry: geometria, properties: propiedades } satisfies Feature)}\n`;
    this.geometria ??= this.plan.solo_atributos ? "ninguna" : tipoDeGeometria(f.geometry);
    this.huella.update(linea, "utf8");
    this.bytes += Buffer.byteLength(linea, "utf8");
    this.elementos += 1;
    if (!this.salida.write(linea)) await new Promise((r) => this.salida.once("drain", r));
  }

  async cerrar(): Promise<string> {
    await new Promise<void>((r, x) => this.salida.end((e?: Error | null) => (e ? x(e) : r())));
    return this.huella.digest("hex");
  }
}

/** Baja un archivo grande directo al disco, con su huella y un aviso cada 50 MB. */
async function bajarArchivo(url: string, destino: string): Promise<{ bytes: number; sha256: string }> {
  const huella = createHash("sha256");
  let bytes = 0;
  let aviso = 50 * 1048576;
  const res = await fetch(url, { headers: { "User-Agent": AGENTE }, signal: AbortSignal.timeout(60 * 60_000) });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} al pedir el archivo`);
  const total = Number(res.headers.get("content-length") ?? 0);
  const ocupado = await pesoDe(CARPETA_CIUDAD);
  if (total > 0 && ocupado + total * 3 > TOPE_BYTES) throw new Error(`Con ${mb(total)} (y lo que ocupa al descomprimirse) se pasaría del tope de 6 GB.`);
  const contar = new TransformStream<Uint8Array, Uint8Array>({
    transform(trozo, control) {
      huella.update(trozo);
      bytes += trozo.byteLength;
      if (bytes >= aviso) {
        console.log(`   … ${mb(bytes)}${total ? ` de ${mb(total)}` : ""}`);
        aviso += 50 * 1048576;
      }
      control.enqueue(trozo);
    },
  });
  await pipeline(Readable.fromWeb(res.body.pipeThrough(contar) as never), createWriteStream(destino));
  return { bytes, sha256: huella.digest("hex") };
}

/** Los archivos GeoJSON que publica el Distrito traen un elemento por línea; se leen así, por partes. */
async function* elementosDeArchivo(ruta: string): AsyncGenerator<{ geometry: Geometry | null; properties: Record<string, unknown> | null }> {
  const lineas = createInterface({ input: createReadStream(ruta, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const cruda of lineas) {
    const linea = cruda.trim().replace(/,$/, "");
    if (!linea.startsWith('{ "type": "Feature"') && !linea.startsWith('{"type":"Feature"')) continue;
    yield JSON.parse(linea);
  }
}

/**
 * Las tablas CSV que publica el Distrito, fila por fila y sin formas. El separador se lee del
 * encabezado; las comillas dobles protegen separadores y se duplican para escribirse a sí mismas.
 */
async function* filasDeCsv(ruta: string): AsyncGenerator<{ geometry: Geometry | null; properties: Record<string, unknown> | null }> {
  const lineas = createInterface({ input: createReadStream(ruta, { encoding: "utf8" }), crlfDelay: Infinity });
  let encabezado: string[] | null = null;
  let separador = ",";
  for await (const cruda of lineas) {
    const linea = cruda.replace(/^﻿/, "");
    if (linea.trim().length === 0) continue;
    if (!encabezado) {
      const cuenta = (s: string) => linea.split(s).length;
      separador = [";", "|", ",", "\t"].reduce((a, b) => (cuenta(b) > cuenta(a) ? b : a));
      encabezado = partirCsv(linea, separador).map((c) => c.trim());
      continue;
    }
    const valores = partirCsv(linea, separador);
    yield { geometry: null, properties: Object.fromEntries(encabezado.map((c, i) => [c, valores[i] ?? null])) };
  }
}

function partirCsv(linea: string, separador: string): string[] {
  const campos: string[] = [];
  let actual = "";
  let entreComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i]!;
    if (entreComillas) {
      if (c === '"' && linea[i + 1] === '"') {
        actual += '"';
        i++;
      } else if (c === '"') entreComillas = false;
      else actual += c;
    } else if (c === '"') entreComillas = true;
    else if (c === separador) {
      campos.push(actual);
      actual = "";
    } else actual += c;
  }
  campos.push(actual);
  return campos;
}

/** La huella de un archivo que ya está en el disco, o null si no está. */
async function huellaDeArchivo(ruta: string): Promise<{ bytes: number; sha256: string } | null> {
  try {
    const huella = createHash("sha256");
    let bytes = 0;
    for await (const trozo of createReadStream(ruta)) {
      huella.update(trozo as Buffer);
      bytes += (trozo as Buffer).byteLength;
    }
    return { bytes, sha256: huella.digest("hex") };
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

async function capaDesdeArchivo(plan: CapaDeCiudad, fuente: Fuente): Promise<CapaBajada> {
  const url = plan.url_archivo!;
  const crudos = join(CARPETA_CIUDAD, "crudos");
  await mkdir(crudos, { recursive: true });
  const nombre = decodeURIComponent(new URL(url).pathname.split("/").at(-1) ?? `${plan.id}.dat`);
  const original = join(crudos, nombre);
  // Si el archivo oficial ya está en el disco, con la misma huella de la vez anterior, no se vuelve a pedir:
  // así, sumarle un campo a una capa no le cuesta nada al servidor.
  const previo = capas.get(plan.id)?.origen;
  let guardado: { bytes: number; sha256: string } | null = null;
  if (previo?.url === url && previo.sha256_original) {
    const enDisco = await huellaDeArchivo(original);
    if (enDisco?.sha256 === previo.sha256_original) guardado = enDisco;
  }
  if (guardado) console.log(`   el archivo oficial ${nombre} ya está en el disco, con la misma huella: no se pide de nuevo`);
  else console.log(`   bajando el archivo oficial ${nombre}`);
  const { bytes: bytesOriginal, sha256: shaOriginal } = guardado ?? (await bajarArchivo(url, original));
  if (!guardado) console.log(`   ✓ ${mb(bytesOriginal)} bajados`);

  const csv = plan.formato === "csv";
  let geojson = original;
  let temporal: string | null = null;
  if (/\.zip$/i.test(nombre)) {
    temporal = join(crudos, `${plan.id}-descomprimido`);
    await rm(temporal, { recursive: true, force: true });
    await mkdir(temporal, { recursive: true });
    // El tar de Windows (bsdtar) abre zip; el de Git Bash no.
    const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "unzip";
    if (process.platform === "win32") execFileSync(tar, ["-xf", original, "-C", temporal], { stdio: "inherit" });
    else execFileSync(tar, ["-q", original, "-d", temporal], { stdio: "inherit" });
    geojson = await primerArchivo(temporal, csv ? /\.csv$/i : /\.(geo)?json$/i);
  }
  const elementos = csv ? filasDeCsv : elementosDeArchivo;

  // Antes de recorrer gigas, comprobar que el archivo trae los campos del plan.
  for await (const primero of elementos(geojson)) {
    const faltan = plan.campos.filter((c) => !(c in (primero.properties ?? {})));
    if (faltan.length > 0) throw new Error(`El archivo no trae ${faltan.join(", ")}. Trae: ${Object.keys(primero.properties ?? {}).join(", ")}`);
    break;
  }

  const archivo = `capas/${plan.id}.ndjson`;
  const escritor = new Escritor(join(CARPETA_CIUDAD, archivo), plan);
  for await (const f of elementos(geojson)) {
    await escritor.escribir(f);
    if (escritor.elementos % 250_000 === 0) console.log(`   … ${escritor.elementos.toLocaleString("es-CO")} elementos`);
  }
  const sha256 = await escritor.cerrar();
  if (temporal) await rm(temporal, { recursive: true, force: true });

  return capaBajada.parse({
    id: plan.id,
    fuente: fuente.id,
    nombre: plan.nombre,
    archivo,
    geometria: escritor.geometria ?? fuente.geometria,
    elementos: escritor.elementos,
    bytes: escritor.bytes,
    sha256,
    origen: { modo: "archivo", url, publicado: plan.publicado ?? null, sha256_original: shaOriginal, bytes_original: bytesOriginal },
    bajada: new Date().toISOString(),
    licencia: fuente.licencia.nombre,
    campos: plan.campos.map((c) => plan.renombrar?.[c] ?? c),
    campo_altura: plan.campo_altura,
    unidad_altura: plan.unidad_altura,
    sin_geometria: escritor.sinGeometria,
  });
}

async function capaDesdeServicio(plan: CapaDeCiudad, fuente: Fuente): Promise<CapaBajada> {
  if (fuente.acceso.tipo !== "servicio-mapa") throw new Error(`La fuente ${fuente.id} no es un servicio de mapas.`);
  const base = fuente.acceso.url.replace(/\/+$/, "");
  const apuntaAServicio = /\/(MapServer|FeatureServer)$/.test(base);
  if (apuntaAServicio && plan.subcapa === null) throw new Error(`La ficha ${fuente.id} apunta al servicio completo: el plan debe decir qué subcapa usar.`);
  const capaUrl = apuntaAServicio ? `${base}/${plan.subcapa}` : base;
  const info = (await pedirJson(`${capaUrl}?f=json`)) as { maxRecordCount?: number; advancedQueryCapabilities?: { supportsPagination?: boolean } };
  if (info.advancedQueryCapabilities?.supportsPagination === false) throw new Error("El servicio no pagina: no se puede bajar completo con mesura.");
  const pagina = Math.min(plan.pagina ?? 2000, info.maxRecordCount ?? 1000, 2000);
  const where = plan.filtro ?? "1=1";
  const total = ((await pedirJson(`${capaUrl}/query?where=${encodeURIComponent(where)}&returnCountOnly=true&f=json`)) as { count?: number }).count ?? null;

  // Una tabla sin formas se pide en el JSON propio del servicio (algunas no aceptan GeoJSON).
  const parametros = new URLSearchParams(
    plan.solo_atributos
      ? { where, outFields: plan.campos.join(","), returnGeometry: "false", orderByFields: "OBJECTID", f: "json" }
      : { where, outFields: plan.campos.join(","), outSR: "4326", returnGeometry: "true", geometryPrecision: "6", orderByFields: "OBJECTID", f: "geojson" },
  );
  if (plan.generalizar_m) parametros.set("maxAllowableOffset", String(plan.generalizar_m / 111_320));
  const consulta = `${capaUrl}/query?${parametros.toString()}`;

  const archivo = `capas/${plan.id}.ndjson`;
  const escritor = new Escritor(join(CARPETA_CIUDAD, archivo), plan);
  let ordenar = true;
  // Se avanza por lo que de verdad llegó, no por el tamaño pedido: si el servidor manda menos, no se salta nada.
  for (let desde = 0, vuelta = 0; ; vuelta++) {
    const p = new URLSearchParams(parametros);
    if (!ordenar) p.delete("orderByFields");
    p.set("resultOffset", String(desde));
    p.set("resultRecordCount", String(pagina));
    let lote = (await pedirJson(`${capaUrl}/query?${p.toString()}`)) as { features?: Feature[]; error?: { message?: string } };
    if (lote.error && ordenar && desde === 0) {
      // Algunas capas no tienen OBJECTID con ese nombre: se pagina sin ordenar.
      ordenar = false;
      p.delete("orderByFields");
      lote = (await pedirJson(`${capaUrl}/query?${p.toString()}`)) as typeof lote;
    }
    if (lote.error) throw new Error(`El servicio respondió con un error: ${lote.error.message ?? "sin detalle"}`);
    if (!Array.isArray(lote.features)) throw new Error("El servicio no devolvió elementos.");
    for (const f of lote.features) {
      const conAtributos = f as Feature & { attributes?: Record<string, unknown> };
      await escritor.escribir(conAtributos.attributes ? { geometry: null, properties: conAtributos.attributes } : f);
    }
    desde += lote.features.length;
    if (lote.features.length === 0 || (total !== null && desde >= total)) break;
    if (vuelta % 10 === 9) console.log(`   … ${escritor.elementos.toLocaleString("es-CO")}${total ? ` de ${total.toLocaleString("es-CO")}` : ""}`);
    await dormir(PAUSA_MS);
  }
  const sha256 = await escritor.cerrar();
  if (total !== null && escritor.elementos + escritor.sinGeometria !== total) {
    throw new Error(`Llegaron ${escritor.elementos + escritor.sinGeometria} de ${total} elementos: la capa quedó incompleta.`);
  }
  return capaBajada.parse({
    id: plan.id,
    fuente: fuente.id,
    nombre: plan.nombre,
    archivo,
    geometria: escritor.geometria ?? fuente.geometria,
    elementos: escritor.elementos,
    bytes: escritor.bytes,
    sha256,
    origen: { modo: "servicio", url: consulta, publicado: null, sha256_original: null, bytes_original: null },
    bajada: new Date().toISOString(),
    licencia: fuente.licencia.nombre,
    campos: plan.campos.map((c) => plan.renombrar?.[c] ?? c),
    campo_altura: plan.campo_altura,
    unidad_altura: plan.unidad_altura,
    sin_geometria: escritor.sinGeometria,
  });
}

const plan = planDeCiudad.parse(JSON.parse(await readFile(join(RAIZ, "catalogo", "ciudad.json"), "utf8")));
const { fuentes, errores } = await cargarCatalogo();
if (errores.length > 0) {
  console.error("El catálogo tiene problemas. Corre `npm run catalogo` y arréglalos primero.");
  process.exit(1);
}
await mkdir(join(CARPETA_CIUDAD, "capas"), { recursive: true });
console.log(`Copia de la ciudad en ${CARPETA_CIUDAD}`);

const anterior = await cargarManifiestoCiudad();
const capas = new Map<string, CapaBajada>((anterior?.capas ?? []).map((c) => [c.id, c]));
let fallas = 0;

async function guardarManifiesto(): Promise<void> {
  const m = manifiestoCiudad.parse({ version: 1, generado: new Date().toISOString(), capas: [...capas.values()].sort((a, b) => a.id.localeCompare(b.id)) });
  await writeFile(join(CARPETA_CIUDAD, "manifiesto.json"), `${JSON.stringify(m, null, 2)}\n`, "utf8");
}

for (const p of plan) {
  if (pedidas ? !pedidas.has(p.id) : capas.has(p.id)) continue;
  const fuente = fuentes.find((f) => f.id === p.fuente);
  if (!fuente) {
    console.error(`✗ ${p.id}: la fuente «${p.fuente}» no está en el catálogo.`);
    fallas += 1;
    continue;
  }
  console.log(`… ${p.id} desde ${fuente.entidad}`);
  try {
    const capa = p.modo === "archivo" ? await capaDesdeArchivo(p, fuente) : await capaDesdeServicio(p, fuente);
    capas.set(p.id, capa);
    await guardarManifiesto();
    console.log(`✓ ${p.id}: ${capa.elementos.toLocaleString("es-CO")} elementos, ${mb(capa.bytes)}${capa.sin_geometria ? ` (${capa.sin_geometria} sin geometría, no se guardaron)` : ""}`);
  } catch (error) {
    console.error(`✗ ${p.id}: ${error instanceof Error ? error.message : String(error)}`);
    fallas += 1;
  }
  await dormir(PAUSA_MS);
}

await guardarManifiesto();
console.log(`Copia de la ciudad: ${capas.size} capas, ${mb(await pesoDe(CARPETA_CIUDAD))} en disco.`);
if (fallas > 0) process.exit(1);
