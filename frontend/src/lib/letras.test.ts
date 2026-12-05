import { test } from "node:test";
import assert from "node:assert/strict";
import { enteroALetras, montoEnLetras } from "./letras.ts";
import { precioSegunCantidad } from "./tipos.ts";

test("monto en letras como en la factura", () => {
  assert.equal(montoEnLetras(227), "doscientos veintisiete lempiras con 00/100");
  assert.equal(montoEnLetras("1500.5"), "mil quinientos lempiras con 50/100");
  assert.equal(montoEnLetras(0.99), "cero lempiras con 99/100");
  assert.equal(enteroALetras(100), "cien");
  assert.equal(enteroALetras(101), "ciento uno");
  assert.equal(enteroALetras(21000), "veintiún mil");
  assert.equal(enteroALetras(1000000), "un millón");
  assert.equal(enteroALetras(2345678), "dos millones trescientos cuarenta y cinco mil seiscientos setenta y ocho");
});

test("precio según cantidad, mayoreo y oferta", () => {
  const p = { precio_individual: 25, precio_mayor: 22, cantidad_minima_mayor: 12, precio_oferta: null, oferta_hasta: null } as never;
  assert.deepEqual(precioSegunCantidad(p, 1, "2026-12-05"), { mayor: false, oferta: false, precio: 25 });
  assert.deepEqual(precioSegunCantidad(p, 12, "2026-12-05"), { mayor: true, oferta: false, precio: 22 });
  const o = { ...(p as object), precio_oferta: 20, oferta_hasta: "2026-12-31" } as never;
  assert.deepEqual(precioSegunCantidad(o, 1, "2026-12-05"), { mayor: false, oferta: true, precio: 20 });
  assert.deepEqual(precioSegunCantidad(o, 1, "2027-01-01"), { mayor: false, oferta: false, precio: 25 });
});
