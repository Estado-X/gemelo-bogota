/**
 * Cuántos buses hay en una zona, dicho con honestidad: cada bus con su ruta, su posición y la hora
 * de su último reporte, y una frase de procedencia que dice si el dato está en vivo o atrasado.
 *
 * La regla es la de Paradero: un dato de más de cinco minutos no se presenta como en vivo. Se aplica
 * dos veces: al feed entero (por la hora de su encabezado) y a cada bus (por la hora de su reporte),
 * porque el feed trae buses cuyo último reporte tiene semanas.
 */
import type { Fuente } from "../catalogo/esquema";
import { frescura, hace, type EstadoFrescura } from "../frescura";
import { dentro, type Caja } from "../zona";
import type { FotoPosiciones } from "./transmilenio";

/** Bogotá está en UTC−5 todo el año, sin horario de verano. */
const DESFASE_BOGOTA_MS = -5 * 3_600_000;

/** «2026-11-22T18:30:38-05:00»: la hora de Bogotá, legible y sin perder el instante exacto. */
export function horaBogota(ms: number): string {
  return `${new Date(ms + DESFASE_BOGOTA_MS).toISOString().slice(0, 19)}-05:00`;
}

/** «18:30:38», para las frases. */
function soloHora(ms: number): string {
  return horaBogota(ms).slice(11, 19);
}

export interface BusEnZona {
  vehiculo: string;
  ruta: string | null;
  lat: number;
  lon: number;
  /** Hora de Bogotá del último reporte del bus. */
  reporte: string;
  /** «hace 2 minutos», siempre en palabras. */
  hace: string;
}

export interface RespuestaBuses {
  fuente: string;
  zona: Caja;
  /** La hora que trae el feed en su encabezado, en hora de Bogotá. */
  hora_del_feed: string | null;
  /** Cuándo leyó el gemelo el feed, en hora de Bogotá. */
  hora_de_lectura: string;
  frescura: { estado: EstadoFrescura; texto: string };
  /** Buses en la zona cuyo último reporte tiene cinco minutos o menos. */
  en_vivo: number;
  /** Buses en la zona cuyo último reporte tiene más de cinco minutos: no se presentan como en vivo. */
  con_reporte_viejo: number;
  devueltos: number;
  /** Solo los buses en vivo, ordenados por ruta y vehículo. */
  buses: BusEnZona[];
  procedencia: string;
  notas: string[];
}

export interface OpcionesBuses {
  /** Cuántos buses devolver como máximo; los conteos siempre son completos. */
  limite?: number;
  ahora?: number;
}

/** El momento de un reporte en texto ISO, como lo espera `frescura()`. */
const iso = (ms: number) => new Date(ms).toISOString();

export function fraseProcedenciaEnVivo(ficha: Fuente, estadoFeed: string): string {
  const licencia = ficha.licencia.verificada
    ? `Licencia: ${ficha.licencia.nombre}.`
    : `La fuente no indica su licencia: el dato se muestra en vivo, con su fuente y su hora, y el gemelo no lo guarda ni lo republica.`;
  return `${ficha.entidad} · GTFS Realtime, posiciones de los buses (${ficha.acceso.url}). ${estadoFeed} ${licencia}`;
}

export function busesEnZona(foto: FotoPosiciones, caja: Caja, ficha: Fuente, opciones: OpcionesBuses = {}): RespuestaBuses {
  const ahora = opciones.ahora ?? Date.now();
  const momento = new Date(ahora);

  const delFeed = frescura(foto.horaFeed === null ? null : iso(foto.horaFeed), "tiempo-real", momento);
  const estadoFeed =
    foto.horaFeed === null
      ? "El feed no dice de qué hora es."
      : `${delFeed.texto.replace(/\.$/, "")} (hora del feed: ${soloHora(foto.horaFeed)}, hora de Bogotá).`;

  const enVivo: BusEnZona[] = [];
  let viejos = 0;
  for (const bus of foto.buses) {
    if (!dentro(caja, bus.lon, bus.lat)) continue;
    // Si el bus no trae su propia hora, cuenta la del feed. Sin ninguna de las dos, no se sabe si está en vivo.
    const cuando = bus.reporte ?? foto.horaFeed;
    if (cuando === null || frescura(iso(cuando), "tiempo-real", momento).estado !== "en-vivo") {
      viejos++;
      continue;
    }
    enVivo.push({
      vehiculo: bus.vehiculo,
      ruta: bus.ruta,
      // El feed guarda las coordenadas con la precisión de un número corto; seis decimales son unos 10 cm.
      lat: Math.round(bus.lat * 1e6) / 1e6,
      lon: Math.round(bus.lon * 1e6) / 1e6,
      reporte: horaBogota(cuando),
      hace: hace(Math.max(0, ahora - cuando) / 86_400_000),
    });
  }
  enVivo.sort((a, b) => (a.ruta ?? "").localeCompare(b.ruta ?? "") || a.vehiculo.localeCompare(b.vehiculo));
  const limite = opciones.limite ?? enVivo.length;
  const buses = enVivo.slice(0, Math.max(0, limite));

  const notas = [
    "La ruta es el identificador interno del GTFS de TransMilenio (route_id), no el código que se ve en el bus.",
    "Un bus cuyo último reporte tiene más de cinco minutos se cuenta aparte y no se presenta como en vivo.",
  ];
  if (ahora - foto.leida > 20_000) {
    notas.push(`La fuente no respondió en el último intento; esta es la última lectura buena, de ${hace((ahora - foto.leida) / 86_400_000)}.`);
  }

  return {
    fuente: ficha.id,
    zona: caja,
    hora_del_feed: foto.horaFeed === null ? null : horaBogota(foto.horaFeed),
    hora_de_lectura: horaBogota(foto.leida),
    frescura: { estado: delFeed.estado, texto: delFeed.texto },
    en_vivo: enVivo.length,
    con_reporte_viejo: viejos,
    devueltos: buses.length,
    buses,
    procedencia: fraseProcedenciaEnVivo(ficha, estadoFeed),
    notas,
  };
}
