import { strict as assert } from "node:assert";
import { test } from "node:test";

import { fechaEnPalabras, frescura, hace } from "../src/frescura";

const ahora = new Date("2026-11-22T20:00:00Z");

test("un dato sin fecha lo dice, en vez de pasar por actual", () => {
  const f = frescura(null, "diaria", ahora);
  assert.equal(f.estado, "sin-fecha");
  assert.equal(f.dias, null);
});

test("un dato diario de ayer está al día; uno de hace una semana, atrasado", () => {
  assert.equal(frescura("2026-11-21", "diaria", ahora).estado, "al-dia");
  assert.equal(frescura("2026-11-15", "diaria", ahora).estado, "atrasado");
});

test("en vivo solo si el último reporte tiene menos de cinco minutos", () => {
  assert.equal(frescura("2026-11-22T19:58:00Z", "tiempo-real", ahora).estado, "en-vivo");
  assert.equal(frescura("2026-11-22T19:40:00Z", "tiempo-real", ahora).estado, "atrasado");
});

test("si la fuente no dice cada cuánto se renueva, no se inventa un plazo", () => {
  const f = frescura("2025-01-10", "irregular", ahora);
  assert.equal(f.estado, "sin-plazo");
  assert.match(f.texto, /no dice cada cuánto/);
});

test("una fecha ilegible se trata como sin fecha", () => {
  assert.equal(frescura("ayer", "mensual", ahora).estado, "sin-fecha");
});

test("una fuente en tiempo real con fecha sin hora no cuenta horas: dice que no hay conexión en vivo", () => {
  // Las seis de la tarde en Bogotá: la medianoche UTC del 22 estaba «hace 23 horas», y ese número engañaba.
  const seisDeLaTarde = new Date("2026-11-22T23:00:00Z");
  const f = frescura("2026-11-22", "tiempo-real", seisDeLaTarde);
  assert.equal(f.estado, "sin-conexion");
  assert.match(f.texto, /Todavía sin conexión en vivo/);
  assert.match(f.texto, /22 de noviembre de 2026/);
  assert.doesNotMatch(f.texto, /hace|horas|días/);
});

test("un dato con la fecha de hoy dice «hoy», sin horas, también cuando en UTC ya es otro día", () => {
  const f = frescura("2026-11-22", "diaria", new Date("2026-11-22T23:00:00Z"));
  assert.equal(f.estado, "al-dia");
  assert.equal(f.texto, "Al día: actualizado hoy.");
  // Las 10 p. m. en Bogotá del 22 ya son el 23 en UTC: sigue siendo hoy.
  assert.equal(frescura("2026-11-22", "diaria", new Date("2026-11-23T03:00:00Z")).texto, "Al día: actualizado hoy.");
  // La 1 a. m. del 23 en Bogotá: ya pasó un día.
  assert.equal(frescura("2026-11-22", "diaria", new Date("2026-11-23T06:00:00Z")).texto, "Al día: actualizado hace 1 día.");
});

test("una fecha con hora sigue contando horas y minutos", () => {
  const f = frescura("2026-11-22T00:00:00Z", "diaria", new Date("2026-11-22T23:00:00Z"));
  assert.equal(f.texto, "Al día: actualizado hace 23 horas.");
  const vivo = frescura("2026-11-22T22:58:00Z", "tiempo-real", new Date("2026-11-22T23:00:00Z"));
  assert.equal(vivo.estado, "en-vivo");
  assert.equal(vivo.texto, "En vivo: último reporte hace 2 minutos.");
});

test("las fechas se dicen en palabras", () => {
  assert.equal(fechaEnPalabras("2026-11-22"), "22 de noviembre de 2026");
  assert.equal(fechaEnPalabras("2025-01-05"), "5 de enero de 2025");
});

test("el tiempo se dice en palabras", () => {
  assert.equal(hace(0), "hace menos de un minuto");
  assert.equal(hace(1), "hace 1 día");
  assert.equal(hace(3), "hace 3 días");
  assert.equal(hace(90), "hace 3 meses");
  assert.equal(hace(800), "hace 2 años");
});
