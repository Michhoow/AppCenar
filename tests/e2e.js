/**
 * Prueba end-to-end de AppCenar (web + API) contra una base de datos de pruebas.
 *   MONGO_URI=mongodb://127.0.0.1:27017/appcenar_test npm run test:e2e
 * ¡Borra la base indicada en MONGO_URI antes de empezar!
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.MAIL_PROVIDER = 'console';
process.env.SEED_DEMO = 'true';
process.env.APP_URL = '';
const assert = require('assert');
const mongoose = require('mongoose');

const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/appcenar_test';
if (!/test/i.test(uri)) { console.error('Por seguridad, MONGO_URI debe apuntar a una base con "test" en el nombre.'); process.exit(1); }

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(['✔', name]); console.log('  ✔', name); } catch (e) { results.push(['✘', name, e.message]); console.log('  ✘', name, '→', e.message); }
}

(async () => {
  require('../config/env');
  const { connectDB } = require('../config/db');
  await connectDB(uri);
  await mongoose.connection.dropDatabase();
  await require('../services/seedService').seedBase();
  await require('../scripts/seed-demo').seedDemo();
  const { createApp } = require('../app');
  const server = createApp().listen(0);
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const { User, Order, Commerce, CommerceType, Product, Favorite } = require('../models');

  // ---------- helpers ----------
  const api = async (method, path, { token, json, form } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let body;
    if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
    if (form) { body = new FormData(); for (const [k, v] of Object.entries(form)) body.append(k, v, v instanceof Blob ? 'img.svg' : undefined); }
    const r = await fetch(BASE + path, { method, headers, body });
    const text = await r.text();
    let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: r.status, data };
  };
  const svg = () => new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>'], { type: 'image/svg+xml' });
  const login = async (u, p) => (await api('POST', '/api/auth/login', { json: { userNameOrEmail: u, password: p } })).data.token;

  class Browser {
    constructor() { this.cookies = {}; }
    async req(method, path, body) {
      const headers = { Cookie: Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ') };
      let payload;
      if (body instanceof FormData) payload = body;
      else if (body) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; payload = new URLSearchParams(body).toString(); }
      const r = await fetch(BASE + path, { method, headers, body: payload, redirect: 'manual' });
      for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const [k, ...v] = kv.split('='); this.cookies[k] = v.join('='); }
      return { status: r.status, location: r.headers.get('location'), html: await r.text() };
    }
    get(p) { return this.req('GET', p); }
    post(p, b) { return this.req('POST', p, b || {}); }
  }

  console.log('\nAPI');
  let adminToken, clientToken, commerceToken, deliveryToken, typeId, clientId, newCommerceId, productId, addressId;

  await step('Login admin devuelve token, expiresAt y user', async () => {
    const r = await api('POST', '/api/auth/login', { json: { userNameOrEmail: 'admin', password: 'Admin123!' } });
    assert.equal(r.status, 200); assert.ok(r.data.token && r.data.expiresAt); assert.equal(r.data.user.role, 'Admin');
    adminToken = r.data.token;
  });
  await step('Login: 400 sin campos y 401 credenciales malas', async () => {
    assert.equal((await api('POST', '/api/auth/login', { json: {} })).status, 400);
    assert.equal((await api('POST', '/api/auth/login', { json: { userNameOrEmail: 'admin', password: 'x' } })).status, 401);
  });
  await step('401 sin token / token inválido, 403 rol incorrecto', async () => {
    assert.equal((await api('GET', '/api/account/me')).status, 401);
    assert.equal((await api('GET', '/api/account/me', { token: 'abc' })).status, 401);
    const ct = await login('cliente', 'Cliente123!');
    assert.equal((await api('GET', '/api/admin/dashboard', { token: ct })).status, 403);
  });
  await step('Admin crea tipo de comercio con icono (multipart)', async () => {
    const r = await api('POST', '/api/admin/commerce-types', { token: adminToken, form: { name: 'Heladerías', description: 'Helados', icon: svg() } });
    assert.equal(r.status, 201, JSON.stringify(r.data)); assert.ok(r.data.icon.includes('/files/')); typeId = r.data.id;
    assert.equal((await api('POST', '/api/admin/commerce-types', { token: adminToken, form: { name: 'Sin icono' } })).status, 400);
  });
  await step('Registro de cliente: inactivo + correo, 409 duplicado, 400 contraseñas distintas', async () => {
    const form = { firstName: 'Ana', lastName: 'Pérez', userName: 'ana', email: 'ana@test.com', password: 'Secreta1', confirmPassword: 'Secreta1', phone: '8095551234', profileImage: svg() };
    const r = await api('POST', '/api/auth/register-client', { form });
    assert.equal(r.status, 201, JSON.stringify(r.data)); assert.equal(r.data.user.isActive, false); clientId = r.data.user.id;
    assert.equal((await api('POST', '/api/auth/register-client', { form: { ...form, profileImage: svg() } })).status, 409);
    assert.equal((await api('POST', '/api/auth/register-client', { form: { ...form, userName: 'ana2', email: 'a2@t.com', confirmPassword: 'otra', profileImage: svg() } })).status, 400);
  });
  await step('Usuario inactivo no puede iniciar sesión (401)', async () => {
    const r = await api('POST', '/api/auth/login', { json: { userNameOrEmail: 'ana', password: 'Secreta1' } });
    assert.equal(r.status, 401); assert.match(r.data.message, /inactiva/);
  });
  await step('Confirm email activa la cuenta y el token no se reutiliza', async () => {
    const { activationToken } = await User.findById(clientId).lean();
    assert.equal((await api('POST', '/api/auth/confirm-email', { json: { token: activationToken } })).status, 200);
    assert.equal((await api('POST', '/api/auth/confirm-email', { json: { token: activationToken } })).status, 404);
    clientToken = await login('ana@test.com', 'Secreta1'); assert.ok(clientToken);
  });
  await step('Registro de delivery (disponible) y de comercio (User + Commerce)', async () => {
    const d = await api('POST', '/api/auth/register-delivery', { form: { firstName: 'Luis', lastName: 'D', userName: 'luisd', email: 'luis@test.com', password: 'Secreta1', confirmPassword: 'Secreta1', phone: '8095551234', profileImage: svg() } });
    assert.equal(d.status, 201); assert.equal(d.data.user.isAvailable, true);
    const c = await api('POST', '/api/auth/register-commerce', { form: { userName: 'helados', email: 'helados@test.com', password: 'Secreta1', confirmPassword: 'Secreta1', name: 'Helados Fríos', phone: '8095551234', openingTime: '09:00', closingTime: '21:00', commerceTypeId: typeId, logo: svg() } });
    assert.equal(c.status, 201, JSON.stringify(c.data)); newCommerceId = c.data.commerce.id;
    assert.equal((await api('PATCH', `/api/admin/users/${d.data.user.id}/status`, { token: adminToken, json: { isActive: true } })).status, 200);
    assert.equal((await api('PATCH', `/api/admin/users/${c.data.user.id}/status`, { token: adminToken, json: { isActive: true } })).status, 200);
    deliveryToken = await login('luisd', 'Secreta1'); commerceToken = await login('helados', 'Secreta1');
    assert.ok(deliveryToken && commerceToken);
  });
  await step('Account /me según rol (commerce trae commerce, delivery trae isAvailable) y PATCH', async () => {
    const c = await api('GET', '/api/account/me', { token: commerceToken }); assert.equal(c.data.commerce.name, 'Helados Fríos');
    const d = await api('GET', '/api/account/me', { token: deliveryToken }); assert.equal(d.data.isAvailable, true);
    const u = await api('PATCH', '/api/account/me', { token: clientToken, form: { firstName: 'Ana María', lastName: 'Pérez', phone: '829-555-1234' } });
    assert.equal(u.status, 200); assert.equal(u.data.firstName, 'Ana María');
    assert.equal((await api('PATCH', '/api/account/me', { token: commerceToken, form: { phone: '1' } })).status, 400);
    assert.equal((await api('PATCH', '/api/account/me', { token: clientToken, form: { firstName: 'A', lastName: 'B', phone: '7945564644' } })).status, 400);
    assert.equal((await User.findById(clientId)).phone, '829-555-1234');
  });
  await step('Commerce: categorías y productos (dueño, imagen requerida al crear)', async () => {
    const cat = await api('POST', '/api/categories', { token: commerceToken, json: { name: 'Conos', description: 'Helado en cono' } });
    assert.equal(cat.status, 201);
    assert.equal((await api('POST', '/api/products', { token: commerceToken, form: { name: 'X', description: 'Y', price: '10', categoryId: cat.data.id } })).status, 400);
    const p = await api('POST', '/api/products', { token: commerceToken, form: { name: 'Cono vainilla', description: 'Doble bola', price: '150', categoryId: cat.data.id, image: svg() } });
    assert.equal(p.status, 201, JSON.stringify(p.data)); productId = p.data.id;
    const upd = await api('PUT', `/api/products/${productId}`, { token: commerceToken, form: { name: 'Cono vainilla', description: 'Doble bola', price: '100', categoryId: cat.data.id } });
    assert.equal(upd.status, 200); assert.equal(upd.data.price, 100);
    const list = await api('GET', '/api/categories', { token: commerceToken }); assert.equal(list.data.data[0].productCount, 1);
    const pizzeria = await Commerce.findOne({ name: /Nino/ }); const foreignCat = await require('../models').Category.findOne({ commerce: pizzeria._id });
    assert.equal((await api('POST', '/api/products', { token: commerceToken, form: { name: 'X', description: 'Y', price: '1', categoryId: String(foreignCat._id), image: svg() } })).status, 400);
  });
  await step('Client: tipos, comercios por tipo (con isFavorite), catálogo agrupado', async () => {
    const t = await api('GET', '/api/commerce-types?pageSize=50', { token: clientToken }); assert.ok(t.data.data.some((x) => x.id === typeId));
    const c = await api('GET', `/api/commerce?commerceTypeId=${typeId}&search=helad`, { token: clientToken });
    assert.equal(c.data.totalItems, 1); assert.equal(c.data.data[0].isFavorite, false);
    const cat = await api('GET', `/api/commerce/${newCommerceId}/catalog`, { token: clientToken });
    assert.equal(cat.data.categories[0].products[0].id, productId);
  });
  await step('Favoritos: agregar, 409 duplicado, listar, remover', async () => {
    assert.equal((await api('POST', '/api/favorites', { token: clientToken, json: { commerceId: newCommerceId } })).status, 201);
    assert.equal((await api('POST', '/api/favorites', { token: clientToken, json: { commerceId: newCommerceId } })).status, 409);
    assert.equal((await api('POST', '/api/favorites', { token: clientToken, json: { commerceId: clientId } })).status, 404);
    assert.equal((await api('GET', '/api/favorites', { token: clientToken })).data.totalItems, 1);
    assert.equal((await api('DELETE', `/api/favorites/${newCommerceId}`, { token: clientToken })).status, 204);
  });
  await step('Direcciones: CRUD y aislamiento entre clientes', async () => {
    const a = await api('POST', '/api/addresses', { token: clientToken, json: { label: 'Casa', street: 'C/ 1', sector: 'Naco', city: 'SD', reference: 'Frente al parque' } });
    assert.equal(a.status, 201); addressId = a.data.id;
    assert.equal((await api('POST', '/api/addresses', { token: clientToken, json: { label: 'X' } })).status, 400);
    const other = await login('cliente', 'Cliente123!');
    assert.equal((await api('GET', `/api/addresses/${addressId}`, { token: other })).status, 404);
    assert.equal((await api('PUT', `/api/addresses/${addressId}`, { token: clientToken, json: { label: 'Casa 2', street: 'C/ 1', sector: 'Naco', city: 'SD', reference: 'Ref' } })).data.label, 'Casa 2');
  });
  let orderId;
  await step('Pedido: validaciones (vacío, qty 0, comercios mezclados, dirección ajena)', async () => {
    assert.equal((await api('POST', '/api/orders', { token: clientToken, json: { addressId, items: [] } })).status, 400);
    assert.equal((await api('POST', '/api/orders', { token: clientToken, json: { addressId, items: [{ productId, quantity: 0 }] } })).status, 400);
    const pizza = await Product.findOne({ name: 'Pizza Margarita' });
    const mixed = await api('POST', '/api/orders', { token: clientToken, json: { addressId, items: [{ productId, quantity: 1 }, { productId: String(pizza._id), quantity: 1 }] } });
    assert.equal(mixed.status, 400);
    const other = await login('cliente', 'Cliente123!');
    assert.equal((await api('POST', '/api/orders', { token: other, json: { addressId, items: [{ productId, quantity: 1 }] } })).status, 400);
  });
  await step('Pedido: crea Pending con subtotal, ITBIS (18%) y total correctos', async () => {
    const r = await api('POST', '/api/orders', { token: clientToken, json: { addressId, items: [{ productId, quantity: 2 }] } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.deepEqual([r.data.status, r.data.subtotal, r.data.itbisPercentage, r.data.itbisAmount, r.data.total], ['Pending', 200, 18, 36, 236]);
    orderId = r.data.id;
    const mine = await api('GET', '/api/orders/my-orders', { token: clientToken });
    assert.equal(mine.data.data[0].productCount, 2); assert.equal(mine.data.data[0].commerceName, 'Helados Fríos');
  });
  await step('Commerce: lista y detalle (canAssignDelivery), 403 si el pedido es de otro comercio', async () => {
    const d = await api('GET', `/api/orders/commerce/${orderId}`, { token: commerceToken }); assert.equal(d.data.canAssignDelivery, true);
    const pizzeriaToken = await login('pizzeria', 'Comercio123!');
    assert.equal((await api('PATCH', `/api/orders/${orderId}/assign-delivery`, { token: pizzeriaToken })).status, 403);
  });
  await step('Asignar delivery: InProgress + delivery ocupado; 400 si ya no está Pending; 409 sin deliveries', async () => {
    // Dejar solo a "luisd" disponible
    await User.updateOne({ userName: 'delivery' }, { isAvailable: false });
    const r = await api('PATCH', `/api/orders/${orderId}/assign-delivery`, { token: commerceToken });
    assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.status, 'InProgress');
    assert.equal((await User.findOne({ userName: 'luisd' })).isAvailable, false);
    assert.equal((await api('PATCH', `/api/orders/${orderId}/assign-delivery`, { token: commerceToken })).status, 400);
    const o2 = await api('POST', '/api/orders', { token: clientToken, json: { addressId, items: [{ productId, quantity: 1 }] } });
    assert.equal((await api('PATCH', `/api/orders/${o2.data.id}/assign-delivery`, { token: commerceToken })).status, 409);
    await User.updateOne({ userName: 'delivery' }, { isAvailable: true });
  });
  await step('Delivery: ve la dirección en proceso, completa y la dirección se oculta; queda disponible', async () => {
    const d = await api('GET', `/api/orders/delivery/${orderId}`, { token: deliveryToken });
    assert.equal(d.data.deliveryAddress.label, 'Casa 2');
    const otherDelivery = await login('delivery', 'Delivery123!');
    assert.equal((await api('PATCH', `/api/orders/${orderId}/complete`, { token: otherDelivery })).status, 403);
    assert.equal((await api('PATCH', `/api/orders/${orderId}/complete`, { token: deliveryToken })).status, 200);
    assert.equal((await api('PATCH', `/api/orders/${orderId}/complete`, { token: deliveryToken })).status, 400);
    const after = await api('GET', `/api/orders/delivery/${orderId}`, { token: deliveryToken });
    assert.equal(after.data.status, 'Completed'); assert.equal(after.data.deliveryAddress, undefined);
    assert.equal((await User.findOne({ userName: 'luisd' })).isAvailable, true);
  });
  await step('Admin: dashboard, listados con paginación/búsqueda/filtros', async () => {
    const m = await api('GET', '/api/admin/dashboard', { token: adminToken });
    assert.ok(m.data.orders.total >= 2); assert.ok(m.data.products.total > 0);
    const cl = await api('GET', '/api/admin/users/clients?search=ana&isActive=true', { token: adminToken });
    assert.equal(cl.data.totalItems, 1); assert.equal(cl.data.data[0].orderCount, 2);
    const dl = await api('GET', '/api/admin/users/deliveries?sortBy=firstName&sortDirection=asc&pageSize=1', { token: adminToken });
    assert.equal(dl.data.pageSize, 1); assert.ok(dl.data.totalPages >= 2);
    const cm = await api('GET', `/api/admin/users/commerces?commerceTypeId=${typeId}`, { token: adminToken });
    assert.equal(cm.data.data[0].orderCount, 2);
  });
  await step('Admin: crear/editar admins; el admin por defecto y el propio no se modifican', async () => {
    const a = await api('POST', '/api/admin/users/admins', { token: adminToken, json: { firstName: 'Juan', lastName: 'Pérez', userName: 'juan.admin', email: 'juan@test.com', password: 'Secreta1', confirmPassword: 'Secreta1', phone: '8095551234' } });
    assert.equal(a.status, 201);
    const juan = await login('juan.admin', 'Secreta1');
    const def = await User.findOne({ isDefault: true });
    assert.equal((await api('PUT', `/api/admin/users/admins/${def._id}`, { token: juan, json: { firstName: 'X', lastName: 'Y', userName: 'admin', email: 'admin@appcenar.com' } })).status, 400);
    assert.equal((await api('PATCH', `/api/admin/users/${def._id}/status`, { token: juan, json: { isActive: false } })).status, 400);
    assert.equal((await api('PATCH', `/api/admin/users/${a.data.id}/status`, { token: juan, json: { isActive: false } })).status, 400);
    assert.equal((await api('PUT', `/api/admin/users/admins/${a.data.id}`, { token: adminToken, json: { firstName: 'Juan C', lastName: 'Pérez', userName: 'juan.admin', email: 'juan@test.com' } })).data.firstName, 'Juan C');
  });
  await step('Configuración: ITBIS validado y usado en pedidos nuevos', async () => {
    assert.equal((await api('PUT', '/api/configurations/ITBIS', { token: adminToken, json: { key: 'ITBIS', value: 'abc' } })).status, 400);
    assert.equal((await api('PUT', '/api/configurations/ITBIS', { token: adminToken, json: { key: 'ITBIS', value: '10' } })).data.value, '10');
    assert.equal((await api('GET', '/api/configurations/NOPE', { token: adminToken })).status, 404);
    const r = await api('POST', '/api/orders', { token: clientToken, json: { addressId, items: [{ productId, quantity: 1 }] } });
    assert.equal(r.data.total, 110);
    await api('PUT', '/api/configurations/ITBIS', { token: adminToken, json: { value: '18' } });
  });
  await step('Forgot / reset password con token de un solo uso', async () => {
    assert.equal((await api('POST', '/api/auth/forgot-password', { json: { userNameOrEmail: 'ana' } })).status, 200);
    const { resetToken } = await User.findOne({ userName: 'ana' }).lean();
    assert.equal((await api('POST', '/api/auth/reset-password', { json: { token: resetToken, password: 'Nueva123', confirmPassword: 'x' } })).status, 400);
    const same = await api('POST', '/api/auth/reset-password', { json: { token: resetToken, password: 'Secreta1', confirmPassword: 'Secreta1' } });
    assert.equal(same.status, 400); assert.match(same.data.message, /igual a la anterior/);
    assert.equal((await api('POST', '/api/auth/reset-password', { json: { token: resetToken, password: 'Nueva123', confirmPassword: 'Nueva123' } })).status, 200);
    assert.equal((await api('POST', '/api/auth/reset-password', { json: { token: resetToken, password: 'Nueva123', confirmPassword: 'Nueva123' } })).status, 400);
    assert.ok(await login('ana', 'Nueva123'));
  });
  await step('Swagger en /api-docs y spec JSON', async () => {
    assert.equal((await fetch(BASE + '/api-docs/')).status, 200);
    const spec = await (await fetch(BASE + '/api-docs/openapi.json')).json(); assert.ok(spec.paths['/api/orders']);
  });

  console.log('\nWEB');
  const admin = new Browser();
  await step('Rutas protegidas sin sesión redirigen al login', async () => {
    for (const p of ['/admin', '/client', '/commerce/products', '/delivery']) {
      const r = await new Browser().get(p); assert.equal(r.status, 302); assert.equal(r.location, '/login');
    }
  });
  await step('Login web: error con credenciales malas, inactivo bloqueado, OK redirige al home del rol', async () => {
    let r = await admin.post('/login', { userNameOrEmail: 'admin', password: 'mal' }); assert.equal(r.location, '/login');
    r = await admin.get('/login'); assert.match(r.html, /incorrectos/);
    await User.updateOne({ userName: 'cliente' }, { isActive: false });
    const b = new Browser(); await b.post('/login', { userNameOrEmail: 'cliente', password: 'Cliente123!' });
    assert.match((await b.get('/login')).html, /inactiva/);
    await User.updateOne({ userName: 'cliente' }, { isActive: true });
    r = await admin.post('/login', { userNameOrEmail: 'admin', password: 'Admin123!' }); assert.equal(r.location, '/admin');
    r = await admin.get('/login'); assert.equal(r.location, '/admin');
    r = await admin.get('/client'); assert.equal(r.status, 403);
  });
  await step('Páginas del administrador responden 200', async () => {
    for (const p of ['/admin', '/admin/clients', '/admin/deliveries', '/admin/commerces', '/admin/config', '/admin/config/edit', '/admin/admins', '/admin/admins/create', '/admin/commerce-types', '/admin/commerce-types/create', `/admin/commerce-types/${typeId}/edit`, `/admin/commerce-types/${typeId}/delete`]) {
      const r = await admin.get(p); assert.equal(r.status, 200, p);
    }
    const def = await User.findOne({ isDefault: true });
    assert.equal((await admin.get(`/admin/admins/${def._id}/edit`)).status, 302);
  });
  await step('Validación web: formularios con campos vacíos vuelven con errores', async () => {
    const r = await admin.post('/admin/config/edit', { value: '' }); assert.equal(r.location, '/admin/config/edit');
    assert.match((await admin.get('/admin/config/edit')).html, /El valor es requerido/);
  });
  const client = new Browser();
  await step('Cliente web: home, comercios, favorito, carrito, checkout y pedido', async () => {
    await client.post('/login', { userNameOrEmail: 'cliente', password: 'Cliente123!' });
    const type = await CommerceType.findOne({ name: 'Restaurantes' });
    assert.match((await client.get('/client')).html, /Restaurantes/);
    const list = await client.get(`/client/commerces?type=${type._id}&search=pizz`);
    assert.match(list.html, /Pizzería Don Nino/); assert.match(list.html, /1 resultado/);
    const pizzeria = await Commerce.findOne({ name: /Nino/ });
    await client.post(`/client/favorites/${pizzeria._id}/toggle`);
    assert.match((await client.get('/client/favorites')).html, /Pizzería Don Nino/);
    const [p1, p2] = await Product.find({ commerce: pizzeria._id }).limit(2);
    await client.post(`/client/commerce/${pizzeria._id}/cart/add/${p1._id}`);
    await client.post(`/client/commerce/${pizzeria._id}/cart/add/${p2._id}`);
    await client.post(`/client/commerce/${pizzeria._id}/cart/add/${p2._id}`); // p2 x2
    await client.post(`/client/commerce/${pizzeria._id}/cart/add/${p2._id}`); // p2 x3
    await client.post(`/client/commerce/${pizzeria._id}/cart/decrease/${p2._id}`); // p2 x2
    const cat = await client.get(`/client/commerce/${pizzeria._id}`);
    assert.match(cat.html, /\(3 productos\)/);
    const co = await client.get(`/client/commerce/${pizzeria._id}/checkout`); assert.match(co.html, /ITBIS \(18%\)/);
    const me = await User.findOne({ userName: 'cliente' });
    const addr = await require('../models').Address.findOne({ client: me._id });
    const before = await Order.countDocuments({ client: me._id });
    const r = await client.post(`/client/commerce/${pizzeria._id}/checkout`, { addressId: String(addr._id) });
    assert.equal(r.location, '/client');
    const o = await Order.findOne({ client: me._id }).sort({ createdAt: -1 });
    assert.equal(await Order.countDocuments({ client: me._id }), before + 1);
    assert.equal(o.subtotal, p1.price + p2.price * 2);
    assert.equal(o.items.find((i) => String(i.product) === String(p2._id)).quantity, 2); assert.equal(o.total, Math.round((o.subtotal * 1.18) * 100) / 100);
    for (const p of ['/client/profile', '/client/orders', `/client/orders/${o._id}`, '/client/addresses', '/client/addresses/create', `/client/addresses/${addr._id}/edit`, `/client/addresses/${addr._id}/delete`]) {
      assert.equal((await client.get(p)).status, 200, p);
    }
  });
  await step('Cliente web: CRUD de direcciones', async () => {
    let r = await client.post('/client/addresses/create', { label: 'Trabajo', street: 'Av. 27', sector: 'Piantini', city: 'SD', reference: 'Torre' });
    assert.equal(r.location, '/client/addresses');
    r = await client.post('/client/addresses/create', { label: '' }); assert.equal(r.location, '/client/addresses/create');
    const a = await require('../models').Address.findOne({ label: 'Trabajo' });
    await client.post(`/client/addresses/${a._id}/edit`, { label: 'Oficina', street: 'Av. 27', sector: 'Piantini', city: 'SD', reference: 'Torre' });
    assert.ok(await require('../models').Address.exists({ label: 'Oficina' }));
    await client.post(`/client/addresses/${a._id}/delete`);
    assert.ok(!(await require('../models').Address.exists({ _id: a._id })));
  });
  await step('Comercio web: pedidos, asignar delivery, CRUD de categorías y productos', async () => {
    const b = new Browser(); await b.post('/login', { userNameOrEmail: 'pizzeria', password: 'Comercio123!' });
    assert.equal((await b.get('/commerce')).status, 200);
    const pizzeria = await Commerce.findOne({ name: /Nino/ });
    const o = await Order.findOne({ commerce: pizzeria._id, status: 'Pending' });
    assert.match((await b.get(`/commerce/orders/${o._id}`)).html, /Asignar delivery/);
    await b.post(`/commerce/orders/${o._id}/assign`);
    assert.equal((await Order.findById(o._id)).status, 'InProgress');
    await b.post('/commerce/categories/create', { name: 'Postres', description: 'Dulces' });
    const cat = await require('../models').Category.findOne({ name: 'Postres' });
    const fd = new FormData(); fd.append('name', 'Flan'); fd.append('description', 'Casero'); fd.append('price', '90'); fd.append('categoryId', String(cat._id)); fd.append('image', svg(), 'f.svg');
    const r = await b.req('POST', '/commerce/products/create', fd); assert.equal(r.location, '/commerce/products');
    const flan = await Product.findOne({ name: 'Flan' }); assert.ok(flan.image);
    const fd2 = new FormData(); fd2.append('name', 'Flan de leche'); fd2.append('description', 'Casero'); fd2.append('price', '95'); fd2.append('categoryId', String(cat._id));
    await b.req('POST', `/commerce/products/${flan._id}/edit`, fd2);
    const flan2 = await Product.findById(flan._id); assert.equal(flan2.name, 'Flan de leche'); assert.equal(flan2.image, flan.image);
    for (const p of ['/commerce/profile', '/commerce/categories', '/commerce/products', `/commerce/products/${flan._id}/edit`, `/commerce/categories/${cat._id}/delete`]) assert.equal((await b.get(p)).status, 200, p);
    await b.post(`/commerce/categories/${cat._id}/delete`);
    assert.ok(!(await Product.exists({ _id: flan._id })));
  });
  await step('Delivery web: completa su pedido y vuelve a estar disponible', async () => {
    const o = await Order.findOne({ status: 'InProgress' }).populate('delivery');
    const u = o.delivery.userName; const pass = u === 'luisd' ? 'Secreta1' : 'Delivery123!';
    const b = new Browser(); await b.post('/login', { userNameOrEmail: u, password: pass });
    assert.match((await b.get(`/delivery/orders/${o._id}`)).html, /Dirección de entrega/);
    await b.post(`/delivery/orders/${o._id}/complete`);
    assert.doesNotMatch((await b.get(`/delivery/orders/${o._id}`)).html, /Dirección de entrega/);
    assert.equal((await User.findById(o.delivery._id)).isAvailable, true);
    assert.equal((await b.get('/delivery/profile')).status, 200);
  });
  await step('Registro web + activación por enlace + reset de contraseña', async () => {
    const b = new Browser();
    const fd = new FormData();
    for (const [k, v] of Object.entries({ firstName: 'Pedro', lastName: 'Web', phone: '809 555 1234', email: 'pedro@test.com', userName: 'pedroweb', role: 'Client', password: 'Secreta1', confirmPassword: 'Secreta1' })) fd.append(k, v);
    fd.append('profileImage', svg(), 'p.svg');
    const r = await b.req('POST', '/register', fd); assert.equal(r.location, '/register/success');
    assert.match((await b.get('/register/success')).html, /pedro@test\.com/);
    assert.equal((await b.get('/register/success')).location, '/login'); // solo se muestra una vez
    const u = await User.findOne({ userName: 'pedroweb' }); assert.equal(u.isActive, false); assert.equal(u.phone, '809-555-1234');
    await b.get(`/activate/${u.activationToken}`);
    assert.equal((await User.findById(u._id)).isActive, true);
    await b.post('/forgot-password', { userNameOrEmail: 'pedroweb' });
    const { resetToken } = await User.findById(u._id).lean();
    assert.equal((await b.get(`/reset-password/${resetToken}`)).status, 200);
    const same = await b.post(`/reset-password/${resetToken}`, { password: 'Secreta1', confirmPassword: 'Secreta1' });
    assert.match(same.location || '', /reset-password/); assert.ok((await User.findById(u._id).lean()).resetToken, 'el token sigue vigente');
    await b.post(`/reset-password/${resetToken}`, { password: 'Otra1234', confirmPassword: 'Otra1234' });
    assert.equal((await b.get(`/reset-password/${resetToken}`)).location, '/forgot-password');
    const login = await b.post('/login', { userNameOrEmail: 'pedro@test.com', password: 'Otra1234' }); assert.equal(login.location, '/client');
  });
  await step('Logout destruye la sesión', async () => {
    await admin.post('/logout');
    assert.equal((await admin.get('/admin')).location, '/login');
  });
  await step('Eliminar tipo de comercio borra en cascada comercios, productos, pedidos y favoritos', async () => {
    const r = await api('DELETE', `/api/admin/commerce-types/${typeId}`, { token: adminToken }); assert.equal(r.status, 204);
    assert.ok(!(await Commerce.exists({ _id: newCommerceId })));
    assert.equal(await Product.countDocuments({ commerce: newCommerceId }), 0);
    assert.equal(await Order.countDocuments({ commerce: newCommerceId }), 0);
    assert.equal(await Favorite.countDocuments({ commerce: newCommerceId }), 0);
    assert.ok(!(await User.exists({ userName: 'helados' })));
  });

  const failed = results.filter((r) => r[0] === '✘');
  console.log(`\n${results.length - failed.length}/${results.length} pruebas OK`);
  server.close(); await mongoose.disconnect();
  process.exit(failed.length ? 1 : 0);
})().catch(async (e) => { console.error(e); process.exit(1); });
