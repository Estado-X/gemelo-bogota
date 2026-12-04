/**
 * Revisa el catálogo y escribe `docs/CATALOGO.md`.
 *
 *   npm run catalogo                  revisa y reescribe el documento
 *   tsx scripts/revisar-catalogo.ts --solo-revisar   solo revisa (lo usa `npm run check`)
 *
 * Sale con error si una fuente no cumple el esquema, así un dato mal escrito no llega al repositorio.
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { NOMBRE_SISTEMA, SISTEMAS, type Fuente } from "../src/catalogo/esquema";
import { cargarCatalogo, RAIZ } from "../src/datos";
import { frescura } from "../src/frescura";
import { estadoDeLosSistemas } from "../src/sistemas";

const soloRevisar = process.argv.includes("--solo-revisar");
const { fuentes, errores } = await cargarCatalogo();

for (const e of errores) {
  console.error(`✗ ${e.archivo}`);
  for (const p of e.problemas) console.error(`    ${p}`);
}

const verificadas = fuentes.filter((f) => f.verificacion.estado === "responde").length;
const conLicencia = fuentes.filter((f) => f.licencia.verificada).length;
console.log(`${fuentes.length} fuentes válidas · ${verificadas} responden · ${conLicencia} con licencia confirmada · ${errores.length} con problemas`);

if (errores.length > 0) process.exit(1);
if (soloRevisar) process.exit(0);

const celda = (texto: string) => texto.replace(/\|/g, "\\|").replace(/\n/g, " ");
const ESTADO: Record<Fuente["verificacion"]["estado"], string> = {
  responde: "Responde",
  "no-responde": "No responde",
  "sin-verificar": "Sin verificar",
};

const fechaRevision = fuentes.map((f) => f.verificacion.fecha).sort().at(-1) ?? "[sin fecha]";
const lineas: string[] = [
  "# Catálogo de datos abiertos de Bogotá",
  "",
  `Lo genera \`npm run catalogo\` a partir de \`catalogo/fuentes/\`. No se edita a mano. Última revisión de las fuentes: ${fechaRevision}.`,
  "",
  `**${fuentes.length} fuentes** · ${verificadas} responden · ${conLicencia} con la licencia confirmada en su ficha.`,
  "",
  "Cada fuente dice quién la publica, con qué licencia, cada cuánto se renueva y qué tan fresca está hoy. Lo que no se pudo confirmar va en «Límites».",
  "",
  `La columna «Hoy» se calculó el ${new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", dateStyle: "short" }).format(new Date())} (hora de Bogotá), el día en que se generó este documento: pasado ese día, léela con ese día en mente o vuelve a generarlo.`,
  "",
];

// Las fuentes de cada sistema y lo que el conector lee en vivo, calculado con el catálogo (no se escribe a mano).
// Qué cubre la v1 de cada sistema en el visor y en el conector lo dice docs/MARCO.md.
const estado = estadoDeLosSistemas(fuentes, []);
lineas.push(
  "## Los siete sistemas en el catálogo",
  "",
  "Los sistemas son los de `docs/MARCO.md`, que también dice qué cubre la versión 1.0 de cada uno en el visor y en el conector. Una fuente verificada responde y tiene la licencia confirmada en su ficha.",
  "",
  "| Sistema | Fuentes | Verificadas | En vivo, en el conector |",
  "| --- | --- | --- | --- |",
);
for (const s of estado) {
  lineas.push(`| ${s.nombre} | ${s.fuentes.length} | ${s.fuentesVerificadas} | ${s.enVivo.map((h) => `\`${h}\``).join(", ") || "—"} |`);
}
lineas.push("");

for (const sistema of SISTEMAS) {
  const delDominio = fuentes.filter((f) => f.sistema === sistema);
  if (delDominio.length === 0) continue;
  lineas.push(`## ${NOMBRE_SISTEMA[sistema]}`, "", "| Fuente | Entidad | Licencia | Se renueva | Hoy | Estado |", "| --- | --- | --- | --- | --- | --- |");
  for (const f of delDominio) {
    const hoy = frescura(f.actualizacion.ultima, f.actualizacion.frecuencia).texto;
    const licencia = f.licencia.verificada ? f.licencia.nombre : `${f.licencia.nombre} (sin confirmar)`;
    lineas.push(
      `| [${celda(f.nombre)}](${f.url_ficha}) · \`${f.id}\` | ${celda(f.entidad)} | ${celda(licencia)} | ${f.actualizacion.frecuencia} | ${celda(hoy)} | ${ESTADO[f.verificacion.estado]} |`,
    );
  }
  lineas.push("");
}

const conLimites = fuentes.filter((f) => f.limites.length > 0);
if (conLimites.length > 0) {
  lineas.push("## Límites", "");
  for (const f of conLimites) lineas.push(`- **${f.nombre}** (\`${f.id}\`): ${f.limites.map(celda).join(" · ")}`);
  lineas.push("");
}

await writeFile(join(RAIZ, "docs", "CATALOGO.md"), lineas.join("\n"), "utf8");
console.log("docs/CATALOGO.md al día.");
