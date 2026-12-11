/**
 * Las copias diarias: la agenda cultural de bogota.gov.co y los cortes de agua programados del Acueducto,
 * en `muestras/copias/` con la forma de `src/ciudad-liviana.ts` (`ArchivoAgenda` y `ArchivoCortes`).
 *
 *   npm run copias
 *
 * Opciones:
 *   --solo=cortes                   hace solo la de los cortes (en pausa: ver abajo)
 *   --detalles=60                   cuántas páginas de eventos abre como máximo (por defecto 60)
 *   --pausa=1000                    milisegundos entre una petición y la siguiente (por defecto 1000)
 *   --cortes-html=ruta              lee los cortes de una página que guardaste desde tu navegador, sin pedirla
 *   --agenda-html=ruta              lo mismo con la portada de la agenda (las páginas de los eventos sí se piden)
 *   --sin-escribir                  muestra lo que haría, sin tocar los archivos
 *
 * Los cortes de agua están en pausa (decisión de Juan, 10 dic 2026): la página del Acueducto responde a los
 * programas con una verificación de robots (Radware) y no se intenta pasarla. `npm run copias` hace solo la
 * agenda; los cortes solo se copian a mano, con `--solo=cortes --cortes-html=<página guardada desde tu navegador>`,
 * y el visor no los muestra hasta que el Acueducto publique un dato abierto.
 *
 * Son fotos del día, no datos en vivo: cada archivo dice de dónde salió y cuándo se copió. Los lugares y los
 * barrios se ubican con los índices de `muestras/copias/` (`npm run copias:lugares` los rehace desde la copia
 * de la ciudad), sin geocodificadores ni llaves. Si una página falla o cambió de forma, su archivo anterior
 * queda como estaba y el programa sale con error (código 1), diciendo cuál falló.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { ARCHIVO_AGENDA, ARCHIVO_CORTES, CARPETA_COPIAS, type ArchivoAgenda, type ArchivoCortes, type EventoAgenda } from "../src/ciudad-liviana";
import { RAIZ } from "../src/datos";
import { armarEvento, leerDetalle, leerTarjetas, ordenarEventos, sigueVigente, tarjetaVencida, URL_AGENDA, type DetalleAgenda } from "./copias/agenda";
import { soloCambiaLaHora } from "./copias/cambio";
import { armarCorte, corteVigente, esPaginaDeBloqueo, leerCortes, URL_CORTES } from "./copias/cortes";
import { dormir, pedirPagina } from "./copias/red";
import { decodificarPagina, hoyEnBogota } from "./copias/texto";
import { ARCHIVO_BARRIOS, ARCHIVO_LUGARES, type IndiceBarrios, type IndiceLugares } from "./copias/ubicar";

const opcion = (nombre: string): string | undefined => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.split("=").slice(1).join("=");
const numero = (nombre: string, porDefecto: number): number => {
  const crudo = opcion(nombre);
  if (crudo === undefined) return porDefecto;
  const n = Number(crudo);
  if (!Number.isFinite(n) || n < 0) {
    console.error(`La opción --${nombre} debe ser un número, y llegó «${crudo}».`);
    process.exit(2);
  }
  return n;
};

const solo = opcion("solo");
if (solo !== undefined && solo !== "agenda" && solo !== "cortes") {
  console.error(`La opción --solo va con «agenda» o «cortes», y llegó «${solo}».`);
  process.exit(2);
}
const maxDetalles = numero("detalles", 60);
const pausaMs = numero("pausa", 1_000);
const escribir = !process.argv.includes("--sin-escribir");
const carpeta = join(RAIZ, CARPETA_COPIAS);

const NOTA = "Copia diaria de la página pública; no es dato en vivo. Puede no incluir todo lo que publica la página.";

/**
 * Escribe primero a un archivo temporal y luego lo cambia de nombre: si algo se cae a medias, la copia anterior
 * queda entera. Si la copia nueva es igual a la anterior salvo la hora, no escribe nada y devuelve `false`.
 */
async function guardar(archivo: string, datos: unknown): Promise<boolean> {
  const ruta = join(carpeta, archivo);
  let anterior: unknown = null;
  try {
    anterior = JSON.parse(await readFile(ruta, "utf8"));
  } catch {
    // No hay copia anterior (o no se pudo leer): se escribe la nueva.
  }
  if (soloCambiaLaHora(anterior, datos)) return false;
  await mkdir(carpeta, { recursive: true });
  await writeFile(`${ruta}.tmp`, `${JSON.stringify(datos, null, 2)}\n`, "utf8");
  await rename(`${ruta}.tmp`, ruta);
  return true;
}

const IGUAL = " Igual a la copia anterior: el archivo no se reescribe.";

async function leerIndice<T>(archivo: string): Promise<T> {
  try {
    return JSON.parse(await readFile(join(carpeta, archivo), "utf8")) as T;
  } catch {
    throw new Error(`Falta el índice muestras/copias/${archivo}. Rehazlo con npm run copias:lugares (necesita la copia de la ciudad).`);
  }
}

async function leerLocal(ruta: string): Promise<string> {
  return decodificarPagina(new Uint8Array(await readFile(ruta)), null).texto;
}

async function copiarAgenda(): Promise<string> {
  const indice = await leerIndice<IndiceLugares>(ARCHIVO_LUGARES);
  const hoy = hoyEnBogota();
  const local = opcion("agenda-html");
  const portada = local ? await leerLocal(local) : (await pedirPagina(URL_AGENDA)).texto;
  const tarjetas = leerTarjetas(portada, hoy);
  if (tarjetas.length === 0) throw new Error("La portada de la agenda no trae tarjetas de eventos: la página cambió de forma. Revisa leerTarjetas en scripts/copias/agenda.ts.");

  const porAbrir = tarjetas.filter((t) => !tarjetaVencida(t, hoy));
  let abiertas = 0;
  let fallidas = 0;
  const eventos: EventoAgenda[] = [];
  for (const tarjeta of porAbrir) {
    let detalle: DetalleAgenda | null = null;
    if (abiertas < maxDetalles && tarjeta.url.startsWith("https://bogota.gov.co/")) {
      await dormir(pausaMs);
      abiertas++;
      try {
        detalle = leerDetalle((await pedirPagina(tarjeta.url)).texto, hoy);
      } catch (e) {
        fallidas++;
        console.warn(`  · No se pudo abrir ${tarjeta.url}: ${e instanceof Error ? e.message : e}. Va con lo que dice su tarjeta.`);
      }
    }
    const evento = armarEvento(tarjeta, detalle, indice, hoy);
    if (sigueVigente(evento, hoy)) eventos.push(evento);
  }
  if (abiertas > 0 && fallidas === abiertas) throw new Error("No se pudo abrir ninguna página de evento: puede ser un bloqueo o una caída del sitio.");

  const archivo: ArchivoAgenda = {
    version: 1,
    origen: { fuente: "alcaldia-agenda-cultural", nombre: "Agenda cultural de Bogotá (bogota.gov.co)", url: URL_AGENDA, copiada: new Date().toISOString(), nota: NOTA },
    eventos: ordenarEventos(eventos),
  };
  const igual = escribir && !(await guardar(ARCHIVO_AGENDA, archivo));
  const ubicados = eventos.filter((e) => e.lon !== null).length;
  return `Agenda: ${tarjetas.length} tarjetas, ${tarjetas.length - eventos.length} ya terminaron, ${eventos.length} eventos vigentes, ${ubicados} ubicados en el mapa (${abiertas} páginas abiertas${fallidas ? `, ${fallidas} fallaron` : ""}).${igual ? IGUAL : ""}`;
}

async function copiarCortes(): Promise<string> {
  const indice = await leerIndice<IndiceBarrios>(ARCHIVO_BARRIOS);
  const local = opcion("cortes-html");
  let html: string;
  if (local) html = await leerLocal(local);
  else {
    const pagina = await pedirPagina(URL_CORTES);
    if (esPaginaDeBloqueo(pagina.texto, pagina.urlFinal)) {
      throw new Error(
        "La página de cortes del Acueducto respondió con su verificación de robots (Radware). No se intenta pasarla. " +
          "Si quieres la copia de hoy, abre la página en tu navegador, guárdala y corre: npm run copias -- --solo=cortes --cortes-html=<ruta>",
      );
    }
    html = pagina.texto;
  }
  const filas = leerCortes(html);
  if (filas === null) throw new Error("La página de cortes no trae la tabla con LOCALIDAD y BARRIOS: cambió de forma. Revisa leerCortes en scripts/copias/cortes.ts.");
  const vigentes = filas.filter((f) => corteVigente(f));
  const cortes = vigentes.map((f) => armarCorte(f, indice));

  const archivo: ArchivoCortes = {
    version: 1,
    origen: {
      fuente: "eaab-cortes-programados",
      nombre: "Programación de cortes de agua (Acueducto de Bogotá)",
      url: URL_CORTES,
      copiada: new Date().toISOString(),
      nota: `${NOTA} Cada punto es el centro de los barrios que se encontraron entre los sectores catastrales, no el tramo exacto del corte.`,
    },
    cortes,
  };
  const igual = escribir && !(await guardar(ARCHIVO_CORTES, archivo));
  const ubicados = cortes.filter((c) => c.lon !== null).length;
  return `Cortes de agua: ${filas.length} en la tabla, ${cortes.length} todavía no terminan, ${ubicados} ubicados por barrio.${igual ? IGUAL : ""}`;
}

const tareas: Array<[string, () => Promise<string>]> = [];
if (solo !== "cortes") tareas.push(["agenda", copiarAgenda]);
if (solo === "cortes") tareas.push(["cortes de agua", copiarCortes]);

let fallas = 0;
for (const [nombre, tarea] of tareas) {
  try {
    console.log(`✓ ${await tarea()}${escribir ? "" : " (sin escribir)"}`);
  } catch (e) {
    fallas++;
    console.error(`✗ La copia de ${nombre} no se hizo; su archivo anterior queda como estaba. ${e instanceof Error ? e.message : e}`);
  }
}
if (fallas > 0) process.exit(1);
