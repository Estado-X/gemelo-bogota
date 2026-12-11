import { avisar } from "./dom";
import { ALTURAS_DE_LA_HOJA, NOMBRE_DE_ALTURA, alturaAlSoltar, alturaAlTocarElAsa, alturasDeLaHoja, otraAltura, type AlturaDeLaHoja } from "./logica";

/**
 * La hoja de abajo del celular (v1.2): el panel de la izquierda se vuelve una hoja que se arrastra por su asa entre
 * tres alturas (asomada, media y completa). También se maneja con el asa como botón (cada toque la sube; desde la
 * completa vuelve abajo) y con el teclado sobre el asa (flechas arriba y abajo, Inicio y Fin).
 *
 * La altura va en la variable `--alto-hoja` de la raíz, en píxeles: la usan la hoja y los botones que flotan
 * encima de ella. Las alturas salen de `alturasDeLaHoja` (logica.ts), con las zonas seguras del iPhone.
 */
export class Hoja {
  altura: AlturaDeLaHoja = "asomada";
  private activa = false;
  private sonda: HTMLElement;
  private arrastre: { inicioY: number; inicioAlto: number; alto: number; muestras: { y: number; t: number }[]; movio: boolean; id: number } | null = null;
  /** Justo después de arrastrar, el clic que manda el navegador al soltar no cuenta como toque. */
  private recienArrastrada = 0;

  constructor(
    private readonly nodo: HTMLElement,
    private readonly asa: HTMLButtonElement,
    private readonly alCambiar: (altura: AlturaDeLaHoja) => void,
  ) {
    this.sonda = document.createElement("div");
    this.sonda.className = "sonda-segura";
    this.sonda.setAttribute("aria-hidden", "true");
    document.body.append(this.sonda);

    asa.addEventListener("click", () => {
      if (performance.now() - this.recienArrastrada < 350) return;
      this.poner(alturaAlTocarElAsa(this.altura), { anunciar: true });
    });
    asa.addEventListener("keydown", (ev) => {
      const nueva = ev.key === "ArrowUp" ? otraAltura(this.altura, 1) : ev.key === "ArrowDown" ? otraAltura(this.altura, -1) : ev.key === "Home" ? "asomada" : ev.key === "End" ? "completa" : null;
      if (!nueva) return;
      ev.preventDefault();
      this.poner(nueva, { anunciar: true });
    });
    asa.addEventListener("pointerdown", (ev) => this.empezar(ev));
    asa.addEventListener("pointermove", (ev) => this.mover(ev));
    asa.addEventListener("pointerup", (ev) => this.soltar(ev));
    asa.addEventListener("pointercancel", (ev) => this.soltar(ev, true));
    // Al llevar algo a la vista, el navegador puede desplazar la hoja entera; se deja siempre arriba.
    nodo.addEventListener("scroll", () => {
      if (this.activa && nodo.scrollTop !== 0) nodo.scrollTop = 0;
    });
    const reajustar = () => this.aplicar(false);
    addEventListener("resize", reajustar);
    globalThis.visualViewport?.addEventListener("resize", reajustar);
  }

  /** En el celular la hoja manda; en el computador el panel vuelve a ser el de la izquierda. */
  activar(si: boolean): void {
    this.activa = si;
    this.nodo.classList.toggle("hoja", si);
    this.asa.hidden = !si;
    if (si) this.aplicar(false);
    else {
      document.documentElement.style.removeProperty("--alto-hoja");
      delete document.documentElement.dataset["hoja"];
    }
  }

  get activada(): boolean {
    return this.activa;
  }

  /** Las zonas seguras de la pantalla (la muesca y la barra de inicio del iPhone), en píxeles. */
  private seguras(): { arriba: number; abajo: number } {
    const estilo = getComputedStyle(this.sonda);
    return { arriba: parseFloat(estilo.paddingTop) || 0, abajo: parseFloat(estilo.paddingBottom) || 0 };
  }

  alturas(): Record<AlturaDeLaHoja, number> {
    const s = this.seguras();
    return alturasDeLaHoja(innerHeight, s.arriba, s.abajo);
  }

  /** Cuántos píxeles mide (o va a medir) la hoja en su altura actual. */
  px(altura: AlturaDeLaHoja = this.altura): number {
    return this.alturas()[altura];
  }

  /** El rectángulo que tapará la hoja cuando llegue a su altura: el mapa lo usa para dejar lo elegido a la vista. */
  tapa(): DOMRect {
    const alto = this.px();
    return new DOMRect(0, innerHeight - alto, innerWidth, alto);
  }

  /** Lleva la hoja a una altura. `anunciar` lo dice al lector de pantalla. */
  poner(altura: AlturaDeLaHoja, opciones: { anunciar?: boolean } = {}): void {
    const cambio = altura !== this.altura;
    this.altura = altura;
    if (!this.activa) return;
    this.aplicar(true);
    if (opciones.anunciar) avisar(`Hoja ${NOMBRE_DE_ALTURA[altura]}`);
    if (cambio) this.alCambiar(altura);
  }

  /** Sube la hoja hasta `altura` si está más abajo; si ya está más arriba, la deja. */
  subirHasta(altura: AlturaDeLaHoja): void {
    if (ALTURAS_DE_LA_HOJA.indexOf(this.altura) < ALTURAS_DE_LA_HOJA.indexOf(altura)) this.poner(altura);
  }

  private aplicar(animar: boolean): void {
    if (!this.activa) return;
    this.nodo.classList.toggle("sin-animar", !animar);
    this.ponerAlto(this.px());
    const raiz = document.documentElement;
    raiz.dataset["hoja"] = this.altura;
    this.asa.setAttribute("aria-expanded", String(this.altura !== "asomada"));
    this.asa.setAttribute("aria-label", `Hoja de lugares ${NOMBRE_DE_ALTURA[this.altura]}. Toca para cambiar su altura, o usa las flechas arriba y abajo.`);
  }

  private ponerAlto(px: number): void {
    document.documentElement.style.setProperty("--alto-hoja", `${Math.round(px)}px`);
  }

  private empezar(ev: PointerEvent): void {
    if (!this.activa || (ev.pointerType === "mouse" && ev.button !== 0)) return;
    this.arrastre = { inicioY: ev.clientY, inicioAlto: this.px(), alto: this.px(), muestras: [{ y: ev.clientY, t: ev.timeStamp }], movio: false, id: ev.pointerId };
    this.asa.setPointerCapture(ev.pointerId);
  }

  private mover(ev: PointerEvent): void {
    const a = this.arrastre;
    if (!a || ev.pointerId !== a.id) return;
    const dy = a.inicioY - ev.clientY;
    if (!a.movio && Math.abs(dy) < 6) return;
    if (!a.movio) {
      a.movio = true;
      this.nodo.classList.add("arrastrando");
    }
    const { asomada, completa } = this.alturas();
    // Un poco más allá de los extremos, con resistencia, para que se sienta el tope.
    const crudo = a.inicioAlto + dy;
    const alto = crudo < asomada ? asomada - (asomada - crudo) / 3 : crudo > completa ? completa + (crudo - completa) / 3 : crudo;
    a.alto = alto;
    a.muestras.push({ y: ev.clientY, t: ev.timeStamp });
    if (a.muestras.length > 5) a.muestras.shift();
    this.ponerAlto(alto);
  }

  private soltar(ev: PointerEvent, cancelado = false): void {
    const a = this.arrastre;
    if (!a || ev.pointerId !== a.id) return;
    this.arrastre = null;
    if (this.asa.hasPointerCapture(ev.pointerId)) this.asa.releasePointerCapture(ev.pointerId);
    this.nodo.classList.remove("arrastrando");
    if (!a.movio) return;
    this.recienArrastrada = performance.now();
    const primera = a.muestras[0]!;
    const ultima = a.muestras[a.muestras.length - 1]!;
    const ms = Math.max(1, ultima.t - primera.t);
    // Positivo hacia arriba: el dedo sube, la hoja crece.
    const velocidad = cancelado ? 0 : (primera.y - ultima.y) / ms;
    const nueva = alturaAlSoltar(a.alto, velocidad, this.alturas());
    if (nueva === this.altura) this.aplicar(true);
    else this.poner(nueva, { anunciar: true });
  }
}
