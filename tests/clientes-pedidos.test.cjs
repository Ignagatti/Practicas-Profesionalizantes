/**
 * Pruebas de controladores de AcuApp sin conexión a la base de datos.
 * Se simula únicamente el pool de PostgreSQL: los controladores y reglas de
 * negocio reales se importan desde src/backend/controllers/.
 *
 * Ejecutar desde la raíz del repositorio: node --test tests/*.test.cjs
 */
'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const llamadas = [];
let conexiones = 0;
let liberaciones = 0;
let consultaPool;
let consultaTransaccion;

function normalizarSQL(sql) {
  return String(sql).replace(/\s+/g, ' ').trim();
}

const poolFicticio = {
  async query(sql, parametros) {
    const sentencia = normalizarSQL(sql);
    llamadas.push({ origen: 'pool', sql: sentencia, parametros });
    return consultaPool(sentencia, parametros);
  },
  async connect() {
    conexiones++;
    return {
      async query(sql, parametros) {
        const sentencia = normalizarSQL(sql);
        llamadas.push({ origen: 'transaccion', sql: sentencia, parametros });
        return consultaTransaccion(sentencia, parametros);
      },
      release() {
        liberaciones++;
      }
    };
  }
};

// Los módulos originales requieren ../config/db al importarse; se sustituye
// SOLAMENTE durante la carga inicial de los dos controladores. Nunca se llama
// a pg, no se carga .env ni se requiere DATABASE_URL.
const originalLoad = Module._load;
let clientes;
let pedidos;
try {
  Module._load = function(request, parent, isMain) {
    const origen = parent && parent.filename ? parent.filename : '';
    if (request === '../config/db' &&
        /[\\/]src[\\/]backend[\\/]controllers[\\/](clientesController|pedidosController)\.js$/.test(origen)) {
      return poolFicticio;
    }
    return originalLoad.apply(this, arguments);
  };
  clientes = require(path.resolve(__dirname, '../src/backend/controllers/clientesController.js'));
  pedidos = require(path.resolve(__dirname, '../src/backend/controllers/pedidosController.js'));
} finally {
  Module._load = originalLoad;
}

beforeEach(() => {
  llamadas.length = 0;
  conexiones = 0;
  liberaciones = 0;
  consultaPool = async (sql) => {
    throw new Error(`Consulta no simulada de pool: ${sql}`);
  };
  consultaTransaccion = async (sql) => {
    throw new Error(`Consulta no simulada de transacción: ${sql}`);
  };
});

function respuesta() {
  return {
    statusCode: 200,
    body: undefined,
    status(codigo) {
      this.statusCode = codigo;
      return this;
    },
    json(datos) {
      this.body = datos;
      return this;
    }
  };
}

function solicitud(body = {}, params = {}, query = {}) {
  return { body, params, query };
}

const clienteValido = {
  Nombre: 'Ana',
  Apellido: 'Ejemplo',
  Telefono: '3421234567',
  CUIT_CUIL: '20123456789',
  Email: 'ana@example.test',
  Razon_Social: 'Empresa de ejemplo'
};

test('clientes: no permite crear un cliente sin campos obligatorios', async () => {
  const res = respuesta();
  await clientes.crearCliente(solicitud({ Nombre: 'Ana' }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /obligatorios/i);
  assert.equal(llamadas.length, 0, 'La validación debe ocurrir antes del INSERT');
});

test('clientes: rechaza un correo electrónico inválido', async () => {
  const res = respuesta();
  await clientes.crearCliente(solicitud({ ...clienteValido, Email: 'sin-arroba' }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /email/i);
  assert.equal(llamadas.length, 0);
});

test('clientes: crea un registro válido usando parámetros SQL', async () => {
  consultaPool = async (sql, parametros) => {
    assert.match(sql, /INSERT INTO Cliente/i);
    assert.match(sql, /VALUES \(\$1, \$2, \$3, \$4, \$5, \$6/i);
    assert.deepEqual(parametros, [
      clienteValido.Nombre, clienteValido.Apellido, clienteValido.Telefono,
      clienteValido.CUIT_CUIL, clienteValido.Email, clienteValido.Razon_Social
    ]);
    return { rows: [{ id_cliente: 21, ...clienteValido, estado: 'activo' }] };
  };
  const res = respuesta();
  await clientes.crearCliente(solicitud(clienteValido), res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.id_cliente, 21);
  assert.equal(llamadas.length, 1);
});

test('clientes: informa un CUIT/CUIL duplicado sin devolver el error interno', async () => {
  consultaPool = async () => {
    const error = new Error('restricción unique ficticia');
    error.code = '23505';
    throw error;
  };
  const res = respuesta();
  await clientes.crearCliente(solicitud(clienteValido), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /CUIT\/CUIL/);
  assert.doesNotMatch(res.body.error, /restricción unique/i);
});

test('clientes: actualizar devuelve 404 cuando el cliente no existe', async () => {
  consultaPool = async (sql) => {
    assert.match(sql, /UPDATE Cliente/i);
    return { rows: [] };
  };
  const res = respuesta();
  await clientes.actualizarCliente(solicitud(clienteValido, { id: '999' }), res);
  assert.equal(res.statusCode, 404);
});

test('clientes: bloquear cambia el estado y devuelve el cliente actualizado', async () => {
  consultaPool = async (sql, params) => {
    assert.match(sql, /SET Estado = 'bloqueado'/);
    assert.deepEqual(params, ['21']);
    return { rows: [{ id_cliente: 21, estado: 'bloqueado' }] };
  };
  const res = respuesta();
  await clientes.bloquearCliente(solicitud({}, { id: '21' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.cliente.estado, 'bloqueado');
});

test('clientes: no elimina a un cliente que tenga pedidos asociados', async () => {
  consultaPool = async (sql, parametros) => {
    assert.match(sql, /FROM Pedido WHERE Id_Cliente = \$1/i);
    assert.deepEqual(parametros, ['21']);
    return { rows: [{ '?column?': 1 }] };
  };
  const res = respuesta();
  await clientes.eliminarCliente(solicitud({}, { id: '21' }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /historial/i);
  assert.equal(conexiones, 0, 'No debe iniciar una operación de eliminación');
});

test('clientes: elimina en transacción un cliente sin pedidos ni dependencias', async () => {
  consultaPool = async (sql) => {
    assert.match(sql, /FROM Pedido WHERE Id_Cliente/i);
    return { rows: [] };
  };
  consultaTransaccion = async (sql) => {
    if (/DELETE FROM Cliente/i.test(sql)) return { rows: [{ id_cliente: 21 }] };
    return { rows: [] };
  };
  const res = respuesta();
  await clientes.eliminarCliente(solicitud({}, { id: '21' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(conexiones, 1);
  assert.equal(liberaciones, 1);
  assert.ok(llamadas.some(x => x.sql === 'BEGIN'));
  assert.ok(llamadas.some(x => x.sql === 'COMMIT'));
  assert.ok(llamadas.some(x => /DELETE FROM Direccion/i.test(x.sql)));
});

test('pedidos: exige seleccionar un cliente sin consultar la base de datos', async () => {
  const res = respuesta();
  await pedidos.crearPedido(solicitud({ productos: [3] }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /seleccionar un cliente/i);
  assert.equal(llamadas.length, 0);
  assert.equal(conexiones, 1);
  assert.equal(liberaciones, 1);
});

test('pedidos: exige al menos un producto', async () => {
  const res = respuesta();
  await pedidos.crearPedido(solicitud({ Id_Cliente: 21, productos: [] }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /producto/i);
  assert.equal(llamadas.length, 0);
  assert.equal(liberaciones, 1);
});

test('pedidos: rechaza un estado de pago no admitido', async () => {
  const res = respuesta();
  await pedidos.crearPedido(solicitud({
    Id_Cliente: 21, productos: [3], Estado_Pago: 'inexistente'
  }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /estado de pago/i);
  assert.equal(llamadas.length, 0);
});

test('pedidos: rechaza un estado de facturación no admitido', async () => {
  const res = respuesta();
  await pedidos.crearPedido(solicitud({
    Id_Cliente: 21, productos: [3], Estado_Facturacion: 'inventado'
  }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /facturación/i);
  assert.equal(llamadas.length, 0);
});

test('pedidos: no crea pedidos para clientes inexistentes y revierte', async () => {
  consultaTransaccion = async (sql) => {
    if (/FROM Cliente/i.test(sql)) return { rows: [] };
    return { rows: [] };
  };
  const res = respuesta();
  await pedidos.crearPedido(solicitud({ Id_Cliente: 999, productos: [3] }), res);
  assert.equal(res.statusCode, 404);
  assert.ok(llamadas.some(x => x.sql === 'ROLLBACK'));
  assert.equal(liberaciones, 1);
});

test('pedidos: no acepta un cliente bloqueado', async () => {
  consultaTransaccion = async (sql) => {
    if (/FROM Cliente/i.test(sql)) return { rows: [{ id_cliente: 21, estado: 'bloqueado' }] };
    return { rows: [] };
  };
  const res = respuesta();
  await pedidos.crearPedido(solicitud({ Id_Cliente: 21, productos: [3] }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /bloqueado/i);
  assert.ok(llamadas.some(x => x.sql === 'ROLLBACK'));
});

test('pedidos: impide usar productos pertenecientes a otro cliente', async () => {
  consultaTransaccion = async (sql) => {
    if (/FROM Cliente/i.test(sql)) return { rows: [{ id_cliente: 21, estado: 'activo' }] };
    if (/FROM Producto/i.test(sql)) return { rows: [{ id_producto: 3, id_cliente: 22, precio: '100', cantidad: 1 }] };
    return { rows: [] };
  };
  const res = respuesta();
  await pedidos.crearPedido(solicitud({ Id_Cliente: 21, productos: [3] }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /no pertenecen/i);
  assert.ok(llamadas.some(x => x.sql === 'ROLLBACK'));
});

test('pedidos: impide incluir un producto que ya pertenece a otro pedido', async () => {
  consultaTransaccion = async (sql) => {
    if (/FROM Cliente/i.test(sql)) return { rows: [{ id_cliente: 21, estado: 'activo' }] };
    if (/FROM Producto/i.test(sql)) return { rows: [{ id_producto: 3, id_cliente: 21, precio: '100', cantidad: 1 }] };
    if (/FROM Detalle_Pedido/i.test(sql)) return { rows: [{ id_producto: 3 }] };
    return { rows: [] };
  };
  const res = respuesta();
  await pedidos.crearPedido(solicitud({ Id_Cliente: 21, productos: [3] }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /ya pertenecen a otro pedido/i);
  assert.ok(llamadas.some(x => x.sql === 'ROLLBACK'));
});

test('pedidos: crea un pedido válido, deduplica productos y calcula el total', async () => {
  consultaTransaccion = async (sql, parametros) => {
    if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [] };
    if (/FROM Cliente/i.test(sql)) return { rows: [{ id_cliente: 21, estado: 'activo' }] };
    if (/FROM Producto/i.test(sql)) {
      assert.deepEqual(parametros, [[3, 9]]);
      return { rows: [
        { id_producto: 3, id_cliente: 21, precio: '100.00', cantidad: 2 },
        { id_producto: 9, id_cliente: 21, precio: '50.00', cantidad: 1 }
      ] };
    }
    if (/FROM Detalle_Pedido/i.test(sql)) return { rows: [] };
    if (/INSERT INTO Pedido/i.test(sql)) {
      assert.equal(parametros[2], 250);
      assert.equal(parametros[5], 250);
      assert.equal(parametros[7], 21);
      return { rows: [{ id_pedido: 100 }] };
    }
    if (/INSERT INTO Detalle_Pedido/i.test(sql)) return { rows: [] };
    if (/UPDATE Cliente/i.test(sql)) return { rows: [] };
    throw new Error(`Consulta inesperada: ${sql}`);
  };
  const res = respuesta();
  await pedidos.crearPedido(solicitud({ Id_Cliente: 21, productos: [9, 3, 9] }), res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.pedido.id_pedido, 100);
  const inserts = llamadas.filter(x => /INSERT INTO Detalle_Pedido/i.test(x.sql));
  assert.equal(inserts.length, 2);
  assert.deepEqual(inserts.map(x => x.parametros[1]), [3, 9]);
  assert.ok(llamadas.some(x => x.sql === 'COMMIT'));
  assert.equal(liberaciones, 1);
});

test('pedidos: no acepta estados de producto inexistentes', async () => {
  const res = respuesta();
  await pedidos.cambiarEstadoProducto(solicitud({ Estado: 'inventado' }, { idProducto: '3' }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /estado inválido/i);
  assert.equal(llamadas.length, 0);
});

test('pedidos: no permite enviar productos que no están vinculados a un pedido', async () => {
  consultaPool = async (sql) => {
    assert.match(sql, /FROM Detalle_Pedido/i);
    return { rows: [], rowCount: 0 };
  };
  const res = respuesta();
  await pedidos.cambiarEstadoProducto(solicitud({ Estado: 'enviado' }, { idProducto: '3' }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /no está incluido en un pedido/i);
  assert.equal(llamadas.length, 1);
});

test('pedidos: actualiza un estado de producto válido', async () => {
  consultaPool = async (sql, parametros) => {
    assert.match(sql, /UPDATE Producto/i);
    assert.deepEqual(parametros, ['en_produccion', '3']);
    return { rows: [{ id_producto: 3, estado: 'en_produccion' }] };
  };
  const res = respuesta();
  await pedidos.cambiarEstadoProducto(solicitud({ Estado: 'en_produccion' }, { idProducto: '3' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.producto.estado, 'en_produccion');
});
