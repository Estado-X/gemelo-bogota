import { z } from "zod";

/**
 * Una fuente del catálogo: un conjunto de datos abiertos de Bogotá, dicho como lo diría su ficha oficial.
 * Cada campo sale de la ficha o de una consulta que alguien hizo y fechó. Lo que la ficha no dice
 * queda en `null` o en `limites`, nunca supuesto.
 */

export const DOMINIOS = ["movilidad", "territorio", "ambiente", "riesgo", "servicios", "poblacion", "economia", "gobierno"] as const;
export const TIPOS_DE_ACCESO = ["descarga", "api", "servicio-mapa", "tiempo-real"] as const;
export const FRECUENCIAS = ["tiempo-real", "diaria", "semanal", "mensual", "anual", "irregular", "desconocida"] as const;
export const GEOMETRIAS = ["punto", "linea", "poligono", "ninguna", "raster"] as const;
export const ESTADOS = ["responde", "no-responde", "sin-verificar"] as const;

export type Dominio = (typeof DOMINIOS)[number];
export type Frecuencia = (typeof FRECUENCIAS)[number];
export type Geometria = (typeof GEOMETRIAS)[number];

/** Nombre en español claro de cada dominio, para títulos y lectores de pantalla. */
export const NOMBRE_DOMINIO: Record<Dominio, string> = {
  movilidad: "Movilidad",
  territorio: "Territorio",
  ambiente: "Ambiente",
  riesgo: "Riesgo",
  servicios: "Servicios",
  poblacion: "Población",
  economia: "Economía",
  gobierno: "Gobierno",
};

/**
 * Los siete sistemas urbanos del marco (`docs/MARCO.md`). Cada fuente pertenece a uno: así el gemelo
 * se organiza como la ciudad funciona, no por la entidad que publica ni por el tema del portal.
 */
export const SISTEMAS = ["suelo", "servicios", "movilidad", "ambiente", "riesgo", "equipamientos", "poblacion"] as const;
export type Sistema = (typeof SISTEMAS)[number];

export const NOMBRE_SISTEMA: Record<Sistema, string> = {
  suelo: "Suelo y construcción",
  servicios: "Servicios públicos y redes",
  movilidad: "Movilidad",
  ambiente: "Ambiente y estructura ecológica",
  riesgo: "Riesgo",
  equipamientos: "Equipamientos y espacio público",
  poblacion: "Población y economía",
};

const fecha = z.iso.date();

export const fuente = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "El id va en minúsculas, con guiones."),
    nombre: z.string().min(2),
    entidad: z.string().min(2),
    dominio: z.enum(DOMINIOS),
    /** El sistema urbano al que pertenece la fuente, según `docs/MARCO.md`. */
    sistema: z.enum(SISTEMAS),
    descripcion: z.string().min(10),
    url_ficha: z.url(),
    acceso: z.object({
      tipo: z.enum(TIPOS_DE_ACCESO),
      url: z.url(),
      formatos: z.array(z.string().min(1)).min(1),
    }),
    licencia: z.object({
      nombre: z.string().min(2),
      url: z.url().nullable(),
      verificada: z.boolean(),
    }),
    actualizacion: z.object({
      frecuencia: z.enum(FRECUENCIAS),
      ultima: fecha.nullable(),
      nota: z.string(),
    }),
    geometria: z.enum(GEOMETRIAS),
    muestra_centro: z
      .object({
        consulta_probada: z.boolean(),
        elementos: z.number().int().nonnegative().nullable(),
        campos_utiles: z.array(z.string()),
        nota: z.string(),
      })
      .nullable(),
    verificacion: z.object({
      fecha,
      estado: z.enum(ESTADOS),
      como: z.string().min(3),
    }),
    limites: z.array(z.string()),
  })
  .strict();

export type Fuente = z.infer<typeof fuente>;
