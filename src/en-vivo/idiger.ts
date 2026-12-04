/**
 * Sensores del Sistema de Alerta de Bogotá (SAB, del IDIGER) en vivo: lluvia (pluviómetros) y nivel
 * de quebradas y ríos.
 *
 *  1. **No se guardan.** La ficha de lluvia minutal del SAB tiene licencia Creative Commons
 *     Atribución-NoComercial 4.0: el gemelo los lee al momento, los muestra con su hora y su licencia,
 *     y no escribe nada en disco.
 *  2. Caché compartida de 30 segundos y gracia de 5 minutos (los sensores reportan cada minuto).
 *  3. Nada viejo pasa por actual: una lectura de más de 15 minutos se dice atrasada.
 *
 * El servicio (`ServletTipoSensores`) no está documentado como API y puede cambiar; si cambia, se dice.
 */
import { z } from "zod";

import { dentro, type Caja } from "../zona";
import { compartida, type Reloj } from "./compartida";
import { ErrorEnVivo } from "./errores";

export const ID_FUENTE_SAB = "idiger-sab-sensores";
export const LICENCIA_SAB = "Creative Commons Atribución-NoComercial 4.0";
const BASE = "https://app.sab.gov.co/sab/ServletTipoSensores";
const AGENTE = "gemelo-bogota/0.0.1 (repositorio abierto de datos de Bogota)";

/** Los tipos de sensor que responden «¿está lloviendo o subiendo una quebrada?». */
export const TIPOS_DE_SENSOR = {
  lluvia: { id: 5, nombre: "Pluviómetro" },
  nivel: { id: 3, nombre: "Nivel" },
} as const;
export type TipoDeSensor = keyof typeof TIPOS_DE_SENSOR;

export const VIGENCIA_SAB_MS = 30_000;
export const GRACIA_SAB_MS = 5 * 60_000;
export const TIEMPO_LIMITE_SAB_MS = 10_000;
/** Una lectura de más de 15 minutos ya no se cuenta como en vivo. */
export const ATRASO_SAB_MS = 15 * 60_000;
const TAMANO_MAXIMO = 2 * 1024 * 1024;

const lecturaCruda = z
  .object({
    ESTACION: z.string().nullable().optional(),
    TIPOSENSOR: z.string().nullable().optional(),
    UNIDADMEDIDA: z.string().nullable().optional(),
    LATITUD: z.number().nullable().optional(),
    LONGITUD: z.number().nullable().optional(),
    VALORLECTURA: z.number().nullable().optional(),
    ACUMULADODIA: z.number().nullable().optional(),
    FECHALECTURA: z.string().nullable().optional(),
    LOCALIDAD: z.string().nullable().optional(),
    ESTADO: z.number().nullable().optional(),
  })
  .loose();
const respuestaCruda = z.object({ TipoSensores: z.array(lecturaCruda) }).loose();

export interface LecturaSensor {
  estacion: string;
  tipo: TipoDeSensor;
  unidad: string | null;
  valor: number | null;
  acumulado_dia: number | null;
  localidad: string | null;
  lon: number;
  lat: number;
  /** La hora del reporte, en ISO con la zona de Bogotá. */
  reporte: string | null;
}

export type Bajar = (url: string, senal: AbortSignal) => Promise<unknown>;

/** «2026-11-22 19:46:00.0», hora de Bogotá (sin horario de verano), a ISO con su zona. */
export function horaDelSab(texto: string | null | undefined): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(texto ?? "");
  return m ? `${m[1]}T${m[2]}-05:00` : null;
}

/** Lee la respuesta del SAB. Lo que no trae coordenadas no se puede ubicar y se deja fuera. */
export function leerSensores(crudo: unknown, tipo: TipoDeSensor): LecturaSensor[] {
  const leida = respuestaCruda.safeParse(crudo);
  if (!leida.success) throw new ErrorEnVivo("sab_ilegible", "El Sistema de Alerta de Bogotá respondió, pero no en la forma esperada.");
  return leida.data.TipoSensores.flatMap((s) =>
    typeof s.LONGITUD === "number" && typeof s.LATITUD === "number" && s.LONGITUD !== 0 && s.LATITUD !== 0
      ? [
          {
            estacion: (s.ESTACION ?? "").trim() || "[sin nombre]",
            tipo,
            unidad: s.UNIDADMEDIDA ?? null,
            valor: s.VALORLECTURA ?? null,
            acumulado_dia: s.ACUMULADODIA ?? null,
            localidad: s.LOCALIDAD ?? null,
            lon: s.LONGITUD,
            lat: s.LATITUD,
            reporte: horaDelSab(s.FECHALECTURA),
          },
        ]
      : [],
  );
}

export const bajarDelSab: Bajar = async (url, senal) => {
  const respuesta = await fetch(url, { signal: senal, headers: { Accept: "application/json", "User-Agent": AGENTE } });
  if (!respuesta.ok) throw new ErrorEnVivo(`http_${respuesta.status}`, `El Sistema de Alerta de Bogotá respondió con un error (${respuesta.status}).`);
  const texto = await respuesta.text();
  if (texto.length > TAMANO_MAXIMO) throw new ErrorEnVivo("sab_muy_grande", "La respuesta del Sistema de Alerta llegó mucho más grande de lo normal; no se leyó.");
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    throw new ErrorEnVivo("sab_ilegible", "El Sistema de Alerta de Bogotá respondió, pero no con JSON.");
  }
};

export interface LectorSab {
  lecturas(tipo: TipoDeSensor): Promise<{ lecturas: LecturaSensor[]; leida: number }>;
}

export function crearLectorSab(opciones: { bajar?: Bajar; reloj?: Reloj; vigenciaMs?: number; graciaMs?: number; limiteMs?: number } = {}): LectorSab {
  const bajar = opciones.bajar ?? bajarDelSab;
  const reloj = opciones.reloj ?? Date.now;
  const limite = opciones.limiteMs ?? TIEMPO_LIMITE_SAB_MS;
  const cache = compartida<{ lecturas: LecturaSensor[]; leida: number }>(opciones.vigenciaMs ?? VIGENCIA_SAB_MS, opciones.graciaMs ?? GRACIA_SAB_MS, reloj);
  return {
    lecturas(tipo) {
      return cache(tipo, async () => {
        try {
          const crudo = await bajar(`${BASE}?idtiposensor=${TIPOS_DE_SENSOR[tipo].id}`, AbortSignal.timeout(limite));
          return { lecturas: leerSensores(crudo, tipo), leida: reloj() };
        } catch (error) {
          if (error instanceof ErrorEnVivo) throw error;
          if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
            throw new ErrorEnVivo("tiempo_agotado", `El Sistema de Alerta tardó más de ${Math.round(limite / 1000)} segundos en responder.`, 504);
          }
          throw new ErrorEnVivo("sin_conexion", "No se pudo llegar al Sistema de Alerta de Bogotá.");
        }
      });
    },
  };
}

let lectorPorDefecto: LectorSab | null = null;
export function lectorDelSab(): LectorSab {
  lectorPorDefecto ??= crearLectorSab();
  return lectorPorDefecto;
}

export interface SensorEnZona extends LecturaSensor {
  /** Minutos desde el reporte, o null si el sensor no dijo su hora. */
  hace_min: number | null;
  en_vivo: boolean;
}

export interface RespuestaSensores {
  tipo: TipoDeSensor;
  leido: string;
  total: number;
  en_vivo: number;
  atrasados: number;
  /** Solo para lluvia: cuántos sensores en vivo marcan lluvia en la última lectura. */
  con_lluvia_ahora: number | null;
  sensores: SensorEnZona[];
  procedencia: string;
}

function horaCorta(ms: number): string {
  return new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false }).format(ms);
}

/** Los sensores de un tipo en una zona, cada uno diciendo si está en vivo o atrasado. */
export function sensoresEnZona(lecturas: LecturaSensor[], leida: number, tipo: TipoDeSensor, caja: Caja, ahora = Date.now(), limite = 100): RespuestaSensores {
  const enZona = lecturas.filter((l) => dentro(caja, l.lon, l.lat));
  const conEstado: SensorEnZona[] = enZona.map((l) => {
    const t = l.reporte ? Date.parse(l.reporte) : Number.NaN;
    const hace = Number.isFinite(t) ? Math.max(0, Math.round((ahora - t) / 60_000)) : null;
    return { ...l, hace_min: hace, en_vivo: hace !== null && hace * 60_000 <= ATRASO_SAB_MS };
  });
  const vivos = conEstado.filter((s) => s.en_vivo);
  return {
    tipo,
    leido: new Date(leida).toISOString(),
    total: conEstado.length,
    en_vivo: vivos.length,
    atrasados: conEstado.length - vivos.length,
    con_lluvia_ahora: tipo === "lluvia" ? vivos.filter((s) => (s.valor ?? 0) > 0).length : null,
    sensores: conEstado.slice(0, limite),
    procedencia:
      `Sistema de Alerta de Bogotá (IDIGER), leído en vivo a las ${horaCorta(leida)} (hora de Bogotá). ` +
      `Licencia ${LICENCIA_SAB}: el gemelo no guarda ni redistribuye estas lecturas, solo las muestra al momento. ` +
      "Una lectura de más de 15 minutos no se cuenta como en vivo.",
  };
}

export async function consultarSensores(tipo: TipoDeSensor, caja: Caja, opciones: { limite?: number; lector?: LectorSab; ahora?: number } = {}): Promise<RespuestaSensores> {
  const { lecturas, leida } = await (opciones.lector ?? lectorDelSab()).lecturas(tipo);
  return sensoresEnZona(lecturas, leida, tipo, caja, opciones.ahora ?? Date.now(), opciones.limite ?? 100);
}
