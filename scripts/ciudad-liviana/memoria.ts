/** Listas de números que crecen sin pedir memoria de más: para guardar 21 millones de vértices sin objetos. */
export class ListaF64 {
  datos = new Float64Array(1 << 16);
  largo = 0;
  agregar(v: number): void {
    if (this.largo === this.datos.length) {
      const nuevo = new Float64Array(this.datos.length * 2);
      nuevo.set(this.datos);
      this.datos = nuevo;
    }
    this.datos[this.largo++] = v;
  }
  final(): Float64Array {
    return this.datos.subarray(0, this.largo);
  }
}

export class ListaI32 {
  datos = new Int32Array(1 << 16);
  largo = 0;
  agregar(v: number): void {
    if (this.largo === this.datos.length) {
      const nuevo = new Int32Array(this.datos.length * 2);
      nuevo.set(this.datos);
      this.datos = nuevo;
    }
    this.datos[this.largo++] = v;
  }
  final(): Int32Array {
    return this.datos.subarray(0, this.largo);
  }
}
