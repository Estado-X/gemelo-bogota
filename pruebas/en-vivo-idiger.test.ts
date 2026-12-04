import { strict as assert } from "node:assert";
import { test } from "node:test";

import { ErrorEnVivo } from "../src/en-vivo/errores";
import { crearLectorSab, horaDelSab, leerSensores, sensoresEnZona } from "../src/en-vivo/idiger";
import { CENTRO, DISTRITO } from "../src/zona";

/** Una respuesta con la forma del SAB; los valores son inventados a propósito y solo viven aquí. */
const respuesta = {
  TipoSensores: [
    { ESTACION: "Estación A", TIPOSENSOR: "Pluviometro", UNIDADMEDIDA: "Milimetros", LATITUD: 4.6, LONGITUD: -74.07, VALORLECTURA: 0.2, ACUMULADODIA: 3.4, FECHALECTURA: "2026-11-22 19:46:00.0", LOCALIDAD: "SANTA FE" },
    { ESTACION: "Estación B", TIPOSENSOR: "Pluviometro", UNIDADMEDIDA: "Milimetros", LATITUD: 4.61, LONGITUD: -74.075, VALORLECTURA: 0, ACUMULADODIA: 0, FECHALECTURA: "2026-11-22 18:00:00.0", LOCALIDAD: "SANTA FE" },
    { ESTACION: "Estación lejana", TIPOSENSOR: "Pluviometro", UNIDADMEDIDA: "Milimetros", LATITUD: 4.81, LONGITUD: -74.03, VALORLECTURA: 1, ACUMULADODIA: 1, FECHALECTURA: "2026-11-22 19:46:00.0", LOCALIDAD: "USAQUEN" },
    { ESTACION: "Sin coordenadas", LATITUD: null, LONGITUD: null, VALORLECTURA: 1, FECHALECTURA: "2026-11-22 19:46:00.0" },
  ],
};
const ahora = Date.parse("2026-11-22T19:50:00-05:00");

test("la hora del SAB se lee como hora de Bogotá", () => {
  assert.equal(horaDelSab("2026-11-22 19:46:00.0"), "2026-11-22T19:46:00-05:00");
  assert.equal(horaDelSab("sin hora"), null);
});

test("solo cuenta los sensores de la zona, y una lectura vieja no pasa por en vivo", () => {
  const lecturas = leerSensores(respuesta, "lluvia");
  assert.equal(lecturas.length, 3, "el sensor sin coordenadas se deja fuera");
  const r = sensoresEnZona(lecturas, ahora, "lluvia", CENTRO.caja, ahora);
  assert.equal(r.total, 2);
  assert.equal(r.en_vivo, 1);
  assert.equal(r.atrasados, 1);
  assert.equal(r.con_lluvia_ahora, 1);
  assert.equal(r.sensores.find((s) => s.estacion === "Estación B")?.hace_min, 110);
  assert.match(r.procedencia, /NoComercial/);
  assert.match(r.procedencia, /no guarda/);
});

test("una respuesta con otra forma se dice, no se inventa", () => {
  assert.throws(() => leerSensores({ otra: "cosa" }, "nivel"), ErrorEnVivo);
});

test("el lector comparte una consulta entre quienes preguntan al tiempo", async () => {
  let pedidas = 0;
  const lector = crearLectorSab({
    bajar: async () => {
      pedidas += 1;
      return respuesta;
    },
    reloj: () => ahora,
  });
  await Promise.all([lector.lecturas("lluvia"), lector.lecturas("lluvia"), lector.lecturas("lluvia")]);
  assert.equal(pedidas, 1);
  const { lecturas } = await lector.lecturas("lluvia");
  assert.equal(sensoresEnZona(lecturas, ahora, "lluvia", DISTRITO, ahora).total, 3);
});

test("si el SAB falla y no hay una lectura reciente, el error llega con su código", async () => {
  const lector = crearLectorSab({
    bajar: async () => {
      throw new ErrorEnVivo("http_503", "El Sistema de Alerta de Bogotá respondió con un error (503).");
    },
  });
  await assert.rejects(lector.lecturas("nivel"), (e: unknown) => e instanceof ErrorEnVivo && e.codigo === "http_503");
});
