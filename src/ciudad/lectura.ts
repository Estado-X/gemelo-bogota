import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";

import { RAIZ } from "../datos";
import type { Feature } from "../geometria";
import { manifiestoCiudad, type CapaBajada, type ManifiestoCiudad } from "./esquema";

/**
 * Dónde vive la copia completa de la ciudad. Por defecto en `ciudad/` dentro del repositorio
 * (ignorada por git); `GEMELO_CIUDAD` la pone en otra carpeta del disco.
 */
export const CARPETA_CIUDAD = process.env.GEMELO_CIUDAD?.trim() || join(RAIZ, "ciudad");

/** El manifiesto de la copia de la ciudad, o null si en este computador no se ha bajado. */
export async function cargarManifiestoCiudad(carpeta = CARPETA_CIUDAD): Promise<ManifiestoCiudad | null> {
  let texto: string;
  try {
    texto = await readFile(join(carpeta, "manifiesto.json"), "utf8");
  } catch {
    return null;
  }
  return manifiestoCiudad.parse(JSON.parse(texto));
}

/**
 * Recorre una capa de la ciudad elemento por elemento, sin cargarla entera. No comprueba la huella
 * (son cientos de megas); la comprueba `comprobarCiudad` en `scripts/ciudad.ts` cuando se pide.
 */
export async function* recorrerCapa(capa: CapaBajada, carpeta = CARPETA_CIUDAD): AsyncGenerator<Feature> {
  const lineas = createInterface({ input: createReadStream(join(carpeta, capa.archivo), { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const linea of lineas) {
    if (linea.length === 0) continue;
    yield JSON.parse(linea) as Feature;
  }
}

/** Una capa entera en memoria. Solo para las capas medianas (equipamientos, manzanas, UPL). */
export async function leerCapa(capa: CapaBajada, carpeta = CARPETA_CIUDAD): Promise<Feature[]> {
  const todos: Feature[] = [];
  for await (const f of recorrerCapa(capa, carpeta)) todos.push(f);
  return todos;
}
