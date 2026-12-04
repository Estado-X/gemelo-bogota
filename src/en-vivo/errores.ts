/**
 * Cuando una fuente en vivo falla, el gemelo lo dice con una frase clara y un código estable,
 * en vez de inventar una respuesta. `estado` es el código HTTP que corresponde al error.
 */
export class ErrorEnVivo extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
    readonly estado = 502,
  ) {
    super(mensaje);
    this.name = "ErrorEnVivo";
  }
}
