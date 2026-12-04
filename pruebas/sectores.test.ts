import { strict as assert } from "node:assert";
import { test } from "node:test";

import { cargarManifiestoCiudad, leerCapa } from "../src/ciudad/lectura";
import { puntoEnPoligono } from "../src/consultas";
import { puntoRepresentativo } from "../src/geometria";
import {
  CENTRO,
  CIUDAD_BOLIVAR,
  COMPONENTES_DEL_SECTOR,
  dentro,
  KENNEDY,
  LADO_DEL_SECTOR_M,
  MINIMO_EN_LOCALIDAD,
  puntajeDeSector,
  seCruzan,
  SUBA,
  TOTALES_DE_LA_CIUDAD,
  ZONAS_DE_DETALLE,
  zonaPorId,
  type CifrasDeSector,
} from "../src/zona";

const sectores = ZONAS_DE_DETALLE.filter((z) => z.sector);
const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();

test("la regla del sector es la escrita: cada componente sobre su total de la ciudad, con el mismo peso", () => {
  const totales: CifrasDeSector = { equipamientos: 200, comercio_y_oficinas: 1000, transporte: 50 };
  assert.equal(puntajeDeSector(totales, totales), 3, "toda la ciudad suma 1 por componente");
  assert.equal(puntajeDeSector({ equipamientos: 100, comercio_y_oficinas: 0, transporte: 0 }, totales), 0.5);
  // El mismo peso: la mitad de cualquiera de los tres vale lo mismo, tenga muchos o pocos elementos.
  assert.equal(puntajeDeSector({ equipamientos: 0, comercio_y_oficinas: 500, transporte: 0 }, totales), 0.5);
  assert.equal(puntajeDeSector({ equipamientos: 0, comercio_y_oficinas: 0, transporte: 25 }, totales), 0.5);
  assert.deepEqual(COMPONENTES_DEL_SECTOR.map((c) => c.id), ["equipamientos", "comercio_y_oficinas", "transporte"]);
  assert.throws(() => puntajeDeSector(totales, { ...totales, transporte: 0 }), /mayor que cero/);
  for (const { id } of COMPONENTES_DEL_SECTOR) assert.ok(TOTALES_DE_LA_CIUDAD[id] > 0, `el total de la ciudad de ${id} está escrito`);
});

test("cada sector guarda las cifras que lo eligieron y su puntaje sale de la regla", () => {
  assert.ok(sectores.length >= 14, "las localidades que faltaban tienen su sector");
  for (const z of sectores) {
    const s = z.sector!;
    assert.equal(s.puntaje, Math.round(puntajeDeSector(s.cifras) * 1e5) / 1e5, z.id);
    for (const { id } of COMPONENTES_DEL_SECTOR) assert.ok(Number.isInteger(s.cifras[id]) && s.cifras[id] >= 0, `${z.id}: ${id}`);
    assert.ok(z.por_que.includes(s.cifras.equipamientos.toLocaleString("es-CO")), `${z.id}: el por qué dice sus cifras`);
    assert.equal(z.tipo, "detalle");
    assert.equal(z.limite?.manzanas_de_la_caja, true, `${z.id}: el borde sigue las calles`);
    assert.equal(zonaPorId(z.id), z);
  }
});

test("una localidad, un sector, y las que ya tenían zona se quedan como estaban", () => {
  const nombres = sectores.map((z) => sinTildes(z.localidad ?? ""));
  assert.equal(new Set(nombres).size, nombres.length, "ninguna localidad tiene dos sectores");
  for (const ya of ["CANDELARIA", "SANTA FE", "CIUDAD BOLIVAR", "KENNEDY", "SUBA"]) assert.ok(!nombres.includes(ya), ya);
  assert.equal(new Set(ZONAS_DE_DETALLE.map((z) => z.id)).size, ZONAS_DE_DETALLE.length, "ids únicos");
  for (const z of [CIUDAD_BOLIVAR, KENNEDY, SUBA]) assert.equal(z.sector, undefined, `${z.id} sigue con su criterio de la v0.3`);
});

test("las cajas de los sectores miden 1,4 km × 1,4 km, quedan al menos en un 90 % en su localidad y no se cruzan", () => {
  const otras = [CENTRO, CIUDAD_BOLIVAR, KENNEDY, SUBA];
  for (const [i, z] of sectores.entries()) {
    const [o, s, e, n] = z.caja;
    const lat = (((s + n) / 2) * Math.PI) / 180;
    const ancho = (e - o) * 111_320 * Math.cos(lat);
    const alto = (n - s) * 110_574;
    assert.ok(Math.abs(ancho - LADO_DEL_SECTOR_M) < 20 && Math.abs(alto - LADO_DEL_SECTOR_M) < 20, `${z.id}: ${ancho.toFixed(0)} × ${alto.toFixed(0)} m`);
    assert.ok(z.sector!.en_localidad >= MINIMO_EN_LOCALIDAD, `${z.id}: ${z.sector!.en_localidad}`);
    for (const otra of [...otras, ...sectores.slice(i + 1)]) assert.ok(!seCruzan(z.caja, otra.caja), `${z.id} se cruza con ${otra.id}`);
  }
});

const ciudad = await cargarManifiestoCiudad();
test(
  "con la copia de la ciudad: cada caja cae en su localidad como se escribió, y sus equipamientos y paraderos son los contados",
  { skip: ciudad ? false : "no hay copia de la ciudad en este computador (GEMELO_CIUDAD)", timeout: 120_000 },
  async () => {
    const capa = (id: string) => {
      const c = ciudad!.capas.find((x) => x.id === id);
      assert.ok(c, `la copia trae ${id}`);
      return c;
    };
    const localidades = await leerCapa(capa("localidades"));
    const puntos = new Map<string, (readonly [number, number])[]>();
    for (const comp of COMPONENTES_DEL_SECTOR) {
      if (!("capas" in comp)) continue;
      const lista: (readonly [number, number])[] = [];
      for (const id of comp.capas) for (const f of await leerCapa(capa(id))) {
        const p = puntoRepresentativo(f.geometry);
        if (p) lista.push(p);
      }
      puntos.set(comp.id, lista);
    }
    for (const z of sectores) {
      const loc = localidades.find((l) => sinTildes(String(l.properties?.LOCNOMBRE ?? "")) === sinTildes(z.localidad ?? ""));
      assert.ok(loc, `${z.id}: su localidad está en la capa de Planeación`);
      // Otra forma de medir lo mismo: el centro de cada una de las 28 × 28 celdas de 50 m de la caja.
      const [o, s, e, n] = z.caja;
      let adentro = 0;
      for (let i = 0; i < 28; i++)
        for (let j = 0; j < 28; j++) if (puntoEnPoligono(o + ((i + 0.5) * (e - o)) / 28, s + ((j + 0.5) * (n - s)) / 28, loc.geometry)) adentro += 1;
      assert.ok(adentro / 784 >= MINIMO_EN_LOCALIDAD, `${z.id}: ${adentro} de 784 celdas en ${z.localidad}`);
      assert.ok(Math.abs(adentro / 784 - z.sector!.en_localidad) <= 0.01, `${z.id}: ${adentro / 784} frente a ${z.sector!.en_localidad}`);
      for (const id of ["equipamientos", "transporte"] as const) {
        const contados = puntos.get(id)!.filter((p) => dentro(z.caja, p[0], p[1])).length;
        assert.ok(Math.abs(contados - z.sector!.cifras[id]) <= 1, `${z.id}: ${id} ${contados} frente a ${z.sector!.cifras[id]}`);
      }
    }
  },
);
