/**
 * Consultas sobre los lugares de toda Bogotá (`muestras/toda-bogota/equipamientos.json`, contrato en
 * `src/ciudad-liviana.ts`). Las usa «Pregúntale a Bogotá» (`mcp/servidor.ts`): funciones puras, sin red.
 */
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { ARCHIVO_EQUIPAMIENTOS, ARCHIVO_SERVICIOS, CARPETA_CIUDAD_LIVIANA, SUBTIPOS, type ArchivoEquipamientos, type Equipamiento, type IdCategoriaLiviana, type Subtipo } from "./ciudad-liviana";
import { RAIZ } from "./datos";

export const NOMBRE_BLOQUE: Record<IdCategoriaLiviana, string> = {
  educacion: "Educación",
  salud: "Salud",
  seguridad: "Seguridad y emergencias",
  movilidad: "Movilidad",
  cultura: "Cultura",
  servicios: "Servicios",
};

export const NOMBRE_SUBTIPO: Record<Subtipo, string> = {
  colegio: "Colegio",
  ips: "Institución de salud (IPS)",
  policia: "Estación de policía",
  cai: "CAI",
  bomberos: "Estación de bomberos",
  cultural: "Equipamiento cultural",
  transmilenio: "Estación de TransMilenio",
  metro: "Estación del metro",
  urgencias: "Servicio de urgencias",
  vacunacion: "Punto de vacunación",
  wifi: "Wifi gratis",
};

export const BLOQUES = Object.keys(SUBTIPOS) as IdCategoriaLiviana[];
export const TODOS_LOS_SUBTIPOS = Object.values(SUBTIPOS).flat() as Subtipo[];

/** Lo que dice la revisión de la dirección, en palabras. */
export const TEXTO_REVISION = {
  casa: "Dirección revisada con Catastro: casa con una placa del mismo lote o a 30 m o menos.",
  "no-casa": "La fuente trae esta dirección, pero ninguna placa de Catastro cercana dice lo mismo.",
  "sin-dato": "La fuente no trae dirección.",
  "sin-revisar": "Dirección como la publica la fuente; no se revisó con las placas de Catastro.",
  "solo-catastro": "La fuente no publica la dirección: es la placa de Catastro del predio (la del lote de su construcción, o la más cercana a 30 m o menos).",
} as const;

let leido: Promise<ArchivoEquipamientos> | null = null;

/** Lee el archivo una vez por proceso, junto con `servicios.json` (v1.3) si está al lado. */
export function cargarLugares(ruta = join(RAIZ, CARPETA_CIUDAD_LIVIANA, ARCHIVO_EQUIPAMIENTOS)): Promise<ArchivoEquipamientos> {
  leido ??= Promise.all([
    readFile(ruta, "utf8").then((t) => JSON.parse(t) as ArchivoEquipamientos),
    readFile(join(dirname(ruta), ARCHIVO_SERVICIOS), "utf8").then((t) => JSON.parse(t) as ArchivoEquipamientos, () => null),
  ]).then(([a, s]) => (s ? { ...a, fuentes: [...a.fuentes, ...s.fuentes], equipamientos: [...a.equipamientos, ...s.equipamientos] } : a));
  leido.catch(() => (leido = null));
  return leido;
}

const sinTildes = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Distancia en metros entre dos puntos (fórmula del haversine). */
export function metrosEntre(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const r = 6_371_008.8;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

export interface Filtro {
  texto?: string;
  bloque?: IdCategoriaLiviana;
  subtipo?: Subtipo;
}

export function filtrar(lista: readonly Equipamiento[], f: Filtro): Equipamiento[] {
  const palabras = sinTildes(f.texto ?? "")
    .split(/\s+/)
    .filter((p) => p.length > 1);
  return lista.filter((e) => {
    if (f.bloque && e.categoria !== f.bloque) return false;
    if (f.subtipo && e.subtipo !== f.subtipo) return false;
    if (palabras.length === 0) return true;
    const pajar = sinTildes([e.nombre, e.tipo ?? "", e.direccion_fuente ?? "", e.direccion_catastro ?? ""].join(" "));
    return palabras.every((p) => pajar.includes(p));
  });
}

export function enManzana(lista: readonly Equipamiento[], manzana: string): Equipamiento[] {
  const m = manzana.trim();
  return lista.filter((e) => e.manzana === m);
}

export function cerca(lista: readonly Equipamiento[], lon: number, lat: number, radio: number): (Equipamiento & { metros: number })[] {
  return lista
    .map((e) => ({ ...e, metros: Math.round(metrosEntre(lon, lat, e.lon, e.lat)) }))
    .filter((e) => e.metros <= radio)
    .sort((a, b) => a.metros - b.metros);
}

/** Cómo se le cuenta un lugar a un asistente: con su bloque, su tipo, su dirección y de dónde sale. */
export function ficha(e: Equipamiento, archivo: ArchivoEquipamientos) {
  const f = archivo.fuentes.find((x) => x.id === e.fuente);
  return {
    id: e.id,
    nombre: e.nombre,
    bloque: NOMBRE_BLOQUE[e.categoria],
    tipo: NOMBRE_SUBTIPO[e.subtipo],
    tipo_segun_la_fuente: e.tipo,
    lon: e.lon,
    lat: e.lat,
    manzana: e.manzana,
    direccion: e.direccion_catastro ?? e.direccion_fuente,
    direccion_de_la_fuente: e.direccion_fuente,
    revision_de_la_direccion: TEXTO_REVISION[e.revision],
    en_el_mapa: e.como === "adentro" ? "Dentro de su construcción." : e.como === "a-30-m" ? "Pegado a la construcción más cercana, a 30 m o menos." : "Suelto: no cae en ninguna construcción.",
    fuente: f ? `${f.nombre} · ${f.licencia} · bajada el ${f.bajada}` : e.fuente,
  };
}

/** Cuántos lugares hay por bloque y por tipo, y cómo quedaron sus direcciones. */
export function resumen(archivo: ArchivoEquipamientos) {
  return BLOQUES.map((b) => {
    const del = archivo.equipamientos.filter((e) => e.categoria === b);
    return {
      bloque: b,
      nombre: NOMBRE_BLOQUE[b],
      lugares: del.length,
      tipos: (SUBTIPOS[b] as readonly Subtipo[]).map((s) => {
        const de = del.filter((e) => e.subtipo === s);
        return {
          tipo: s,
          nombre: NOMBRE_SUBTIPO[s],
          lugares: de.length,
          direcciones: { casan: de.filter((e) => e.revision === "casa").length, no_casan: de.filter((e) => e.revision === "no-casa").length, solo_catastro: de.filter((e) => e.revision === "solo-catastro").length, sin_dato: de.filter((e) => e.revision === "sin-dato").length },
        };
      }),
    };
  });
}
