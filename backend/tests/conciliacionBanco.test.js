import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizarReferencia, referenciasCoinciden, numeroBanco, fechaBanco, detectarColumnas,
  leerMovimientos, pagosDeVentas, conciliar, fechaLocal,
} from '../src/domain/conciliacionBanco.mjs';
import { pagosElectronicos, conComision, electronicosPorForma } from '../src/domain/pagoPos.mjs';

test('referencias: por dígitos y por terminación (mínimo 4)', () => {
  assert.equal(normalizarReferencia(' Ref 000123456 '), '123456');
  assert.equal(normalizarReferencia('ab-12'), 'AB12');
  assert.ok(referenciasCoinciden('00987654321', '4321'));
  assert.ok(referenciasCoinciden('987654321', '987654321'));
  assert.ok(!referenciasCoinciden('987654321', '321'));
  assert.ok(!referenciasCoinciden('987654321', '5432'));
  assert.ok(!referenciasCoinciden('', '1234'));
});

test('montos del banco en formato venezolano y otros', () => {
  assert.equal(numeroBanco('1.848,71'), 1848.71);
  assert.equal(numeroBanco('1,848.71'), 1848.71);
  assert.equal(numeroBanco('1848.71'), 1848.71);
  assert.equal(numeroBanco('1.848'), 1848);
  assert.equal(numeroBanco('500,5'), 500.5);
  assert.equal(numeroBanco('Bs. 2.000.000,00'), 2000000);
  assert.equal(numeroBanco('-35,00'), -35);
  assert.equal(numeroBanco('(35,00)'), -35);
  assert.equal(numeroBanco(12.5), 12.5);
  assert.equal(numeroBanco('abc'), null);
  assert.equal(numeroBanco(''), null);
});

test('fechas: dd/mm/aaaa, aaaa-mm-dd y número de Excel', () => {
  assert.equal(fechaBanco('26/11/2026'), '2026-11-26');
  assert.equal(fechaBanco('2026-11-26 14:30'), '2026-11-26');
  assert.equal(fechaBanco('05-01-26'), '2026-01-05');
  assert.equal(fechaBanco(46352), '2026-11-26');
  assert.equal(fechaBanco('31/02/2026'), null);
  assert.equal(fechaBanco('hola'), null);
});

test('detecta columnas aunque cambien nombres y acentos', () => {
  const c = detectarColumnas(['Fecha', 'Descripción', 'Nro. Referencia', 'Débito', 'Crédito', 'Saldo']);
  assert.deepEqual([c.Fecha, c.Descripcion, c.Referencia, c.Debito, c.Credito], [0, 1, 2, 3, 4]);
  assert.equal(detectarColumnas(['Fecha', 'Monto']).Referencia, null);
});

test('lee un estado de cuenta con filas de título y solo toma ingresos', () => {
  const filas = [
    ['BANCO DE VENEZUELA'], ['Estado de cuenta'], [],
    ['Fecha', 'Referencia', 'Concepto', 'Débito', 'Crédito'],
    ['26/11/2026', '000123456789', 'BIOPAGO', '', '1.848,71'],
    ['26/11/2026', '555', 'COMISION', '35,00', ''],
    ['27/11/2026', '99887766', 'PAGO MOVIL', '', '500,00'],
    ['', '', '', '', ''],
    ['fecha mala', '1', '', '', '10'],
  ];
  const r = leerMovimientos(filas);
  assert.equal(r.movimientos.length, 2);
  assert.deepEqual(r.movimientos[0], { Fecha: '2026-11-26', Referencia: '000123456789', Monto: 1848.71, Descripcion: 'BIOPAGO' });
  assert.equal(r.egresos, 1);
  assert.equal(r.descartadas, 1);
  assert.ok(leerMovimientos([['x', 'y']]).error);
});

test('pagos electrónicos de una venta simple y de una mixta', () => {
  assert.deepEqual(pagosElectronicos({ Moneda: 'VES', Electronico: 1848.71, Forma: 'BIOPAGO', Referencia: '1234' }),
    [{ Forma: 'BIOPAGO', Nombre: 'Biopago', Moneda: 'VES', Monto: 1848.71, Referencia: '1234' }]);
  const mixta = JSON.stringify({ Moneda: 'MIXTA', Desglose: { USD: { Efectivo: 1.5, Tarjeta: 0 },
    VES: { Efectivo: 0, Tarjeta: 0, Electronico: 500, Forma: 'PAGO_MOVIL', Referencia: '9988' } } });
  assert.equal(pagosElectronicos(mixta).length, 1);
  assert.equal(pagosElectronicos(mixta)[0].Forma, 'PAGO_MOVIL');
  assert.deepEqual(pagosElectronicos({ Moneda: 'USD', Efectivo: 5 }), []);
  assert.deepEqual(pagosElectronicos(null), []);
});

test('comisión por forma de pago: monto, comisión y neto', () => {
  assert.deepEqual(conComision(1000, 1.5), { ComisionPct: 1.5, Comision: 15, Neto: 985 });
  const r = electronicosPorForma([{ PagoMonedaJSON: { Moneda: 'VES', Electronico: 1000, Forma: 'BIOPAGO', Referencia: '1234' } },
    { PagoMonedaJSON: { Moneda: 'USD', Electronico: 10, Forma: 'ZELLE', Referencia: 'ABCD' } }], { BIOPAGO: 2 });
  assert.equal(r.find(x => x.Forma === 'BIOPAGO').Neto, 980);
  assert.equal(r.find(x => x.Forma === 'ZELLE').Neto, undefined);
});

test('fecha de la venta en hora de Venezuela', () => {
  assert.equal(fechaLocal('2026-11-27T02:00:00Z'), '2026-11-26');
  assert.equal(fechaLocal('2026-11-27T05:00:00Z'), '2026-11-27');
});

const venta = (id, fecha, pago) => ({ idPedido: id, FechaAlta: fecha, PagoMonedaJSON: JSON.stringify(pago) });
const bio = (monto, ref) => ({ Moneda: 'VES', Electronico: monto, Forma: 'BIOPAGO', Referencia: ref });

test('conciliación: confirmado, por terminación, monto distinto, sin banco y sin venta', () => {
  const pagos = pagosDeVentas([
    venta(1, '2026-11-26T15:00:00Z', bio(1848.71, '000123456789')),
    venta(2, '2026-11-26T16:00:00Z', bio(500, '6677')),
    venta(3, '2026-11-26T17:00:00Z', bio(300, '11112222')),
    venta(4, '2026-11-26T18:00:00Z', bio(250, '4444')),
    venta(5, '2026-11-26T18:30:00Z', { Moneda: 'USD', Efectivo: 5 }),
  ]);
  assert.equal(pagos.length, 4);
  const movs = [
    { idMovimiento: 10, Fecha: '2026-11-26', Referencia: '123456789', Monto: 1848.71, Moneda: 'VES' },
    { idMovimiento: 11, Fecha: '2026-11-27', Referencia: '99996677', Monto: 500, Moneda: 'VES' },
    { idMovimiento: 12, Fecha: '2026-11-26', Referencia: '11112222', Monto: 290, Moneda: 'VES' },
    { idMovimiento: 13, Fecha: '2026-11-26', Referencia: '777', Monto: 80, Moneda: 'VES' },
  ];
  const r = conciliar(pagos, movs);
  const e = Object.fromEntries(r.filas.map(f => [f.idPedido, f.Estado]));
  assert.deepEqual(e, { 1: 'CONFIRMADO', 2: 'CONFIRMADO', 3: 'MONTO_DISTINTO', 4: 'NO_EN_BANCO' });
  assert.equal(r.filas.find(f => f.idPedido === 3).Diferencia, -10);
  assert.deepEqual(r.sinVenta.map(m => m.idMovimiento), [13]);
  assert.equal(r.totales.CONFIRMADO.Pagos, 2);
  assert.equal(r.totales.CONFIRMADO.VES, 2348.71);
  assert.equal(r.atencion, 2);
});

test('conciliación: monto exacto el mismo día con referencia mal anotada se sugiere', () => {
  const pagos = pagosDeVentas([venta(1, '2026-11-26T15:00:00Z', bio(1234.56, '1111'))]);
  const r = conciliar(pagos, [{ idMovimiento: 1, Fecha: '2026-11-26', Referencia: '98765432', Monto: 1234.56, Moneda: 'VES' }]);
  assert.equal(r.filas[0].Estado, 'REFERENCIA_DISTINTA');
  // Con dos opciones iguales no adivina
  const r2 = conciliar(pagos, [
    { idMovimiento: 1, Fecha: '2026-11-26', Referencia: '98765432', Monto: 1234.56, Moneda: 'VES' },
    { idMovimiento: 2, Fecha: '2026-11-26', Referencia: '55554444', Monto: 1234.56, Moneda: 'VES' }]);
  assert.equal(r2.filas[0].Estado, 'NO_EN_BANCO');
});

test('conciliación: referencia repetida, un movimiento no sirve a dos ventas y respeta moneda y fechas', () => {
  const pagos = pagosDeVentas([
    venta(1, '2026-11-26T15:00:00Z', bio(500, '12345678')),
    venta(2, '2026-11-26T16:00:00Z', bio(500, '12345678')),
    venta(3, '2026-11-26T16:00:00Z', { Moneda: 'USD', Electronico: 500, Forma: 'ZELLE', Referencia: '12345678' }),
    venta(4, '2026-11-01T16:00:00Z', bio(700, '87654321')),
  ]);
  const r = conciliar(pagos, [
    { idMovimiento: 1, Fecha: '2026-11-26', Referencia: '12345678', Monto: 500, Moneda: 'VES' },
    { idMovimiento: 2, Fecha: '2026-11-26', Referencia: '87654321', Monto: 700, Moneda: 'VES' }]);
  const f = id => r.filas.find(x => x.idPedido === id);
  assert.equal(f(1).Estado, 'CONFIRMADO');
  assert.equal(f(2).Estado, 'NO_EN_BANCO');
  assert.deepEqual(f(1).ReferenciaRepetida, [2]);
  assert.equal(f(3).ReferenciaRepetida, null);
  assert.equal(f(3).Estado, 'NO_EN_BANCO');
  assert.equal(f(4).Estado, 'NO_EN_BANCO');
});
