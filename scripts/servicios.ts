/**
 * `npm run servicios`: arma `muestras/toda-bogota/servicios.json` (contrato v1.3 en `src/ciudad-liviana.ts`) con tres
 * capas de puntos que se piden directo a los servicios de mapas de las entidades, sin la copia de la ciudad:
 *
 *  - Urgencias: las IPS con servicio de urgencias (Secretaría Distrital de Salud).
 *  - Vacunación: las IPS con servicio de vacunación (Secretaría Distrital de Salud, en el servidor de IDECA).
 *  - Wifi gratis: los puntos de conectividad pública gratuita (Secretaría General).
 *
 * Solo se piden el nombre, la dirección y el tipo: nunca teléfonos ni correos, aunque las capas los traigan.
 * Son pocas peticiones (una por capa, por páginas de 1.000) y livianas. Los lugares van sueltos: sin construcción,
 * sin manzana y con la dirección sin revisar contra las placas de Catastro.
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { ARCHIVO_SERVICIOS, CARPETA_CIUDAD_LIVIANA, ID_SERVICIOS, type ArchivoEquipamientos, type Equipamiento, type IdCategoriaLiviana, type Subtipo } from "../src/ciudad-liviana";
import { RAIZ } from "../src/datos";

interface Capa {
  fuente: string;
  nombre: string;
  licencia: string;
  categoria: IdCategoriaLiviana;
  subtipo: Subtipo;
  url: string;
  campos: string[];
  /** Cómo se lee cada lugar de los atributos de la capa. */
  leer: (a: Record<string, unknown>) => { nombre: string | null; tipo: string | null; direccion: string | null };
}

const texto = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t.length > 0 ? t : null;
};

/** Cada tipo de equipamiento de la capa de conectividad, según el dominio del campo en el servicio. */
let tiposDeConectividad: Map<number, string> = new Map();

const CAPAS: Capa[] = [
  {
    fuente: "sds-ips-urgencias",
    nombre: "Instituciones de salud con servicios de urgencias",
    licencia: "Creative Commons Atribución 4.0",
    categoria: "salud",
    subtipo: "urgencias",
    url: "https://services2.arcgis.com/gbSgj4rkRPxvGhp6/arcgis/rest/services/IPS_servicios_de_urgencias/FeatureServer/0",
    campos: ["sede_nombr", "direccion", "Naturaleza", "Complejida"],
    leer: (a) => ({
      nombre: texto(a["sede_nombr"]),
      tipo: [texto(a["Naturaleza"]), texto(a["Complejida"]) ? `complejidad ${String(a["Complejida"]).toLowerCase()}` : null].filter(Boolean).join(" · ") || null,
      direccion: texto(a["direccion"]),
    }),
  },
  {
    fuente: "sds-ips-vacunacion",
    nombre: "Instituciones prestadoras de salud con servicio de vacunación",
    licencia: "Creative Commons Atribución 4.0",
    categoria: "salud",
    subtipo: "vacunacion",
    url: "https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/salud/puntosdevacunacion/MapServer/1",
    campos: ["NOMBRE_DE_", "DIRECCIÓN", "TIPO_DE_PR"],
    leer: (a) => ({ nombre: texto(a["NOMBRE_DE_"]), tipo: texto(a["TIPO_DE_PR"]), direccion: texto(a["DIRECCIÓN"]) }),
  },
  {
    fuente: "sg-wifi-gratis",
    nombre: "Conectividad pública gratuita a internet",
    licencia: "Creative Commons Atribución 4.0",
    categoria: "servicios",
    subtipo: "wifi",
    url: "https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/serviciospublicos/conectividad/MapServer/0",
    campos: ["CONNOMBRE", "CONEQUIPAMIENTO", "CONTIPOEQUIPAMIENTO", "CONDIRECCION"],
    leer: (a) => ({
      nombre: texto(a["CONNOMBRE"]),
      tipo: texto(a["CONEQUIPAMIENTO"]) ?? (typeof a["CONTIPOEQUIPAMIENTO"] === "number" ? (tiposDeConectividad.get(a["CONTIPOEQUIPAMIENTO"]) ?? null) : null),
      direccion: texto(a["CONDIRECCION"]),
    }),
  },
];

const PAGINA = 1000;
const AGENTE = "GemeloDeBogota/1.3 (+https://github.com/Estado-X/gemelo-bogota)";

async function pedir(url: string): Promise<Record<string, unknown>> {
  const r = await fetch(url, { headers: { "User-Agent": AGENTE } });
  if (!r.ok) throw new Error(`${url} respondió ${r.status}`);
  const d = (await r.json()) as Record<string, unknown>;
  if (d["error"]) throw new Error(`${url} respondió con un error: ${JSON.stringify(d["error"])}`);
  return d;
}

async function lugaresDe(capa: Capa): Promise<{ attributes: Record<string, unknown>; geometry?: { x: number; y: number } }[]> {
  const todos: { attributes: Record<string, unknown>; geometry?: { x: number; y: number } }[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const q = new URLSearchParams({ where: "1=1", outFields: capa.campos.join(","), returnGeometry: "true", outSR: "4326", resultOffset: String(desde), resultRecordCount: String(PAGINA), f: "json" });
    const d = await pedir(`${capa.url}/query?${q}`);
    const lote = (d["features"] ?? []) as typeof todos;
    todos.push(...lote);
    if (lote.length < PAGINA && d["exceededTransferLimit"] !== true) break;
    await new Promise((listo) => setTimeout(listo, 500));
  }
  return todos;
}

/** Bogotá en grande (urbano y rural): fuera de esta caja un punto está mal ubicado y no entra. */
const CAJA_BOGOTA = { oeste: -74.45, sur: 3.7, este: -73.98, norte: 4.84 };

async function main(): Promise<void> {
  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Bogota" });
  const equipamientos: Equipamiento[] = [];
  const fuentes: ArchivoEquipamientos["fuentes"] = [];
  let id = ID_SERVICIOS;

  // El dominio del tipo de conectividad, para nombrar el tipo cuando el texto no viene.
  const ficha = await pedir(`${CAPAS[2]!.url}?f=json`);
  const campo = ((ficha["fields"] ?? []) as { name: string; domain?: { codedValues?: { code: number; name: string }[] } }[]).find((f) => f.name === "CONTIPOEQUIPAMIENTO");
  tiposDeConectividad = new Map((campo?.domain?.codedValues ?? []).map((v) => [v.code, v.name]));

  for (const capa of CAPAS) {
    const crudos = await lugaresDe(capa);
    let fuera = 0;
    let sinNombre = 0;
    for (const f of crudos) {
      const lon = f.geometry?.x;
      const lat = f.geometry?.y;
      if (typeof lon !== "number" || typeof lat !== "number" || lon < CAJA_BOGOTA.oeste || lon > CAJA_BOGOTA.este || lat < CAJA_BOGOTA.sur || lat > CAJA_BOGOTA.norte) {
        fuera += 1;
        continue;
      }
      const l = capa.leer(f.attributes);
      if (!l.nombre) {
        sinNombre += 1;
        continue;
      }
      equipamientos.push({
        id: id++,
        categoria: capa.categoria,
        subtipo: capa.subtipo,
        nombre: l.nombre,
        tipo: l.tipo,
        fuente: capa.fuente,
        lon: Math.round(lon * 1e6) / 1e6,
        lat: Math.round(lat * 1e6) / 1e6,
        edificio: null,
        como: "suelto",
        manzana: null,
        direccion_fuente: l.direccion,
        direccion_catastro: null,
        revision: l.direccion ? "sin-revisar" : "sin-dato",
      });
    }
    fuentes.push({ id: capa.fuente, nombre: capa.nombre, bajada: hoy, licencia: capa.licencia, url: capa.url });
    console.log(`${capa.nombre}: ${crudos.length} en la capa, ${crudos.length - fuera - sinNombre} entran${fuera ? `, ${fuera} sin punto o fuera de Bogotá` : ""}${sinNombre ? `, ${sinNombre} sin nombre` : ""}.`);
  }

  const archivo: ArchivoEquipamientos = { version: 2, generado: new Date().toISOString(), fuentes, equipamientos };
  const ruta = join(RAIZ, CARPETA_CIUDAD_LIVIANA, ARCHIVO_SERVICIOS);
  await writeFile(ruta, `{"version":2,"generado":${JSON.stringify(archivo.generado)},"fuentes":${JSON.stringify(fuentes)},"equipamientos":[\n${equipamientos.map((e) => JSON.stringify(e)).join(",\n")}\n]}\n`);
  console.log(`Listo: ${equipamientos.length} lugares en ${ruta}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
