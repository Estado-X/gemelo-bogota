/**
 * Lo mínimo de GeoJSON que el gemelo necesita, sin librerías: recorrer coordenadas y
 * encontrar un punto que represente cada elemento.
 */

export type Posicion = readonly [number, number, ...number[]];

export type Geometry =
  | { type: "Point"; coordinates: Posicion }
  | { type: "MultiPoint" | "LineString"; coordinates: Posicion[] }
  | { type: "MultiLineString" | "Polygon"; coordinates: Posicion[][] }
  | { type: "MultiPolygon"; coordinates: Posicion[][][] }
  | { type: "GeometryCollection"; geometries: Geometry[] };

export interface Feature {
  type: "Feature";
  geometry: Geometry | null;
  properties: Record<string, unknown> | null;
  id?: string | number;
}

export interface FeatureCollection {
  type: "FeatureCollection";
  features: Feature[];
}

export function* coordenadas(geometria: Geometry | null): Generator<readonly [number, number]> {
  if (!geometria) return;
  switch (geometria.type) {
    case "Point":
      yield [geometria.coordinates[0], geometria.coordinates[1]];
      return;
    case "MultiPoint":
    case "LineString":
      for (const p of geometria.coordinates) yield [p[0], p[1]];
      return;
    case "MultiLineString":
    case "Polygon":
      for (const linea of geometria.coordinates) for (const p of linea) yield [p[0], p[1]];
      return;
    case "MultiPolygon":
      for (const poligono of geometria.coordinates) for (const linea of poligono) for (const p of linea) yield [p[0], p[1]];
      return;
    case "GeometryCollection":
      for (const g of geometria.geometries) yield* coordenadas(g);
      return;
  }
}

/** El centro de la caja que envuelve el elemento: basta para ubicarlo en una zona o ponerle una etiqueta. */
export function puntoRepresentativo(geometria: Geometry | null): readonly [number, number] | null {
  let oeste = Infinity;
  let sur = Infinity;
  let este = -Infinity;
  let norte = -Infinity;
  for (const [lon, lat] of coordenadas(geometria)) {
    if (lon < oeste) oeste = lon;
    if (lon > este) este = lon;
    if (lat < sur) sur = lat;
    if (lat > norte) norte = lat;
  }
  return Number.isFinite(oeste) ? [(oeste + este) / 2, (sur + norte) / 2] : null;
}

type Punto2 = readonly [number, number];

/** Recorta un anillo a una caja (Sutherland–Hodgman): lo que queda adentro, cerrado; vacío si nada queda. */
function recortarAnillo(anillo: readonly Posicion[], caja: readonly [number, number, number, number]): Punto2[] {
  const [oeste, sur, este, norte] = caja;
  const bordes: [(p: Punto2) => boolean, (a: Punto2, b: Punto2) => Punto2][] = [
    [(p) => p[0] >= oeste, (a, b) => [oeste, a[1] + ((b[1] - a[1]) * (oeste - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= este, (a, b) => [este, a[1] + ((b[1] - a[1]) * (este - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= sur, (a, b) => [a[0] + ((b[0] - a[0]) * (sur - a[1])) / (b[1] - a[1]), sur]],
    [(p) => p[1] <= norte, (a, b) => [a[0] + ((b[0] - a[0]) * (norte - a[1])) / (b[1] - a[1]), norte]],
  ];
  let puntos: Punto2[] = anillo.slice(0, -1).map((p) => [p[0], p[1]] as const);
  for (const [adentro, corte] of bordes) {
    if (puntos.length === 0) break;
    const salida: Punto2[] = [];
    for (let i = 0; i < puntos.length; i++) {
      const actual = puntos[i]!;
      const anterior = puntos[(i + puntos.length - 1) % puntos.length]!;
      if (adentro(actual)) {
        if (!adentro(anterior)) salida.push(corte(anterior, actual));
        salida.push(actual);
      } else if (adentro(anterior)) salida.push(corte(anterior, actual));
    }
    puntos = salida;
  }
  if (puntos.length < 3) return [];
  return [...puntos, puntos[0]!];
}

/**
 * Recorta un polígono a una caja, para que una amenaza o una estructura ecológica de kilómetros no
 * pese megas en una zona de 2 km². Lo que no es polígono se devuelve tal cual; si nada queda, null.
 */
export function recortarACaja(g: Geometry | null, caja: readonly [number, number, number, number]): Geometry | null {
  if (!g) return null;
  const poligono = (anillos: Posicion[][]): Posicion[][] | null => {
    const exterior = anillos[0] ? recortarAnillo(anillos[0], caja) : [];
    if (exterior.length === 0) return null;
    const huecos = anillos.slice(1).map((h) => recortarAnillo(h, caja)).filter((h) => h.length > 0);
    return [exterior, ...huecos] as Posicion[][];
  };
  if (g.type === "Polygon") {
    const p = poligono(g.coordinates);
    return p ? { type: "Polygon", coordinates: p } : null;
  }
  if (g.type === "MultiPolygon") {
    const partes = g.coordinates.map(poligono).filter((p): p is Posicion[][] => p !== null);
    if (partes.length === 0) return null;
    return partes.length === 1 ? { type: "Polygon", coordinates: partes[0]! } : { type: "MultiPolygon", coordinates: partes };
  }
  return g;
}

/** Simplifica una línea o anillo (Douglas–Peucker) con una tolerancia en grados. */
export function simplificarLinea(puntos: readonly Posicion[], tolerancia: number): Posicion[] {
  if (puntos.length <= 4) return [...puntos];
  const guardar = new Uint8Array(puntos.length);
  guardar[0] = 1;
  guardar[puntos.length - 1] = 1;
  const pila: [number, number][] = [];
  const [x0, y0] = puntos[0]!;
  const [xn, yn] = puntos[puntos.length - 1]!;
  if (x0 === xn && y0 === yn) {
    // Un anillo cerrado empieza y termina en el mismo punto: se parte en el vértice más lejano del primero.
    let lejos = 1;
    for (let k = 1; k < puntos.length - 1; k++) if (Math.hypot(puntos[k]![0] - x0, puntos[k]![1] - y0) > Math.hypot(puntos[lejos]![0] - x0, puntos[lejos]![1] - y0)) lejos = k;
    guardar[lejos] = 1;
    pila.push([0, lejos], [lejos, puntos.length - 1]);
  } else pila.push([0, puntos.length - 1]);
  while (pila.length > 0) {
    const [i, j] = pila.pop()!;
    const [x1, y1] = puntos[i]!;
    const [x2, y2] = puntos[j]!;
    const largo = Math.hypot(x2 - x1, y2 - y1) || 1e-12;
    let peor = -1;
    let donde = -1;
    for (let k = i + 1; k < j; k++) {
      const [x, y] = puntos[k]!;
      const d = Math.abs((y2 - y1) * x - (x2 - x1) * y + x2 * y1 - y2 * x1) / largo;
      if (d > peor) {
        peor = d;
        donde = k;
      }
    }
    if (peor > tolerancia && donde > 0) {
      guardar[donde] = 1;
      pila.push([i, donde], [donde, j]);
    }
  }
  const salida = puntos.filter((_, k) => guardar[k] === 1);
  return salida.length >= 4 ? salida : [...puntos];
}

/** Un número desde una propiedad que a veces llega como texto («4») o vacía. */
export function numero(valor: unknown): number | null {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (typeof valor === "string" && valor.trim() !== "") {
    const n = Number(valor.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Seis decimales son unos 11 cm: de sobra para un gemelo a escala de ciudad, y el archivo pesa casi la mitad. */
export function redondear(g: Geometry | null): Geometry | null {
  if (!g) return g;
  const r = (n: number) => Math.round(n * 1e6) / 1e6;
  const pos = (p: readonly number[]) => [r(p[0] ?? 0), r(p[1] ?? 0)] as const;
  switch (g.type) {
    case "Point":
      return { type: g.type, coordinates: pos(g.coordinates) };
    case "MultiPoint":
    case "LineString":
      return { type: g.type, coordinates: g.coordinates.map(pos) };
    case "MultiLineString":
    case "Polygon":
      return { type: g.type, coordinates: g.coordinates.map((l) => l.map(pos)) };
    case "MultiPolygon":
      return { type: g.type, coordinates: g.coordinates.map((pl) => pl.map((l) => l.map(pos))) };
    case "GeometryCollection":
      return { type: g.type, geometries: g.geometries.map((x) => redondear(x)).filter((x): x is Geometry => x !== null) };
  }
}

