import { NOMBRE_SISTEMA, SISTEMAS, type Fuente, type Sistema } from "./catalogo/esquema";

/**
 * Los siete sistemas urbanos y su madurez, calculada con lo que de verdad hay en el repositorio:
 * el catálogo, las capas fechadas, las conexiones en vivo y los cruces con prueba. Nada de
 * esto se escribe a mano: si una capa se va, el nivel baja solo.
 *
 * Los niveles son los de `docs/MARCO.md`: 1 catálogo, 2 muestra, 3 en vivo, 4 cruces, 5 escenarios.
 * El nivel de un sistema es el último escalón seguido que cumple. Si cumple uno más alto sin los
 * anteriores (por ejemplo, cruces sin estar en vivo), se dice aparte en `tambien`.
 */

export const PREGUNTAS_DEL_SISTEMA: Record<Sistema, string> = {
  suelo: "¿Cómo es lo construido aquí, qué tan alto y qué permite construir el POT?",
  servicios: "¿Qué redes pasan por esta cuadra y dónde está el punto de servicio más cercano?",
  movilidad: "¿Qué pasa por aquí y qué tan conectado está este lugar?",
  ambiente: "¿Cuánto verde hay, cuántos árboles y por dónde corre el agua?",
  riesgo: "¿Qué amenaza hay aquí y qué queda expuesto a ella?",
  equipamientos: "¿Qué tan cerca queda un colegio, un centro de salud o un parque?",
  poblacion: "¿Cuánta gente vive aquí y cómo es el estrato de las manzanas?",
};

/**
 * Las fuentes que el gemelo ya lee en vivo, con su herramienta. Se agrega una fila solo cuando la
 * conexión existe en `src/en-vivo/` y tiene su prueba.
 */
export const EN_VIVO: readonly { fuente: string; herramienta: string; guarda: boolean }[] = [
  { fuente: "transmilenio-gtfs-realtime", herramienta: "buses_en_vivo", guarda: false },
  { fuente: "idiger-sab-sensores", herramienta: "sensores_en_vivo", guarda: false },
];

/** Una pregunta que cruza sistemas, con la función que la responde y la prueba que la cubre. */
export interface Cruce {
  id: string;
  pregunta: string;
  sistemas: readonly Sistema[];
  funcion: string;
  herramienta: string;
  prueba: string;
}

/**
 * Los cruces de nivel 4: preguntas que cruzan sistemas, con su herramienta en el conector y su prueba.
 * La versión 1.0 todavía no expone ninguno: las funciones de la v0.5 siguen en `src/consultas.ts` y
 * `src/edificios.ts`, y vuelven aquí cuando el conector las responda para toda Bogotá
 * (`docs/HOJA_DE_RUTA.md`).
 */
export const CRUCES: readonly Cruce[] = [];

export const NIVELES = ["Catálogo", "Muestra", "En vivo", "Cruces", "Escenarios"] as const;

export interface Madurez {
  nivel: 0 | 1 | 2 | 3 | 4 | 5;
  nombre: string;
  /** Qué cumple de cada nivel, y por qué. */
  criterios: { nivel: number; nombre: string; cumple: boolean; porque: string }[];
  /** Niveles más altos que cumple sin tener los anteriores. */
  tambien: string[];
}

export interface EstadoDelSistema {
  id: Sistema;
  nombre: string;
  pregunta: string;
  fuentes: string[];
  fuentesVerificadas: number;
  capas: { zona: string; capa: string }[];
  enVivo: string[];
  cruces: string[];
  madurez: Madurez;
}

/** Lo mínimo que hace falta saber de una capa para ubicarla en un sistema. */
export interface CapaConFuente {
  id: string;
  fuente: string;
  zona: string;
  /** Las capas de indicadores cruzan varias fuentes; cuentan para el sistema de cada una. */
  fuentes_cruzadas?: string[];
}

export function estadoDeLosSistemas(fuentes: readonly Fuente[], capas: readonly CapaConFuente[]): EstadoDelSistema[] {
  const sistemaDe = new Map(fuentes.map((f) => [f.id, f.sistema]));
  return SISTEMAS.map((id) => {
    const propias = fuentes.filter((f) => f.sistema === id);
    const verificadas = propias.filter((f) => f.verificacion.estado === "responde" && f.licencia.verificada);
    const enSusCapas = capas.filter((c) => [c.fuente, ...(c.fuentes_cruzadas ?? [])].some((f) => sistemaDe.get(f) === id));
    const vivas = EN_VIVO.filter((v) => sistemaDe.get(v.fuente) === id);
    const cruces = CRUCES.filter((c) => c.sistemas.includes(id));

    const criterios = [
      {
        nivel: 1,
        nombre: NIVELES[0],
        cumple: verificadas.length > 0,
        porque: `${verificadas.length} de ${propias.length} fuentes responden y tienen la licencia confirmada en su ficha.`,
      },
      {
        nivel: 2,
        nombre: NIVELES[1],
        cumple: enSusCapas.length > 0,
        porque: enSusCapas.length > 0 ? `${enSusCapas.length} capas fechadas con huella usan sus fuentes.` : "Todavía no hay ninguna capa fechada con sus fuentes.",
      },
      {
        nivel: 3,
        nombre: NIVELES[2],
        cumple: vivas.length > 0,
        porque: vivas.length > 0 ? `En vivo con ${vivas.map((v) => v.herramienta).join(" y ")}, sin guardar el dato.` : "Todavía no hay conexión en vivo con ninguna de sus fuentes.",
      },
      {
        nivel: 4,
        nombre: NIVELES[3],
        cumple: cruces.length > 0,
        porque: cruces.length > 0 ? `${cruces.length} preguntas que cruzan con otros sistemas, cada una con su prueba.` : "Todavía no responde ninguna pregunta que cruce con otro sistema.",
      },
      { nivel: 5, nombre: NIVELES[4], cumple: false, porque: "Todavía no hay escenarios de «qué pasaría si»." },
    ];
    let nivel = 0;
    while (nivel < criterios.length && criterios[nivel]?.cumple) nivel += 1;
    const tambien = criterios.filter((c) => c.nivel > nivel + 1 && c.cumple).map((c) => `${c.nivel}. ${c.nombre}`);

    return {
      id,
      nombre: NOMBRE_SISTEMA[id],
      pregunta: PREGUNTAS_DEL_SISTEMA[id],
      fuentes: propias.map((f) => f.id),
      fuentesVerificadas: verificadas.length,
      capas: enSusCapas.map((c) => ({ zona: c.zona, capa: c.id })),
      enVivo: vivas.map((v) => v.herramienta),
      cruces: cruces.map((c) => c.id),
      madurez: {
        nivel: nivel as Madurez["nivel"],
        nombre: nivel === 0 ? "Sin empezar" : (NIVELES[nivel - 1] ?? ""),
        criterios,
        tambien,
      },
    };
  });
}
