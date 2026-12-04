import { z } from "zod";

import { GEOMETRIAS } from "../catalogo/esquema";

/**
 * La copia completa de la ciudad: lo que el gemelo baja de toda Bogotá para calcular indicadores y
 * cruces exactos. Vive fuera del repositorio (en `ciudad/`, o donde diga `GEMELO_CIUDAD`) porque pesa
 * gigas; al repositorio solo llega lo que se calcula con ella, que es liviano y tiene su procedencia.
 *
 * Cada capa queda como NDJSON: un elemento GeoJSON por línea, para leerla por partes sin cargarla
 * entera en memoria.
 */

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** Una capa del plan de la ciudad: de qué fuente sale y cómo se baja. */
export const capaDeCiudad = z
  .object({
    id,
    fuente: z.string(),
    nombre: z.string().min(2),
    /**
     * `archivo`: la descarga completa que publica la entidad (una sola petición, la forma que menos
     * carga su servidor). `servicio`: el servicio de mapas, por páginas y con pausas.
     */
    modo: z.enum(["archivo", "servicio"]),
    /** Para `archivo`: la dirección exacta del recurso en el portal de datos abiertos. */
    url_archivo: z.url().optional(),
    /** Para `archivo`: la fecha en que la entidad publicó ese recurso, tal como la dice el portal. */
    publicado: z.iso.date().optional(),
    /** Para `servicio`, cuando la ficha apunta al servicio completo y no a una capa. */
    subcapa: z.number().int().nonnegative().nullable().default(null),
    /** Campos que se guardan. Pocos, y nunca datos de contacto ni de personas. */
    campos: z.array(z.string().min(1)).min(1),
    /** Si el archivo trae los nombres cortados (p. ej. `Altura_Tot`), cómo se llaman en el servicio. */
    renombrar: z.record(z.string(), z.string()).optional(),
    campo_altura: z.string().nullable().default(null),
    unidad_altura: z.enum(["pisos", "metros"]).nullable().default(null),
    /** Simplifica la geometría en el servidor hasta esta tolerancia en metros (polígonos enormes). */
    generalizar_m: z.number().positive().max(20).optional(),
    /** Elementos por página, si el servidor se atora con la página completa. */
    pagina: z.number().int().positive().max(2000).optional(),
    /** Solo la tabla, sin geometría: para unirla por código a otra capa (el servicio no da las formas). */
    solo_atributos: z.boolean().optional(),
    /** Filtro del servicio (`where`), para capas nacionales: por ejemplo, solo el municipio de Bogotá. */
    filtro: z.string().min(3).max(200).optional(),
    /** Para `archivo`: qué trae adentro. GeoJSON (por defecto) o una tabla CSV, sin formas. */
    formato: z.enum(["geojson", "csv"]).optional(),
  })
  .strict()
  .refine((c) => c.modo !== "archivo" || (c.url_archivo !== undefined && c.publicado !== undefined), {
    message: "Una capa que se baja como archivo dice su dirección y su fecha de publicación.",
  })
  .refine((c) => c.formato !== "csv" || c.solo_atributos === true, {
    message: "Un CSV no trae formas: la capa debe ser solo_atributos.",
  });

export const planDeCiudad = z.array(capaDeCiudad);
export type CapaDeCiudad = z.infer<typeof capaDeCiudad>;

/** Una capa ya bajada, con su procedencia y su huella. */
export const capaBajada = z
  .object({
    id,
    fuente: z.string(),
    nombre: z.string().min(2),
    archivo: z.string().regex(/^capas\/[a-z0-9-]+\.ndjson$/),
    geometria: z.enum(GEOMETRIAS),
    elementos: z.number().int().nonnegative(),
    bytes: z.number().int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    origen: z
      .object({
        modo: z.enum(["archivo", "servicio"]),
        /** El archivo oficial o la consulta (sin la paginación) con la que se bajó. */
        url: z.url(),
        /** Para un archivo: la fecha en que la entidad lo publicó. */
        publicado: z.iso.date().nullable(),
        /** Huella del archivo oficial tal como llegó, antes de recortarle campos. */
        sha256_original: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
        bytes_original: z.number().int().positive().nullable(),
      })
      .strict(),
    bajada: z.iso.datetime(),
    licencia: z.string().min(2),
    campos: z.array(z.string()),
    campo_altura: z.string().nullable(),
    unidad_altura: z.enum(["pisos", "metros"]).nullable(),
    /** Elementos que llegaron sin geometría y no se guardaron. */
    sin_geometria: z.number().int().nonnegative(),
  })
  .strict();

export const manifiestoCiudad = z
  .object({
    version: z.literal(1),
    generado: z.iso.datetime(),
    capas: z.array(capaBajada),
  })
  .strict();

export type CapaBajada = z.infer<typeof capaBajada>;
export type ManifiestoCiudad = z.infer<typeof manifiestoCiudad>;
