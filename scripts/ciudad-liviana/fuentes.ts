/**
 * La procedencia de cada archivo de la ciudad liviana: por cada capa de la copia de la ciudad que usa, su ficha del
 * catálogo, el día en que se bajó, su licencia y de dónde salió. Es la forma de `ArchivoEquipamientos.fuentes`, que los
 * tres PMTiles repiten en sus metadatos (contrato v1.1 en `src/ciudad-liviana.ts`).
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { CapaBajada } from "../../src/ciudad/esquema";
import type { ArchivoEquipamientos } from "../../src/ciudad-liviana";
import { RAIZ } from "../../src/datos";

export type FuenteDeArchivo = ArchivoEquipamientos["fuentes"][number];

/** La ficha del catálogo, solo con lo que se usa aquí. */
export async function leerFicha(id: string): Promise<{ nombre: string; licencia: { nombre: string } }> {
  return JSON.parse(await readFile(join(RAIZ, "catalogo", "fuentes", `${id}.json`), "utf8")) as { nombre: string; licencia: { nombre: string } };
}

/**
 * La fuente de una capa de la copia de la ciudad: el nombre de su ficha, el día en que se bajó, la licencia con que
 * se bajó y la dirección del servicio o del archivo (sin la consulta).
 */
export async function fuenteDeCapa(capa: CapaBajada): Promise<FuenteDeArchivo> {
  const ficha = await leerFicha(capa.fuente);
  return { id: capa.fuente, nombre: ficha.nombre, bajada: capa.bajada.slice(0, 10), licencia: capa.licencia, url: capa.origen.url.split("/query")[0]! };
}

/** Las fuentes de varias capas, sin repetir fichas, en el orden en que llegan. */
export async function fuentesDeCapas(capas: readonly CapaBajada[]): Promise<FuenteDeArchivo[]> {
  const salida: FuenteDeArchivo[] = [];
  for (const c of capas) if (!salida.some((f) => f.id === c.fuente)) salida.push(await fuenteDeCapa(c));
  return salida;
}
