import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

import { fuente, type Fuente } from "./catalogo/esquema";
import type { FeatureCollection } from "./geometria";
import { manifiesto, type CapaMuestra, type Manifiesto } from "./muestras/esquema";

/** La raíz del repositorio, para leer el catálogo y las muestras desde cualquier script. */
export const RAIZ = fileURLToPath(new URL("..", import.meta.url));
export const CARPETA_FUENTES = join(RAIZ, "catalogo", "fuentes");
export const CARPETA_MUESTRAS = join(RAIZ, "muestras");

export interface ErrorDeFuente {
  archivo: string;
  problemas: string[];
}

/** Lee y valida cada fuente del catálogo. Una fuente que no cumple el esquema no entra, y se dice por qué. */
export async function cargarCatalogo(): Promise<{ fuentes: Fuente[]; errores: ErrorDeFuente[] }> {
  const archivos = (await readdir(CARPETA_FUENTES)).filter((a) => a.endsWith(".json")).sort();
  const fuentes: Fuente[] = [];
  const errores: ErrorDeFuente[] = [];
  const vistos = new Set<string>();

  for (const archivo of archivos) {
    const texto = await readFile(join(CARPETA_FUENTES, archivo), "utf8");
    let crudo: unknown;
    try {
      crudo = JSON.parse(texto);
    } catch {
      errores.push({ archivo, problemas: ["No es un JSON válido."] });
      continue;
    }
    const leida = fuente.safeParse(crudo);
    if (!leida.success) {
      errores.push({ archivo, problemas: leida.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) });
      continue;
    }
    const problemas: string[] = [];
    if (`${leida.data.id}.json` !== archivo) problemas.push(`El archivo debería llamarse ${leida.data.id}.json.`);
    if (vistos.has(leida.data.id)) problemas.push(`El id ${leida.data.id} está repetido.`);
    if (problemas.length > 0) {
      errores.push({ archivo, problemas });
      continue;
    }
    vistos.add(leida.data.id);
    fuentes.push(leida.data);
  }
  return { fuentes, errores };
}

/** El manifiesto de muestras, o null si todavía no se ha bajado ninguna. */
export async function cargarManifiesto(): Promise<Manifiesto | null> {
  let texto: string;
  try {
    texto = await readFile(join(CARPETA_MUESTRAS, "manifiesto.json"), "utf8");
  } catch {
    return null;
  }
  return manifiesto.parse(JSON.parse(texto));
}

/** Lee una capa de muestra y comprueba que su huella coincida con la del manifiesto. */
export async function cargarCapa(capa: CapaMuestra): Promise<FeatureCollection> {
  const bytes = await readFile(join(CARPETA_MUESTRAS, capa.archivo));
  const huella = createHash("sha256").update(bytes).digest("hex");
  if (huella !== capa.sha256) {
    throw new Error(`La muestra ${capa.archivo} cambió después de bajarse: su huella no coincide con el manifiesto.`);
  }
  const datos = JSON.parse(bytes.toString("utf8")) as FeatureCollection;
  if (datos.type !== "FeatureCollection" || !Array.isArray(datos.features)) {
    throw new Error(`La muestra ${capa.archivo} no es una colección GeoJSON.`);
  }
  return datos;
}
