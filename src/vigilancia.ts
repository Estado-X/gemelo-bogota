import type { Fuente } from "./catalogo/esquema";

/**
 * Vigilancia de las fuentes: cada semana se pregunta, con una petición liviana, si cada fuente del catálogo
 * sigue respondiendo. No baja datos: pide la ficha JSON de un servicio de mapas o solo los encabezados de
 * una descarga. Así una fuente que se cae se nota antes de que alguien la necesite.
 */

export type TipoDeSonda = "arcgis" | "http";

export interface Sonda {
  tipo: TipoDeSonda;
  url: string;
}

export interface Medicion {
  id: string;
  nombre: string;
  /** La dirección que se probó. */
  url: string;
  tipo: TipoDeSonda;
  responde: boolean;
  /** Código HTTP, o null si no hubo respuesta (conexión fallida o tiempo agotado). */
  http: number | null;
  /** Milisegundos que tardó la respuesta, o null si no llegó. */
  ms: number | null;
  /** Una frase corta de lo que pasó, para el informe. */
  nota: string;
}

export interface OpcionesDeMedicion {
  fetchFn?: typeof fetch;
  /** Cuánto se espera una respuesta antes de darla por perdida. */
  limiteMs?: number;
  /** Veces que se reintenta si falla; el reintento ayuda con servidores lentos o que arrancan en frío. */
  reintentos?: number;
  /** Pausa antes de reintentar. */
  pausaReintentoMs?: number;
  /** Para pruebas: reemplaza la espera real. */
  dormir?: (ms: number) => Promise<void>;
}

const AGENTE = "gemelo-bogota-vigilante/0.2 (revision de fuentes abiertas; peticion liviana; solo lectura)";
const ES_SERVICIO_ARCGIS = /\/(MapServer|FeatureServer|ImageServer)(\/\d+)?\/?$/i;

export const dormirReal = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

/** Decide qué pedirle a una fuente: la ficha JSON si es un servicio ArcGIS, o los encabezados en los demás casos. */
export function sondaDe(f: Fuente): Sonda {
  const url = f.acceso.url;
  if (ES_SERVICIO_ARCGIS.test(url.split("?")[0] ?? url)) {
    const base = url.split("?")[0] ?? url;
    return { tipo: "arcgis", url: `${base.replace(/\/$/, "")}?f=json` };
  }
  // Los conjuntos de datos.gov.co devuelven mil filas por defecto: se pide una sola.
  if (/\/resource\/[^/?]+\.json$/i.test(url)) return { tipo: "http", url: `${url}?$limit=1` };
  return { tipo: "http", url };
}

interface Intento {
  responde: boolean;
  http: number | null;
  ms: number | null;
  nota: string;
}

/** Pide una dirección. El cuerpo solo se lee si hace falta (la ficha JSON); en las descargas se cancela para no bajar nada. */
async function pedir(
  url: string,
  init: RequestInit,
  limiteMs: number,
  fetchFn: typeof fetch,
  leerCuerpo = false,
): Promise<{ http: number; ms: number; cuerpo: string | null }> {
  const inicio = Date.now();
  const respuesta = await fetchFn(url, {
    ...init,
    redirect: "follow",
    signal: AbortSignal.timeout(limiteMs),
    headers: { "user-agent": AGENTE, ...(init.headers as Record<string, string> | undefined) },
  });
  const ms = Date.now() - inicio;
  let cuerpo: string | null = null;
  if (leerCuerpo) cuerpo = await respuesta.text();
  else await respuesta.body?.cancel().catch(() => undefined);
  return { http: respuesta.status, ms, cuerpo };
}

async function unIntento(sonda: Sonda, limiteMs: number, fetchFn: typeof fetch): Promise<Intento> {
  try {
    if (sonda.tipo === "arcgis") {
      const { http, ms, cuerpo } = await pedir(sonda.url, { method: "GET" }, limiteMs, fetchFn, true);
      if (http !== 200) return { responde: false, http, ms, nota: `El servidor contestó HTTP ${http}.` };
      let json: unknown;
      try {
        json = JSON.parse(cuerpo ?? "");
      } catch {
        return { responde: false, http, ms, nota: "Contestó, pero no con una ficha JSON de ArcGIS." };
      }
      const error = typeof json === "object" && json !== null && "error" in json ? (json as { error?: { code?: number; message?: string } }).error : undefined;
      if (error) return { responde: false, http, ms, nota: `ArcGIS devolvió el error ${error.code ?? "sin código"}: ${error.message ?? "sin mensaje"}.` };
      return { responde: true, http, ms, nota: "Ficha JSON del servicio leída." };
    }

    // Descargas y otras rutas: primero solo los encabezados; si el servidor no los acepta, un solo byte.
    const cabeceras = await pedir(sonda.url, { method: "HEAD" }, limiteMs, fetchFn);
    if (cabeceras.http >= 200 && cabeceras.http < 400) return { responde: true, http: cabeceras.http, ms: cabeceras.ms, nota: "Encabezados recibidos." };
    const porByte = await pedir(sonda.url, { method: "GET", headers: { range: "bytes=0-0" } }, limiteMs, fetchFn);
    if (porByte.http === 200 || porByte.http === 206) return { responde: true, http: porByte.http, ms: porByte.ms, nota: `Los encabezados dieron HTTP ${cabeceras.http}; un solo byte sí llegó.` };
    return { responde: false, http: porByte.http, ms: porByte.ms, nota: `El servidor contestó HTTP ${porByte.http}.` };
  } catch (e) {
    const causa = e instanceof Error ? e.name : "error";
    const expiro = causa === "TimeoutError" || causa === "AbortError";
    const espera = limiteMs >= 1000 ? `${Math.round(limiteMs / 1000)} segundos` : `${limiteMs} ms`;
    return { responde: false, http: null, ms: null, nota: expiro ? `Sin respuesta en ${espera}.` : "No se pudo conectar con el servidor." };
  }
}

/** Mide una fuente. Si falla, reintenta una vez antes de darla por caída. */
export async function medir(f: Fuente, opciones: OpcionesDeMedicion = {}): Promise<Medicion> {
  const fetchFn = opciones.fetchFn ?? fetch;
  const limiteMs = opciones.limiteMs ?? 20_000;
  const reintentos = opciones.reintentos ?? 1;
  const pausaReintentoMs = opciones.pausaReintentoMs ?? 3_000;
  const dormir = opciones.dormir ?? dormirReal;
  const sonda = sondaDe(f);

  let intento = await unIntento(sonda, limiteMs, fetchFn);
  for (let i = 0; i < reintentos && !intento.responde; i++) {
    await dormir(pausaReintentoMs);
    intento = await unIntento(sonda, limiteMs, fetchFn);
  }
  return { id: f.id, nombre: f.nombre, url: sonda.url, tipo: sonda.tipo, ...intento };
}

/** Lo que el informe anterior decía de cada fuente: true si respondía. Sirve para notar una caída reciente. */
export function leerInformeAnterior(texto: string): Map<string, boolean> {
  const estados = new Map<string, boolean>();
  for (const linea of texto.split(/\r?\n/)) {
    const id = /`([a-z0-9]+(?:-[a-z0-9]+)*)`/.exec(linea)?.[1];
    if (!id || !linea.startsWith("|")) continue;
    if (/\| Responde \|/.test(linea)) estados.set(id, true);
    else if (/\| No responde \|/.test(linea)) estados.set(id, false);
  }
  return estados;
}

export interface Veredicto {
  /** Respondía (según su ficha o el informe anterior) y ahora no: esto hace fallar la vigilancia. */
  cayeron: Medicion[];
  /** No respondía y ahora sí: hay que actualizar su ficha. */
  volvieron: Medicion[];
  /** No respondía antes ni ahora. */
  siguenCaidas: Medicion[];
}

export function veredicto(mediciones: Medicion[], fuentes: Fuente[], anterior: Map<string, boolean>): Veredicto {
  const porId = new Map(fuentes.map((f) => [f.id, f]));
  const respondia = (id: string): boolean => anterior.get(id) ?? porId.get(id)?.verificacion.estado === "responde";
  const cayeron: Medicion[] = [];
  const volvieron: Medicion[] = [];
  const siguenCaidas: Medicion[] = [];
  for (const m of mediciones) {
    const antes = respondia(m.id);
    if (antes && !m.responde) cayeron.push(m);
    else if (!antes && m.responde) volvieron.push(m);
    else if (!antes && !m.responde) siguenCaidas.push(m);
  }
  return { cayeron, volvieron, siguenCaidas };
}

const celda = (texto: string) => texto.replace(/\|/g, "\\|").replace(/\n/g, " ");

/** La fecha y hora de Bogotá (UTC-5, sin horario de verano), como «2026-11-22 18:40». */
export function horaDeBogota(ahora: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", dateStyle: "short", timeStyle: "short" }).format(ahora);
}

export interface DatosDelInforme {
  ahora: Date;
  mediciones: Medicion[];
  fuentes: Fuente[];
  anterior: Map<string, boolean>;
  limiteMs: number;
  pausaMs: number;
}

/** El texto de `docs/VIGILANCIA.md`. */
export function informe({ ahora, mediciones, fuentes, anterior, limiteMs, pausaMs }: DatosDelInforme): string {
  const v = veredicto(mediciones, fuentes, anterior);
  const responden = mediciones.filter((m) => m.responde).length;
  const porId = new Map(fuentes.map((f) => [f.id, f]));
  const lineas: string[] = [
    "# Vigilancia de las fuentes",
    "",
    `Lo genera \`node node_modules/tsx/dist/cli.mjs scripts/vigilar-fuentes.ts\` y no se edita a mano. Última revisión: ${horaDeBogota(ahora)} (hora de Bogotá).`,
    "",
    "Se corre a mano desde un computador en Colombia (`npm run vigilar`), no en GitHub: varios servidores del Distrito y del DANE no les contestan a servidores de fuera del país.",
    "",
    `**${mediciones.length} fuentes** · ${responden} responden · ${mediciones.length - responden} no responden · ${v.cayeron.length} dejaron de responder · ${v.volvieron.length} volvieron a responder.`,
    "",
    `Cada fuente se prueba con una petición liviana: la ficha JSON si es un servicio de mapas ArcGIS, y solo los encabezados (o un byte) si es una descarga. No se baja ningún dato. Hay una pausa de ${pausaMs / 1000} s entre peticiones, un tiempo límite de ${limiteMs / 1000} s y un reintento antes de dar una fuente por caída. Responder aquí no prueba que sus datos sean buenos ni frescos: eso lo dice el [catálogo](CATALOGO.md).`,
    "",
  ];

  if (v.cayeron.length > 0) {
    lineas.push("## Dejaron de responder", "");
    for (const m of v.cayeron) lineas.push(`- **${celda(m.nombre)}** (\`${m.id}\`): ${m.nota}`);
    lineas.push("");
  }
  if (v.volvieron.length > 0) {
    lineas.push("## Volvieron a responder", "", "Hay que revisar su ficha y volver a verificarla.", "");
    for (const m of v.volvieron) lineas.push(`- **${celda(m.nombre)}** (\`${m.id}\`)`);
    lineas.push("");
  }
  if (v.siguenCaidas.length > 0) {
    lineas.push("## Siguen sin responder", "");
    for (const m of v.siguenCaidas) lineas.push(`- **${celda(m.nombre)}** (\`${m.id}\`): ${m.nota}`);
    lineas.push("");
  }

  lineas.push("## Todas las fuentes", "", "| Fuente | Prueba | Estado | HTTP | Tiempo | Ficha dice | Nota |", "| --- | --- | --- | --- | --- | --- | --- |");
  for (const m of mediciones) {
    const dice = porId.get(m.id)?.verificacion.estado ?? "—";
    lineas.push(
      `| ${celda(m.nombre)} · \`${m.id}\` | ${m.tipo === "arcgis" ? "ficha ArcGIS" : "encabezados"} | ${m.responde ? "Responde" : "No responde"} | ${m.http ?? "—"} | ${m.ms === null ? "—" : `${m.ms} ms`} | ${dice} | ${celda(m.nota)} |`,
    );
  }
  lineas.push("");
  return lineas.join("\n");
}
