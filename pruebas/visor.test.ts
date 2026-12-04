import { strict as assert } from "node:assert";
import { test } from "node:test";

import { BIT_CATEGORIA, type Equipamiento } from "../src/ciudad-liviana";
import { CATEGORIAS_EQUIPAMIENTO, GRUPOS_DE_USO } from "../src/edificios";
import {
  CATEGORIAS,
  NOMBRES_DE_USO,
  TODOS_LOS_TIPOS,
  alternarBloque,
  alternarTipo,
  categoriasDe,
  cercanosDeLaFicha,
  cifra,
  cuentasPorTipo,
  enlaceConFiltros,
  equipamientosDelEdificio,
  estadoDelBloque,
  fechaClara,
  fechaCorta,
  filtroDePuntos,
  filtroDelBloque,
  filtrosDelEnlace,
  fuentesDeLoVerde,
  fuentesDelTipo,
  licenciaCorta,
  lugaresCercanos,
  lugaresEnLaCaja,
  manzanaDeLaConstruccion,
  revisarArchivo,
  textoDeAltura,
  textoDeDireccion,
  textoDePisos,
  textoDeUso,
  tieneCategoria,
} from "../visor/src/logica";
import { marcaPara } from "../visor/src/signos";

/**
 * Evalúa a mano el pedazo de expresiones de MapLibre que usa el visor liviano (get, coalesce, /, floor,
 * %, ==, all, in, literal), para comprobar que el filtro enciende justo las construcciones que debe.
 */
function evaluar(expr: unknown, props: Record<string, unknown>): unknown {
  if (!Array.isArray(expr)) return expr;
  const [op, ...args] = expr as [string, ...unknown[]];
  const v = (i: number) => evaluar(args[i], props);
  switch (op) {
    case "get":
      return props[String(args[0])] ?? null;
    case "coalesce":
      return args.map((_, i) => v(i)).find((x) => x !== null && x !== undefined) ?? null;
    case "/":
      return Number(v(0)) / Number(v(1));
    case "floor":
      return Math.floor(Number(v(0)));
    case "%":
      return Number(v(0)) % Number(v(1));
    case "==":
      return v(0) === v(1);
    case "all":
      return args.every((_, i) => v(i) === true);
    case "in":
      return (v(1) as unknown[]).includes(v(0));
    case "literal":
      return args[0];
    default:
      throw new Error(`Operador no previsto en la prueba: ${op}`);
  }
}

function lugar(id: number, mas: Partial<Equipamiento> = {}): Equipamiento {
  return {
    id,
    categoria: "salud",
    subtipo: "ips",
    nombre: `Lugar ${id}`,
    tipo: null,
    fuente: "sds-ips-salud",
    lon: -74.07,
    lat: 4.6,
    edificio: null,
    como: "adentro",
    manzana: "001",
    direccion_fuente: null,
    direccion_catastro: null,
    revision: "sin-dato",
    ...mas,
  };
}

// 1 grado de latitud son unos 110,6 km: 0,001° son unos 110 m.
const AL_NORTE = (m: number) => 4.6 + m / 110_574;

test("los bloques son los cinco del contrato, con su bit, sus tipos y en el orden del panel", () => {
  assert.deepEqual(
    CATEGORIAS.map((c) => [c.id, c.bit, [...c.tipos]]),
    [
      ["educacion", 2, ["colegio"]],
      ["salud", 1, ["ips"]],
      ["seguridad", 4, ["policia", "cai", "bomberos"]],
      ["movilidad", 16, ["transmilenio", "metro"]],
      ["cultura", 8, ["cultural"]],
    ],
  );
  assert.deepEqual(CATEGORIAS.map((c) => c.nombre), ["Educación", "Salud", "Seguridad y emergencias", "Movilidad", "Cultura"]);
  assert.deepEqual(TODOS_LOS_TIPOS, ["colegio", "ips", "policia", "cai", "bomberos", "transmilenio", "metro", "cultural"]);
});

test("los nombres copiados al visor siguen iguales a los de src/edificios.ts", () => {
  assert.deepEqual(NOMBRES_DE_USO, GRUPOS_DE_USO.map((g) => g.nombre));
  const deEdificios = new Map(CATEGORIAS_EQUIPAMIENTO.map((c) => [c.id, c.nombre]));
  for (const c of CATEGORIAS) assert.equal(c.nombre, deEdificios.get(c.id), c.id);
  assert.equal(deEdificios.size, CATEGORIAS.length);
});

test("categoriasDe lee la suma de bits", () => {
  assert.deepEqual(categoriasDe(0), []);
  assert.deepEqual(categoriasDe(undefined), []);
  assert.deepEqual(categoriasDe(BIT_CATEGORIA.salud | BIT_CATEGORIA.educacion), ["educacion", "salud"]);
  assert.deepEqual(categoriasDe(31), ["educacion", "salud", "seguridad", "movilidad", "cultura"]);
  assert.deepEqual(categoriasDe(16), ["movilidad"]);
});

test("el filtro de cada categoría enciende justo las construcciones con su bit", () => {
  for (const k of CATEGORIAS)
    for (let c = 0; c < 32; c++) assert.equal(evaluar(tieneCategoria(k.id), { c }), (c & k.bit) !== 0, `${k.id} con c=${c}`);
  // Sin `c` (la mayoría de las construcciones) no enciende nada.
  assert.equal(evaluar(tieneCategoria("salud"), { a: 9 }), false);
});

test("encender y apagar por bloque o por tipo", () => {
  const todo = [...TODOS_LOS_TIPOS];
  assert.equal(estadoDelBloque("seguridad", todo), "todo");
  assert.equal(estadoDelBloque("seguridad", ["cai"]), "parte");
  assert.equal(estadoDelBloque("seguridad", ["ips"]), "nada");
  // Un bloque entero se apaga; uno a medias se enciende entero.
  assert.deepEqual(alternarBloque("seguridad", todo), ["colegio", "ips", "transmilenio", "metro", "cultural"]);
  assert.deepEqual(alternarBloque("seguridad", ["cai", "ips"]), ["ips", "policia", "cai", "bomberos"]);
  assert.deepEqual(alternarTipo("metro", ["cultural", "metro"]), ["cultural"]);
  assert.deepEqual(alternarTipo("colegio", ["cultural"]), ["colegio", "cultural"]);
});

test("el filtro del bloque: entero, solo algunos tipos o nada", () => {
  const todos = [
    lugar(1, { categoria: "seguridad", subtipo: "policia", edificio: 107 }),
    lugar(2, { categoria: "seguridad", subtipo: "bomberos", edificio: 300 }),
    lugar(3, { categoria: "seguridad", subtipo: "policia", edificio: null }),
    lugar(4, { categoria: "seguridad", subtipo: "policia", edificio: 50 }),
  ];
  assert.deepEqual(filtroDelBloque("seguridad", [...TODOS_LOS_TIPOS], todos), tieneCategoria("seguridad"));
  assert.equal(filtroDelBloque("seguridad", ["ips"], todos), null);
  // Solo policía: las construcciones de seguridad con una estación de policía.
  const f = filtroDelBloque("seguridad", ["policia"], todos);
  assert.deepEqual(f, ["all", tieneCategoria("seguridad"), ["in", ["get", "e"], ["literal", [50, 107]]]]);
  assert.equal(evaluar(f, { c: 4, e: 107 }), true);
  assert.equal(evaluar(f, { c: 4, e: 300 }), false);
  assert.equal(evaluar(f, { c: 1, e: 50 }), false);
  // Un tipo encendido sin lugares pegados a construcciones no pinta ninguna.
  assert.equal(filtroDelBloque("seguridad", ["cai"], todos), null);
});

test("el filtro de los puntos lleva los tipos encendidos", () => {
  const f = filtroDePuntos(["metro", "ips"]);
  assert.deepEqual(f, ["in", ["get", "s"], ["literal", ["ips", "metro"]]]);
  assert.equal(evaluar(f, { s: "metro" }), true);
  assert.equal(evaluar(f, { s: "cai" }), false);
});

test("la dirección dice su revisión en palabras claras", () => {
  assert.deepEqual(textoDeDireccion({ revision: "casa", direccion_fuente: "Cl 10 # 5-20", direccion_catastro: "CL 10 5 20" }), {
    direccion: "CL 10 5 20",
    nota: "Dirección revisada con Catastro",
    estado: "revisada",
  });
  assert.deepEqual(textoDeDireccion({ revision: "no-casa", direccion_fuente: "Cra 7 # 1-1", direccion_catastro: null }), {
    direccion: "Cra 7 # 1-1",
    nota: "No casa con las placas de Catastro",
    estado: "aviso",
  });
  assert.deepEqual(textoDeDireccion({ revision: "sin-dato", direccion_fuente: null, direccion_catastro: null }), {
    direccion: null,
    nota: "La fuente no publica la dirección",
    estado: "sin-dato",
  });
  // Si «casa» llegó sin la placa, se muestra la de la fuente, que es la misma.
  assert.equal(textoDeDireccion({ revision: "casa", direccion_fuente: "Cl 1", direccion_catastro: null }).direccion, "Cl 1");
  // Un texto vacío no es una dirección.
  assert.equal(textoDeDireccion({ revision: "no-casa", direccion_fuente: "  ", direccion_catastro: null }).estado, "sin-dato");
});

test("altura, pisos y uso de una construcción gris", () => {
  assert.equal(textoDeAltura(12), "Unos 12 m");
  assert.equal(textoDeAltura(undefined), "Unos 3 m");
  assert.equal(textoDePisos(3), "1 piso");
  assert.equal(textoDePisos(12), "4 pisos");
  assert.equal(textoDePisos(undefined), "1 piso");
  assert.equal(textoDeUso(0), GRUPOS_DE_USO[0]!.nombre);
  assert.equal(textoDeUso(GRUPOS_DE_USO.length), "Catastro no dice el uso");
  assert.equal(textoDeUso(undefined), "Catastro no dice el uso");
});

test("fechas y cifras en palabras", () => {
  assert.equal(fechaClara("2026-11-23"), "23 de noviembre de 2026");
  assert.equal(fechaClara("2026-01-05T10:00:00Z"), "5 de enero de 2026");
  assert.equal(fechaClara("sin fecha"), "sin fecha");
  assert.equal(fechaCorta("2026-11-23"), "23 nov 2026");
  assert.equal(fechaCorta("2026-01-05T10:00:00Z"), "5 ene 2026");
  assert.equal(cifra(12345), "12.345");
});

test("licencias cortas para el panel", () => {
  assert.equal(licenciaCorta("Creative Commons Atribución-CompartirIgual 4.0"), "CC BY-SA 4.0");
  assert.equal(licenciaCorta("Creative Commons Atribución 4.0"), "CC BY 4.0");
  assert.equal(licenciaCorta("Creative Commons Atribución-NoComercial 4.0"), "CC BY-NC 4.0");
  assert.equal(licenciaCorta("Licencia propia de la entidad"), "Licencia propia de la entidad");
});

test("cuentas y fuentes por tipo: un tipo sin lugares cuenta 0", () => {
  const fuentes = [
    { id: "sds-ips-salud", nombre: "IPS", bajada: "2026-11-23", licencia: "x", url: "u" },
    { id: "otra", nombre: "Otra", bajada: "2026-11-23", licencia: "x", url: "u" },
  ];
  const todos = [lugar(1), lugar(2), lugar(3, { categoria: "movilidad", subtipo: "metro", fuente: "metro" })];
  const cuentas = cuentasPorTipo(todos);
  assert.equal(cuentas.ips, 2);
  assert.equal(cuentas.metro, 1);
  assert.equal(cuentas.cai, 0);
  assert.deepEqual(fuentesDelTipo("ips", todos, fuentes).map((f) => f.id), ["sds-ips-salud"]);
  assert.deepEqual(fuentesDelTipo("cai", todos, fuentes), []);
});

test("las fuentes de lo verde salen de los metadatos y se ignoran las incompletas", () => {
  const buena = { capa: "arboles", id: "jbb-arbolado-urbano", nombre: "Arbolado", bajada: "2026-11-23", licencia: "CC BY 4.0", url: "https://x" };
  assert.deepEqual(fuentesDeLoVerde({ fuentes: [buena, { capa: "parques" }] }), [buena]);
  assert.deepEqual(fuentesDeLoVerde({}), []);
  assert.deepEqual(fuentesDeLoVerde(null), []);
});

test("la marca del signo va en papel o en tinta, la que más contraste", () => {
  assert.equal(marcaPara("#ffffff"), "#09090b");
  assert.equal(marcaPara("#000000"), "#fdfcfc");
  assert.equal(marcaPara("rgb(240, 200, 60)"), "#09090b");
  assert.equal(marcaPara("rgb(40, 60, 160)"), "#fdfcfc");
});

test("los lugares cercanos se agrupan por manzana: la misma primero, luego las vecinas por distancia", () => {
  const elegido = lugar(1, { manzana: "A" });
  const todos = [
    elegido,
    lugar(2, { manzana: "A", lat: AL_NORTE(120), nombre: "Bravo" }),
    lugar(3, { manzana: "A", lat: AL_NORTE(40), nombre: "Alfa" }),
    lugar(4, { manzana: "B", lat: AL_NORTE(200) }),
    lugar(5, { manzana: "C", lat: AL_NORTE(80) }),
    lugar(6, { manzana: "D", lat: AL_NORTE(400) }), // muy lejos
    lugar(7, { manzana: "C", lat: AL_NORTE(60), categoria: "educacion", subtipo: "colegio" }), // otra categoría
    lugar(8, { manzana: null, lat: AL_NORTE(30) }), // sin manzana: al final
  ];
  const grupos = lugaresCercanos([elegido], todos, "salud");
  assert.deepEqual(
    grupos.map((g) => [g.manzana, g.misma, g.lugares.map((l) => l.lugar.id)]),
    [
      ["A", true, [3, 2]],
      ["C", false, [5]],
      ["B", false, [4]],
      [null, false, [8]],
    ],
  );
  assert.ok(Math.abs(grupos[0]!.lugares[0]!.distancia - 40) < 1);
});

test("un lugar de la misma manzana entra aunque quede lejos; lo elegido no se repite", () => {
  const a = lugar(1, { manzana: "A" });
  const b = lugar(2, { manzana: "A" });
  const lejos = lugar(3, { manzana: "A", lat: AL_NORTE(900) });
  const grupos = lugaresCercanos([a, b], [a, b, lejos], "salud");
  assert.deepEqual(grupos.map((g) => g.lugares.map((l) => l.lugar.id)), [[3]]);
  assert.deepEqual(lugaresCercanos([], [a, b], "salud"), []);
});

test("una construcción sin lugares: los cercanos se miden desde el punto tocado", () => {
  const tocado = { id: -1, manzana: null, lon: -74.07, lat: 4.6 };
  const todos = [lugar(1, { manzana: "A", lat: AL_NORTE(100) }), lugar(2, { manzana: "B", lat: AL_NORTE(600) })];
  assert.deepEqual(lugaresCercanos([tocado], todos, "salud").map((g) => [g.manzana, g.misma, g.lugares.map((l) => l.lugar.id)]), [["A", false, [1]]]);
});

test("los equipamientos de una construcción, primero los de lo encendido y en el orden del panel", () => {
  const todos = [
    lugar(1, { edificio: 5 }),
    lugar(2, { edificio: 5, categoria: "educacion", subtipo: "colegio" }),
    lugar(3, { edificio: 6 }),
    lugar(4, { edificio: 5, categoria: "seguridad", subtipo: "cai" }),
  ];
  assert.deepEqual(equipamientosDelEdificio(5, todos, ["cai"]).map((e) => e.id), [4, 2, 1]);
  assert.deepEqual(equipamientosDelEdificio(5, todos).map((e) => e.id), [2, 1, 4]);
});

test("la lista alternativa: lo encendido dentro de la vista, del centro hacia afuera", () => {
  const todos = [lugar(1, { lat: AL_NORTE(300) }), lugar(2), lugar(3, { categoria: "cultura", subtipo: "cultural" }), lugar(4, { lon: -75 })];
  const caja = [-74.1, 4.5, -74.0, 4.7] as const;
  assert.deepEqual(lugaresEnLaCaja(todos, ["ips"], caja, { lon: -74.07, lat: 4.6 }).map((e) => e.id), [2, 1]);
  assert.deepEqual(lugaresEnLaCaja(todos, [], caja, { lon: -74.07, lat: 4.6 }), []);
});

test("lo encendido viaja en el enlace", () => {
  // Sin `ver`, todo encendido: así abre el visor.
  assert.deepEqual(filtrosDelEnlace(""), [...TODOS_LOS_TIPOS]);
  assert.deepEqual(filtrosDelEnlace("?ver=nada"), []);
  // Bloques enteros y tipos sueltos; lo que no es ninguno se ignora. Los enlaces de la v0.5 siguen sirviendo.
  assert.deepEqual(filtrosDelEnlace("?ver=cultura,salud,otra"), ["ips", "cultural"]);
  assert.deepEqual(filtrosDelEnlace("?ver=salud,cai,bomberos,movilidad"), ["ips", "cai", "bomberos", "transmilenio", "metro"]);
  const base = "http://127.0.0.1:8830/?tema=oscuro";
  assert.equal(enlaceConFiltros(base, [...TODOS_LOS_TIPOS]), base);
  assert.equal(enlaceConFiltros("http://127.0.0.1:8830/?ver=salud", [...TODOS_LOS_TIPOS]), "http://127.0.0.1:8830/");
  assert.equal(enlaceConFiltros(base, []), `${base}&ver=nada`);
  assert.equal(enlaceConFiltros(base, ["cultural", "ips", "cai", "bomberos", "transmilenio", "metro"]), `${base}&ver=salud,cai,bomberos,movilidad,cultura`);
  // Ida y vuelta: el enlace devuelve lo mismo que se encendió.
  const mezcla = alternarTipo("policia", alternarBloque("educacion", [...TODOS_LOS_TIPOS]));
  assert.deepEqual(filtrosDelEnlace(new URL(enlaceConFiltros(base, mezcla)).search), mezcla);
});

test("el archivo de equipamientos se revisa antes de usarlo", () => {
  assert.equal(revisarArchivo({ version: 2, generado: "x", fuentes: [], equipamientos: [lugar(1)] }).problema, null);
  // Un archivo de la v0.5 (versión 1) se rechaza con un mensaje claro.
  assert.match(revisarArchivo({ version: 1, fuentes: [], equipamientos: [] }).problema ?? "", /versión 2/);
  assert.match(revisarArchivo({ version: 2, fuentes: [], equipamientos: [{ id: 1 }] }).problema ?? "", /número 1/);
  // El tipo tiene que ser de su bloque.
  assert.match(revisarArchivo({ version: 2, fuentes: [], equipamientos: [lugar(1, { subtipo: "metro" })] }).problema ?? "", /número 1/);
  assert.match(revisarArchivo(null).problema ?? "", /no es un objeto/);
});

test("la manzana de una construcción: la de su tesela o, si no la trae, la de sus lugares", () => {
  assert.equal(manzanaDeLaConstruccion("003201028", []), "003201028");
  assert.equal(manzanaDeLaConstruccion(" 003201028 ", [lugar(1, { manzana: "999" })]), "003201028");
  assert.equal(manzanaDeLaConstruccion(undefined, [lugar(1, { manzana: null }), lugar(2, { manzana: "A" })]), "A");
  assert.equal(manzanaDeLaConstruccion("", []), null);
  assert.equal(manzanaDeLaConstruccion(undefined, []), null);
});

test("la ficha de una construcción sin lugares lista lo de su manzana y las vecinas", () => {
  const donde = { lon: -74.07, lat: 4.6 };
  const todos = [
    lugar(1, { manzana: "M", lat: AL_NORTE(400) }), // en su manzana, aunque quede lejos
    lugar(2, { manzana: "V", lat: AL_NORTE(100) }), // vecina
    lugar(3, { manzana: "X", lat: AL_NORTE(900) }), // lejos y en otra manzana
    lugar(4, { manzana: "M", categoria: "cultura", subtipo: "cultural" }),
  ];
  const todo = [...TODOS_LOS_TIPOS];
  const bloques = cercanosDeLaFicha([], "M", donde, todos, todo);
  assert.deepEqual(
    bloques.map((b) => [b.categoria, b.grupos.map((g) => [g.manzana, g.misma, g.lugares.map((l) => l.lugar.id)])]),
    [
      ["salud", [["M", true, [1]], ["V", false, [2]]]],
      ["cultura", [["M", true, [4]]]],
    ],
  );
  // Sin la manzana, solo lo que queda a 250 m o menos.
  assert.deepEqual(cercanosDeLaFicha([], null, donde, todos, todo).map((b) => [b.categoria, b.grupos.map((g) => g.lugares.map((l) => l.lugar.id))]), [
    ["salud", [[2]]],
    ["cultura", [[4]]],
  ]);
  // Un bloque apagado no se lista.
  assert.deepEqual(cercanosDeLaFicha([], "M", donde, todos, ["ips"]).map((b) => b.categoria), ["salud"]);
  assert.deepEqual(cercanosDeLaFicha([], "M", null, todos, todo), []);
});

test("la ficha de una construcción con lugares: sus bloques siempre, los encendidos si tienen algo", () => {
  const propio = lugar(1, { manzana: "M", edificio: 9, categoria: "seguridad", subtipo: "cai" });
  const todos = [propio, lugar(2, { manzana: "M" }), lugar(3, { manzana: "Z", lat: AL_NORTE(800), categoria: "cultura", subtipo: "cultural" })];
  const bloques = cercanosDeLaFicha([propio], "M", { lon: -74.07, lat: 4.6 }, todos, ["ips"]);
  // Seguridad sale aunque no haya otros (para decirlo); salud porque está encendida y hay uno en la manzana.
  assert.deepEqual(
    bloques.map((b) => [b.categoria, b.grupos.flatMap((g) => g.lugares.map((l) => l.lugar.id))]),
    [
      ["salud", [2]],
      ["seguridad", []],
    ],
  );
});
