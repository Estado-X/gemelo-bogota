import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { ARCHIVO_SERVICIOS, CARPETA_CIUDAD_LIVIANA, ID_SERVICIOS, SUBTIPOS, type ArchivoEquipamientos } from "../src/ciudad-liviana";
import { RAIZ } from "../src/datos";
import { clasificarLluvia, decodificar, horaDeBogota, leerBicis, leerDesvios, leerObras, leerSab, masCercanos, metrosALinea, obrasCerca, vigente } from "../visor/src/en-vivo-datos";
import { juntarArchivos, revisarArchivo, textoDeDireccion } from "../visor/src/logica";

// ── Lo en vivo del visor (v1.3): solo la lectura, sin red ──

test("el SAB se lee aunque traiga algo antes del JSON, y se salta lo que no tiene punto", () => {
  const cuerpo =
    'null\n{"TipoSensores":[{"ESTACION":"COLMAC","LATITUD":4.81,"LONGITUD":-74.03,"VISIBLE":1,"LOCALIDAD":"USAQUEN","ACUMULADODIA":0.3,"VALORLECTURA":0,"FECHALECTURA":"2026-12-10 21:23:00.0"},{"ESTACION":"Sin punto","LATITUD":null,"LONGITUD":null,"VISIBLE":1},{"ESTACION":"El Espino","LATITUD":4.99,"LONGITUD":-73.97,"VISIBLE":1,"TITULO":"Río Bogotá","VALORLECTURA":null,"FECHALECTURA":null}]}';
  const s = leerSab(cuerpo);
  assert.equal(s.length, 2);
  assert.equal(s[0]!.estacion, "COLMAC");
  assert.equal(s[0]!.acumuladoDia, 0.3);
  assert.equal(s[0]!.cuando, Date.UTC(2026, 11, 11, 2, 23, 0), "21:23 en Bogotá son las 02:23 UTC del día siguiente");
  assert.equal(s[1]!.cauce, "Río Bogotá");
  assert.equal(s[1]!.lectura, null, "sin lectura no es 0");
});

test("las tildes se leen bien venga el SAB en UTF-8 o en Latin-1", () => {
  assert.equal(decodificar(new TextEncoder().encode("Río Bogotá")), "Río Bogotá");
  assert.equal(decodificar(Uint8Array.from([0x52, 0xed, 0x6f])), "Río");
});

test("la hora de Bogotá y la clasificación oficial de la lluvia del día", () => {
  assert.equal(horaDeBogota("2026-12-10 07:00:00.0"), Date.UTC(2026, 11, 10, 12, 0, 0));
  assert.equal(horaDeBogota(null), null);
  assert.deepEqual([0, 0.1, 10, 10.1, 30.1, 50.1].map(clasificarLluvia), ["sin lluvia", "baja", "baja", "moderada", "alta", "muy alta"]);
});

test("las obras se leen por tramos y solo cuentan las vigentes", () => {
  const ahora = Date.UTC(2026, 11, 10);
  const obras = leerObras(
    {
      features: [
        { properties: { DINI: "KR 7A AV CARACAS", DFIN: "KR 7A CL 52 SUR", FINI: ahora - 1e9, FFIN: ahora + 1e9, HCIE: "22:00-05:00", ESTADO_VIA: "Cerrado", LOCA: "TUNJUELITO" }, geometry: { type: "MultiLineString", coordinates: [[[-74.1, 4.6], [-74.1, 4.601]], [[-74.2, 4.6], [-74.2, 4.601]]] } },
        { properties: { FINI: ahora - 2e9, FFIN: ahora - 1e9 }, geometry: { type: "LineString", coordinates: [[-74, 4], [-74, 4.001]] } },
        { properties: {}, geometry: { type: "Point", coordinates: [-74, 4] } },
      ],
    },
    "Obra de infraestructura",
  );
  assert.equal(obras.length, 3, "dos tramos de la primera y uno de la segunda; el punto no entra");
  assert.equal(obras.filter((o) => vigente(o, ahora)).length, 2);
  assert.equal(obras[0]!.estado, "Cerrado");
  const desvios = leerDesvios({ features: [{ properties: { DESVIO: "S-N", FECHA_INICIO: 1, FECHA_FIN: 2, CAMBIO_SENTIDO_VIAL: "SI" }, geometry: { type: "LineString", coordinates: [[-74, 4], [-74, 4.001]] } }] });
  assert.equal(desvios[0]!.desde, "sentido S-N");
  assert.equal(desvios[0]!.estado, "Cambia el sentido de la vía");
});

test("la distancia a una línea y las obras cerca, de la más cercana a la más lejana", () => {
  const p = { lon: -74.1, lat: 4.6 };
  const linea: [number, number][] = [[-74.101, 4.599], [-74.101, 4.601]];
  const m = metrosALinea(p, linea);
  assert.ok(m > 100 && m < 125, `unos 111 m, salió ${m}`);
  const lejos = { que: "x", desde: null, hasta: null, inicio: null, fin: null, cierre: null, estado: null, localidad: null, linea: [[-74.2, 4.6], [-74.2, 4.61]] as [number, number][] };
  const cerca = { ...lejos, linea };
  assert.deepEqual(obrasCerca(p, [lejos, cerca], 600, 5).map((o) => o.linea), [linea]);
});

test("las bicicletas juntan la información fija con el estado del momento", () => {
  const e = leerBicis(
    { data: { stations: [{ station_id: "1", name: "001 - CL 82 con KR 11", lat: 4.66, lon: -74.05, address: "Calle 82" }, { station_id: "2", name: "Sin estado", lat: 4.6, lon: -74.1 }] } },
    { data: { stations: [{ station_id: "1", num_bikes_available: 2, num_docks_available: 12, is_renting: true, vehicle_types_available: [{ vehicle_type_id: "FIT", count: 2 }, { vehicle_type_id: "EFIT", count: 1 }, { vehicle_type_id: "Handbike", count: 4 }] }] } },
  );
  assert.equal(e.length, 1, "una estación sin estado no entra");
  assert.deepEqual([e[0]!.bicis, e[0]!.puestos, e[0]!.electricas, e[0]!.enServicio], [2, 12, 1, true]);
  assert.equal(masCercanos({ lon: -74.05, lat: 4.66 }, e, 1)[0]!.metros < 1, true);
});

// ── Los lugares nuevos (v1.3): servicios.json ──

test("servicios.json tiene la forma del contrato, sin teléfonos ni correos, y se junta con los demás lugares", async () => {
  const texto = await readFile(join(RAIZ, CARPETA_CIUDAD_LIVIANA, ARCHIVO_SERVICIOS), "utf8");
  const revisado = revisarArchivo(JSON.parse(texto));
  assert.ok(revisado.archivo, revisado.problema ?? "");
  const s = revisado.archivo as ArchivoEquipamientos;
  assert.ok(s.equipamientos.length > 500);
  for (const e of s.equipamientos) {
    assert.ok(e.id >= ID_SERVICIOS);
    assert.ok((SUBTIPOS[e.categoria] as readonly string[]).includes(e.subtipo));
    assert.equal(e.edificio, null);
    assert.ok(["sin-revisar", "sin-dato"].includes(e.revision));
  }
  assert.deepEqual([...new Set(s.equipamientos.map((e) => e.subtipo))].sort(), ["urgencias", "vacunacion", "wifi"]);
  assert.doesNotMatch(texto, /@[a-z0-9-]+\.[a-z]/i, "ningún correo");
  assert.doesNotMatch(texto, /"(telefono|email|correo)/i, "ningún campo de contacto");
  const base = { version: 2 as const, generado: "", fuentes: [{ id: "a", nombre: "a", bajada: "", licencia: "", url: "" }], equipamientos: [] };
  assert.equal(juntarArchivos(base, s).equipamientos.length, s.equipamientos.length);
  assert.equal(juntarArchivos(base, null), base);
});

test("una dirección sin revisar se muestra como la publica la fuente, con su aviso", () => {
  assert.deepEqual(textoDeDireccion({ revision: "sin-revisar", direccion_fuente: "KR 7 68 70", direccion_catastro: null }), { direccion: "KR 7 68 70", nota: "Como la publica la fuente; sin revisar con Catastro", estado: "aviso" });
  assert.equal(textoDeDireccion({ revision: "sin-revisar", direccion_fuente: null, direccion_catastro: null }).estado, "sin-dato");
});
