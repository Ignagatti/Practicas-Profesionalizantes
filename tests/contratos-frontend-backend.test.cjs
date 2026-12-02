/**
 * AcuApp — Regresiones de clientes y configuración frontend.
 * REQUIERE ejecutarse desde la raíz del repositorio AcuApp.
 * Solo usa Node y un pool simulado; nunca abre conexión con PostgreSQL.
 * Estos tests se entregan con la corrección propuesta: antes del parche,
 * los de espacios en nombres y URL centralizada deben fallar.
 */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');

const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const panel = 'src/frontend/components/entidades/EntidadesPanel.jsx';
const pedidos = 'src/frontend/pages/PedidosCliente.jsx';

function cargarControladorClientesSimulado() {
  const original = Module._load;
  let consultas = 0;
  const pool = { async query() { consultas++; return { rows: [{ id_cliente: 21 }] }; } };
  let controller;
  try {
    Module._load = function(name, parent, isMain) {
      if (name === '../config/db' && /clientesController\.js$/.test(parent?.filename || '')) {
        return pool;
      }
      return original.apply(this, arguments);
    };
    // Evitar caché anterior entre pruebas: aislar la carga solo del controlador.
    const target = require.resolve(path.join(root, 'src/backend/controllers/clientesController.js'));
    delete require.cache[target];
    controller = require(target);
    delete require.cache[target];
  } finally {
    Module._load = original;
  }
  return { controller, llamadas: () => consultas };
}
function respuesta() {
  return { statusCode: 200, data: undefined, status(n) { this.statusCode = n; return this; }, json(x) { this.data = x; return this; } };
}
function clienteValido() {
  return {
    Nombre: 'Ana', Apellido: 'Ejemplo', Telefono: '3421234567',
    CUIT_CUIL: '20123456789', Email: 'ana@example.test'
  };
}

test('backend: nombre formado solo por espacios se rechaza con 400', async () => {
  const { controller, llamadas } = cargarControladorClientesSimulado();
  const res = respuesta();
  await controller.crearCliente({ body: { ...clienteValido(), Nombre: '   ' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(llamadas(), 0);
});

test('backend: cliente con datos válidos aún se acepta', async () => {
  const { controller, llamadas } = cargarControladorClientesSimulado();
  const res = respuesta();
  await controller.crearCliente({ body: clienteValido() }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(llamadas(), 1);
});

test('frontend: clientes utiliza API_URL centralizada', () => {
  const source = read(panel);
  assert.match(source, /import\s*\{\s*API_URL\s*\}\s*from\s*["']\.\.\/\.\.\/config\/apiConfig\.js["']/);
  assert.doesNotMatch(source, /const\s+API_URL\s*=\s*["']http:\/\/localhost:4000\/api/);
});

test('frontend: pedidos utiliza API_URL centralizada', () => {
  const source = read(pedidos);
  assert.match(source, /import\s*\{\s*API_URL\s*\}\s*from\s*["']\.\.\/config\/apiConfig\.js["']/);
  assert.doesNotMatch(source, /const\s+API_URL\s*=\s*["']http:\/\/localhost:4000\/api/);
});

test('frontend: apiConfig acepta variable VITE_API_URL', () => {
  assert.match(read('src/frontend/config/apiConfig.js'), /import\.meta\.env\.VITE_API_URL/);
});

function interceptorPreparado({ clave = 'CLAVE-SIMULADA', estado = 200, respuesta = {} } = {}) {
  const source = read('src/frontend/main.jsx');
  const start = source.indexOf('const originalFetch = window.fetch;');
  const end = source.indexOf('ReactDOM.createRoot', start);
  assert.ok(start >= 0 && end > start, 'no se encontró el interceptor');
  const solicitudes = [];
  const eventos = [];
  const window = {
    fetch: async (url, config) => {
      solicitudes.push({ url, config });
      return { status: estado, clone: () => ({ json: async () => respuesta }) };
    },
    dispatchEvent: e => eventos.push(e)
  };
  class Evento { constructor(type, args) { this.type = type; this.detail = args.detail; } }
  vm.runInNewContext(source.slice(start, end), {
    window, localStorage: { getItem: () => clave },
    Headers, CustomEvent: Evento
  });
  return { window, solicitudes, eventos };
}

test('frontend: agrega la clave de licencia a /api/clientes', async () => {
  const { window, solicitudes } = interceptorPreparado();
  await window.fetch('http://localhost:4000/api/clientes');
  assert.equal(solicitudes[0].config.headers.get('x-license-key'), 'CLAVE-SIMULADA');
});

test('frontend: agrega la clave a /api/pedidos', async () => {
  const { window, solicitudes } = interceptorPreparado();
  await window.fetch('http://localhost:4000/api/pedidos', { method: 'POST' });
  assert.equal(solicitudes[0].config.headers.get('x-license-key'), 'CLAVE-SIMULADA');
});

test('frontend: no agrega la licencia a /api/licencia/verificar', async () => {
  const { window, solicitudes } = interceptorPreparado();
  await window.fetch('http://localhost:4000/api/licencia/verificar');
  assert.equal(solicitudes[0].config.headers, undefined);
});

test('frontend: notifica cuando una licencia fue revocada', async () => {
  const { window, eventos } = interceptorPreparado({ estado: 403, respuesta: { codigo: 'LICENCIA_INVALIDA' } });
  await window.fetch('http://localhost:4000/api/pedidos');
  assert.equal(eventos[0]?.type, 'acuaber:licencia_revocada');
});
