/**
 * Lo en vivo (v1.3): se lee al momento desde el navegador de quien mira, directo de la fuente oficial, y nunca se
 * guarda (ni en el navegador ni en el enlace). Cada fuente tiene su ficha en `catalogo/fuentes/`:
 *
 *  - Lluvia y quebradas: los sensores del Sistema de Alerta de Bogotá (IDIGER), `idiger-sab-sensores`. La lluvia
 *    por minuto tiene licencia no comercial (CC BY-NC 4.0): se muestra y no se guarda.
 *  - Obras y cierres: los planes de manejo de tránsito vigentes y los desvíos por obra (Secretaría de Movilidad),
 *    `sdm-pmt-vigentes` y `sdm-desvios-obra`. Se pide toda la ciudad, aligerada: así el servidor no sabe dónde
 *    estás; lo cercano se calcula en tu teléfono.
 *  - Bicicletas compartidas: el GBFS del sistema, `tembici-bicis-compartidas`.
 *
 * Aquí solo se piden y se leen los datos (funciones puras para leer, probadas en `pruebas/visor.test.ts`). Lo
 * que se muestra lo arma `principal.ts`.
 */

export const URL_SAB = "https://app.sab.gov.co/sab/ServletTipoSensores";
export const TIPO_LLUVIA = 5;
export const TIPO_NIVEL = 3;
export const URL_PMT = "https://sig.simur.gov.co/arcgis/rest/services/PMT/PMT_Publicacion_Vigentes_Externos/FeatureServer";
export const CAPAS_PMT = [
  { capa: 2, que: "Obra de infraestructura" },
  { capa: 3, que: "Obra de servicios públicos" },
] as const;
export const URL_DESVIOS = "https://sig.simur.gov.co/arcgis/rest/services/PMT/Desvios_Por_Obra/FeatureServer/0";
export const URL_BICIS = "https://bogota.publicbikesystem.net/customer/gbfs/v2/en";

export interface Punto {
  lon: number;
  lat: number;
}

// ───────────────────────────── Lluvia y quebradas (SAB) ─────────────────────────────

export interface SensorSab extends Punto {
  estacion: string;
  localidad: string | null;
  /** Lluvia: lo que lleva el día, en mm. Nivel: null. */
  acumuladoDia: number | null;
  /** La última lectura: mm en el último intervalo (lluvia) o metros (nivel). */
  lectura: number | null;
  /** Cuándo fue la lectura (milisegundos), o null si no hay. Viene en hora de Bogotá. */
  cuando: number | null;
  /** Nivel: el río o la quebrada (`TITULO`). */
  cauce: string | null;
}

/** Bogotá va en UTC−5 todo el año: «2026-12-10 21:23:00.0» → milisegundos. */
export function horaDeBogota(texto: unknown): number | null {
  if (typeof texto !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(texto.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]) + 5, Number(m[5]), Number(m[6] ?? 0));
}

const numero = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim() : null);

/**
 * Lee la respuesta del SAB. A veces trae algo antes del JSON (por ejemplo, «null» y un salto de línea): se
 * descarta lo que vaya antes del primer «{».
 */
export function leerSab(cuerpo: string): SensorSab[] {
  const inicio = cuerpo.indexOf("{");
  if (inicio < 0) return [];
  const datos = JSON.parse(cuerpo.slice(inicio)) as { TipoSensores?: Record<string, unknown>[] };
  const sensores: SensorSab[] = [];
  for (const s of datos.TipoSensores ?? []) {
    const lon = numero(s["LONGITUD"]);
    const lat = numero(s["LATITUD"]);
    if (lon === null || lat === null || s["VISIBLE"] === 0) continue;
    sensores.push({
      lon,
      lat,
      estacion: texto(s["ESTACION"]) ?? "Sin nombre",
      localidad: texto(s["LOCALIDAD"]),
      acumuladoDia: numero(s["ACUMULADODIA"]),
      lectura: numero(s["VALORLECTURA"]),
      cuando: horaDeBogota(s["FECHALECTURA"]),
      cauce: texto(s["TITULO"]),
    });
  }
  return sensores;
}

/** La clasificación oficial de la lluvia del día del SAB (mm acumulados en el día). */
export function clasificarLluvia(mm: number): "sin lluvia" | "baja" | "moderada" | "alta" | "muy alta" {
  if (mm <= 0) return "sin lluvia";
  if (mm <= 10) return "baja";
  if (mm <= 30) return "moderada";
  if (mm <= 50) return "alta";
  return "muy alta";
}

/** Una lectura de más de una hora no se presenta como actual. */
export const SAB_VIEJO_MS = 60 * 60 * 1000;

// ───────────────────────────── Obras y cierres (SDM) ─────────────────────────────

export interface Obra {
  que: string;
  /** Desde dónde hasta dónde, como lo escribe la Secretaría («KR 7A AV CARACAS» a «KR 7A CL 52 SUR»). */
  desde: string | null;
  hasta: string | null;
  inicio: number | null;
  fin: number | null;
  /** Horario de cierre en texto («22:00-05:00», «24 HORAS»), o null. */
  cierre: string | null;
  /** «Cerrado» u otro estado, si lo trae. */
  estado: string | null;
  localidad: string | null;
  /** La línea, en [lon, lat]. */
  linea: [number, number][];
}

/** Las líneas de una geometría GeoJSON (LineString o MultiLineString), en una sola lista de tramos. */
function tramos(g: { type?: string; coordinates?: unknown } | null | undefined): [number, number][][] {
  if (!g) return [];
  if (g.type === "LineString") return [g.coordinates as [number, number][]];
  if (g.type === "MultiLineString") return g.coordinates as [number, number][][];
  return [];
}

/** Lee una página GeoJSON de la capa de planes de manejo de tránsito. */
export function leerObras(geojson: { features?: { properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }[] }, que: string): Obra[] {
  const obras: Obra[] = [];
  for (const f of geojson.features ?? []) {
    const p = f.properties ?? {};
    for (const linea of tramos(f.geometry)) {
      if (linea.length < 2) continue;
      obras.push({ que, desde: texto(p["DINI"]), hasta: texto(p["DFIN"]), inicio: numero(p["FINI"]), fin: numero(p["FFIN"]), cierre: texto(p["HCIE"]), estado: texto(p["ESTADO_VIA"]), localidad: texto(p["LOCA"]), linea });
    }
  }
  return obras;
}

/** Lee una página GeoJSON de los desvíos por obra. */
export function leerDesvios(geojson: { features?: { properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }[] }): Obra[] {
  const desvios: Obra[] = [];
  for (const f of geojson.features ?? []) {
    const p = f.properties ?? {};
    const cambia = texto(p["CAMBIO_SENTIDO_VIAL"]);
    for (const linea of tramos(f.geometry)) {
      if (linea.length < 2) continue;
      const sentido = texto(p["DESVIO"]);
      desvios.push({ que: "Desvío por obra", desde: sentido ? `sentido ${sentido}` : null, hasta: null, inicio: numero(p["FECHA_INICIO"]), fin: numero(p["FECHA_FIN"]), cierre: null, estado: cambia && /^s/i.test(cambia) ? "Cambia el sentido de la vía" : null, localidad: null, linea });
    }
  }
  return desvios;
}

/** Vigente hoy: empezó y no ha terminado. Sin fechas, cuenta como vigente (la capa es de vigentes). */
export function vigente(o: Obra, ahora: number): boolean {
  return (o.inicio === null || o.inicio <= ahora) && (o.fin === null || o.fin >= ahora - 24 * 3600 * 1000);
}

// ───────────────────────────── Bicicletas compartidas (GBFS) ─────────────────────────────

export interface EstacionBici extends Punto {
  nombre: string;
  direccion: string | null;
  bicis: number;
  electricas: number | null;
  puestos: number;
  enServicio: boolean;
}

/** Junta la información fija de las estaciones con su estado del momento. */
export function leerBicis(info: { data?: { stations?: Record<string, unknown>[] } }, estado: { data?: { stations?: Record<string, unknown>[] } }): EstacionBici[] {
  const ahora = new Map<string, Record<string, unknown>>();
  for (const s of estado.data?.stations ?? []) ahora.set(String(s["station_id"]), s);
  const estaciones: EstacionBici[] = [];
  for (const s of info.data?.stations ?? []) {
    const lon = numero(s["lon"]);
    const lat = numero(s["lat"]);
    const e = ahora.get(String(s["station_id"]));
    if (lon === null || lat === null || !e) continue;
    const tipos = e["vehicle_types_available"] as { vehicle_type_id?: string; count?: number }[] | undefined;
    const electricas = Array.isArray(tipos) ? tipos.filter((t) => /^E/.test(String(t.vehicle_type_id ?? ""))).reduce((n, t) => n + (t.count ?? 0), 0) : null;
    estaciones.push({
      lon,
      lat,
      nombre: texto(s["name"]) ?? "Estación",
      direccion: texto(s["address"]),
      bicis: numero(e["num_bikes_available"]) ?? 0,
      electricas: numero(e["num_ebikes_available"]) ?? electricas,
      puestos: numero(e["num_docks_available"]) ?? 0,
      enServicio: e["is_renting"] === true || e["is_renting"] === 1,
    });
  }
  return estaciones;
}

// ───────────────────────────── Cerca de ti ─────────────────────────────

const R = 6_371_008.8;
const rad = Math.PI / 180;

function metros(a: Punto, b: Punto): number {
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Lo más cercano a un punto, con su distancia, del más cercano al más lejano. */
export function masCercanos<T extends Punto>(desde: Punto, lista: readonly T[], cuantos: number, radio = Infinity): (T & { metros: number })[] {
  return lista
    .map((x) => ({ ...x, metros: metros(desde, x) }))
    .filter((x) => x.metros <= radio)
    .sort((a, b) => a.metros - b.metros)
    .slice(0, cuantos);
}

/** La distancia de un punto a una línea, en metros (aproximada a escala de barrio: plano local). */
export function metrosALinea(p: Punto, linea: readonly [number, number][]): number {
  const kx = Math.cos(p.lat * rad) * R * rad;
  const ky = R * rad;
  let min = Infinity;
  for (let i = 1; i < linea.length; i++) {
    const [ax, ay] = [(linea[i - 1]![0] - p.lon) * kx, (linea[i - 1]![1] - p.lat) * ky];
    const [bx, by] = [(linea[i]![0] - p.lon) * kx, (linea[i]![1] - p.lat) * ky];
    const dx = bx - ax;
    const dy = by - ay;
    const largo = dx * dx + dy * dy;
    const t = largo > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / largo)) : 0;
    min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return min;
}

/** Las obras más cercanas a un punto, dentro de un radio. */
export function obrasCerca(desde: Punto, obras: readonly Obra[], radio: number, cuantas: number): (Obra & { metros: number })[] {
  return obras
    .map((o) => ({ ...o, metros: metrosALinea(desde, o.linea) }))
    .filter((o) => o.metros <= radio)
    .sort((a, b) => a.metros - b.metros)
    .slice(0, cuantas);
}

// ───────────────────────────── Pedir ─────────────────────────────

async function textoLatino(url: string): Promise<string> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`${r.status}`);
  // El SAB declara UTF-8, pero a veces manda Latin-1 (los nombres salen «R?o Bogot?»): se lee como UTF-8 y, si
  // no lo es, como windows-1252.
  return decodificar(await r.arrayBuffer());
}

/** UTF-8 si lo es; si no, windows-1252 (Latin-1). */
export function decodificar(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export async function pedirSab(tipo: number): Promise<SensorSab[]> {
  return leerSab(await textoLatino(`${URL_SAB}?idtiposensor=${tipo}`));
}

/** Pide una capa de ArcGIS en GeoJSON, por páginas, aligerada (sin detalle que no se ve a escala de barrio). */
async function paginas(url: string, where: string, campos: string): Promise<{ features?: { properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }[] }[]> {
  type Pagina = { features?: { properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }[] };
  const todas: Pagina[] = [];
  for (let desde = 0; desde < 20_000; desde += 2000) {
    const q = new URLSearchParams({ where, outFields: campos, outSR: "4326", maxAllowableOffset: "0.00003", geometryPrecision: "5", resultOffset: String(desde), resultRecordCount: "2000", f: "geojson" });
    const r = await fetch(`${url}/query?${q}`, { cache: "no-store" });
    if (!r.ok) throw new Error(`${r.status}`);
    const pagina = (await r.json()) as { features?: unknown[]; properties?: { exceededTransferLimit?: boolean }; exceededTransferLimit?: boolean; error?: unknown };
    if (pagina.error) throw new Error("La capa respondió con un error.");
    todas.push(pagina as Pagina);
    const mas = pagina.exceededTransferLimit === true || pagina.properties?.exceededTransferLimit === true;
    if (!mas && (pagina.features?.length ?? 0) < 2000) break;
  }
  return todas;
}

export async function pedirObras(): Promise<Obra[]> {
  const obras: Obra[] = [];
  const campos = "DINI,DFIN,FINI,FFIN,HCIE,ESTADO_VIA,LOCA";
  const capas = await Promise.all(CAPAS_PMT.map((c) => paginas(`${URL_PMT}/${c.capa}`, "FFIN >= CURRENT_DATE AND FINI <= CURRENT_DATE", campos).then((p) => p.flatMap((g) => leerObras(g, c.que)))));
  for (const c of capas) obras.push(...c);
  const desvios = await paginas(URL_DESVIOS, "FECHA_FIN >= CURRENT_DATE AND FECHA_INICIO <= CURRENT_DATE", "DESVIO,FECHA_INICIO,FECHA_FIN,CAMBIO_SENTIDO_VIAL").catch(() => []);
  obras.push(...desvios.flatMap((g) => leerDesvios(g)));
  return obras;
}

export async function pedirBicis(): Promise<{ estaciones: EstacionBici[]; cuando: number | null }> {
  const [infoR, estadoR] = await Promise.all([fetch(`${URL_BICIS}/station_information.json`, { cache: "no-store" }), fetch(`${URL_BICIS}/station_status.json`, { cache: "no-store" })]);
  if (!infoR.ok || !estadoR.ok) throw new Error("GBFS");
  const info = (await infoR.json()) as Parameters<typeof leerBicis>[0];
  const estado = (await estadoR.json()) as Parameters<typeof leerBicis>[1] & { last_updated?: number };
  return { estaciones: leerBicis(info, estado), cuando: typeof estado.last_updated === "number" ? estado.last_updated * 1000 : null };
}
