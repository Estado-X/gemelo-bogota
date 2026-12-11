import { textoDeHace } from "./logica";

/**
 * El lugar de lo en vivo (v1.2). Hay dos, vacíos y ocultos, listos para que otra parte del visor los llene:
 *
 *  - la franja «En vivo», una píldora arriba a la izquierda del mapa (`#en-vivo` en index.html), que al tocarla
 *    abre la sección;
 *  - la sección «En vivo» de la hoja de abajo en el celular, o del panel de la izquierda en el computador
 *    (`#hoja-en-vivo`, con su cuerpo en `#hoja-en-vivo-cuerpo`).
 *
 * Para engancharlo, desde principal.ts o desde un módulo nuevo:
 *
 *   import { mostrarEnVivo, quitarEnVivo } from "./en-vivo";
 *   mostrarEnVivo({
 *     franja: "Lluvia en 3 sensores",          // lo que dice la píldora después de «En vivo ·»
 *     actualizado: Date.parse(horaDelDato),    // la hora del dato, no la de la consulta
 *     procedencia: "Sensores del IDIGER, …",   // la frase de procedencia, que se muestra siempre
 *     contenido: [nodo1, nodo2],               // lo que va en la sección (nodos armados con el() de dom.ts)
 *   });
 *   quitarEnVivo();                            // vuelve a dejar las dos ocultas y vacías
 *
 * Reglas que vienen de AGENTS.md: toda cifra con su procedencia y su hora; si el dato está atrasado, dilo en
 * `franja` y no lo presentes como actual; los sensores del IDIGER tienen licencia no comercial y no se guardan
 * (ni en localStorage ni en el enlace). Nada de esto se pide afuera desde aquí: quien llama trae los datos.
 */

export interface LoEnVivo {
  /** El texto corto de la píldora, después de «En vivo ·». */
  franja: string;
  /** Cuándo es el dato (milisegundos desde 1970), para decir «hace 3 min». Sin él, no se dice. */
  actualizado?: number;
  /** De dónde sale, en una frase. Va al pie de la sección. */
  procedencia: string;
  /** Lo que va en la sección de la hoja. */
  contenido: readonly Node[];
}

let reloj: ReturnType<typeof setInterval> | undefined;

const $ = (id: string) => document.getElementById(id);

/** Muestra lo en vivo en la franja y en la sección, y mantiene al día el «hace N min». */
export function mostrarEnVivo(lo: LoEnVivo): void {
  const franja = $("en-vivo");
  const texto = $("en-vivo-texto");
  const seccion = $("hoja-en-vivo");
  const cuerpo = $("hoja-en-vivo-cuerpo");
  if (!franja || !texto || !seccion || !cuerpo) return;
  const pintar = () => {
    const hace = lo.actualizado !== undefined ? ` · ${textoDeHace(lo.actualizado, Date.now())}` : "";
    texto.textContent = `${lo.franja}${hace}`;
  };
  pintar();
  clearInterval(reloj);
  if (lo.actualizado !== undefined) reloj = setInterval(pintar, 30_000);
  const procedencia = document.createElement("p");
  procedencia.className = "nota procedencia";
  procedencia.textContent = lo.procedencia;
  cuerpo.replaceChildren(...lo.contenido, procedencia);
  franja.hidden = false;
  seccion.hidden = false;
}

/** Deja la franja y la sección ocultas y vacías, como abre el visor. */
export function quitarEnVivo(): void {
  clearInterval(reloj);
  reloj = undefined;
  const franja = $("en-vivo");
  const seccion = $("hoja-en-vivo");
  $("en-vivo-texto")?.replaceChildren();
  $("hoja-en-vivo-cuerpo")?.replaceChildren();
  if (franja) franja.hidden = true;
  if (seccion) seccion.hidden = true;
}
