import { z } from "zod";

import { GEOMETRIAS, SISTEMAS } from "../catalogo/esquema";

/**
 * Una muestra es una foto fechada de una fuente, recortada a una zona. No es el dato en vivo:
 * dice de dónde salió, con qué consulta, cuándo y bajo qué licencia, y trae su huella para
 * comprobar que nadie la cambió después.
 *
 * Desde la v0.3 el manifiesto tiene varias zonas: las de detalle (en 3D, con cada construcción) y la
 * ciudad entera, con una capa de indicadores por UPL calculada con la copia completa de la ciudad.
 */

const caja = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

export const zonaDeMuestra = z
  .object({
    id,
    nombre: z.string().min(2),
    caja,
    /** `detalle`: una caja de unos pocos km² con cada construcción. `ciudad`: toda Bogotá, por UPL. */
    tipo: z.enum(["detalle", "ciudad"]),
    localidad: z.string().nullable(),
    /** Por qué se eligió esta zona, en una o dos frases. */
    por_que: z.string().min(10),
    /** Si la zona sigue un límite oficial y no una caja: cuál es y cómo se decide qué entra. */
    limite: z.string().min(10).optional(),
  })
  .strict();

/** Un indicador de una capa de ciudad: qué mide, en qué unidad, de qué sistema y cómo se calculó. */
export const indicador = z
  .object({
    id: z.string().regex(/^[a-z0-9_]+$/),
    nombre: z.string().min(2),
    unidad: z.string().min(1),
    sistema: z.enum(SISTEMAS),
    fuentes: z.array(z.string()).min(1),
    como: z.string().min(10),
  })
  .strict();

export const capaMuestra = z
  .object({
    id,
    /** La zona del manifiesto a la que pertenece. */
    zona: id,
    fuente: z.string(),
    nombre: z.string().min(2),
    archivo: z.string().regex(/^([a-z0-9-]+\/)?[a-z0-9-]+\.geojson$/),
    geometria: z.enum(GEOMETRIAS),
    elementos: z.number().int().nonnegative(),
    bytes: z.number().int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    /** La consulta por zona o, si es un recorte de la copia de la ciudad, el archivo o consulta de origen. */
    consulta: z.url(),
    /**
     * `consulta-por-zona`: se le pidió la zona al servicio (el Centro, v0.1).
     * `recorte-de-la-ciudad`: se recortó de la copia completa de la ciudad (`npm run ciudad`).
     * `calculada`: se calculó cruzando capas de la copia de la ciudad.
     */
    metodo: z.enum(["consulta-por-zona", "recorte-de-la-ciudad", "calculada"]),
    /** Cuando el origen es un archivo oficial, la fecha en que la entidad lo publicó. */
    publicado: z.iso.date().nullable(),
    bajada: z.iso.datetime(),
    licencia: z.string().min(2),
    campos: z.array(z.string()),
    /** Campo numérico que da la altura o los pisos, si la capa lo tiene. */
    campo_altura: z.string().nullable(),
    /** En qué viene ese campo: pisos (construcciones) o metros (árboles). */
    unidad_altura: z.enum(["pisos", "metros"]).nullable(),
    /** True si la fuente tenía más elementos de los que se bajaron. */
    recortada: z.boolean(),
    /** Para las capas calculadas: las otras fuentes que entran en el cálculo. */
    fuentes_cruzadas: z.array(z.string()).optional(),
    /** Para las capas de indicadores: qué mide cada propiedad. */
    indicadores: z.array(indicador).optional(),
    /** Lo que esta capa no dice o no pudo calcular. */
    limites: z.array(z.string()).optional(),
  })
  .strict();

export const manifiesto = z
  .object({
    version: z.literal(2),
    generado: z.iso.datetime(),
    zonas: z.array(zonaDeMuestra).min(1),
    capas: z.array(capaMuestra),
  })
  .strict()
  .superRefine((m, ctx) => {
    const zonas = new Set(m.zonas.map((z) => z.id));
    const vistas = new Set<string>();
    for (const [i, c] of m.capas.entries()) {
      if (!zonas.has(c.zona)) ctx.addIssue({ code: "custom", path: ["capas", i, "zona"], message: `La zona «${c.zona}» no está en el manifiesto.` });
      const clave = `${c.zona}/${c.id}`;
      if (vistas.has(clave)) ctx.addIssue({ code: "custom", path: ["capas", i, "id"], message: `La capa ${clave} está repetida.` });
      vistas.add(clave);
    }
  });

export type ZonaDeMuestra = z.infer<typeof zonaDeMuestra>;
export type Indicador = z.infer<typeof indicador>;
export type CapaMuestra = z.infer<typeof capaMuestra>;
export type Manifiesto = z.infer<typeof manifiesto>;
