/**
 * Pedir una página pública con buenos modales: un nombre claro (para que la entidad sepa quién pregunta),
 * un tiempo máximo de espera y pausa entre una petición y la siguiente.
 */
import { decodificarPagina } from "./texto";

export const AGENTE_COPIAS = "GemeloDeBogota/1.3 (+https://github.com/Estado-X/gemelo-bogota)";

export interface PaginaPedida {
  texto: string;
  codificacion: string;
  urlFinal: string;
  http: number;
}

export const dormir = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

/** Pide una página y la devuelve con sus tildes bien leídas. Lanza un error en español si no llega. */
export async function pedirPagina(url: string, limiteMs = 30_000, fetchFn: typeof fetch = fetch): Promise<PaginaPedida> {
  let respuesta: Response;
  try {
    respuesta = await fetchFn(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(limiteMs),
      headers: { "user-agent": AGENTE_COPIAS, accept: "text/html,application/xhtml+xml", "accept-language": "es-CO,es;q=0.9" },
    });
  } catch (e) {
    const causa = e instanceof Error ? e.name : "error";
    const motivo = causa === "TimeoutError" || causa === "AbortError" ? `no respondió en ${Math.round(limiteMs / 1000)} segundos` : "no se pudo conectar";
    throw new Error(`${url} ${motivo}.`);
  }
  const bytes = new Uint8Array(await respuesta.arrayBuffer());
  const { texto, codificacion } = decodificarPagina(bytes, respuesta.headers.get("content-type"));
  if (!respuesta.ok) throw new Error(`${url} contestó HTTP ${respuesta.status}.`);
  return { texto, codificacion, urlFinal: respuesta.url || url, http: respuesta.status };
}
