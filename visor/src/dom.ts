/** Lo mínimo para armar la página sin librerías: crear nodos, leer colores y saber si hay movimiento. */

type Hijo = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(etiqueta: K, atributos: Record<string, string | boolean | null | undefined> = {}, ...hijos: Hijo[]): HTMLElementTagNameMap[K] {
  const nodo = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) {
    if (valor === null || valor === undefined || valor === false) continue;
    nodo.setAttribute(nombre === "clase" ? "class" : nombre, valor === true ? "" : valor);
  }
  for (const hijo of hijos) if (hijo !== null && hijo !== undefined && hijo !== false) nodo.append(hijo);
  return nodo;
}

let sonda: HTMLSpanElement | null = null;

/**
 * El color de una variable de estilos.css, ya resuelto para el tema que rige. Las variables traen
 * `light-dark(claro, oscuro)`, que MapLibre no entiende: un elemento oculto lo resuelve.
 */
export function variable(nombre: string): string {
  if (!sonda) {
    sonda = document.createElement("span");
    sonda.hidden = true;
    sonda.setAttribute("aria-hidden", "true");
    document.body.append(sonda);
  }
  sonda.style.color = `var(${nombre})`;
  return getComputedStyle(sonda).color;
}

/** Con «Reducir movimiento» en el equipo, nada se anima: cambia de una vez. */
export function conMovimiento(): boolean {
  return !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Dice algo a quien usa lector de pantalla, sin mover el foco. */
export function avisar(texto: string): void {
  const avisos = document.getElementById("avisos");
  if (!avisos) return;
  avisos.textContent = "";
  requestAnimationFrame(() => (avisos.textContent = texto));
}
