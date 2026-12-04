/** Las capas de lugares de `equipamientos.json` (contrato en `src/ciudad-liviana.ts`). Aparte del script, para probarlas. */
import type { Subtipo } from "../../src/ciudad-liviana";

/**
 * Cada capa de lugares, con su tipo dentro del bloque (`SUBTIPOS`). Las estaciones de movilidad se pegan a una
 * construcción solo si caen adentro (`soloAdentro`): una estación al lado de una casa no es esa casa. Los paraderos
 * del SITP no entran: son más de 7.000 puntos y llenarían el mapa.
 */
export const CAPAS_EQUIPAMIENTO = [
  { capa: "salud", fuente: "sds-ips-salud", subtipo: "ips", soloAdentro: false },
  { capa: "colegios", fuente: "sed-colegios", subtipo: "colegio", soloAdentro: false },
  { capa: "estaciones-policia", fuente: "scj-estaciones-policia", subtipo: "policia", soloAdentro: false },
  { capa: "cai", fuente: "scj-cai", subtipo: "cai", soloAdentro: false },
  { capa: "estaciones-bomberos", fuente: "bomberos-estaciones", subtipo: "bomberos", soloAdentro: false },
  { capa: "equipamientos-culturales", fuente: "idartes-equipamientos-culturales", subtipo: "cultural", soloAdentro: false },
  { capa: "estaciones-transmilenio", fuente: "transmilenio-estaciones-troncales", subtipo: "transmilenio", soloAdentro: true },
  { capa: "metro-estaciones", fuente: "metro-linea1-estaciones", subtipo: "metro", soloAdentro: true },
] as const satisfies readonly { capa: string; fuente: string; subtipo: Subtipo; soloAdentro: boolean }[];
