/**
 * El isotipo de Estado X (el monograma «EX»), tomado de los logos maestros de Estado X
 * (`estadox-mark-*.svg`) y recortado a su dibujo. Se dibuja con `currentColor` para seguir el tema.
 * Decisión de Juan (4 dic 2026): arriba va el logo de Estado X, no el de Croma.
 */

const ISOTIPO =
  "M 925.394531 523.132812 L 925.394531 256.089844 L 164.074219 256.089844 L 164.074219 731.1875 L 766.257812 731.1875 L 766.257812 800.210938 L 316.152344 800.210938 C 232.164062 800.210938 164.074219 868.296875 164.074219 952.285156 L 164.074219 1275.308594 L 925.394531 1275.308594 L 925.394531 1008.265625 L 481.832031 1008.265625 L 481.832031 939.238281 L 925.394531 939.238281 L 925.394531 592.160156 L 550.855469 592.160156 C 512.734375 592.160156 481.832031 561.253906 481.832031 523.132812 Z " +
  "M 1755.921875 579.109375 L 1755.921875 256.089844 L 1409.777344 256.089844 L 1409.777344 699.546875 C 1371.65625 699.546875 1340.753906 668.644531 1340.753906 630.523438 L 1340.753906 256.089844 L 994.605469 256.089844 L 994.605469 731.1875 L 1326.171875 731.1875 C 1326.171875 769.308594 1295.269531 800.210938 1257.144531 800.210938 L 994.605469 800.210938 L 994.605469 1275.3125 L 1340.753906 1275.3125 L 1340.753906 831.851562 L 1409.777344 831.851562 L 1409.777344 1275.3125 L 1755.921875 1275.3125 L 1755.921875 800.210938 L 1424.359375 800.210938 L 1424.359375 731.1875 L 1603.847656 731.1875 C 1687.835938 731.1875 1755.921875 663.097656 1755.921875 579.109375 Z";

/** La caja del dibujo: el isotipo sin el aire de la mesa de trabajo. */
const CAJA = { x: 150, y: 242, ancho: 1620, alto: 1047 };

const SVG = "http://www.w3.org/2000/svg";

/** El isotipo de Estado X, de `alto` píxeles. Con `etiqueta: null` es decorativo. */
export function isotipoEstadoX(alto: number, etiqueta: string | null = "Estado X"): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `${CAJA.x} ${CAJA.y} ${CAJA.ancho} ${CAJA.alto}`);
  svg.setAttribute("width", String(Math.round(((alto * CAJA.ancho) / CAJA.alto) * 100) / 100));
  svg.setAttribute("height", String(alto));
  svg.setAttribute("focusable", "false");
  if (etiqueta) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", etiqueta);
  } else {
    svg.setAttribute("aria-hidden", "true");
  }
  const camino = document.createElementNS(SVG, "path");
  camino.setAttribute("d", ISOTIPO);
  camino.setAttribute("fill", "currentColor");
  svg.append(camino);
  return svg;
}
