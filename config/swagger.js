// Especificación OpenAPI 3 de ApiCenar (se sirve en /api-docs)
const env = require('./env');

const R = (description, schema) => ({ description, ...(schema ? { content: { 'application/json': { schema } } } : {}) });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const COMMON = {
  400: R('Bad Request — validación fallida', ref('Error')),
  401: R('Unauthorized — token ausente, inválido o expirado', ref('Error')),
  403: R('Forbidden — el rol no tiene permiso', ref('Error')),
  404: R('Not Found', ref('Error')),
  409: R('Conflict', ref('Error')),
};
const pick = (...codes) => Object.fromEntries(codes.map((c) => [c, COMMON[c]]));
const listQuery = (extra = []) => [
  { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
  { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 10, maximum: 100 } },
  { name: 'search', in: 'query', schema: { type: 'string' } },
  { name: 'sortBy', in: 'query', schema: { type: 'string' } },
  { name: 'sortDirection', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } },
  ...extra,
];
const q = (name, schema, description) => ({ name, in: 'query', schema, description });
const pathId = (name = 'id') => ({ name, in: 'path', required: true, schema: { type: 'string' } });
const json = (schema) => ({ required: true, content: { 'application/json': { schema } } });
const form = (properties, required = []) => ({ required: true, content: { 'multipart/form-data': { schema: { type: 'object', properties, required } } } });
const str = { type: 'string' };
const file = { type: 'string', format: 'binary' };
const op = (tag, summary, { secured = true, params, body, responses, description } = {}) => ({
  tags: [tag], summary, description, ...(secured ? { security: [{ bearerAuth: [] }] } : { security: [] }),
  ...(params ? { parameters: params } : {}), ...(body ? { requestBody: body } : {}),
  responses: responses || { 200: R('OK') },
});
const paged = (item) => ({ type: 'object', properties: { data: { type: 'array', items: item }, page: { type: 'integer' }, pageSize: { type: 'integer' }, totalItems: { type: 'integer' }, totalPages: { type: 'integer' }, sortBy: str, sortDirection: str } });

const address = { type: 'object', required: ['label', 'street', 'sector', 'city', 'reference'], properties: { label: { type: 'string', example: 'Casa' }, street: { type: 'string', example: 'Calle 27 #10' }, sector: { type: 'string', example: 'Mirador Norte' }, city: { type: 'string', example: 'Santo Domingo' }, reference: { type: 'string', example: 'Apt 3B' } } };
const category = { type: 'object', required: ['name', 'description'], properties: { name: { type: 'string', example: 'Pizzas' }, description: { type: 'string', example: 'Categoría de pizzas' } } };
const adminBody = (create) => ({ type: 'object', required: ['firstName', 'lastName', 'userName', 'email', ...(create ? ['password', 'confirmPassword'] : [])], properties: { firstName: { type: 'string', example: 'Juan' }, lastName: { type: 'string', example: 'Pérez' }, userName: { type: 'string', example: 'juan.admin' }, email: { type: 'string', example: 'juan.admin@appcenar.com' }, cedula: { type: 'string', example: '001-0000000-1' }, phone: { type: 'string', example: '8090000000' }, password: { type: 'string', example: 'P@ssw0rd!' }, confirmPassword: { type: 'string', example: 'P@ssw0rd!' } } });
const personForm = { firstName: str, lastName: str, userName: str, email: str, password: str, confirmPassword: str, phone: str, profileImage: file };
const personRequired = ['firstName', 'lastName', 'userName', 'email', 'password', 'confirmPassword', 'phone', 'profileImage'];
const status = q('status', { type: 'string', enum: ['Pending', 'InProgress', 'Completed'] });
const dates = [q('fromDate', { type: 'string', format: 'date' }, 'Desde (YYYY-MM-DD)'), q('toDate', { type: 'string', format: 'date' }, 'Hasta (YYYY-MM-DD)')];

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'ApiCenar',
    version: '1.0.0',
    description: 'API RESTful de AppCenar (Node.js + Express + MongoDB). Autentícate en **POST /api/auth/login**, copia el `token` y pulsa **Authorize**.\n\nRoles: Admin, Client, Delivery, Commerce. Estados de pedido: Pending, InProgress, Completed.',
  },
  servers: [{ url: env.APP_URL || '/', description: env.NODE_ENV }],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: { type: 'object', properties: { message: str, errors: { type: 'array', items: { type: 'object', properties: { field: str, message: str } } } } },
      LoginResponse: { type: 'object', properties: { token: str, expiresAt: { type: 'string', format: 'date-time' }, user: { type: 'object', properties: { id: str, userName: str, email: str, role: str } } } },
      Address: { ...address, properties: { id: str, ...address.properties } },
      OrderSummary: { type: 'object', properties: { id: str, status: str, commerceId: str, commerceName: str, commerceLogo: str, total: { type: 'number' }, productCount: { type: 'integer' }, createdAt: { type: 'string', format: 'date-time' } } },
      Dashboard: { type: 'object', example: { orders: { total: 2500, today: 18 }, commerces: { active: 120, inactive: 8 }, clients: { active: 980, inactive: 35 }, deliveries: { active: 76, inactive: 6 }, products: { total: 4120 } } },
    },
  },
  tags: ['Auth', 'Account', 'Commerce catalog', 'Orders - Client', 'Orders - Commerce', 'Orders - Delivery', 'Addresses', 'Favorites', 'Categories', 'Products', 'Admin Dashboard', 'Admin Users', 'Configurations', 'Commerce Types'].map((name) => ({ name })),
  paths: {
    '/api/auth/login': { post: op('Auth', 'Login con username o email', { secured: false, body: json({ type: 'object', required: ['userNameOrEmail', 'password'], properties: { userNameOrEmail: { type: 'string', example: 'admin' }, password: { type: 'string', example: 'Admin123!' } } }), responses: { 200: R('OK', ref('LoginResponse')), 400: COMMON[400], 401: R('Credenciales inválidas o cuenta inactiva', ref('Error')) } }) },
    '/api/auth/register-client': { post: op('Auth', 'Registrar cliente (queda inactivo)', { secured: false, body: form(personForm, personRequired), responses: { 201: R('Created'), ...pick(400, 409) } }) },
    '/api/auth/register-delivery': { post: op('Auth', 'Registrar delivery (inactivo y disponible)', { secured: false, body: form(personForm, personRequired), responses: { 201: R('Created'), ...pick(400, 409) } }) },
    '/api/auth/register-commerce': { post: op('Auth', 'Registrar comercio (User + Commerce, inactivo)', { secured: false, body: form({ userName: str, email: str, password: str, confirmPassword: str, name: str, description: str, phone: str, openingTime: { type: 'string', example: '08:00' }, closingTime: { type: 'string', example: '22:00' }, commerceTypeId: str, logo: file }, ['userName', 'email', 'password', 'confirmPassword', 'name', 'phone', 'openingTime', 'closingTime', 'commerceTypeId', 'logo']), responses: { 201: R('Created'), ...pick(400, 409) } }) },
    '/api/auth/confirm-email': { post: op('Auth', 'Confirmar cuenta con token de activación', { secured: false, body: json({ type: 'object', required: ['token'], properties: { token: str } }), responses: { 200: R('OK'), 400: R('Token inválido o expirado', ref('Error')), 404: R('Token no encontrado', ref('Error')) } }) },
    '/api/auth/forgot-password': { post: op('Auth', 'Solicitar recuperación de contraseña', { secured: false, body: json({ type: 'object', required: ['userNameOrEmail'], properties: { userNameOrEmail: str } }), responses: { 200: R('OK'), ...pick(400) } }) },
    '/api/auth/reset-password': { post: op('Auth', 'Restablecer contraseña con token', { secured: false, body: json({ type: 'object', required: ['token', 'password', 'confirmPassword'], properties: { token: str, password: str, confirmPassword: str } }), responses: { 200: R('OK'), ...pick(400) } }) },

    '/api/account/me': {
      get: op('Account', 'Perfil del usuario autenticado', { description: 'Commerce incluye `commerce`; Delivery incluye `isAvailable`.', responses: { 200: R('OK'), ...pick(401) } }),
      patch: op('Account', 'Actualizar perfil autenticado', { description: 'Client/Delivery: firstName, lastName, phone, profileImage (opcional). Commerce: email, phone, openingTime, closingTime, logo (opcional).', body: form({ firstName: str, lastName: str, phone: str, profileImage: file, email: str, openingTime: str, closingTime: str, logo: file }), responses: { 200: R('OK'), ...pick(400, 401) } }),
    },

    '/api/commerce-types': { get: op('Commerce catalog', 'Tipos de comercio activos (Client)', { params: listQuery(), responses: { 200: R('OK'), ...pick(401, 403) } }) },
    '/api/commerce': { get: op('Commerce catalog', 'Comercios activos por tipo (Client)', { params: listQuery([q('commerceTypeId', str, 'Filtrar por tipo')]), responses: { 200: R('OK'), ...pick(400, 401, 403) } }) },
    '/api/commerce/{commerceId}/catalog': { get: op('Commerce catalog', 'Catálogo agrupado por categorías (Client)', { params: [pathId('commerceId')], responses: { 200: R('OK'), ...pick(401, 403, 404) } }) },

    '/api/orders': { post: op('Orders - Client', 'Crear pedido (Pending)', { body: json({ type: 'object', required: ['addressId', 'items'], properties: { addressId: str, items: { type: 'array', minItems: 1, items: { type: 'object', required: ['productId', 'quantity'], properties: { productId: str, quantity: { type: 'integer', minimum: 1 } } } } } }), responses: { 201: R('Created'), ...pick(400, 401, 403, 404) } }) },
    '/api/orders/my-orders': { get: op('Orders - Client', 'Mis pedidos (search: nombre del comercio o producto)', { params: listQuery([status, q('commerceId', str), ...dates]), responses: { 200: R('OK', paged(ref('OrderSummary'))), ...pick(401, 403) } }) },
    '/api/orders/my-orders/{id}': { get: op('Orders - Client', 'Detalle de mi pedido', { params: [pathId()], responses: { 200: R('OK'), ...pick(401, 403, 404) } }) },
    '/api/orders/commerce': { get: op('Orders - Commerce', 'Pedidos del comercio (recientes primero)', { params: listQuery([status, ...dates]), responses: { 200: R('OK', paged(ref('OrderSummary'))), ...pick(401, 403) } }) },
    '/api/orders/commerce/{id}': { get: op('Orders - Commerce', 'Detalle de pedido del comercio (incluye canAssignDelivery)', { params: [pathId()], responses: { 200: R('OK'), ...pick(401, 403, 404) } }) },
    '/api/orders/{id}/assign-delivery': { patch: op('Orders - Commerce', 'Asignar delivery automáticamente', { params: [pathId()], responses: { 200: R('OK'), ...pick(400, 401, 403, 404), 409: R('No hay delivery disponible', ref('Error')) } }) },
    '/api/orders/delivery': { get: op('Orders - Delivery', 'Pedidos asignados al delivery', { params: listQuery([status, ...dates]), responses: { 200: R('OK', paged(ref('OrderSummary'))), ...pick(401, 403) } }) },
    '/api/orders/delivery/{id}': { get: op('Orders - Delivery', 'Detalle (dirección solo si InProgress)', { params: [pathId()], responses: { 200: R('OK'), ...pick(401, 403, 404) } }) },
    '/api/orders/{id}/complete': { patch: op('Orders - Delivery', 'Completar pedido y liberar delivery', { params: [pathId()], responses: { 200: R('OK'), ...pick(400, 401, 403, 404) } }) },

    '/api/addresses': {
      get: op('Addresses', 'Mis direcciones', { params: listQuery([q('city', str)]), responses: { 200: R('OK'), ...pick(401, 403) } }),
      post: op('Addresses', 'Crear dirección', { body: json(address), responses: { 201: R('Created', ref('Address')), ...pick(400, 401, 403) } }),
    },
    '/api/addresses/{id}': {
      get: op('Addresses', 'Dirección por id', { params: [pathId()], responses: { 200: R('OK', ref('Address')), ...pick(401, 403, 404) } }),
      put: op('Addresses', 'Actualizar dirección', { params: [pathId()], body: json(address), responses: { 200: R('OK', ref('Address')), ...pick(400, 401, 403, 404) } }),
      delete: op('Addresses', 'Eliminar dirección', { params: [pathId()], responses: { 204: R('No Content'), ...pick(401, 403, 404) } }),
    },

    '/api/favorites': {
      get: op('Favorites', 'Mis favoritos', { params: listQuery([q('commerceTypeId', str)]), responses: { 200: R('OK'), ...pick(401, 403) } }),
      post: op('Favorites', 'Agregar favorito', { body: json({ type: 'object', required: ['commerceId'], properties: { commerceId: str } }), responses: { 201: R('Created'), ...pick(400, 401, 403, 404, 409) } }),
    },
    '/api/favorites/{commerceId}': { delete: op('Favorites', 'Remover favorito', { params: [pathId('commerceId')], responses: { 204: R('No Content'), ...pick(401, 403, 404) } }) },

    '/api/categories': {
      get: op('Categories', 'Mis categorías (con productCount)', { params: listQuery(), responses: { 200: R('OK'), ...pick(401, 403) } }),
      post: op('Categories', 'Crear categoría', { body: json(category), responses: { 201: R('Created'), ...pick(400, 401, 403) } }),
    },
    '/api/categories/{id}': {
      get: op('Categories', 'Categoría por id', { params: [pathId()], responses: { 200: R('OK'), ...pick(401, 403, 404) } }),
      put: op('Categories', 'Actualizar categoría', { params: [pathId()], body: json(category), responses: { 200: R('OK'), ...pick(400, 401, 403, 404) } }),
      delete: op('Categories', 'Eliminar categoría (y sus productos)', { params: [pathId()], responses: { 204: R('No Content'), ...pick(401, 403, 404) } }),
    },

    '/api/products': {
      get: op('Products', 'Mis productos', { params: listQuery([q('categoryId', str), q('isActive', { type: 'boolean' }), q('minPrice', { type: 'number' }), q('maxPrice', { type: 'number' })]), responses: { 200: R('OK'), ...pick(401, 403) } }),
      post: op('Products', 'Crear producto', { body: form({ name: str, description: str, price: { type: 'number' }, categoryId: str, image: file }, ['name', 'description', 'price', 'categoryId', 'image']), responses: { 201: R('Created'), ...pick(400, 401, 403) } }),
    },
    '/api/products/{id}': {
      get: op('Products', 'Producto por id', { params: [pathId()], responses: { 200: R('OK'), ...pick(401, 403, 404) } }),
      put: op('Products', 'Actualizar producto (imagen opcional)', { params: [pathId()], body: form({ name: str, description: str, price: { type: 'number' }, categoryId: str, isActive: { type: 'boolean' }, image: file }, ['name', 'description', 'price', 'categoryId']), responses: { 200: R('OK'), ...pick(400, 401, 403, 404) } }),
      delete: op('Products', 'Eliminar producto', { params: [pathId()], responses: { 204: R('No Content'), ...pick(401, 403, 404) } }),
    },

    '/api/admin/dashboard': { get: op('Admin Dashboard', 'Métricas del dashboard', { responses: { 200: R('OK', ref('Dashboard')), ...pick(401, 403) } }) },
    '/api/admin/users/clients': { get: op('Admin Users', 'Listar clientes', { params: listQuery([q('isActive', { type: 'boolean' })]), responses: { 200: R('OK'), ...pick(401, 403) } }) },
    '/api/admin/users/deliveries': { get: op('Admin Users', 'Listar deliveries', { params: listQuery([q('isActive', { type: 'boolean' }), q('isAvailable', { type: 'boolean' })]), responses: { 200: R('OK'), ...pick(401, 403) } }) },
    '/api/admin/users/commerces': { get: op('Admin Users', 'Listar comercios', { params: listQuery([q('isActive', { type: 'boolean' }), q('commerceTypeId', str)]), responses: { 200: R('OK'), ...pick(401, 403) } }) },
    '/api/admin/users/admins': {
      get: op('Admin Users', 'Listar administradores', { params: listQuery([q('isActive', { type: 'boolean' })]), responses: { 200: R('OK'), ...pick(401, 403) } }),
      post: op('Admin Users', 'Crear administrador', { body: json(adminBody(true)), responses: { 201: R('Created'), ...pick(400, 401, 403, 409) } }),
    },
    '/api/admin/users/admins/{id}': { put: op('Admin Users', 'Actualizar administrador', { params: [pathId()], body: json(adminBody(false)), responses: { 200: R('OK'), ...pick(400, 401, 403, 404, 409) } }) },
    '/api/admin/users/{id}/status': { patch: op('Admin Users', 'Activar / inactivar usuario', { params: [pathId()], body: json({ type: 'object', required: ['isActive'], properties: { isActive: { type: 'boolean', example: true } } }), responses: { 200: R('OK'), ...pick(400, 401, 403, 404) } }) },

    '/api/configurations': { get: op('Configurations', 'Listar configuraciones', { params: listQuery([q('type', { type: 'string', enum: ['number', 'string', 'boolean'] })]), responses: { 200: R('OK'), ...pick(401, 403) } }) },
    '/api/configurations/{key}': {
      get: op('Configurations', 'Configuración por key', { params: [{ ...pathId('key'), example: 'ITBIS' }], responses: { 200: R('OK'), ...pick(401, 403, 404) } }),
      put: op('Configurations', 'Actualizar configuración', { params: [{ ...pathId('key'), example: 'ITBIS' }], body: json({ type: 'object', required: ['value'], properties: { key: { type: 'string', example: 'ITBIS' }, value: { type: 'string', example: '18' } } }), responses: { 200: R('OK'), ...pick(400, 401, 403, 404) } }),
    },

    '/api/admin/commerce-types': {
      get: op('Commerce Types', 'Listar tipos de comercio (Admin; lectura también para Client: solo activos)', { params: listQuery([q('isActive', { type: 'boolean' })]), responses: { 200: R('OK'), ...pick(401, 403) } }),
      post: op('Commerce Types', 'Crear tipo de comercio', { body: form({ name: str, description: str, icon: file }, ['name', 'icon']), responses: { 201: R('Created'), ...pick(400, 401, 403) } }),
    },
    '/api/admin/commerce-types/{id}': {
      get: op('Commerce Types', 'Tipo de comercio por id (Admin y Client)', { params: [pathId()], responses: { 200: R('OK'), ...pick(401, 403, 404) } }),
      put: op('Commerce Types', 'Actualizar tipo (icono opcional)', { params: [pathId()], body: form({ name: str, description: str, isActive: { type: 'boolean' }, icon: file }, ['name']), responses: { 200: R('OK'), ...pick(400, 401, 403, 404) } }),
      delete: op('Commerce Types', 'Eliminar en cascada (comercios, productos, categorías, pedidos, favoritos)', { params: [pathId()], responses: { 204: R('No Content'), ...pick(401, 403, 404) } }),
    },
  },
};
