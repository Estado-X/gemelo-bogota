/**
 * Vigila las fuentes del catálogo: pregunta, con una petición liviana, si cada una sigue respondiendo.
 *
 *   node node_modules/tsx/dist/cli.mjs scripts/vigilar-fuentes.ts
 *
 * Opciones:
 *   --pausa=1000     milisegundos de pausa entre una petición y la siguiente (por defecto 1000)
 *   --limite=20000   milisegundos de espera por respuesta antes de dar la fuente por perdida (por defecto 20000)
 *   --solo=id,id     vigila solo esas fuentes y no toca el informe (para probar una ficha nueva)
 *   --sin-escribir   muestra el resultado pero no reescribe docs/VIGILANCIA.md
 *
 * Escribe `docs/VIGILANCIA.md` con la fecha, el estado y el tiempo de respuesta de cada fuente. Sale con
 * error (código 1) si una fuente que respondía —según su ficha o el informe anterior— dejó de hacerlo.
 * No baja datos y no usa llaves ni cuentas.
 *
 * Se corre a mano desde un computador en Colombia (`npm run vigilar`), no en GitHub: varios servidores del
 * Distrito y del DANE no les contestan a servidores de fuera del país. El 11 de diciembre de 2026, desde
 * GitHub, 16 fuentes salían «sin conexión» mientras desde Bogotá respondían en menos de un segundo.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { cargarCatalogo, RAIZ } from "../src/datos";
import { dormirReal, informe, leerInformeAnterior, medir, veredicto, type Medicion } from "../src/vigilancia";

const opcion = (nombre: string): string | undefined => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.split("=").slice(1).join("=");
const numero = (nombre: string, porDefecto: number): number => {
  const crudo = opcion(nombre);
  if (crudo === undefined) return porDefecto;
  const n = Number(crudo);
  if (!Number.isFinite(n) || n < 0) {
    console.error(`La opción --${nombre} debe ser un número de milisegundos, y llegó «${crudo}».`);
    process.exit(2);
  }
  return n;
};

const pausaMs = numero("pausa", 1_000);
const limiteMs = numero("limite", 20_000);
const solo = opcion("solo")?.split(",").map((s) => s.trim()).filter(Boolean);
const escribir = !process.argv.includes("--sin-escribir") && solo === undefined;

const { fuentes, errores } = await cargarCatalogo();
if (errores.length > 0) {
  for (const e of errores) console.error(`✗ ${e.archivo}: ${e.problemas.join(" · ")}`);
  console.error("El catálogo tiene fichas con problemas; arréglalas antes de vigilar (npm run catalogo).");
  process.exit(1);
}

const aVigilar = solo ? fuentes.filter((f) => solo.includes(f.id)) : fuentes;
if (solo) {
  const faltan = solo.filter((id) => !fuentes.some((f) => f.id === id));
  if (faltan.length > 0) {
    console.error(`No hay fichas con estos ids: ${faltan.join(", ")}`);
    process.exit(2);
  }
}

const rutaInforme = join(RAIZ, "docs", "VIGILANCIA.md");
let anterior = new Map<string, boolean>();
try {
  anterior = leerInformeAnterior(await readFile(rutaInforme, "utf8"));
} catch {
  // Primera vigilancia: se compara solo con lo que dicen las fichas.
}

console.log(`Vigilando ${aVigilar.length} fuentes (pausa ${pausaMs} ms, límite ${limiteMs} ms)…`);
const mediciones: Medicion[] = [];
for (const [i, f] of aVigilar.entries()) {
  if (i > 0) await dormirReal(pausaMs);
  const m = await medir(f, { limiteMs });
  mediciones.push(m);
  console.log(`${m.responde ? "✓" : "✗"} ${f.id.padEnd(42)} ${String(m.http ?? "---").padEnd(4)} ${m.ms === null ? "      " : `${String(m.ms).padStart(5)}ms`}  ${m.responde ? "" : m.nota}`);
}

const v = veredicto(mediciones, aVigilar, anterior);
const ahora = new Date();
if (escribir) {
  await writeFile(rutaInforme, informe({ ahora, mediciones, fuentes: aVigilar, anterior, limiteMs, pausaMs }), "utf8");
  console.log("docs/VIGILANCIA.md al día.");
}

const responden = mediciones.filter((m) => m.responde).length;
console.log(`${mediciones.length} fuentes · ${responden} responden · ${v.cayeron.length} dejaron de responder · ${v.volvieron.length} volvieron a responder.`);
for (const m of v.volvieron) console.log(`↺ ${m.id} volvió a responder: revisa su ficha.`);
if (v.cayeron.length > 0) {
  for (const m of v.cayeron) console.error(`✗ ${m.id} respondía y dejó de hacerlo: ${m.nota}`);
  process.exit(1);
}
