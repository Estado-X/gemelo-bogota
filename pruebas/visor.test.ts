import { strict as assert } from "node:assert";
import { test } from "node:test";

import { BIT_AMENAZA, BIT_CATEGORIA, CAPA_AMENAZA, CAPA_METRO, type Equipamiento } from "../src/ciudad-liviana";
import { CATEGORIAS_EQUIPAMIENTO, GRUPOS_DE_USO } from "../src/edificios";
import {
  AMENAZAS,
  CAPAS,
  CATEGORIAS,
  ESTRATOS,
  NADA_DISPONIBLE,
  alternarCapa,
  amenazasDe,
  bitsDeAmenazas,
  capaDisponible,
  capasDelEnlace,
  capasDisponibles,
  colorDeConstrucciones,
  colorDeZona,
  declaraCapa,
  enAmenazaAlta,
  enlaceConCapas,
  fuenteDeCapa,
  fuentesDelArchivo,
  pintanLasCapas,
  textoDeAmenazas,
  textoDeEstrato,
  type Disponibles,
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
  ALTURAS_DE_LA_HOJA,
  GRUPOS_DE_CERCA,
  alturaAlSoltar,
  alturaAlTocarElAsa,
  alturasDeLaHoja,
  buscarLugares,
  cajaDeLosLugares,
  cercaDeTi,
  coordenadaValida,
  dentroDeLaCaja,
  estadoConPosicion,
  fraseDeUbicacion,
  normalizar,
  otraAltura,
  textoDeDistancia,
  textoDeHace,
  tituloDeCerca,
} from "../visor/src/logica";
import { marcaPara } from "../visor/src/signos";

/**
 * Evalúa a mano el pedazo de expresiones de MapLibre que usa el visor liviano (get, coalesce, /, floor,
 * %, ==, all, any, in, literal, case, match, number, boolean y feature-state, que se lee de `estado:<clave>`), para comprobar que el filtro enciende justo las construcciones que debe.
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
    case "any":
      return args.some((_, i) => v(i) === true);
    case "case": {
      for (let i = 0; i + 1 < args.length; i += 2) if (v(i) === true) return v(i + 1);
      return v(args.length - 1);
    }
    case "match": {
      const valor = v(0);
      for (let i = 1; i + 1 < args.length - 1; i += 2) if (args[i] === valor) return v(i + 1);
      return v(args.length - 1);
    }
    case "number":
      return typeof v(0) === "number" ? v(0) : v(1);
    case "boolean":
      return typeof v(0) === "boolean" ? v(0) : v(1);
    case "feature-state":
      return props[`estado:${String(args[0])}`] ?? null;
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

test("los bloques son los seis del contrato, con su bit, sus tipos y en el orden del panel", () => {
  assert.deepEqual(
    CATEGORIAS.map((c) => [c.id, c.bit, [...c.tipos]]),
    [
      ["educacion", 2, ["colegio"]],
      ["salud", 1, ["ips", "urgencias", "vacunacion"]],
      ["seguridad", 4, ["policia", "cai", "bomberos"]],
      ["movilidad", 16, ["transmilenio", "metro"]],
      ["cultura", 8, ["cultural"]],
      ["servicios", 32, ["wifi"]],
    ],
  );
  assert.deepEqual(CATEGORIAS.map((c) => c.nombre), ["Educación", "Salud", "Seguridad y emergencias", "Movilidad", "Cultura", "Servicios"]);
  assert.deepEqual(TODOS_LOS_TIPOS, ["colegio", "ips", "urgencias", "vacunacion", "policia", "cai", "bomberos", "transmilenio", "metro", "cultural", "wifi"]);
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
  assert.deepEqual(alternarBloque("seguridad", todo), ["colegio", "ips", "urgencias", "vacunacion", "transmilenio", "metro", "cultural", "wifi"]);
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
  // v1.4: la fuente no publica dirección (las IPS) y se muestra la placa de Catastro del predio, sin decir que se revisó.
  assert.deepEqual(textoDeDireccion({ revision: "solo-catastro", direccion_fuente: null, direccion_catastro: "CL 72 # 10 - 34" }), {
    direccion: "CL 72 # 10 - 34",
    nota: "Dirección según Catastro (la fuente no la publica)",
    estado: "catastro",
  });
  assert.equal(textoDeDireccion({ revision: "solo-catastro", direccion_fuente: null, direccion_catastro: null }).estado, "sin-dato");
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
  // Desde la v1.3, «salud» trae también urgencias y vacunación.
  assert.deepEqual(filtrosDelEnlace("?ver=cultura,salud,otra"), ["ips", "urgencias", "vacunacion", "cultural"]);
  assert.deepEqual(filtrosDelEnlace("?ver=salud,cai,bomberos,movilidad"), ["ips", "urgencias", "vacunacion", "cai", "bomberos", "transmilenio", "metro"]);
  const base = "http://127.0.0.1:8830/?tema=oscuro";
  assert.equal(enlaceConFiltros(base, [...TODOS_LOS_TIPOS]), base);
  assert.equal(enlaceConFiltros("http://127.0.0.1:8830/?ver=salud", [...TODOS_LOS_TIPOS]), "http://127.0.0.1:8830/");
  assert.equal(enlaceConFiltros(base, []), `${base}&ver=nada`);
  assert.equal(enlaceConFiltros(base, ["cultural", "ips", "cai", "bomberos", "transmilenio", "metro"]), `${base}&ver=ips,cai,bomberos,movilidad,cultura`);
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

// ───────────────────────────── Capas de la ciudad (v1.1) ─────────────────────────────

const TODO_DISPONIBLE: Disponibles = { estrato: true, amenazaPorConstruccion: true, zonas: { inundacion: true, jarillon: true, movimiento: true, incendio: true }, metro: true };
const COLORES = { gris: "gris", seleccion: "elegida", amenaza: "amenaza", estratos: ESTRATOS.map((s) => `estrato-${s}`) };

test("las capas de la ciudad son el estrato, las cuatro amenazas del contrato y el metro", () => {
  assert.deepEqual(CAPAS.map((c) => c.id), ["estrato", "inundacion", "jarillon", "movimiento", "incendio", "metro"]);
  assert.deepEqual([...AMENAZAS].sort(), Object.keys(BIT_AMENAZA).sort());
  for (const a of AMENAZAS) assert.equal(CAPAS.find((c) => c.id === a)!.capa, CAPA_AMENAZA[a]);
  assert.equal(CAPAS.find((c) => c.id === "metro")!.capa, CAPA_METRO);
});

test("las capas viajan en el enlace y abren apagadas", () => {
  assert.deepEqual(capasDelEnlace(""), []);
  assert.deepEqual(capasDelEnlace("?ver=salud"), []);
  assert.deepEqual(capasDelEnlace("?capas=metro,estrato,otra,inundacion"), ["estrato", "inundacion", "metro"]);
  const base = "http://127.0.0.1:8862/?ver=salud";
  assert.equal(enlaceConCapas(base, []), base);
  assert.equal(enlaceConCapas(`${base}&capas=metro`, []), base);
  assert.equal(enlaceConCapas(base, ["metro", "estrato", "incendio"]), `${base}&capas=estrato,incendio,metro`);
  // Ida y vuelta, y junto con los bloques.
  const capas = alternarCapa("jarillon", alternarCapa("estrato", []));
  assert.deepEqual(capas, ["estrato", "jarillon"]);
  const enlace = enlaceConCapas(enlaceConFiltros(base, ["ips"]), capas);
  assert.deepEqual(capasDelEnlace(new URL(enlace).search), capas);
  assert.deepEqual(filtrosDelEnlace(new URL(enlace).search), ["ips"]);
  assert.deepEqual(alternarCapa("estrato", capas), ["jarillon"]);
});

test("qué se puede encender sale de los metadatos: sin s, x ni capas.pmtiles, no disponible", () => {
  const ciudadV1 = { vector_layers: [{ id: "construcciones", fields: { a: "Number", c: "Number", m: "String" } }] };
  const ciudadV11 = { vector_layers: [{ id: "construcciones", fields: { a: "Number", s: "Number", x: "Number" } }] };
  assert.deepEqual(capasDisponibles(ciudadV1, null, false), NADA_DISPONIBLE);
  assert.deepEqual(capasDisponibles(null, null, false), NADA_DISPONIBLE);
  const todo = capasDisponibles(ciudadV11, {}, true);
  assert.deepEqual(todo, TODO_DISPONIBLE);
  // Con vector_layers en capas.pmtiles, solo las capas que declara.
  const parcial = capasDisponibles(ciudadV1, { vector_layers: [{ id: CAPA_AMENAZA.incendio }, { id: CAPA_METRO }] }, true);
  assert.deepEqual(parcial.zonas, { inundacion: false, jarillon: false, movimiento: false, incendio: true });
  assert.equal(parcial.metro, true);
  assert.equal(capaDisponible("incendio", parcial), true);
  assert.equal(capaDisponible("inundacion", parcial), false);
  assert.equal(capaDisponible("estrato", parcial), false);
  // Sin capas.pmtiles pero con x: las amenazas se encienden igual (solo el resaltado de las construcciones).
  const soloX = capasDisponibles(ciudadV11, null, false);
  assert.equal(capaDisponible("movimiento", soloX), true);
  assert.equal(capaDisponible("metro", soloX), false);
});

test("las amenazas altas se leen de los bits de x", () => {
  assert.equal(bitsDeAmenazas(["inundacion", "incendio", "incendio"]), 9);
  assert.deepEqual(amenazasDe(5), ["inundacion", "movimiento"]);
  assert.deepEqual(amenazasDe(undefined), []);
  assert.equal(enAmenazaAlta([]), null);
  for (let x = 0; x < 16; x++) {
    for (const pedidas of [["jarillon"], ["inundacion", "incendio"], [...AMENAZAS]] as const) {
      const esperado = amenazasDe(x).some((a) => (pedidas as readonly string[]).includes(a));
      assert.equal(evaluar(enAmenazaAlta(pedidas), { x }), esperado, `x=${x} ${pedidas.join(",")}`);
    }
  }
  assert.equal(evaluar(enAmenazaAlta(["inundacion"]), {}), false);
});

test("qué pinta las construcciones: elegida, amenaza alta, estrato y gris, en ese orden", () => {
  const color = (capas: Parameters<typeof colorDeConstrucciones>[0], props: Record<string, unknown>, d = TODO_DISPONIBLE) => evaluar(colorDeConstrucciones(capas, d, COLORES), props);
  // Sin capas, todo gris salvo la elegida.
  assert.equal(color([], { s: 3, x: 1 }), "gris");
  assert.equal(color([], { "estado:elegido": true }), "elegida");
  // El estrato, del 0 al 6; la que no casó queda gris.
  assert.equal(color(["estrato"], { s: 0 }), "estrato-0");
  assert.equal(color(["estrato"], { s: 6 }), "estrato-6");
  assert.equal(color(["estrato"], {}), "gris");
  // La amenaza alta gana sobre el estrato, pero solo la de las amenazas encendidas.
  assert.equal(color(["estrato", "inundacion"], { s: 2, x: 1 }), "amenaza");
  assert.equal(color(["estrato", "inundacion"], { s: 2, x: 4 }), "estrato-2");
  // Y la elegida gana sobre todo.
  assert.equal(color(["estrato", "inundacion"], { s: 2, x: 1, "estado:elegido": true }), "elegida");
  // Sin s ni x en el archivo, nada cambia aunque estén encendidas.
  assert.equal(color(["estrato", "inundacion"], { s: 2, x: 1 }, NADA_DISPONIBLE), "gris");
});

test("las capas que pintan construcciones apartan el color de los bloques; el metro y las zonas solas no", () => {
  assert.equal(pintanLasCapas([], TODO_DISPONIBLE), false);
  assert.equal(pintanLasCapas(["metro"], TODO_DISPONIBLE), false);
  assert.equal(pintanLasCapas(["estrato"], TODO_DISPONIBLE), true);
  assert.equal(pintanLasCapas(["incendio"], TODO_DISPONIBLE), true);
  // Sin x, una amenaza solo pinta sus zonas en el suelo: los bloques siguen pintando sus edificios.
  assert.equal(pintanLasCapas(["incendio"], { ...TODO_DISPONIBLE, amenazaPorConstruccion: false }), false);
  assert.equal(pintanLasCapas(["estrato"], { ...TODO_DISPONIBLE, estrato: false }), false);
});

test("las zonas se pintan por su categoría g", () => {
  const expr = colorDeZona(["baja", "media", "alta"]);
  assert.equal(evaluar(expr, { g: 1 }), "baja");
  assert.equal(evaluar(expr, { g: 3 }), "alta");
  assert.equal(evaluar(expr, { g: 9 }), "rgba(0, 0, 0, 0)");
});

test("la ficha dice el estrato y las amenazas altas en palabras", () => {
  assert.equal(textoDeEstrato(3), "3");
  assert.equal(textoDeEstrato(0), "0 (sin estrato asignado)");
  assert.equal(textoDeEstrato(undefined), null);
  assert.equal(textoDeEstrato(7), null);
  assert.equal(textoDeAmenazas(undefined), null);
  assert.equal(textoDeAmenazas(0), null);
  assert.equal(textoDeAmenazas(4), "movimiento en masa");
  assert.equal(textoDeAmenazas(1 + 2 + 8), "inundación por desbordamiento, inundación por rompimiento de jarillón y incendio forestal");
});

test("las fuentes de un archivo, con o sin capa, y la de cada capa", () => {
  const conCapa = { capa: "agua", id: "eaab-cuerpos-de-agua", nombre: "Cuerpos de agua", bajada: "2026-12-01", licencia: "CC BY 4.0", url: "https://x" };
  const sinCapa = { id: "metro-linea1-trazado", nombre: "Trazado", bajada: "2026-12-01", licencia: "CC BY 4.0", url: "https://y" };
  const lista = fuentesDelArchivo({ fuentes: [conCapa, sinCapa, { id: "incompleta" }, { ...sinCapa, capa: 3 }] });
  assert.deepEqual(lista, [conCapa, sinCapa]);
  assert.equal(fuenteDeCapa(lista, "agua", "otra"), conCapa);
  assert.equal(fuenteDeCapa(lista, CAPA_METRO, "metro-linea1-trazado"), sinCapa);
  assert.equal(fuenteDeCapa(lista, CAPA_AMENAZA.incendio, "pot-amenaza-incendio-forestal-urbano"), undefined);
});

test("si un archivo declara una capa se sabe por vector_layers; si no las declara, no se sabe", () => {
  const verdeV11 = { vector_layers: [{ id: "parques" }, { id: "agua" }] };
  assert.equal(declaraCapa(verdeV11, "agua"), true);
  assert.equal(declaraCapa({ vector_layers: [{ id: "parques" }] }, "agua"), false);
  assert.equal(declaraCapa({}, "agua"), null);
  assert.equal(declaraCapa(null, "agua"), null);
});

// ───────────────────────────── El celular (v1.2) ─────────────────────────────

test("las coordenadas vacías (0, 0) no sirven para medir; la caja de los lugares las deja fuera", () => {
  assert.equal(coordenadaValida({ lon: -74.07, lat: 4.6 }), true);
  assert.equal(coordenadaValida({ lon: 0, lat: 0 }), false);
  assert.equal(coordenadaValida({ lon: Number.NaN, lat: 4.6 }), false);
  const caja = cajaDeLosLugares([lugar(1, { lon: -74.2, lat: 4.5 }), lugar(2, { lon: 0, lat: 0 }), lugar(3, { lon: -74.0, lat: 4.8 })]);
  assert.deepEqual(caja, [-74.2, 4.5, -74.0, 4.8]);
  assert.equal(cajaDeLosLugares([lugar(1, { lon: 0, lat: 0 })]), null);
});

test("dentro o fuera de Bogotá: dentro de la caja de la ciudad es «aqui»; fuera, o sin caja, «fuera»", () => {
  // La caja de las construcciones de bogota.pmtiles (su cabecera), redondeada.
  const caja = [-74.3934, 3.8214, -73.9939, 4.8323] as const;
  const chapinero = { lon: -74.0503, lat: 4.6765 }; // cerca de la calle 92 con carrera 15
  const medellin = { lon: -75.5812, lat: 6.2442 };
  assert.equal(dentroDeLaCaja(chapinero, caja), true);
  assert.equal(dentroDeLaCaja(medellin, caja), false);
  assert.equal(dentroDeLaCaja({ lon: 0, lat: 0 }, [-1, -1, 1, 1]), false);
  assert.equal(estadoConPosicion(chapinero, caja), "aqui");
  assert.equal(estadoConPosicion(medellin, caja), "fuera");
  assert.equal(estadoConPosicion(chapinero, null), "fuera");
});

test("la sección de cercanía dice si es cerca de ti o del centro del mapa, y por qué", () => {
  assert.equal(tituloDeCerca("aqui"), "Cerca de ti");
  for (const e of ["fuera", "negada", "sin-senal", "no-se-puede", "sin-pedir", "pidiendo"] as const) assert.equal(tituloDeCerca(e), "Cerca del centro del mapa");
  assert.equal(fraseDeUbicacion("aqui"), null);
  assert.equal(fraseDeUbicacion("sin-pedir"), null);
  assert.match(fraseDeUbicacion("fuera")!, /fuera de Bogotá.*Centro/);
  assert.match(fraseDeUbicacion("negada")!, /Centro.*permiso a esta página/);
  assert.equal(fraseDeUbicacion("negada", true), "Sin permiso para ver tu ubicación: el mapa abre en el Centro.");
  assert.match(fraseDeUbicacion("sin-senal")!, /Centro/);
});

test("las distancias en metros o kilómetros, como se escriben en Colombia", () => {
  assert.equal(textoDeDistancia(0), "0 m");
  assert.equal(textoDeDistancia(43), "40 m");
  assert.equal(textoDeDistancia(346), "350 m");
  assert.equal(textoDeDistancia(994), "990 m");
  assert.equal(textoDeDistancia(996), "1,0 km");
  assert.equal(textoDeDistancia(1240), "1,2 km");
  assert.equal(textoDeDistancia(9940), "9,9 km");
  assert.equal(textoDeDistancia(12_400), "12 km");
  assert.equal(textoDeDistancia(-5), "0 m");
});

test("cerca de ti: el más cercano de cada grupo encendido, con TransMilenio y el metro juntos", () => {
  assert.deepEqual(
    GRUPOS_DE_CERCA.map((g) => g.id),
    ["colegio", "urgencias", "ips", "vacunacion", "cai", "policia", "bomberos", "transporte", "cultural", "wifi"],
  );
  const aqui = { lon: -74.07, lat: 4.6 };
  const todos = [
    lugar(1, { lat: AL_NORTE(500), nombre: "IPS lejos" }),
    lugar(2, { lat: AL_NORTE(120), nombre: "IPS cerca" }),
    lugar(3, { lat: AL_NORTE(300), categoria: "educacion", subtipo: "colegio" }),
    lugar(4, { lat: AL_NORTE(900), categoria: "movilidad", subtipo: "transmilenio" }),
    lugar(5, { lat: AL_NORTE(700), categoria: "movilidad", subtipo: "metro" }),
    lugar(6, { lon: 0, lat: 0, categoria: "seguridad", subtipo: "cai" }), // sin coordenada: no cuenta
    lugar(7, { lat: AL_NORTE(50), categoria: "cultura", subtipo: "cultural" }),
  ];
  const todo = cercaDeTi(aqui, todos, ["colegio", "ips", "cai", "transmilenio", "metro", "cultural"]);
  assert.deepEqual(
    todo.map((g) => [g.grupo.id, g.lugares.map((l) => l.lugar.id)]),
    [
      ["colegio", [3]],
      ["ips", [2, 1]],
      ["transporte", [5, 4]],
      ["cultural", [7]],
    ],
  );
  assert.ok(Math.abs(todo[1]!.lugares[0]!.distancia - 120) < 1);
  // Solo lo encendido: sin IPS ni metro.
  const parte = cercaDeTi(aqui, todos, ["colegio", "transmilenio"]);
  assert.deepEqual(
    parte.map((g) => [g.grupo.id, g.lugares.map((l) => l.lugar.id)]),
    [
      ["colegio", [3]],
      ["transporte", [4]],
    ],
  );
  // Hasta `cuantos` por grupo, los más cercanos.
  assert.deepEqual(cercaDeTi(aqui, todos, ["ips"], 1)[0]!.lugares.map((l) => l.lugar.id), [2]);
  assert.deepEqual(cercaDeTi(aqui, todos, []), []);
  assert.deepEqual(cercaDeTi({ lon: 0, lat: 0 }, todos, ["ips"]), []);
});

test("cerca de ti recalcula al moverse: otro punto, otro más cercano", () => {
  const todos = [lugar(1, { lat: AL_NORTE(0) }), lugar(2, { lat: AL_NORTE(2000) })];
  assert.equal(cercaDeTi({ lon: -74.07, lat: AL_NORTE(100) }, todos, ["ips"])[0]!.lugares[0]!.lugar.id, 1);
  assert.equal(cercaDeTi({ lon: -74.07, lat: AL_NORTE(1900) }, todos, ["ips"])[0]!.lugares[0]!.lugar.id, 2);
});

test("el buscador no distingue tildes ni mayúsculas y pone primero lo que empieza igual", () => {
  assert.equal(normalizar("  Colegio  José   María Córdoba "), "colegio jose maria cordoba");
  const todos = [
    lugar(1, { nombre: "Colegio Distrital Simón Bolívar" }),
    lugar(2, { nombre: "Biblioteca Bolívar" }),
    lugar(3, { nombre: "CAI Bolivariano" }),
    lugar(4, { nombre: "Bolívar Centro de Salud" }),
    lugar(5, { nombre: "Bolívar sin coordenada", lon: 0, lat: 0 }),
  ];
  assert.deepEqual(
    buscarLugares("bolivar", todos).map((l) => l.id),
    [4, 2, 3, 1],
  );
  assert.deepEqual(
    buscarLugares("simon BOLÍVAR", todos).map((l) => l.id),
    [1],
  );
  assert.deepEqual(buscarLugares("b", todos), []);
  assert.deepEqual(buscarLugares("bolivar", todos, 2).length, 2);
  assert.deepEqual(buscarLugares("no existe", todos), []);
});

test("la hoja tiene tres alturas que siempre crecen, con las zonas seguras del iPhone", () => {
  const a = alturasDeLaHoja(844);
  assert.deepEqual(ALTURAS_DE_LA_HOJA, ["asomada", "media", "completa"]);
  assert.equal(a.asomada, 156);
  assert.equal(a.media, 422);
  assert.equal(a.completa, 844 - 64);
  const iphone = alturasDeLaHoja(844, 47, 34);
  assert.equal(iphone.asomada, 156 + 34);
  assert.equal(iphone.completa, 844 - 47 - 64);
  // En una pantalla muy baja (un celular de lado) siguen creciendo.
  for (const alto of [240, 300, 390, 500]) {
    const b = alturasDeLaHoja(alto, 20, 20);
    assert.ok(b.asomada < b.media && b.media < b.completa, `alto ${alto}: ${JSON.stringify(b)}`);
  }
});

test("al soltar la hoja: a la más cercana o, con un movimiento rápido, a la siguiente", () => {
  const a = alturasDeLaHoja(844); // 156, 422, 780
  assert.equal(alturaAlSoltar(200, 0, a), "asomada");
  assert.equal(alturaAlSoltar(380, 0, a), "media");
  assert.equal(alturaAlSoltar(700, 0, a), "completa");
  assert.equal(alturaAlSoltar(200, 1.2, a), "media"); // rápido hacia arriba
  assert.equal(alturaAlSoltar(430, 1.2, a), "completa");
  assert.equal(alturaAlSoltar(800, 1.2, a), "completa");
  assert.equal(alturaAlSoltar(700, -1.2, a), "media"); // rápido hacia abajo
  assert.equal(alturaAlSoltar(400, -1.2, a), "asomada");
  assert.equal(alturaAlSoltar(100, -1.2, a), "asomada");
});

test("la hoja con el teclado y el asa: sube, baja y da la vuelta", () => {
  assert.equal(otraAltura("asomada", 1), "media");
  assert.equal(otraAltura("media", 1), "completa");
  assert.equal(otraAltura("completa", 1), "completa");
  assert.equal(otraAltura("completa", -1), "media");
  assert.equal(otraAltura("asomada", -1), "asomada");
  assert.equal(alturaAlTocarElAsa("asomada"), "media");
  assert.equal(alturaAlTocarElAsa("media"), "completa");
  assert.equal(alturaAlTocarElAsa("completa"), "asomada");
});

test("cuánto hace que se actualizó un dato en vivo", () => {
  const ahora = Date.UTC(2026, 11, 10, 12, 0, 0);
  assert.equal(textoDeHace(ahora - 20_000, ahora), "hace un momento");
  assert.equal(textoDeHace(ahora - 60_000, ahora), "hace 1 min");
  assert.equal(textoDeHace(ahora - 25 * 60_000, ahora), "hace 25 min");
  assert.equal(textoDeHace(ahora - 125 * 60_000, ahora), "hace 2 h");
  assert.equal(textoDeHace(ahora + 60_000, ahora), "hace un momento");
});
