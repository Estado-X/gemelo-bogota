/**
 * Lo en vivo del gemelo. Hoy, los buses de TransMilenio desde su GTFS Realtime oficial.
 * Lo usa el conector «Pregúntale a Bogotá» (`buses_en_vivo`).
 */
import type { Caja } from "../zona";
import { busesEnZona, type OpcionesBuses, type RespuestaBuses } from "./buses";
import { fichaTiempoReal, lectorDeTransmilenio, type Lector } from "./transmilenio";

export { busesEnZona, horaBogota, type BusEnZona, type RespuestaBuses } from "./buses";
export { ErrorEnVivo } from "./errores";
export { crearLector, fichaTiempoReal, lectorDeTransmilenio, type Lector } from "./transmilenio";

/** Los buses en vivo de una zona, leídos con mesura del feed oficial y con su procedencia. */
export async function consultarBuses(caja: Caja, opciones: OpcionesBuses = {}, lector: Lector = lectorDeTransmilenio()): Promise<RespuestaBuses> {
  const [foto, ficha] = await Promise.all([lector.posiciones(caja), fichaTiempoReal()]);
  return busesEnZona(foto, caja, ficha, opciones);
}
