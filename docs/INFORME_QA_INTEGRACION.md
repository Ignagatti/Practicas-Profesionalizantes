# AcuApp — Verificación de contratos API y frontend

**Fecha:** 2 de diciembre de 2026  
**Repositorio:** [Ignagatti/Practicas-Profesionalizantes](https://github.com/Ignagatti/Practicas-Profesionalizantes)  
**Estado:** comprobaciones aisladas realizadas; propuestas de corrección preparadas, **sin incorporar al repositorio del equipo**.

## Resultado

Se ejecutaron directamente **27 comprobaciones adicionales sobre código recuperado del repositorio** usando el motor JavaScript V8 con dependencias simuladas. **27 aprobadas, 0 fallos**.

| Grupo | Pruebas | Resultado |
|---|---:|---|
| Rutas y backend (clientes, pedidos y middleware de licencias) | 15 | 15 aprobadas |
| Contratos frontend (fetch, datos de clientes/pedidos y configuración) | 12 | 12 aprobadas |
| **Total adicional** | **27** | **27 aprobadas** |

Estas 27 comprobaciones se suman a la batería previa de **20 escenarios de negocio de clientes y pedidos**, también ejecutada de forma aislada en una verificación anterior. Son dos grupos distintos de pruebas, con algunas funcionalidades solapadas: el total de **47 ejecuciones** no significa 47 funcionalidades únicas ni una cobertura completa.

### Backend y rutas (15)

- Presencia de 11 rutas de clientes y 11 de pedidos.
- Creación de cliente: validación obligatoria, alta correcta y email inválido.
- Consulta por ID inválido o inexistente.
- Creación de pedidos sin productos y con estado de pago inválido.
- Actualización de estado de producto inválido y rechazo de envío sin pedido.
- Prioridad correcta de `/produccion` frente a la ruta parametrizada `/:id`.
- Ruta de actualización de dirección de cliente.
- Middleware de licencia: rechazo sin cabecera y excepción prevista para `/health`.

**Método:** se cargaron los controladores y módulos de rutas reales desde GitHub con un `Router` y un pool PostgreSQL simulados. No se levantó un servidor HTTP auténtico ni se ejecutó PostgreSQL.

### Funciones frontend (12)

- Inyección de la clave de licencia a peticiones de clientes y pedidos.
- Exclusión de la cabecera en el endpoint público de verificación.
- Respeto de una cabecera ya configurada; funcionamiento sin clave.
- Notificación de revocación ante una respuesta `403` con `LICENCIA_INVALIDA`.
- Conversión de datos de clientes entre frontend y API.
- Validación del formato de email y ruta `/clientes`.
- Normalización de datos de pedidos y productos.
- Presencia de la variable `VITE_API_URL` en la configuración centralizada.

**Método:** se ejecutaron las funciones reales del frontend y el interceptor de `fetch` en un entorno JavaScript simulado. No se renderizaron componentes React, no se hizo clic en un navegador y no se levantó Electron.

## Dos hallazgos concretos

**H1 — URL de API fijada en dos componentes (prioridad media).** Los archivos `EntidadesPanel.jsx` y `PedidosCliente.jsx` definen localmente `const API_URL = "http://localhost:4000/api";`, mientras `src/frontend/config/apiConfig.js` ya permite utilizar `import.meta.env.VITE_API_URL`. Esto puede impedir que esas vistas utilicen una URL de backend distinta de `localhost` aunque esté configurada. **Propuesta:** importar `API_URL` desde el archivo centralizado. Incluida en `acuapp-correcciones-propuestas.patch`.

**H2 — Campo Nombre compuesto solo por espacios (prioridad media).** El backend aceptó `Nombre: "   "` y respondió `201` cuando el pool simulado devolvió un alta satisfactoria. El frontend sí rechaza nombres de solo espacios mediante `.trim()`. **Propuesta:** validar también strings compuestos solo por espacios en `clientesController.js`. Incluida en el mismo parche.

Las dos propuestas son pequeñas y no requieren conectarse a producción, pero deben ser revisadas con los integrantes del equipo antes de fusionarse.

## Material preparado para revisión

- `acuapp-correcciones-propuestas.patch`: tres archivos propuestos; se comprobó que el parche es estructuralmente válido aplicándolo a fragmentos coincidentes con el código recuperado.
- `tests/clientes-pedidos.test.cjs`: batería previa de 20 escenarios de controladores.
- `tests/contratos-frontend-backend.test.cjs`: nueve pruebas de regresión para validar la corrección de ambos hallazgos, la configuración central y el interceptor de licencia.
- `.github/workflows/qa-clientes-pedidos.yml`: propuesta de CI que ejecuta ambas baterías con Node.js 22. No se ha publicado en el repositorio grupal.

La prueba nueva pasó **9/9 en una réplica mínima de código usada para validar su propia mecánica**; esto **no certifica** todavía su ejecución sobre el repositorio íntegro. En el repositorio actual, los casos de nombres con espacios y de URL centralizada están diseñados para fallar **hasta aplicar el parche**.

## Pendientes

1. Crear una rama en el repositorio grupal desde un cliente Git con permisos; el acceso de esta conversación recibió `403` al intentar hacerlo.
2. Aplicar el parche, copiar las pruebas y ejecutar `node --test tests/*.test.cjs` contra el código completo.
3. Revisar resultados, abrir una Pull Request y recibir aprobación del equipo antes de fusionar.
4. Para certificar integración real, ejecutar aparte un backend HTTP y una base PostgreSQL **desechable**, con credenciales y datos ficticios; después probar React/Electron mediante navegador.

**No se tocó `main`, no se modificó Neon y no se accedió a registros reales.**
