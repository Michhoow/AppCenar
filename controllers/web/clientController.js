const { CommerceType, Commerce, Category, Product, Favorite, Address, Order, User } = require('../../models');
const orderService = require('../../services/orderService');
const configService = require('../../services/configService');
const fileService = require('../../services/fileService');
const AppError = require('../../utils/AppError');
const { escapeRegex, isValidId, calculateTotals } = require('../../utils/helpers');

const uid = (req) => req.user._id;

// ---------------- Home: tipos de comercio ----------------
exports.home = async (req, res) => {
  const types = await CommerceType.find({ isActive: true }).sort({ name: 1 }).lean();
  const counts = await Commerce.aggregate([{ $match: { isActive: true } }, { $group: { _id: '$commerceType', n: { $sum: 1 } } }]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  types.forEach((t) => { t.count = map[String(t._id)] || 0; });
  res.render('client/home', { title: 'Inicio', types });
};

// ---------------- Listado de comercios por tipo ----------------
exports.commerces = async (req, res) => {
  const typeId = req.query.type;
  if (!isValidId(typeId)) return res.redirect('/client');
  const type = await CommerceType.findById(typeId).lean();
  if (!type) return res.redirect('/client');
  const search = (req.query.search || '').trim();
  const filter = { commerceType: type._id, isActive: true };
  if (search) filter.name = { $regex: escapeRegex(search), $options: 'i' };
  const [commerces, favs] = await Promise.all([
    Commerce.find(filter).sort({ name: 1 }).lean(),
    Favorite.find({ client: uid(req) }).distinct('commerce'),
  ]);
  const favSet = new Set(favs.map(String));
  commerces.forEach((c) => { c.isFavorite = favSet.has(String(c._id)); });
  res.render('client/commerces', { title: type.name, type, commerces, search });
};

exports.toggleFavorite = async (req, res) => {
  const commerce = await Commerce.findOne({ _id: req.params.commerceId, isActive: true });
  if (!commerce) throw new AppError(404, 'El comercio no existe o está inactivo.');
  const removed = await Favorite.findOneAndDelete({ client: uid(req), commerce: commerce._id });
  if (!removed) await Favorite.updateOne({ client: uid(req), commerce: commerce._id }, { $setOnInsert: { client: uid(req), commerce: commerce._id } }, { upsert: true });
  req.flash('success', removed ? `${commerce.name} se quitó de tus favoritos.` : `${commerce.name} se agregó a tus favoritos.`);
  res.redirect(req.get('Referrer') || `/client/commerces?type=${commerce.commerceType}`);
};

// ---------------- Catálogo + carrito (en sesión) ----------------
// Según el documento: solo se puede tener un producto de cada uno en el pedido
const MAX_QTY = 1;

/** Carrito en sesión: { commerceId, items: { productId: cantidad } } (un comercio a la vez) */
function getCart(req, commerceId) {
  const cart = req.session.cart;
  if (!cart || cart.commerceId !== String(commerceId)) return {};
  if (Array.isArray(cart.items)) return Object.fromEntries(cart.items.map((id) => [id, 1])); // formato anterior
  return { ...cart.items };
}
function setCart(req, commerceId, items) {
  req.session.cart = { commerceId: String(commerceId), items };
}

async function loadCatalogCommerce(id) {
  if (!isValidId(id)) throw new AppError(404, 'Comercio no encontrado.');
  const commerce = await Commerce.findOne({ _id: id, isActive: true }).populate('commerceType', 'name').lean();
  if (!commerce) throw new AppError(404, 'El comercio no existe o está inactivo.');
  return commerce;
}

async function cartDetails(req, commerceId) {
  const map = getCart(req, commerceId);
  const ids = Object.keys(map);
  const products = ids.length ? await Product.find({ _id: { $in: ids }, commerce: commerceId, isActive: true }).lean() : [];
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const items = ids.map((id) => byId.get(id)).filter(Boolean).map((p) => {
    const quantity = map[String(p._id)];
    return { ...p, quantity, lineTotal: Math.round(p.price * quantity * 100) / 100, atMax: quantity >= MAX_QTY };
  });
  const subtotal = items.reduce((a, p) => a + p.price * p.quantity, 0);
  const count = items.reduce((a, p) => a + p.quantity, 0);
  return { items, subtotal, count };
}

exports.catalog = async (req, res) => {
  const commerce = await loadCatalogCommerce(req.params.id);
  const [categories, products, cart, isFav] = await Promise.all([
    Category.find({ commerce: commerce._id }).sort({ name: 1 }).lean(),
    Product.find({ commerce: commerce._id, isActive: true }).sort({ name: 1 }).lean(),
    cartDetails(req, commerce._id),
    Favorite.exists({ client: uid(req), commerce: commerce._id }),
  ]);
  const qty = new Map(cart.items.map((p) => [String(p._id), p.quantity]));
  const groups = categories.map((c) => ({
    ...c,
    products: products.filter((p) => String(p.category) === String(c._id)).map((p) => {
      const quantity = qty.get(String(p._id)) || 0;
      return { ...p, quantity, inCart: quantity > 0, atMax: quantity >= MAX_QTY };
    }),
  })).filter((g) => g.products.length);
  res.render('client/catalog', { title: commerce.name, commerce, groups, cart, isFavorite: Boolean(isFav) });
};

const backTo = (req, commerceId, productId) => (req.query.from === 'checkout'
  ? `/client/commerce/${commerceId}/checkout`
  : `/client/commerce/${commerceId}${productId ? `#producto-${productId}` : ''}`);

// Agregar uno más (o el primero)
exports.addToCart = async (req, res) => {
  const commerce = await loadCatalogCommerce(req.params.id);
  const product = await Product.findOne({ _id: req.params.productId, commerce: commerce._id, isActive: true });
  if (!product) throw new AppError(404, 'El producto no existe en este comercio.');
  const items = getCart(req, commerce._id);
  const id = String(product._id);
  if ((items[id] || 0) < MAX_QTY) items[id] = (items[id] || 0) + 1; // si ya está en el pedido no se duplica
  setCart(req, commerce._id, items);
  res.redirect(backTo(req, commerce._id, id));
};

// Quitar uno (si llega a 0 sale del pedido)
exports.decreaseCart = async (req, res) => {
  const items = getCart(req, req.params.id);
  const id = req.params.productId;
  if (items[id] > 1) items[id] -= 1; else delete items[id];
  setCart(req, req.params.id, items);
  if (req.query.from === 'checkout' && !Object.keys(items).length) return res.redirect(`/client/commerce/${req.params.id}`);
  res.redirect(backTo(req, req.params.id, id));
};

// Quitar el producto completo
exports.removeFromCart = async (req, res) => {
  const items = getCart(req, req.params.id);
  delete items[req.params.productId];
  setCart(req, req.params.id, items);
  if (req.query.from === 'checkout' && Object.keys(items).length) return res.redirect(`/client/commerce/${req.params.id}/checkout`);
  res.redirect(`/client/commerce/${req.params.id}`);
};

exports.checkout = async (req, res) => {
  const commerce = await loadCatalogCommerce(req.params.id);
  const cart = await cartDetails(req, commerce._id);
  if (!cart.items.length) {
    req.flash('error', 'Agrega al menos un producto a tu pedido.');
    return res.redirect(`/client/commerce/${commerce._id}`);
  }
  const addresses = await Address.find({ client: uid(req) }).sort({ createdAt: -1 });
  const totals = calculateTotals(cart.subtotal, await configService.getItbis());
  res.render('client/checkout', { title: 'Confirmar pedido', commerce, cart, totals, addresses: addresses.map((a) => a.toJSON()) });
};

exports.placeOrder = async (req, res) => {
  const items = getCart(req, req.params.id);
  if (!Object.keys(items).length) throw new AppError(400, 'Tu pedido está vacío.');
  if (!req.body.addressId) throw new AppError(400, 'Selecciona una dirección de entrega.');
  await orderService.createOrder(uid(req), req.body.addressId, Object.entries(items).map(([productId, quantity]) => ({ productId, quantity })));
  delete req.session.cart;
  req.flash('success', '¡Pedido realizado! Puedes seguir su estado en "Mis pedidos".');
  res.redirect('/client');
};

// ---------------- Perfil ----------------
exports.profileForm = (req, res) => res.render('shared/profile-person', { title: 'Mi perfil', action: '/client/profile', back: '/client' });

exports.updateProfile = async (req, res) => {
  const user = await User.findById(uid(req));
  user.firstName = req.body.firstName; user.lastName = req.body.lastName; user.phone = req.body.phone;
  user.profileImage = await fileService.replace(user.profileImage, req.file);
  await user.save();
  req.flash('success', 'Perfil actualizado.');
  res.redirect('/client/profile');
};

// ---------------- Mis pedidos ----------------
exports.orders = async (req, res) => {
  const orders = await Order.find({ client: uid(req) }).sort({ createdAt: -1 }).populate('commerce', 'name logo');
  res.render('shared/orders', { title: 'Mis pedidos', orders: orders.map((o) => o.toJSON()), detailBase: '/client/orders', showCommerce: true, back: '/client' });
};

exports.orderDetail = async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Pedido no encontrado.');
  const order = await orderService.findOrderFor({ _id: req.params.id, client: uid(req) });
  if (!order) throw new AppError(404, 'Pedido no encontrado.');
  res.render('shared/order-detail', { title: 'Detalle del pedido', order: order.toJSON(), back: '/client/orders', showAddress: true });
};

// ---------------- Mis direcciones ----------------
exports.addresses = async (req, res) => {
  const addresses = await Address.find({ client: uid(req) }).sort({ createdAt: -1 });
  res.render('client/addresses', { title: 'Mis direcciones', addresses: addresses.map((a) => a.toJSON()) });
};
exports.addressCreateForm = (req, res) => res.render('client/address-form', { title: 'Nueva dirección', action: '/client/addresses/create' });
exports.addressCreate = async (req, res) => {
  const { label, street, sector, city, reference } = req.body;
  await Address.create({ client: uid(req), label, street, sector, city, reference });
  req.flash('success', 'Dirección creada.');
  res.redirect('/client/addresses');
};
async function ownAddress(req) {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Dirección no encontrada.');
  const a = await Address.findOne({ _id: req.params.id, client: uid(req) });
  if (!a) throw new AppError(404, 'Dirección no encontrada.');
  return a;
}
exports.addressEditForm = async (req, res) => {
  const address = await ownAddress(req);
  res.render('client/address-form', { title: 'Editar dirección', address: address.toJSON(), action: `/client/addresses/${address._id}/edit`, isEdit: true });
};
exports.addressEdit = async (req, res) => {
  const a = await ownAddress(req);
  Object.assign(a, (({ label, street, sector, city, reference }) => ({ label, street, sector, city, reference }))(req.body));
  await a.save();
  req.flash('success', 'Dirección actualizada.');
  res.redirect('/client/addresses');
};
exports.addressDeleteConfirm = async (req, res) => {
  const a = await ownAddress(req);
  res.render('shared/confirm', {
    title: 'Eliminar dirección', message: '¿Está seguro que desea eliminar esta dirección?', detail: a.label,
    action: `/client/addresses/${a._id}/delete`, cancel: '/client/addresses',
  });
};
exports.addressDelete = async (req, res) => {
  const a = await ownAddress(req);
  await a.deleteOne();
  req.flash('success', 'Dirección eliminada.');
  res.redirect('/client/addresses');
};

// ---------------- Mis favoritos ----------------
exports.favorites = async (req, res) => {
  const favs = await Favorite.find({ client: uid(req) }).sort({ createdAt: -1 }).populate({ path: 'commerce', match: { isActive: true }, populate: { path: 'commerceType', select: 'name' } }).lean();
  res.render('client/favorites', { title: 'Mis favoritos', favorites: favs.filter((f) => f.commerce) });
};
exports.removeFavorite = async (req, res) => {
  await Favorite.deleteOne({ client: uid(req), commerce: req.params.commerceId });
  req.flash('success', 'Comercio removido de favoritos.');
  res.redirect('/client/favorites');
};
