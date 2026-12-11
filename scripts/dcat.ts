/**
 * Escribe el catálogo del gemelo en DCAT-AP 3.0.1 (`catalogo/dcat-ap.jsonld`), el perfil europeo para
 * catálogos de datos abiertos.
 *
 *   npm run dcat
 *
 * Lo arma con las fichas de `catalogo/fuentes/` y con lo que dicen los archivos de `muestras/`. No
 * consulta ningún servidor. Correrlo después de cambiar una ficha o de rehacer un archivo del gemelo:
 * la prueba `pruebas/dcat.test.ts` avisa si el archivo guardado quedó atrás.
 */
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { armarCatalogoDcat, RUTA_DCAT, textoDelCatalogo, URL_DCAT } from "../src/catalogo/dcat";
import { leerArchivosDelGemelo } from "../src/catalogo/dcat-archivos";
import { cargarCatalogo, RAIZ } from "../src/datos";

const { fuentes, errores } = await cargarCatalogo();
if (errores.length > 0) {
  for (const e of errores) console.error(`✗ ${e.archivo}: ${e.problemas.join(" · ")}`);
  process.exit(1);
}

const archivos = await leerArchivosDelGemelo();
const texto = textoDelCatalogo(armarCatalogoDcat(fuentes, archivos));
await writeFile(join(RAIZ, RUTA_DCAT), texto, "utf8");

const sinLicencia = fuentes.filter((f) => !f.licencia.verificada).length;
console.log(`${RUTA_DCAT}: ${fuentes.length} fuentes y ${archivos.length} archivos del gemelo (${sinLicencia} fuentes con la licencia como aviso, no como licencia).`);
console.log(`En la página: ${URL_DCAT}`);
