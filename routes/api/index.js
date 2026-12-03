const router = require('express').Router();
const { authenticate, authorize } = require('../../middlewares/apiAuth');
const { validateApi } = require('../../middlewares/validate');
const { single } = require('../../config/multer');
const { ROLES } = require('../../models/Role');
const v = require('../../validators');

const auth = require('../../controllers/api/authApi');
const account = require('../../controllers/api/accountApi');
const catalog = require('../../controllers/api/catalogApi');
const orders = require('../../controllers/api/ordersApi');
const client = require('../../controllers/api/clientApi');
const commerce = require('../../controllers/api/commerceApi');
const admin = require('../../controllers/api/adminApi');

const { ADMIN, CLIENT, DELIVERY, COMMERCE } = ROLES;
const id = [...v.idParam(), validateApi];
// Validación de page, pageSize, sortDirection, filtros booleanos/ids/fechas en todos los listados
const list = (extra = []) => [...v.listQuery(extra), validateApi];

/** Ejecuta un set de validaciones distinto según el rol del usuario autenticado */
const validateByRole = (map) => async (req, res, next) => {
  const chains = map[req.user.role] || map.default;
  for (const c of chains) await c.run(req);
  validateApi(req, res, next);
};

// ---------------- Auth (público) ----------------
router.post('/auth/login', v.login, validateApi, auth.login);
router.post('/auth/register-client', single('profileImage'), v.registerUser(), validateApi, auth.registerClient);
router.post('/auth/register-delivery', single('profileImage'), v.registerUser(), validateApi, auth.registerDelivery);
router.post('/auth/register-commerce', single('logo'), v.registerCommerce, validateApi, auth.registerCommerce);
router.post('/auth/confirm-email', v.confirmEmail, validateApi, auth.confirmEmail);
router.post('/auth/forgot-password', v.forgotPassword, validateApi, auth.forgotPassword);
router.post('/auth/reset-password', v.resetPassword({ withToken: true }), validateApi, auth.resetPassword);

// ---------------- Todo lo demás requiere JWT ----------------
router.use(authenticate);

// Account (cualquier rol)
router.get('/account/me', account.me);
router.patch('/account/me', (req, res, next) => single(req.user.role === COMMERCE ? 'logo' : 'profileImage')(req, res, next),
  validateByRole({ [COMMERCE]: v.profileCommerce, default: v.profilePerson }), account.updateMe);

// Catálogo para Client
router.get('/commerce-types', authorize(CLIENT), ...list(), catalog.commerceTypes);
router.get('/commerce', authorize(CLIENT), ...list(['commerceTypeId']), catalog.commerces);
router.get('/commerce/:commerceId/catalog', authorize(CLIENT), ...v.idParam('commerceId'), validateApi, catalog.catalog);

// Orders
router.post('/orders', authorize(CLIENT), v.createOrder, validateApi, orders.create);
router.get('/orders/my-orders', authorize(CLIENT), ...list(['status', 'commerceId', 'fromDate', 'toDate']), orders.myOrders);
router.get('/orders/my-orders/:id', authorize(CLIENT), ...id, orders.myOrderDetail);
router.get('/orders/commerce', authorize(COMMERCE), ...list(['status', 'fromDate', 'toDate']), orders.commerceOrders);
router.get('/orders/commerce/:id', authorize(COMMERCE), ...id, orders.commerceOrderDetail);
router.patch('/orders/:id/assign-delivery', authorize(COMMERCE), ...id, orders.assignDelivery);
router.get('/orders/delivery', authorize(DELIVERY), ...list(['status', 'fromDate', 'toDate']), orders.deliveryOrders);
router.get('/orders/delivery/:id', authorize(DELIVERY), ...id, orders.deliveryOrderDetail);
router.patch('/orders/:id/complete', authorize(DELIVERY), ...id, orders.complete);

// Addresses (Client)
router.get('/addresses', authorize(CLIENT), ...list(), client.addresses);
router.get('/addresses/:id', authorize(CLIENT), ...id, client.address);
router.post('/addresses', authorize(CLIENT), v.address, validateApi, client.createAddress);
router.put('/addresses/:id', authorize(CLIENT), ...v.idParam(), v.address, validateApi, client.updateAddress);
router.delete('/addresses/:id', authorize(CLIENT), ...id, client.deleteAddress);

// Favorites (Client)
router.get('/favorites', authorize(CLIENT), ...list(['commerceTypeId']), client.favorites);
router.post('/favorites', authorize(CLIENT), v.favorite, validateApi, client.addFavorite);
router.delete('/favorites/:commerceId', authorize(CLIENT), ...v.idParam('commerceId'), validateApi, client.removeFavorite);

// Categories (Commerce)
router.get('/categories', authorize(COMMERCE), ...list(), commerce.categories);
router.get('/categories/:id', authorize(COMMERCE), ...id, commerce.category);
router.post('/categories', authorize(COMMERCE), v.category, validateApi, commerce.createCategory);
router.put('/categories/:id', authorize(COMMERCE), ...v.idParam(), v.category, validateApi, commerce.updateCategory);
router.delete('/categories/:id', authorize(COMMERCE), ...id, commerce.deleteCategory);

// Products (Commerce)
router.get('/products', authorize(COMMERCE), ...list(['categoryId', 'isActive', 'minPrice', 'maxPrice']), commerce.products);
router.get('/products/:id', authorize(COMMERCE), ...id, commerce.product);
router.post('/products', authorize(COMMERCE), single('image'), v.product({ imageRequired: true }), validateApi, commerce.createProduct);
router.put('/products/:id', authorize(COMMERCE), single('image'), ...v.idParam(), v.product({ imageRequired: false }), validateApi, commerce.updateProduct);
router.delete('/products/:id', authorize(COMMERCE), ...id, commerce.deleteProduct);

// Admin
router.get('/admin/dashboard', authorize(ADMIN), admin.dashboard);
router.get('/admin/users/clients', authorize(ADMIN), ...list(['isActive']), admin.clients);
router.get('/admin/users/deliveries', authorize(ADMIN), ...list(['isActive', 'isAvailable']), admin.deliveries);
router.get('/admin/users/commerces', authorize(ADMIN), ...list(['isActive', 'commerceTypeId']), admin.commerces);
router.get('/admin/users/admins', authorize(ADMIN), ...list(['isActive']), admin.admins);
router.post('/admin/users/admins', authorize(ADMIN), v.adminCreate({ cedulaRequired: false }), validateApi, admin.createAdmin);
router.put('/admin/users/admins/:id', authorize(ADMIN), ...v.idParam(), v.adminUpdate({ cedulaRequired: false }), validateApi, admin.updateAdmin);
router.patch('/admin/users/:id/status', authorize(ADMIN), ...v.idParam(), v.userStatus, validateApi, admin.updateStatus);

router.get('/configurations', authorize(ADMIN), ...list(['type']), admin.configurations);
router.get('/configurations/:key', authorize(ADMIN), admin.configuration);
router.put('/configurations/:key', authorize(ADMIN), v.configurationValue, validateApi, admin.updateConfiguration);

// Lectura: también para clientes autenticados (según el documento); escritura solo Admin
router.get('/admin/commerce-types', authorize(ADMIN, CLIENT), ...list(['isActive']), admin.types);
router.get('/admin/commerce-types/:id', authorize(ADMIN, CLIENT), ...id, admin.type);
router.post('/admin/commerce-types', authorize(ADMIN), single('icon'), v.commerceType({ iconRequired: true, descriptionRequired: false }), validateApi, admin.createType);
router.put('/admin/commerce-types/:id', authorize(ADMIN), single('icon'), ...v.idParam(), v.commerceType({ iconRequired: false, descriptionRequired: false }), validateApi, admin.updateType);
router.delete('/admin/commerce-types/:id', authorize(ADMIN), ...id, admin.deleteType);

module.exports = router;
