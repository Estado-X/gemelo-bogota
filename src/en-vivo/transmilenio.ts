/**
 * Lectura del GTFS Realtime oficial de TransMilenio: las posiciones de los buses (`positions.pb`),
 * que la fuente renueva cada unos 26 segundos.
 *
 * Tres cuidados, en este orden:
 *  1. Mesura: el gemelo nunca le pide el feed a TransMilenio más de una vez cada 15 segundos,
 *     haya una persona preguntando o cien mil.
 *  2. Caché compartida de 3 segundos y gracia de 90, como Paradero: si la fuente falla, la última
 *     lectura buena sigue sirviendo un rato, siempre con su hora.
 *  3. Tiempo límite de 8 segundos: si la fuente está lenta, se dice, en vez de dejar a alguien esperando.
 *
 * Su licencia no está indicada, así que este módulo solo lee el feed en memoria para mostrarlo en vivo.
 * Nunca lo escribe en disco ni lo guarda en el repositorio.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import bindings from "gtfs-realtime-bindings";

import { fuente, type Fuente } from "../catalogo/esquema";
import { CARPETA_FUENTES } from "../datos";
import type { Caja } from "../zona";
import { compartida, type Reloj } from "./compartida";
import { ErrorEnVivo } from "./errores";

const { FeedMessage } = bindings.transit_realtime;

/** El id de la ficha del catálogo de donde salen la URL, la entidad y la licencia. */
export const ID_FUENTE = "transmilenio-gtfs-realtime";

/** Nunca más de una consulta a la fuente cada 15 segundos. */
export const INTERVALO_MINIMO_MS = 15_000;
/** Las respuestas se comparten durante 3 segundos, como en Paradero. */
export const VIGENCIA_MS = 3_000;
/** Cuánto puede la última lectura buena reemplazar a una que la fuente no dio. */
export const GRACIA_MS = 90_000;
/** Si la fuente no termina de responder en 8 segundos, se dice que tardó demasiado. */
export const TIEMPO_LIMITE_MS = 8_000;
/** El feed real pesa unos cientos de kilobytes; algo de más de 25 MB no es el feed. */
export const TAMANO_MAXIMO = 25 * 1024 * 1024;

/** Un bus tal como lo reporta el feed, sin la placa: el gemelo no la necesita. */
export interface Bus {
  /** La etiqueta del vehículo (por ejemplo, «T10142») o, si no la trae, su id. */
  vehiculo: string;
  /** El identificador de la ruta en el GTFS de TransMilenio (route_id). No es el código que se ve en el bus. */
  ruta: string | null;
  lat: number;
  lon: number;
  /** Cuándo reportó el bus su posición, en milisegundos; null si el feed no lo dice. */
  reporte: number | null;
}

/** Una lectura del feed: lo que dijo la fuente y cuándo lo dijo. */
export interface FotoPosiciones {
  /** La hora del feed (su encabezado), en milisegundos; null si no la trae. */
  horaFeed: number | null;
  /** Cuándo la leyó el gemelo, en milisegundos. */
  leida: number;
  buses: Bus[];
}

/** Quien entrega posiciones de buses. Hoy, el feed de TransMilenio; mañana, también la API de Croma. */
export interface Lector {
  /** La zona es una pista: el feed de TransMilenio viene entero y se filtra después. */
  posiciones(caja?: Caja): Promise<FotoPosiciones>;
}

/** Baja los bytes del feed. Se puede cambiar en las pruebas para no tocar la fuente real. */
export type Bajar = (url: string, senal: AbortSignal) => Promise<Uint8Array>;

export interface OpcionesLector {
  /** Por defecto, la URL de la ficha del catálogo. */
  url?: string;
  bajar?: Bajar;
  reloj?: Reloj;
  intervaloMinimoMs?: number;
  vigenciaMs?: number;
  graciaMs?: number;
  tiempoLimiteMs?: number;
}

type Entero64 = number | { toNumber(): number } | null | undefined;

/** Los tiempos del GTFS Realtime son segundos desde 1970, en enteros de 64 bits; 0 quiere decir «no lo trae». */
function segundosAMs(valor: Entero64): number | null {
  if (valor === null || valor === undefined) return null;
  const segundos = typeof valor === "number" ? valor : valor.toNumber();
  return Number.isFinite(segundos) && segundos > 0 ? segundos * 1000 : null;
}

function coordenadaValida(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
}

/** Convierte los bytes del feed en buses. Deja por fuera lo que no trae una posición que se pueda usar. */
export function decodificarPosiciones(bytes: Uint8Array, leida: number): FotoPosiciones {
  let mensaje: ReturnType<typeof FeedMessage.decode>;
  try {
    mensaje = FeedMessage.decode(bytes);
  } catch {
    throw new ErrorEnVivo("feed_ilegible", "El feed de TransMilenio llegó, pero no se pudo leer como GTFS Realtime.");
  }
  const buses: Bus[] = [];
  for (const entidad of mensaje.entity) {
    const v = entidad.vehicle;
    if (entidad.isDeleted || !v?.position) continue;
    const { latitude: lat, longitude: lon } = v.position;
    if (!coordenadaValida(lat, lon)) continue;
    buses.push({
      vehiculo: v.vehicle?.label || v.vehicle?.id || entidad.id,
      ruta: v.trip?.routeId || null,
      lat,
      lon,
      reporte: segundosAMs(v.timestamp),
    });
  }
  return { horaFeed: segundosAMs(mensaje.header.timestamp), leida, buses };
}

/** Baja el feed con su tiempo límite, sin pasar del tamaño máximo. */
export const bajarDeVerdad: Bajar = async (url, senal) => {
  const respuesta = await fetch(url, { signal: senal, headers: { Accept: "application/x-protobuf, application/octet-stream" } });
  if (!respuesta.ok) {
    await respuesta.body?.cancel().catch(() => undefined);
    throw new ErrorEnVivo(`http_${respuesta.status}`, `TransMilenio respondió con un error (${respuesta.status}).`);
  }
  const declarado = Number(respuesta.headers.get("content-length"));
  if (declarado > TAMANO_MAXIMO) {
    await respuesta.body?.cancel().catch(() => undefined);
    throw new ErrorEnVivo("feed_muy_grande", "El feed llegó mucho más grande de lo normal; no se leyó.");
  }
  if (!respuesta.body) return new Uint8Array(await respuesta.arrayBuffer());

  const partes: Uint8Array[] = [];
  let total = 0;
  const lector = respuesta.body.getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > TAMANO_MAXIMO) {
      await lector.cancel().catch(() => undefined);
      throw new ErrorEnVivo("feed_muy_grande", "El feed llegó mucho más grande de lo normal; no se leyó.");
    }
    partes.push(value);
  }
  const bytes = new Uint8Array(total);
  let desde = 0;
  for (const parte of partes) {
    bytes.set(parte, desde);
    desde += parte.byteLength;
  }
  return bytes;
};

function comoErrorEnVivo(error: unknown, limiteMs: number): ErrorEnVivo {
  if (error instanceof ErrorEnVivo) return error;
  const nombre = error instanceof Error ? error.name : "";
  if (nombre === "TimeoutError" || nombre === "AbortError") {
    return new ErrorEnVivo("tiempo_agotado", `TransMilenio tardó más de ${Math.round(limiteMs / 1000)} segundos en responder.`, 504);
  }
  return new ErrorEnVivo("sin_conexion", "No se pudo llegar al feed de TransMilenio.");
}

let fichaGuardada: Promise<Fuente> | null = null;

/** La ficha del catálogo de esta fuente, validada con el esquema. La URL sale de ahí, no del código. */
export function fichaTiempoReal(): Promise<Fuente> {
  fichaGuardada ??= readFile(join(CARPETA_FUENTES, `${ID_FUENTE}.json`), "utf8").then((texto) => fuente.parse(JSON.parse(texto)));
  return fichaGuardada;
}

/** Arma un lector del feed con su mesura, su caché compartida y su tiempo límite. */
export function crearLector(opciones: OpcionesLector = {}): Lector {
  const reloj = opciones.reloj ?? Date.now;
  const bajar = opciones.bajar ?? bajarDeVerdad;
  const intervalo = opciones.intervaloMinimoMs ?? INTERVALO_MINIMO_MS;
  const gracia = opciones.graciaMs ?? GRACIA_MS;
  const limite = opciones.tiempoLimiteMs ?? TIEMPO_LIMITE_MS;
  const cache = compartida<FotoPosiciones>(opciones.vigenciaMs ?? VIGENCIA_MS, gracia, reloj);

  let ultimoPedido = -Infinity;
  let ultimaFoto: FotoPosiciones | null = null;
  let enCamino: Promise<FotoPosiciones> | null = null;

  async function pedir(): Promise<FotoPosiciones> {
    const url = opciones.url ?? (await fichaTiempoReal()).acceso.url;
    try {
      const bytes = await bajar(url, AbortSignal.timeout(limite));
      const foto = decodificarPosiciones(bytes, reloj());
      ultimaFoto = foto;
      return foto;
    } catch (error) {
      throw comoErrorEnVivo(error, limite);
    }
  }

  function cargar(): Promise<FotoPosiciones> {
    // Si ya hay una consulta en camino, se espera esa: nunca dos a la vez.
    if (enCamino) return enCamino;
    const espera = ultimoPedido + intervalo - reloj();
    if (espera > 0) {
      // Todavía no se le puede volver a pedir a la fuente. La última lectura buena sirve si es reciente.
      if (ultimaFoto && reloj() - ultimaFoto.leida < gracia) return Promise.resolve(ultimaFoto);
      return Promise.reject(
        new ErrorEnVivo(
          "en_espera",
          `La última consulta a TransMilenio no salió bien y, para cuidar la fuente, el gemelo espera ${Math.ceil(espera / 1000)} segundos antes de volver a pedir.`,
          503,
        ),
      );
    }
    ultimoPedido = reloj();
    enCamino = pedir().finally(() => {
      enCamino = null;
    });
    return enCamino;
  }

  return { posiciones: () => cache("posiciones", cargar) };
}

let lectorUnico: Lector | null = null;

/** El lector que comparten las consultas del conector en este proceso: una sola mesura para todos. */
export function lectorDeTransmilenio(): Lector {
  lectorUnico ??= crearLector();
  return lectorUnico;
}
