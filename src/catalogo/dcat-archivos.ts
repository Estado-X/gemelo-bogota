import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { open, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

import { PMTiles, type RangeResponse, type Source } from "pmtiles";

import {
  ARCHIVO_AGENDA,
  ARCHIVO_CAPAS,
  ARCHIVO_EQUIPAMIENTOS,
  ARCHIVO_SERVICIOS,
  ARCHIVO_TESELAS,
  ARCHIVO_VERDE,
  CARPETA_CIUDAD_LIVIANA,
  CARPETA_COPIAS,
} from "../ciudad-liviana";
import { RAIZ } from "../datos";
import { REPO, SITIO, type ArchivoDelGemelo } from "./dcat";

/**
 * Lee del disco los archivos que produce el gemelo, para el catálogo DCAT-AP (`src/catalogo/dcat.ts`).
 * De cada uno toma lo que el propio archivo dice: de qué fichas sale, cuándo se generó, y su tamaño
 * y su huella. Nada se escribe a mano aquí, salvo el título y la descripción de los JSON, que no los traen.
 */

const CARPETA_RELIEVE = "muestras/relieve";
const numero = new Intl.NumberFormat("es-CO");

/** El día en Bogotá de una fecha ISO (un archivo generado a las 9 p. m. es de ese día, no del siguiente en UTC). */
export function diaEnBogota(iso: string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", dateStyle: "short" }).format(new Date(iso));
}

/** Lee un PMTiles del disco por pedazos, como lo haría el visor por la red. */
class ArchivoLocal implements Source {
  constructor(private readonly ruta: string) {}
  getKey(): string {
    return this.ruta;
  }
  async getBytes(desde: number, cuantos: number): Promise<RangeResponse> {
    const archivo = await open(this.ruta, "r");
    try {
      const pedazo = Buffer.alloc(cuantos);
      const { bytesRead } = await archivo.read(pedazo, 0, cuantos, desde);
      return { data: pedazo.buffer.slice(pedazo.byteOffset, pedazo.byteOffset + bytesRead) };
    } finally {
      await archivo.close();
    }
  }
}

async function huella(ruta: string): Promise<{ bytes: number; sha256: string }> {
  const hash = createHash("sha256");
  for await (const pedazo of createReadStream(ruta)) hash.update(pedazo as Buffer);
  return { bytes: (await stat(ruta)).size, sha256: hash.digest("hex") };
}

interface ConFuentes {
  generado?: string;
  fuentes?: { id?: string; fuente?: string }[];
}

const idsDe = (fuentes: ConFuentes["fuentes"], ruta: string): string[] => {
  const ids = (fuentes ?? []).map((f) => f.id ?? f.fuente ?? "");
  if (ids.length === 0 || ids.some((id) => id === "")) throw new Error(`${ruta} no dice de qué fuentes sale.`);
  return [...new Set(ids)];
};

async function mapa(archivo: string, id: string): Promise<ArchivoDelGemelo> {
  const ruta = `${CARPETA_CIUDAD_LIVIANA}/${archivo}`;
  const md = (await new PMTiles(new ArchivoLocal(join(RAIZ, ruta))).getMetadata()) as ConFuentes & {
    name?: string;
    description?: string;
    attribution?: string;
  };
  if (!md.name || !md.description || !md.generado) throw new Error(`${ruta} no trae nombre, descripción o fecha en sus metadatos.`);
  return {
    id,
    titulo: md.name,
    descripcion: `${md.description}${md.attribution ? ` Fuentes: ${md.attribution}.` : ""} Teselas vectoriales en un solo archivo PMTiles, que se lee por pedazos.`,
    ruta,
    url: `${SITIO}datos/${archivo}`,
    carpeta: `${REPO}/tree/main/${CARPETA_CIUDAD_LIVIANA}`,
    formato: "OCTET",
    especificacion: "https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md",
    fuentes: idsDe(md.fuentes, ruta),
    generado: diaEnBogota(md.generado),
    frecuencia: "irregular",
    ...(await huella(join(RAIZ, ruta))),
    aviso_licencia: null,
  };
}

async function lugares(archivo: string, id: string, titulo: string, describir: (n: number) => string): Promise<ArchivoDelGemelo> {
  const ruta = `${CARPETA_CIUDAD_LIVIANA}/${archivo}`;
  const json = JSON.parse(await readFile(join(RAIZ, ruta), "utf8")) as ConFuentes & { equipamientos?: unknown[] };
  if (!json.generado) throw new Error(`${ruta} no dice cuándo se generó.`);
  return {
    id,
    titulo,
    descripcion: describir(json.equipamientos?.length ?? 0),
    ruta,
    url: `${SITIO}datos/${archivo}`,
    carpeta: `${REPO}/tree/main/${CARPETA_CIUDAD_LIVIANA}`,
    formato: "JSON",
    especificacion: null,
    fuentes: idsDe(json.fuentes, ruta),
    generado: diaEnBogota(json.generado),
    frecuencia: "irregular",
    ...(await huella(join(RAIZ, ruta))),
    aviso_licencia: null,
  };
}

async function relieve(): Promise<ArchivoDelGemelo> {
  const ruta = `${CARPETA_RELIEVE}/indice.json`;
  const indice = JSON.parse(await readFile(join(RAIZ, ruta), "utf8")) as {
    fuente?: string;
    generado?: string;
    altura_de_referencia_m?: number;
    teselas?: unknown[];
  };
  if (!indice.fuente || !indice.generado) throw new Error(`${ruta} no dice su fuente o su fecha.`);
  const referencia = indice.altura_de_referencia_m === undefined ? "" : `, con la altura relativa a la sabana (${numero.format(indice.altura_de_referencia_m)} m)`;
  return {
    id: "relieve",
    titulo: "Relieve de los cerros de Bogotá",
    descripcion:
      `El relieve de los cerros que se ven desde la ciudad, en ${numero.format(indice.teselas?.length ?? 0)} teselas terrain-RGB en PNG${referencia}. ` +
      "La dirección de descarga es el índice (indice.json): dice la caja, la codificación, los límites y la huella de cada tesela, que está en relieve/{z}/{x}/{y}.png. " +
      "Donde el modelo del Distrito no tiene dato (los municipios vecinos) se repite la altura de la ladera más cercana, solo para que el relieve no se corte: no es una medición.",
    ruta,
    url: `${SITIO}relieve/indice.json`,
    carpeta: `${REPO}/tree/main/${CARPETA_RELIEVE}`,
    formato: "PNG",
    especificacion: null,
    fuentes: [indice.fuente],
    generado: diaEnBogota(indice.generado),
    frecuencia: "irregular",
    bytes: null,
    sha256: null,
    aviso_licencia: null,
  };
}

async function agenda(): Promise<ArchivoDelGemelo> {
  const ruta = `${CARPETA_COPIAS}/${ARCHIVO_AGENDA}`;
  const copia = JSON.parse(await readFile(join(RAIZ, ruta), "utf8")) as { origen?: { fuente?: string; nota?: string } };
  if (!copia.origen?.fuente) throw new Error(`${ruta} no dice de qué fuente es copia.`);
  return {
    id: "agenda-cultural",
    titulo: "Agenda cultural de Bogotá · copia diaria",
    descripcion:
      "Los eventos de la agenda cultural que publica bogota.gov.co, copiados una vez al día (a las 5:30 a. m. de Bogotá), con su página y, si se pudo, su lugar en el mapa. " +
      (copia.origen.nota ?? "Es una copia, no un dato en vivo."),
    ruta,
    url: `${SITIO}copias/${ARCHIVO_AGENDA}`,
    carpeta: `${REPO}/tree/main/${CARPETA_COPIAS}`,
    formato: "JSON",
    especificacion: null,
    fuentes: [copia.origen.fuente],
    // Cambia cada día: su fecha, su tamaño y su huella no se fijan en el catálogo.
    generado: null,
    frecuencia: "diaria",
    bytes: null,
    sha256: null,
    aviso_licencia: "bogota.gov.co no declara licencia para la agenda: cada evento enlaza a su página. Hay que confirmarla antes de reutilizar la copia.",
  };
}

/** Los siete archivos que produce el gemelo, en el orden en que los presenta el catálogo. */
export async function leerArchivosDelGemelo(): Promise<ArchivoDelGemelo[]> {
  return [
    await mapa(ARCHIVO_TESELAS, "construcciones"),
    await mapa(ARCHIVO_VERDE, "verde"),
    await mapa(ARCHIVO_CAPAS, "capas"),
    await lugares(
      ARCHIVO_EQUIPAMIENTOS,
      "lugares",
      "Bogotá: lugares de educación, salud, seguridad y emergencias, movilidad y cultura",
      (n) =>
        `${numero.format(n)} lugares con su nombre oficial, su tipo, su construcción y su manzana catastral, y su dirección revisada contra las placas domiciliarias de Catastro (cada una dice cómo quedó). Coordenadas en grados (WGS 84). Sin teléfonos ni correos.`,
    ),
    await lugares(
      ARCHIVO_SERVICIOS,
      "servicios",
      "Bogotá: urgencias, puntos de vacunación y wifi gratis",
      (n) =>
        `${numero.format(n)} puntos de servicio con su nombre y su tipo, y la dirección como la publica la fuente, sin revisar contra Catastro. Coordenadas en grados (WGS 84). Sin teléfonos ni correos.`,
    ),
    await relieve(),
    await agenda(),
  ];
}
