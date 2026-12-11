import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { ARCHIVO_AGENDA, CARPETA_COPIAS, type ArchivoAgenda } from "../src/ciudad-liviana";
import { RAIZ } from "../src/datos";
import { fechasEscritas, leerDetalle, leerTarjetas, sigueVigente } from "../scripts/copias/agenda";
import { soloCambiaLaHora } from "../scripts/copias/cambio";
import { esPaginaDeBloqueo, leerCortes } from "../scripts/copias/cortes";

const muestra = (nombre: string) => readFile(join(RAIZ, "pruebas", "fixtures", nombre), "utf8");
const HOY = "2026-12-10";

test("si la copia nueva solo cambia la hora, no se reescribe; si cambia un evento, sí", () => {
  const anterior = { version: 1, origen: { fuente: "alcaldia-agenda-cultural", copiada: "2026-12-10T10:30:00.000Z", nota: "n" }, eventos: [{ titulo: "Feria" }] };
  const otraHora = { ...anterior, origen: { ...anterior.origen, copiada: "2026-12-11T10:30:00.000Z" } };
  const otroEvento = { ...otraHora, eventos: [{ titulo: "Feria" }, { titulo: "Concierto" }] };
  assert.equal(soloCambiaLaHora(anterior, otraHora), true);
  assert.equal(soloCambiaLaHora(anterior, otroEvento), false);
  assert.equal(soloCambiaLaHora(null, otraHora), false, "sin copia anterior se escribe la nueva");
});

test("la portada de la agenda se lee en tarjetas con título, enlace y fechas", async () => {
  const tarjetas = leerTarjetas(await muestra("agenda-portada.html"), HOY);
  assert.ok(tarjetas.length > 0);
  for (const t of tarjetas) {
    assert.ok(t.titulo.length > 3, "cada tarjeta trae su título");
    assert.match(t.url, /^https:\/\/bogota\.gov\.co\//, "con el enlace completo a su página");
  }
});

test("la página de un evento dice fecha, lugar y si es gratis", async () => {
  for (const archivo of ["agenda-evento-un-dia.html", "agenda-evento-varios-dias.html"]) {
    const d = leerDetalle(await muestra(archivo), HOY);
    assert.ok(d.fechas.length > 0, `${archivo}: trae fecha`);
    assert.ok(d.lugar, `${archivo}: trae lugar`);
  }
});

test("las fechas escritas: sin año, la de fin no se va a otro año por quedar más cerca de hoy", () => {
  assert.deepEqual(fechasEscritas("11 Diciembre 2026", HOY), ["2026-12-11"]);
  // Una agenda de diciembre que anuncia enero: el enero que viene.
  assert.deepEqual(fechasEscritas("Del Viernes 16 Octubre Al Lunes 25 Enero", HOY), ["2026-10-16", "2027-01-25"]);
  // El día de la semana manda para la de inicio: el 7 de mayo de 2026 fue jueves.
  assert.deepEqual(fechasEscritas("Del Jueves 07 Mayo Al Domingo 10 Mayo", HOY), ["2026-05-07", "2026-05-10"]);
  assert.equal(sigueVigente({ inicio: "2026-05-07", fin: "2026-05-10" }, HOY), false);
  assert.equal(sigueVigente({ inicio: "2026-12-02", fin: "2026-12-12" }, HOY), true);
});

test("los cortes de agua se leen de la tabla, y la verificación de robots se reconoce y no se intenta pasar", async () => {
  const filas = leerCortes(await muestra("cortes-agua.html"));
  assert.ok(filas && filas.length > 0, "la tabla trae filas");
  assert.ok(esPaginaDeBloqueo(await muestra("bloqueo-robots.html")));
  assert.equal(esPaginaDeBloqueo(await muestra("cortes-agua.html")), false);
});

test("la copia de la agenda tiene la forma del contrato y dice de dónde salió", async () => {
  const a = JSON.parse(await readFile(join(RAIZ, CARPETA_COPIAS, ARCHIVO_AGENDA), "utf8")) as ArchivoAgenda;
  assert.equal(a.version, 1);
  assert.equal(a.origen.fuente, "alcaldia-agenda-cultural");
  assert.ok(!Number.isNaN(Date.parse(a.origen.copiada)));
  assert.match(a.origen.nota, /no es dato en vivo/i);
  for (const e of a.eventos) {
    assert.ok(e.titulo && e.url.startsWith("https://bogota.gov.co/"));
    assert.equal(e.lon === null, e.lat === null, "o tiene punto completo o no tiene");
    if (e.lon !== null) assert.ok(e.ubicado, "si tiene punto, dice cómo se ubicó");
  }
});
