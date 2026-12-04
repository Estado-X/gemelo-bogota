/**
 * Pregúntale a Bogotá: el conector que deja a un asistente de IA (Claude u otro compatible con MCP)
 * consultar el gemelo. Responde con los lugares de toda Bogotá por bloques (educación, salud, seguridad y
 * emergencias, movilidad, cultura), con su dirección revisada contra Catastro, y con el catálogo de fuentes,
 * siempre diciendo de dónde sale cada dato y qué tan fresco es. No inventa: si algo no está, lo dice.
 * También lee en vivo, con mesura y sin guardar nada, los buses de TransMilenio y los sensores del IDIGER.
 *
 *   npm run pregunta      lo arranca por la entrada estándar, como lo espera un cliente MCP
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { DOMINIOS, NOMBRE_SISTEMA, SISTEMAS } from "../src/catalogo/esquema";
import { SUBTIPOS, type IdCategoriaLiviana, type Subtipo } from "../src/ciudad-liviana";
import { buscarFuentes } from "../src/consultas";
import { cargarCatalogo } from "../src/datos";
import { consultarBuses, ErrorEnVivo } from "../src/en-vivo";
import { consultarSensores } from "../src/en-vivo/idiger";
import { frescura } from "../src/frescura";
import { BLOQUES, cargarLugares, cerca, enManzana, ficha, filtrar, resumen, TODOS_LOS_SUBTIPOS } from "../src/lugares-ciudad";
import { cajaValida, CENTRO, DISTRITO, seCruzan, type Caja } from "../src/zona";

const VERSION = "1.0.0";

const servidor = new McpServer(
  { name: "preguntale-a-bogota", version: VERSION },
  {
    instructions:
      "Consulta el gemelo digital de Bogotá: los lugares de toda la ciudad por bloques (educación, salud, seguridad y emergencias, movilidad y cultura), " +
      "cada uno con su dirección revisada contra las placas de Catastro y su manzana, y el catálogo de fuentes de datos abiertos. " +
      "Empieza por `que_hay`. Cada respuesta trae su procedencia: repítela al usuario. Los lugares son una copia fechada, no datos en vivo; nunca los presentes como actuales. " +
      "Solo buses_en_vivo y sensores_en_vivo son en vivo: repite su hora y, si dicen atrasado, no lo presentes como actual. Los sensores del IDIGER tienen licencia no comercial: no los guardes. " +
      "Si una pregunta no se puede responder con estas herramientas, dilo en vez de suponer.",
  },
);

const texto = (valor: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(valor, null, 2) }] });
const aviso = (mensaje: string) => texto({ encontrada: false, mensaje });

const cajaEntrada = z.array(z.number()).length(4).describe("Zona como [oeste, sur, este, norte] en grados.");
const bloqueEntrada = z.enum(BLOQUES as [IdCategoriaLiviana, ...IdCategoriaLiviana[]]).describe("educacion, salud, seguridad, movilidad o cultura.");
const subtipoEntrada = z.enum(TODOS_LOS_SUBTIPOS as [Subtipo, ...Subtipo[]]).describe("colegio, ips, policia, cai, bomberos, cultural, transmilenio o metro.");
const limiteEntrada = z.number().int().min(1).max(200).default(25).describe("Cuántos lugares listar como máximo. Los conteos siempre son completos.");

function leerCaja(caja: number[] | undefined, porDefecto: Caja): Caja {
  if (!caja) return porDefecto;
  if (!cajaValida(caja)) throw new Error("La zona debe ser [oeste, sur, este, norte], con oeste < este y sur < norte.");
  if (!seCruzan(caja, DISTRITO)) throw new Error("Esa zona no queda en Bogotá.");
  return caja;
}

function procedencia(generado: string) {
  return `Copia fechada de los lugares de toda Bogotá, armada el ${generado.slice(0, 10)} con las fuentes que se listan. No es un dato en vivo.`;
}

servidor.registerTool(
  "que_hay",
  {
    title: "Qué hay en el gemelo",
    description:
      "Cuántos lugares tiene el gemelo en toda Bogotá por bloque y por tipo (colegios, instituciones de salud, estaciones de policía, CAI, bomberos, cultura, TransMilenio y metro), " +
      "cómo quedaron sus direcciones al revisarlas contra Catastro, y de qué fuentes salen, con su licencia y su fecha.",
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async () => {
    const a = await cargarLugares();
    return texto({
      lugares: a.equipamientos.length,
      bloques: resumen(a),
      fuentes: a.fuentes,
      siempre_a_la_vista: "En el visor, además, los árboles del Jardín Botánico, los parques del IDRD y la estructura ecológica principal (verde.pmtiles).",
      procedencia: procedencia(a.generado),
    });
  },
);

servidor.registerTool(
  "buscar_lugares",
  {
    title: "Buscar lugares",
    description: "Busca lugares de Bogotá por palabras del nombre o la dirección, por bloque y por tipo. Devuelve cada uno con su dirección revisada, su manzana y su fuente.",
    inputSchema: {
      texto: z.string().max(120).optional().describe("Palabras, por ejemplo «hospital san ignacio» o «CAI chapinero»."),
      bloque: bloqueEntrada.optional(),
      tipo: subtipoEntrada.optional(),
      limite: limiteEntrada,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ texto: palabras, bloque, tipo, limite }) => {
    const a = await cargarLugares();
    if (bloque && tipo && !(SUBTIPOS[bloque] as readonly string[]).includes(tipo)) return aviso(`El tipo «${tipo}» no es del bloque «${bloque}».`);
    const halladas = filtrar(a.equipamientos, { texto: palabras, bloque, subtipo: tipo });
    return texto({ total: halladas.length, lugares: halladas.slice(0, limite).map((e) => ficha(e, a)), procedencia: procedencia(a.generado) });
  },
);

servidor.registerTool(
  "lugares_en_manzana",
  {
    title: "Lugares de una manzana",
    description: "Los lugares que caen en una manzana catastral, dado su código (el que devuelven buscar_lugares y lugares_cerca, o el de la ficha del visor).",
    inputSchema: { manzana: z.string().min(3).max(20).describe("El código de la manzana catastral, por ejemplo «001209012».") },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ manzana }) => {
    const a = await cargarLugares();
    const halladas = enManzana(a.equipamientos, manzana);
    if (halladas.length === 0) return aviso(`No hay lugares del gemelo en la manzana «${manzana}». Puede que la manzana exista y no tenga ninguno de estos lugares.`);
    return texto({ manzana, total: halladas.length, lugares: halladas.map((e) => ficha(e, a)), procedencia: procedencia(a.generado) });
  },
);

servidor.registerTool(
  "lugares_cerca",
  {
    title: "Lugares cerca de un punto",
    description: "Los lugares a cierta distancia de un punto de Bogotá, del más cercano al más lejano, con la distancia en línea recta (no por calles).",
    inputSchema: {
      lon: z.number().describe("Longitud en grados, por ejemplo -74.0759."),
      lat: z.number().describe("Latitud en grados, por ejemplo 4.5981."),
      radio: z.number().int().min(50).max(3000).default(500).describe("Metros, en línea recta."),
      bloque: bloqueEntrada.optional(),
      tipo: subtipoEntrada.optional(),
      limite: limiteEntrada,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ lon, lat, radio, bloque, tipo, limite }) => {
    const [oeste, sur, este, norte] = DISTRITO;
    if (lon < oeste || lon > este || lat < sur || lat > norte) return aviso("Ese punto no queda en Bogotá.");
    const a = await cargarLugares();
    const halladas = cerca(filtrar(a.equipamientos, { bloque, subtipo: tipo }), lon, lat, radio);
    return texto({
      radio_m: radio,
      total: halladas.length,
      lugares: halladas.slice(0, limite).map((e) => ({ ...ficha(e, a), metros_en_linea_recta: e.metros })),
      procedencia: procedencia(a.generado),
    });
  },
);

servidor.registerTool(
  "buscar_fuentes",
  {
    title: "Buscar fuentes de datos",
    description: "Busca en el catálogo de datos abiertos de Bogotá por palabras, por sistema urbano y por dominio. Devuelve quién publica cada fuente, su licencia y qué tan fresca está.",
    inputSchema: {
      texto: z.string().max(120).optional().describe("Palabras a buscar, por ejemplo «construcciones pisos» o «calidad del aire»."),
      sistema: z.enum(SISTEMAS).optional(),
      dominio: z.enum(DOMINIOS).optional(),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ texto: palabras, sistema, dominio }) => {
    const { fuentes } = await cargarCatalogo();
    const halladas = buscarFuentes(fuentes, { texto: palabras, dominio }).filter((f) => !sistema || f.sistema === sistema);
    return texto({
      total: halladas.length,
      fuentes: halladas.map((f) => ({
        id: f.id,
        nombre: f.nombre,
        entidad: f.entidad,
        sistema: NOMBRE_SISTEMA[f.sistema],
        dominio: f.dominio,
        licencia: f.licencia.verificada ? f.licencia.nombre : `${f.licencia.nombre} (sin confirmar)`,
        frescura: f.frescura.texto,
        estado: f.verificacion.estado,
      })),
    });
  },
);

servidor.registerTool(
  "describir_fuente",
  {
    title: "Describir una fuente",
    description: "Todo lo que el catálogo sabe de una fuente: su sistema, dónde está, cómo se accede, su licencia, cada cuánto se renueva y sus límites.",
    inputSchema: { id: z.string().max(80).describe("El id de la fuente, como lo devuelve buscar_fuentes.") },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  async ({ id }) => {
    const { fuentes } = await cargarCatalogo();
    const f = fuentes.find((x) => x.id === id);
    if (!f) return texto({ encontrada: false, mensaje: `No hay una fuente con el id «${id}». Usa buscar_fuentes para verlas.` });
    return texto({ encontrada: true, fuente: f, sistema: NOMBRE_SISTEMA[f.sistema], frescura: frescura(f.actualizacion.ultima, f.actualizacion.frecuencia) });
  },
);

servidor.registerTool(
  "buses_en_vivo",
  {
    title: "Buses en vivo",
    description:
      "Los buses de TransMilenio que hay ahora en una zona, con su ruta, su posición y la hora de su último reporte, " +
      "leídos del GTFS Realtime oficial. Dice si el dato está en vivo o atrasado: un reporte de más de cinco minutos " +
      "no se cuenta como en vivo. El dato no se guarda.",
    inputSchema: {
      caja: cajaEntrada.optional().describe("Zona como [oeste, sur, este, norte] en grados. Si no se da, el Centro."),
      limite: z.number().int().min(1).max(500).default(50).describe("Cuántos buses listar como máximo. Los conteos siempre son completos."),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ caja, limite }) => {
    const zona = leerCaja(caja, CENTRO.caja);
    try {
      const respuesta = await consultarBuses(zona, { limite });
      return texto(caja ? respuesta : { zona_nombre: CENTRO.nombre, ...respuesta });
    } catch (error) {
      if (!(error instanceof ErrorEnVivo)) throw error;
      return {
        ...texto({ en_vivo: null, error: { codigo: error.codigo, mensaje: error.message }, procedencia: "No hay dato en vivo en este momento: no se presenta ninguno." }),
        isError: true,
      };
    }
  },
);

servidor.registerTool(
  "sensores_en_vivo",
  {
    title: "Lluvia y nivel de quebradas en vivo",
    description:
      "Los sensores del Sistema de Alerta de Bogotá (IDIGER): pluviómetros (lluvia) o sensores de nivel de quebradas y ríos, con su última lectura y su hora. " +
      "Una lectura de más de 15 minutos no se cuenta como en vivo. Licencia no comercial: el gemelo no guarda ni redistribuye estas lecturas.",
    inputSchema: {
      tipo: z.enum(["lluvia", "nivel"]).default("lluvia"),
      caja: cajaEntrada.optional().describe("Zona como [oeste, sur, este, norte] en grados. Si no se da, toda Bogotá."),
      limite: z.number().int().min(1).max(200).default(50),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  async ({ tipo, caja, limite }) => {
    const area = leerCaja(caja, DISTRITO);
    try {
      return texto(await consultarSensores(tipo, area, { limite }));
    } catch (error) {
      if (!(error instanceof ErrorEnVivo)) throw error;
      return {
        ...texto({ en_vivo: null, error: { codigo: error.codigo, mensaje: error.message }, procedencia: "No hay lectura en vivo del Sistema de Alerta en este momento: no se presenta ninguna." }),
        isError: true,
      };
    }
  },
);

await servidor.connect(new StdioServerTransport());
