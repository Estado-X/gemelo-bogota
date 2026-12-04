import "@fontsource/geist/latin-400.css";
import "@fontsource/geist/latin-600.css";
import "@fontsource/geist-mono/latin-500.css";
import "./estilos.css";

import fichaArboles from "../../catalogo/fuentes/jbb-arbolado-urbano.json";
import fichaConstrucciones from "../../catalogo/fuentes/catastro-construccion.json";
import fichaEstructura from "../../catalogo/fuentes/sdp-estructura-ecologica-principal.json";
import fichaParques from "../../catalogo/fuentes/idrd-parques.json";
import fichaPredios from "../../catalogo/fuentes/catastro-predios.json";
import fichaRelieve from "../../catalogo/fuentes/ideca-modelo-digital-terreno-2025.json";
import { ARCHIVO_EQUIPAMIENTOS, ARCHIVO_TESELAS, ARCHIVO_VERDE, CAPA_ARBOLES, CAPA_ESTRUCTURA, CAPA_PARQUES, type ArchivoEquipamientos, type Equipamiento, type IdCategoriaLiviana, type Subtipo } from "../../src/ciudad-liviana";
import { simboloCroma } from "./marca";
import { avisar, el, variable } from "./dom";
import {
  CATEGORIAS,
  RADIO_VECINAS_M,
  TIPOS,
  alternarBloque,
  alternarTipo,
  categoria,
  categoriasDe,
  cifra,
  cuentasPorTipo,
  enlaceConFiltros,
  equipamientosDelEdificio,
  estadoDelBloque,
  fechaClara,
  fechaCorta,
  filtrosDelEnlace,
  fuentesDeLoVerde,
  fuentesDelTipo,
  licenciaCorta,
  cercanosDeLaFicha,
  lugaresEnLaCaja,
  manzanaDeLaConstruccion,
  revisarArchivo,
  textoDeAltura,
  textoDeComo,
  textoDeDireccion,
  textoDePisos,
  textoDeUso,
  tipo,
  type FuenteVerde,
  type GrupoDeManzana,
} from "./logica";
import type { CabeceraDeTeselas, EdificioTocado, Mapa, Relieve } from "./mapa";
import { dibujarSigno, lienzoDelSigno, marcaPara } from "./signos";

/**
 * El visor liviano: una sola pantalla. A la izquierda, el panel con los cinco bloques de lugares y sus tipos,
 * cada uno con su interruptor, su signo, cuántos son y de dónde salen; abren encendidos. Al lado, toda Bogotá
 * en 3D, en gris, con lo verde siempre a la vista y los lugares como puntos de color. Un clic en una
 * construcción o en un punto abre su ficha: la construcción, lo que funciona ahí y, debajo, los otros lugares
 * de su manzana y de las vecinas. Nada se pide afuera: los datos están junto al visor.
 */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Las rutas de los datos, relativas a la página: así funciona en cualquier carpeta de cualquier servidor. */
const URL_TESELAS = new URL(`datos/${ARCHIVO_TESELAS}`, document.baseURI).href;
const URL_VERDE = new URL(`datos/${ARCHIVO_VERDE}`, document.baseURI).href;
const URL_EQUIPAMIENTOS = new URL(`datos/${ARCHIVO_EQUIPAMIENTOS}`, document.baseURI).href;
const URL_RELIEVE = new URL("relieve/", document.baseURI).href;

/** En la lista alternativa se muestran hasta estos lugares a la vez; el resto, al acercarse. */
const TOPE_DE_LA_LISTA = 60;
/** Por debajo de este ancho el panel se pliega arriba y las fichas suben desde abajo (igual que estilos.css). */
const ANGOSTO = matchMedia("(max-width: 720px)");

let mapa: Mapa | null = null;
let todos: Equipamiento[] = [];
let porId = new Map<number, Equipamiento>();
let fuentes = new Map<string, ArchivoEquipamientos["fuentes"][number]>();
let listaDeFuentes: ArchivoEquipamientos["fuentes"] = [];
let encendidos: Subtipo[] = filtrosDelEnlace(location.search);
let desdeLaLista = false;
let zoomMinimo = 0;

const coloresDelSigno = (s: Subtipo) => {
  const relleno = variable(categoria(tipo(s).categoria).color);
  return { relleno, borde: variable("--tinta"), marca: marcaPara(relleno) };
};

// ───────────────────────────── Tema: automático, claro u oscuro ─────────────────────────────

type Tema = "sistema" | "claro" | "oscuro";
const NOMBRE_TEMA: Record<Tema, string> = { sistema: "automático", claro: "claro", oscuro: "oscuro" };

function temaDelEnlace(): Tema {
  const t = new URLSearchParams(location.search).get("tema");
  return t === "claro" || t === "oscuro" ? t : "sistema";
}

/** Los signos del panel y de las fichas se vuelven a dibujar con los colores del tema que rige. */
function repintarSignos(): void {
  for (const lienzo of document.querySelectorAll<HTMLCanvasElement>("canvas.signo")) {
    const s = lienzo.dataset["tipo"] as Subtipo | undefined;
    if (s) dibujarSigno(lienzo.getContext("2d")!, s, lienzo.width, coloresDelSigno(s));
  }
}

function ponerTema(tema: Tema): void {
  if (tema === "sistema") delete document.documentElement.dataset["tema"];
  else document.documentElement.dataset["tema"] = tema;
  const boton = $("tema");
  boton.textContent = `Tema: ${NOMBRE_TEMA[tema]}`;
  boton.setAttribute("aria-label", `Tema: ${NOMBRE_TEMA[tema]}. Cambiar`);
  repintarSignos();
  mapa?.repintar();
}

let tema = temaDelEnlace();
ponerTema(tema);
$("tema").addEventListener("click", () => {
  tema = tema === "sistema" ? "claro" : tema === "claro" ? "oscuro" : "sistema";
  ponerTema(tema);
  const url = new URL(location.href);
  if (tema === "sistema") url.searchParams.delete("tema");
  else url.searchParams.set("tema", tema);
  history.replaceState(history.state, "", url);
  avisar(`Tema ${NOMBRE_TEMA[tema]}`);
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  repintarSignos();
  mapa?.repintar();
});

$("marca").append(simboloCroma(16, null));

// ───────────────────────────── El panel: bloques y tipos ─────────────────────────────

const interruptoresDeBloque = new Map<IdCategoriaLiviana, HTMLInputElement>();
const interruptoresDeTipo = new Map<Subtipo, HTMLInputElement>();

function interruptor(atributos: Record<string, string | boolean>): { caja: HTMLElement; entrada: HTMLInputElement } {
  const entrada = el("input", { type: "checkbox", ...atributos });
  return { caja: el("span", { clase: "interruptor" }, entrada, el("span", { clase: "riel", "aria-hidden": "true" })), entrada };
}

function armarPanel(): void {
  const contenedor = $("bloques");
  for (const c of CATEGORIAS) {
    const idNombre = `bloque-${c.id}`;
    const bloque = interruptor({ "aria-labelledby": idNombre, "aria-controls": c.tipos.map((t) => `tipo-${t}`).join(" ") });
    bloque.entrada.addEventListener("change", () => {
      const prendido = estadoDelBloque(c.id, encendidos) !== "todo";
      ponerEncendidos(alternarBloque(c.id, encendidos));
      avisar(`${c.nombre} ${prendido ? "encendido" : "apagado"}`);
    });
    interruptoresDeBloque.set(c.id, bloque.entrada);

    const filas = c.tipos.map((s) => {
      const t = tipo(s);
      const idTipo = `tipo-${s}`;
      const idOrigen = `origen-${s}`;
      const fila = interruptor({ id: idTipo, role: "switch", "aria-describedby": idOrigen });
      fila.entrada.addEventListener("change", () => {
        const prendido = !encendidos.includes(s);
        ponerEncendidos(alternarTipo(s, encendidos));
        avisar(`${t.nombre} ${prendido ? "encendido" : "apagado"}`);
      });
      interruptoresDeTipo.set(s, fila.entrada);
      return el(
        "li",
        { clase: "tipo" },
        el("label", { clase: "tipo-fila" }, fila.caja, lienzoDelSigno(s, 16, coloresDelSigno(s)), el("span", { clase: "tipo-nombre" }, t.nombre), el("span", { clase: "cuenta", "data-tipo": s })),
        el("p", { clase: "tipo-origen", id: idOrigen, "data-tipo": s }),
      );
    });

    contenedor.append(
      el(
        "section",
        { clase: "bloque", style: `--color: var(${c.color})`, "aria-labelledby": idNombre },
        el("label", { clase: "bloque-fila" }, bloque.caja, el("span", { clase: "muestra", "aria-hidden": "true" }), el("h2", { clase: "bloque-nombre", id: idNombre }, c.nombre), el("span", { clase: "cuenta", "data-bloque": c.id })),
        el("ul", { clase: "tipos" }, ...filas),
      ),
    );
  }
}

/** Pone en el panel lo encendido, cuántos lugares hay y de dónde salen. */
function pintarPanel(): void {
  const cuentas = cuentasPorTipo(todos);
  const hayDatos = todos.length > 0;
  for (const c of CATEGORIAS) {
    const entrada = interruptoresDeBloque.get(c.id)!;
    const estado = estadoDelBloque(c.id, encendidos);
    entrada.checked = estado === "todo";
    entrada.indeterminate = estado === "parte";
    const n = c.tipos.reduce((s, t) => s + cuentas[t], 0);
    const cuenta = document.querySelector(`[data-bloque="${c.id}"]`)!;
    cuenta.replaceChildren(...(hayDatos ? [cifra(n), el("span", { clase: "solo-lector" }, n === 1 ? " lugar" : " lugares")] : []));
  }
  for (const t of TIPOS) {
    const entrada = interruptoresDeTipo.get(t.id)!;
    entrada.checked = encendidos.includes(t.id);
    const n = cuentas[t.id];
    document.querySelector(`.cuenta[data-tipo="${t.id}"]`)!.replaceChildren(...(hayDatos ? [cifra(n), el("span", { clase: "solo-lector" }, n === 1 ? " lugar" : " lugares")] : []));
    const origen = document.querySelector<HTMLElement>(`.tipo-origen[data-tipo="${t.id}"]`)!;
    if (!hayDatos) {
      origen.textContent = "";
      continue;
    }
    const propias = fuentesDelTipo(t.id, todos, listaDeFuentes);
    if (propias.length === 0) {
      origen.textContent = "Este archivo no trae ninguno.";
      continue;
    }
    origen.replaceChildren(
      ...propias.flatMap((f, i) => [
        ...(i > 0 ? [el("br")] : []),
        el("span", { clase: "solo-lector" }, "Bajado el "),
        fechaCorta(f.bajada),
        " · ",
        el("span", { clase: "solo-lector" }, "fuente "),
        f.nombre,
        " · ",
        el("span", { title: f.licencia }, licenciaCorta(f.licencia)),
      ]),
    );
  }
}

function ponerEncendidos(tipos: Subtipo[]): void {
  encendidos = tipos;
  pintarPanel();
  mapa?.encender(encendidos, todos);
  history.replaceState(history.state, "", enlaceConFiltros(location.href, encendidos));
  if (!$("lista").hidden) pintarLista();
}

/** En pantallas angostas el panel se pliega arriba para dejar ver la ciudad. */
function plegarPanel(plegado: boolean): void {
  $("panel").classList.toggle("plegado", plegado);
  $("plegar").setAttribute("aria-expanded", String(!plegado));
}
$("plegar").addEventListener("click", () => plegarPanel(!$("panel").classList.contains("plegado")));

/** El ancho que tapa el panel a la izquierda, para que el mapa centre lo que se ve. */
function margenDelPanel(): number {
  if (ANGOSTO.matches) return 0;
  const r = $("panel").getBoundingClientRect();
  return Math.round(r.right - $("mapa").getBoundingClientRect().left);
}
ANGOSTO.addEventListener("change", () => {
  plegarPanel(ANGOSTO.matches);
  mapa?.margen(margenDelPanel());
});

// ───────────────────────────── Lo verde ─────────────────────────────

/** Las tres capas de lo verde, con la ficha del catálogo por si el archivo no trae sus fuentes. */
const CAPAS_VERDES = [
  { capa: CAPA_ARBOLES, nombre: "Árboles", forma: "arbol", ficha: fichaArboles },
  { capa: CAPA_PARQUES, nombre: "Parques", forma: "parque", ficha: fichaParques },
  { capa: CAPA_ESTRUCTURA, nombre: "Estructura ecológica principal", forma: "eco", ficha: fichaEstructura },
] as const;

function pintarVerde(cabecera: CabeceraDeTeselas | null, alturaSinDato: number): void {
  const cuerpo = $("verde-cuerpo");
  if (!cabecera) {
    cuerpo.replaceChildren(el("p", { clase: "nota aviso-verde", role: "note" }, "No está el archivo de lo verde: el mapa abre sin árboles ni parques."));
    return;
  }
  const traidas = fuentesDeLoVerde(cabecera.metadatos);
  const filas = CAPAS_VERDES.map((v) => {
    const f: Pick<FuenteVerde, "nombre" | "licencia"> & { bajada?: string } = traidas.find((x) => x.capa === v.capa) ?? { nombre: v.ficha.nombre, licencia: v.ficha.licencia.nombre };
    return el(
      "li",
      { clase: "tipo" },
      el("p", { clase: "tipo-fila verde-fila" }, el("span", { clase: `signo-verde ${v.forma}`, "aria-hidden": "true" }), el("span", { clase: "tipo-nombre" }, v.nombre)),
      el("p", { clase: "tipo-origen" }, f.bajada ? `${fechaCorta(f.bajada)} · ` : "", f.nombre, " · ", el("span", { title: f.licencia }, licenciaCorta(f.licencia))),
    );
  });
  const partes: Node[] = [
    el("p", { clase: "nota" }, `Los árboles, los parques y la estructura ecológica no se apagan. De lejos, cada árbol es un punto; de cerca, una columna con la altura que da el Jardín Botánico (${alturaSinDato} m si no la da).`),
    el("ul", { clase: "tipos" }, ...filas),
  ];
  if (traidas.length === 0) partes.push(el("p", { clase: "nota" }, "El archivo de lo verde no dice cuándo se bajó: el nombre y la licencia vienen del catálogo."));
  cuerpo.replaceChildren(...partes);
}

// ───────────────────────────── La ficha ─────────────────────────────

function abrirPanel(cual: "menu" | "lista"): void {
  const otro = cual === "menu" ? "lista" : "menu";
  $(otro).hidden = true;
  $(cual).hidden = false;
  $("ver-lista").setAttribute("aria-expanded", String(cual === "lista"));
  if (ANGOSTO.matches) plegarPanel(true);
}

function cerrarMenu(): void {
  $("menu").hidden = true;
  mapa?.elegir(null);
  if (desdeLaLista) {
    desdeLaLista = false;
    abrirLista();
    return;
  }
  mapa?.gl.getCanvas().focus();
}

function enfocarMenu(): void {
  $("menu-titulo").focus({ preventScroll: true });
  $("menu-cuerpo").scrollTop = 0;
}

function filas(lista: [string, Node | string][]): HTMLElement {
  return el("dl", {}, ...lista.flatMap(([t, d]) => [el("dt", {}, t), el("dd", {}, d)]));
}

/** La ficha de un lugar: su bloque y tipo, su nombre, su dirección revisada, su fuente y su fecha. */
function fichaDelLugar(lugar: Equipamiento): HTMLElement {
  const c = categoria(lugar.categoria);
  const t = tipo(lugar.subtipo);
  const dir = textoDeDireccion(lugar);
  const lista: [string, Node | string][] = [];
  if (lugar.tipo) lista.push(["Según la fuente", lugar.tipo]);
  lista.push(["Dirección", el("span", {}, dir.direccion ? el("span", { clase: "direccion" }, dir.direccion) : null, el("span", { clase: `revision ${dir.estado}` }, dir.nota))]);
  lista.push(["En el mapa", textoDeComo(lugar.como)]);
  const f = fuentes.get(lugar.fuente);
  lista.push(["Fuente", f ? el("span", {}, f.nombre, " · ", el("span", { title: f.licencia }, licenciaCorta(f.licencia))) : lugar.fuente]);
  if (f) lista.push(["Fecha", `Bajado el ${fechaClara(f.bajada)}`]);
  return el(
    "article",
    { clase: "ficha", style: `--color: var(${c.color})` },
    el("p", { clase: "categoria" }, lienzoDelSigno(lugar.subtipo, 16, coloresDelSigno(lugar.subtipo)), `${c.nombre} · ${t.uno}`),
    el("h4", { clase: "nombre-oficial" }, lugar.nombre || t.uno),
    filas(lista),
  );
}

/** Lo que la ficha sabe de una construcción por su tesela. */
type DatosDeConstruccion = { a: number; u: number | undefined; m: string | undefined };

/** La ficha de la estructura: altura aproximada, pisos, uso de Catastro, manzana e id. */
function fichaDeLaConstruccion(datos: DatosDeConstruccion | null, e: number | null, manzana: string | null): HTMLElement {
  const lista: [string, Node | string][] = [];
  if (datos) {
    lista.push(["Altura", el("span", {}, textoDeAltura(datos.a), el("span", { clase: "aclara" }, " · aproximada: pisos × 3 m"))]);
    lista.push(["Pisos", textoDePisos(datos.a)]);
    lista.push(["Uso", `${textoDeUso(datos.u)}, según Catastro`]);
  }
  if (manzana !== null) lista.push(["Manzana", el("span", { clase: "codigo-dato" }, manzana)]);
  if (e !== null) lista.push(["Id", el("span", { clase: "codigo-dato" }, String(e))]);
  return el(
    "section",
    { clase: "estructura", "aria-labelledby": "estructura-titulo" },
    el("h3", { id: "estructura-titulo" }, "La construcción"),
    lista.length > 0 ? filas(lista) : null,
    !datos ? el("p", { clase: "nota" }, "La altura, los pisos y el uso aparecen al acercarse a la construcción en el mapa.") : null,
    manzana === null ? el("p", { clase: "nota" }, "El archivo liviano no trae la manzana de esta construcción: puede que no caiga en ninguna manzana catastral.") : null,
  );
}

function grupos(lista: GrupoDeManzana[], nombreCategoria: string): HTMLElement {
  if (lista.length === 0) return el("p", { clase: "nota" }, `No hay otros lugares de ${nombreCategoria} en esta manzana ni a ${RADIO_VECINAS_M} m.`);
  return el(
    "div",
    { clase: "grupos" },
    ...lista.map((g) => {
      const titulo = g.misma ? "En esta manzana" : g.manzana ? `Manzana vecina, a ${cifra(g.lugares[0]!.distancia)} m` : "Fuera de una manzana catastral";
      return el(
        "div",
        { clase: "grupo" },
        el("h5", {}, titulo, g.manzana ? el("span", { clase: "codigo" }, ` · manzana ${g.manzana}`) : null),
        el(
          "ul",
          {},
          ...g.lugares.map((l) => {
            const boton = el(
              "button",
              { type: "button", clase: "lugar" },
              lienzoDelSigno(l.lugar.subtipo, 14, coloresDelSigno(l.lugar.subtipo)),
              el("span", { clase: "lugar-nombre" }, l.lugar.nombre || tipo(l.lugar.subtipo).uno),
              el("span", { clase: "lugar-distancia" }, `a ${cifra(l.distancia)} m`),
            );
            boton.addEventListener("click", () => irALugar(l.lugar));
            return el("li", {}, boton);
          }),
        ),
      );
    }),
  );
}

/** Los otros lugares de un bloque en la manzana de lo elegido y en las vecinas. */
function cercanos(c: IdCategoriaLiviana, lista: GrupoDeManzana[], mas: boolean): HTMLElement {
  const k = categoria(c);
  return el(
    "section",
    { clase: "cercanos", style: `--color: var(${k.color})`, "aria-labelledby": `cerca-${c}` },
    el("h3", { id: `cerca-${c}` }, mas ? `Más lugares de ${k.nombre} cerca` : `Lugares de ${k.nombre} cerca`),
    el("p", { clase: "nota" }, `En esta manzana y en las vecinas (con lugares a ${RADIO_VECINAS_M} m o menos). Toca uno para ir a él.`),
    grupos(lista, k.nombre),
  );
}

/**
 * La ficha completa: la construcción (si la hay), lo que funciona ahí y, debajo, los lugares de su manzana y
 * de las vecinas. Sirve igual para una construcción tocada y para un punto tocado.
 */
function mostrarFicha(opciones: { e: number | null; datos: DatosDeConstruccion | null; lugares: Equipamiento[]; donde: [number, number] | null }): void {
  const { e, datos, lugares, donde } = opciones;
  const titulo = $("menu-titulo");
  titulo.textContent = lugares.length === 1 ? lugares[0]!.nombre || tipo(lugares[0]!.subtipo).uno : lugares.length > 1 ? `${lugares.length} lugares en esta construcción` : "Construcción";
  const cuerpo = $("menu-cuerpo");
  cuerpo.replaceChildren();
  if (desdeLaLista) {
    const volver = el("button", { type: "button", clase: "volver" }, "← Volver a la lista");
    volver.addEventListener("click", () => {
      desdeLaLista = false;
      mapa?.elegir(null);
      abrirLista();
    });
    cuerpo.append(volver);
  }

  const suelto = lugares.length === 1 && lugares[0]!.edificio === null;
  if (suelto) cuerpo.append(el("p", { clase: "nota" }, "Este lugar no quedó pegado a ninguna construcción de Catastro: se marca solo con su punto."));
  const manzana = suelto ? lugares[0]!.manzana : manzanaDeLaConstruccion(datos?.m, lugares);
  if (!suelto) cuerpo.append(fichaDeLaConstruccion(datos, e, manzana));

  cuerpo.append(
    el(
      "section",
      { clase: "funciona", "aria-labelledby": "funciona-titulo" },
      el("h3", { id: "funciona-titulo" }, suelto ? "El lugar" : "Lo que funciona aquí"),
      ...(lugares.length > 0 ? lugares.map(fichaDelLugar) : [el("p", { clase: "nota" }, "Aquí no funciona ninguno de los lugares de los cinco bloques, según este archivo.")]),
    ),
  );

  // Lo que hay en su manzana y en las vecinas, tenga lugares o no: los bloques encendidos y los de sus lugares.
  const bloques = cercanosDeLaFicha(lugares, manzana, donde ? { lon: donde[0], lat: donde[1] } : null, todos, encendidos);
  for (const b of bloques) cuerpo.append(cercanos(b.categoria, b.grupos, lugares.some((l) => l.categoria === b.categoria)));
  if (bloques.length === 0 && lugares.length === 0)
    cuerpo.append(el("p", { clase: "nota" }, `No hay lugares de lo encendido en esta manzana ni a ${RADIO_VECINAS_M} m o menos.`));
  abrirPanel("menu");
  enfocarMenu();
}

function abrirEdificio(t: EdificioTocado): void {
  desdeLaLista = false;
  const lugares = t.e !== null ? equipamientosDelEdificio(t.e, todos, encendidos) : [];
  if (t.e !== null) mapa?.elegir({ e: t.e });
  else mapa?.elegir({ e: null, forma: t.forma, a: t.a });
  mostrarFicha({ e: t.e, datos: t, lugares, donde: t.donde });
  mapa?.mostrarJuntoA(t.donde, $("menu").getBoundingClientRect());
}

/** Un punto tocado: la misma ficha de su lugar (la de su construcción, si está pegado a una). */
function abrirLugar(lugar: Equipamiento, volar: boolean): void {
  if (lugar.edificio !== null) {
    mapa?.elegir({ e: lugar.edificio, punto: [lugar.lon, lugar.lat] });
    mostrarFicha({ e: lugar.edificio, datos: mapa?.construccion(lugar.edificio) ?? null, lugares: equipamientosDelEdificio(lugar.edificio, todos, encendidos), donde: [lugar.lon, lugar.lat] });
  } else {
    mapa?.elegir({ e: null, punto: [lugar.lon, lugar.lat] });
    mostrarFicha({ e: null, datos: null, lugares: [lugar], donde: [lugar.lon, lugar.lat] });
  }
  if (volar) mapa?.volarA(lugar.lon, lugar.lat, $("menu").getBoundingClientRect());
  else mapa?.mostrarJuntoA([lugar.lon, lugar.lat], $("menu").getBoundingClientRect());
}

function irALugar(lugar: Equipamiento): void {
  if (!encendidos.includes(lugar.subtipo)) ponerEncendidos([...encendidos, lugar.subtipo]);
  abrirLugar(lugar, true);
  avisar(`Mostrando ${lugar.nombre}`);
}

// ───────────────────────────── La lista alternativa al mapa ─────────────────────────────

function pintarLista(): void {
  const cuerpo = $("lista-cuerpo");
  if (!mapa || todos.length === 0) {
    cuerpo.replaceChildren(el("p", { clase: "nota" }, "Todavía no hay lugares cargados."));
    return;
  }
  if (encendidos.length === 0) {
    cuerpo.replaceChildren(el("p", { clase: "nota" }, "Todo está apagado. Enciende un bloque o un tipo en el panel para ver aquí los lugares que se ven en el mapa."));
    return;
  }
  const centro = mapa.gl.getCenter();
  const lugares = lugaresEnLaCaja(todos, encendidos, mapa.caja(), { lon: centro.lng, lat: centro.lat });
  const resumen =
    lugares.length === 0
      ? "No hay lugares de lo encendido en lo que se ve del mapa. Aléjate o muévete para encontrar más."
      : lugares.length > TOPE_DE_LA_LISTA
        ? `${cifra(lugares.length)} lugares en la vista. Aquí van los ${TOPE_DE_LA_LISTA} más cerca del centro; acércate para ver los demás.`
        : `${cifra(lugares.length)} ${lugares.length === 1 ? "lugar" : "lugares"} en la vista, del centro hacia afuera.`;
  cuerpo.replaceChildren(
    el("p", { clase: "nota" }, resumen),
    el(
      "ul",
      { clase: "lugares" },
      ...lugares.slice(0, TOPE_DE_LA_LISTA).map((l) => {
        const boton = el("button", { type: "button", clase: "lugar" }, lienzoDelSigno(l.subtipo, 14, coloresDelSigno(l.subtipo)), el("span", { clase: "lugar-nombre" }, l.nombre || tipo(l.subtipo).uno), el("span", { clase: "lugar-distancia" }, tipo(l.subtipo).uno));
        boton.addEventListener("click", () => {
          desdeLaLista = true;
          irALugar(l);
        });
        return el("li", {}, boton);
      }),
    ),
  );
}

function abrirLista(): void {
  pintarLista();
  abrirPanel("lista");
  $("lista").focus({ preventScroll: true });
}

function cerrarLista(): void {
  $("lista").hidden = true;
  $("ver-lista").setAttribute("aria-expanded", "false");
}

$("ver-lista").addEventListener("click", () => ($("lista").hidden ? abrirLista() : cerrarLista()));
$("cerrar-lista").addEventListener("click", () => {
  cerrarLista();
  $("ver-lista").focus();
});
$("cerrar-menu").addEventListener("click", cerrarMenu);
// El enlace para saltar a la lista la abre: la lista es la alternativa al mapa.
document.querySelector<HTMLAnchorElement>('a[href="#lista"]')?.addEventListener("click", (ev) => {
  ev.preventDefault();
  abrirLista();
});
document.querySelector<HTMLAnchorElement>('a[href="#bloques"]')?.addEventListener("click", () => {
  if (ANGOSTO.matches) plegarPanel(false);
});
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape") return;
  if (!$("menu").hidden) cerrarMenu();
  else if (!$("lista").hidden) $("cerrar-lista").click();
  else if (ANGOSTO.matches && !$("panel").classList.contains("plegado")) {
    plegarPanel(true);
    $("plegar").focus();
  }
});
$("al-centro").addEventListener("click", () => mapa?.volverAlCentro());

// ───────────────────────────── Pie: fuentes y fechas ─────────────────────────────

function pintarFuentes(archivo: ArchivoEquipamientos | null, metadatos: Record<string, unknown> | null, verde: Record<string, unknown> | null, relieve: { generado?: string } | null): void {
  const lista = $("fuentes");
  const enlace = (texto: string, url: string) => el("a", { href: url, rel: "noopener noreferrer", target: "_blank" }, texto);
  const items: HTMLElement[] = [];
  for (const f of archivo?.fuentes ?? []) items.push(el("li", {}, enlace(f.nombre, f.url), `: bajada el ${fechaClara(f.bajada)} · ${f.licencia}`));
  const construcciones = metadatos?.["construcciones"] as { publicado?: unknown } | undefined;
  const publicado = typeof construcciones?.publicado === "string" ? `, publicadas el ${fechaClara(construcciones.publicado)}` : "";
  const generado = typeof metadatos?.["generado"] === "string" ? ` · teselas armadas el ${fechaClara(metadatos["generado"])}` : "";
  items.push(
    el(
      "li",
      {},
      enlace(fichaConstrucciones.nombre, fichaConstrucciones.url_ficha),
      " y ",
      enlace(fichaPredios.nombre, fichaPredios.url_ficha),
      ` de Catastro (pisos y uso de cada construcción)${publicado}${generado} · ${fichaConstrucciones.licencia.nombre}`,
    ),
  );
  if (verde) {
    const traidas = fuentesDeLoVerde(verde);
    for (const v of CAPAS_VERDES) {
      const f = traidas.find((x) => x.capa === v.capa);
      items.push(el("li", {}, enlace(f?.nombre ?? v.ficha.nombre, f?.url ?? v.ficha.url_ficha), `: ${v.nombre.toLowerCase()}${f ? `, bajados el ${fechaClara(f.bajada)}` : ""} · ${f?.licencia ?? v.ficha.licencia.nombre}`));
    }
  }
  if (relieve) items.push(el("li", {}, enlace(fichaRelieve.nombre, fichaRelieve.url_ficha), `: el relieve de los cerros${relieve.generado ? `, recortado el ${fechaClara(relieve.generado)}` : ""} · ${fichaRelieve.licencia.nombre}`));
  if (archivo?.generado) items.push(el("li", {}, `El archivo de lugares se armó el ${fechaClara(archivo.generado)}.`));
  lista.replaceChildren(...items);
}

// ───────────────────────────── Arranque ─────────────────────────────

function estado(texto: string | null): void {
  const nodo = $("estado");
  nodo.textContent = texto ?? "";
  nodo.hidden = !texto;
}

async function leerJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

async function arrancar(): Promise<void> {
  armarPanel();
  pintarPanel();
  plegarPanel(ANGOSTO.matches);

  const [crudo, indiceRelieve, modulo] = await Promise.all([
    leerJson<unknown>(URL_EQUIPAMIENTOS),
    leerJson<{ ruta: string; minzoom: number; maxzoom: number; caja: [number, number, number, number]; codificacion: Relieve["codificacion"]; generado?: string }>(`${URL_RELIEVE}indice.json`),
    import("./mapa"),
  ]);

  let archivo: (ArchivoEquipamientos & { ejemplo?: string }) | null = null;
  const avisos: string[] = [];
  if (crudo === null) avisos.push("No está el archivo de lugares: el panel no tiene lugares todavía.");
  else {
    const revisado = revisarArchivo(crudo);
    if (revisado.archivo) archivo = revisado.archivo;
    else avisos.push(revisado.problema);
  }
  if (archivo) {
    todos = archivo.equipamientos;
    porId = new Map(todos.map((x) => [x.id, x]));
    listaDeFuentes = archivo.fuentes;
    fuentes = new Map(archivo.fuentes.map((f) => [f.id, f]));
    pintarPanel();
  }

  const relieve: Relieve | null = indiceRelieve ? { ruta: `${URL_RELIEVE}${indiceRelieve.ruta}`, minzoom: indiceRelieve.minzoom, maxzoom: indiceRelieve.maxzoom, caja: indiceRelieve.caja, codificacion: indiceRelieve.codificacion } : null;
  const abierto = await modulo.Mapa.abrir($("mapa"), { teselas: URL_TESELAS, verde: URL_VERDE }, relieve, margenDelPanel());
  mapa = abierto.mapa;
  const { cabecera, cabeceraVerde } = abierto;
  // Solo con el servidor de desarrollo: para revisar el mapa desde la consola del navegador.
  if (import.meta.env.DEV) (globalThis as Record<string, unknown>)["mapaLiviano"] = mapa;
  if (abierto.problema || !cabecera) avisos.unshift("No está el archivo de las construcciones de la ciudad: el mapa abre sin edificios.");
  if (!cabeceraVerde) avisos.push("No está el archivo de lo verde: el mapa abre sin árboles ni parques.");
  zoomMinimo = cabecera?.minzoom ?? 0;
  pintarVerde(cabeceraVerde, modulo.ALTURA_ARBOL_SIN_DATO);

  const ejemplo = archivo?.ejemplo ?? (cabecera?.metadatos["ejemplo"] || cabeceraVerde?.metadatos["ejemplo"] ? "Datos de ejemplo." : null);
  if (ejemplo) {
    const nodo = $("ejemplo");
    nodo.textContent = ejemplo;
    nodo.hidden = false;
  }
  pintarFuentes(archivo, cabecera?.metadatos ?? null, cabeceraVerde?.metadatos ?? null, indiceRelieve);

  mapa.ponerLugares(todos);
  mapa.encender(encendidos, todos);

  const lienzo = mapa.gl.getCanvas();
  lienzo.setAttribute("aria-label", "Mapa 3D de Bogotá. Flechas para moverte, más y menos para acercarte, Mayúscula con flechas para girar, Enter para ver la ficha de lo que está en el centro. La lista de lugares es la alternativa al mapa.");
  const tocar = (p: { x: number; y: number }): boolean => {
    if (!mapa) return false;
    const id = mapa.lugarEn(p);
    const lugar = id !== null ? porId.get(id) : undefined;
    if (lugar) {
      desdeLaLista = false;
      abrirLugar(lugar, false);
      return true;
    }
    const t = mapa.edificioEn(p);
    if (t) {
      abrirEdificio(t);
      return true;
    }
    return false;
  };
  lienzo.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || !mapa) return;
    const r = lienzo.getBoundingClientRect();
    const m = mapa.gl.getPadding();
    const [izq, der, arr, aba] = [m.left ?? 0, m.right ?? 0, m.top ?? 0, m.bottom ?? 0];
    const centro = { x: izq + (r.width - izq - der) / 2, y: arr + (r.height - arr - aba) / 2 };
    if (!tocar(centro)) avisar("No hay una construcción ni un lugar en el centro del mapa.");
  });
  mapa.gl.on("click", (ev) => tocar(ev.point));
  mapa.gl.on("mousemove", (ev) => {
    lienzo.style.cursor = mapa && (mapa.lugarEn(ev.point) !== null || mapa.edificioEn(ev.point)) ? "pointer" : "";
  });
  const alMover = () => {
    if (!mapa) return;
    if (avisos.length > 0) estado(avisos.join(" "));
    else estado(cabecera && mapa.gl.getZoom() < zoomMinimo ? "Acércate para ver las construcciones." : null);
    if (!$("lista").hidden) pintarLista();
  };
  mapa.gl.on("moveend", alMover);
  alMover();
}

arrancar().catch((error) => {
  console.error(error);
  estado("No se pudo abrir el mapa en este navegador. La lista de lugares sigue disponible si el archivo de lugares cargó.");
});
