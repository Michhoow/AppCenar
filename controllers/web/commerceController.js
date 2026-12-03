const { Order, Category, Product, Commerce, User } = require('../../models');
const orderService = require('../../services/orderService');
const authService = require('../../services/authService');
const fileService = require('../../services/fileService');
const AppError = require('../../utils/AppError');
const { isValidId } = require('../../utils/helpers');

const cid = (req) => req.commerce._id;

// ---------------- Home: pedidos del comercio (recientes primero) ----------------
exports.home = async (req, res) => {
  const status = ['Pending', 'InProgress', 'Completed'].includes(req.query.status) ? req.query.status : null;
  const filter = { commerce: cid(req) };
  if (status) filter.status = status;
  const [orders, counts] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).populate('commerce', 'name logo'),
    Order.aggregate([{ $match: { commerce: cid(req) } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x._id, x.n]));
  res.render('commerce/home', {
    title: 'Pedidos', orders: orders.map((o) => o.toJSON()), status,
    counts: { all: counts.reduce((a, x) => a + x.n, 0), Pending: c.Pending || 0, InProgress: c.InProgress || 0, Completed: c.Completed || 0 },
  });
};

exports.orderDetail = async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Pedido no encontrado.');
  const order = await orderService.findOrderFor({ _id: req.params.id, commerce: cid(req) });
  if (!order) throw new AppError(404, 'Pedido no encontrado.');
  res.render('shared/order-detail', { title: 'Detalle del pedido', order: order.toJSON(), back: '/commerce', canAssign: order.status === 'Pending', showDelivery: true, showClient: true });
};

exports.assignDelivery = async (req, res) => {
  try {
    const { delivery } = await orderService.assignDelivery(req.params.id, cid(req));
    req.flash('success', `Pedido asignado a ${delivery.firstName} ${delivery.lastName}. Ahora está en proceso.`);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(`/commerce/orders/${req.params.id}`);
};

// ---------------- Perfil ----------------
exports.profileForm = (req, res) => res.render('commerce/profile', { title: 'Perfil del comercio' });

exports.updateProfile = async (req, res) => {
  const { email, phone, openingTime, closingTime } = req.body;
  await authService.ensureUnique(null, email, req.user._id);
  const commerce = await Commerce.findById(cid(req));
  commerce.phone = phone; commerce.openingTime = openingTime; commerce.closingTime = closingTime;
  commerce.logo = await fileService.replace(commerce.logo, req.file);
  await commerce.save();
  await User.updateOne({ _id: req.user._id }, { email, phone });
  req.flash('success', 'Perfil del comercio actualizado.');
  res.redirect('/commerce/profile');
};

// ---------------- Categorías ----------------
async function ownCategory(req) {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Categoría no encontrada.');
  const c = await Category.findOne({ _id: req.params.id, commerce: cid(req) });
  if (!c) throw new AppError(404, 'Categoría no encontrada.');
  return c;
}

exports.categories = async (req, res) => {
  const [categories, counts] = await Promise.all([
    Category.find({ commerce: cid(req) }).sort({ name: 1 }).lean(),
    Product.aggregate([{ $match: { commerce: cid(req) } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
  ]);
  const map = Object.fromEntries(counts.map((x) => [String(x._id), x.n]));
  categories.forEach((c) => { c.productCount = map[String(c._id)] || 0; });
  res.render('commerce/categories', { title: 'Categorías', categories });
};
exports.categoryCreateForm = (req, res) => res.render('commerce/category-form', { title: 'Nueva categoría', action: '/commerce/categories/create' });
exports.categoryCreate = async (req, res) => {
  await Category.create({ commerce: cid(req), name: req.body.name, description: req.body.description });
  req.flash('success', 'Categoría creada.');
  res.redirect('/commerce/categories');
};
exports.categoryEditForm = async (req, res) => {
  const category = await ownCategory(req);
  res.render('commerce/category-form', { title: 'Editar categoría', category: category.toObject(), action: `/commerce/categories/${category._id}/edit`, isEdit: true });
};
exports.categoryEdit = async (req, res) => {
  const c = await ownCategory(req);
  c.name = req.body.name; c.description = req.body.description;
  await c.save();
  req.flash('success', 'Categoría actualizada.');
  res.redirect('/commerce/categories');
};
exports.categoryDeleteConfirm = async (req, res) => {
  const c = await ownCategory(req);
  const n = await Product.countDocuments({ category: c._id });
  res.render('shared/confirm', {
    title: 'Eliminar categoría', message: '¿Está seguro que desea eliminar esta categoría?',
    detail: n ? `${c.name} — también se eliminarán sus ${n} producto(s).` : c.name,
    action: `/commerce/categories/${c._id}/delete`, cancel: '/commerce/categories',
  });
};
exports.categoryDelete = async (req, res) => {
  const c = await ownCategory(req);
  const products = await Product.find({ category: c._id }, 'image').lean();
  await fileService.removeMany(products.map((p) => p.image));
  await Product.deleteMany({ category: c._id });
  await c.deleteOne();
  req.flash('success', 'Categoría eliminada.');
  res.redirect('/commerce/categories');
};

// ---------------- Productos ----------------
async function ownProduct(req) {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Producto no encontrado.');
  const p = await Product.findOne({ _id: req.params.id, commerce: cid(req) });
  if (!p) throw new AppError(404, 'Producto no encontrado.');
  return p;
}
async function ownCategoryById(req, id) {
  const c = isValidId(id) && await Category.findOne({ _id: id, commerce: cid(req) });
  if (!c) throw new AppError(400, 'La categoría seleccionada no pertenece a tu comercio.');
  return c;
}

exports.products = async (req, res) => {
  const products = await Product.find({ commerce: cid(req) }).sort({ createdAt: -1 }).populate('category', 'name').lean();
  res.render('commerce/products', { title: 'Productos', products });
};
exports.productCreateForm = async (req, res) => {
  const categories = await Category.find({ commerce: cid(req) }).sort({ name: 1 }).lean();
  if (!categories.length) {
    req.flash('error', 'Primero crea al menos una categoría para tus productos.');
    return res.redirect('/commerce/categories/create');
  }
  res.render('commerce/product-form', { title: 'Nuevo producto', categories, action: '/commerce/products/create' });
};
exports.productCreate = async (req, res) => {
  const cat = await ownCategoryById(req, req.body.categoryId);
  const image = await fileService.save(req.file);
  await Product.create({ commerce: cid(req), category: cat._id, name: req.body.name, description: req.body.description, price: Number(req.body.price), image });
  req.flash('success', 'Producto creado.');
  res.redirect('/commerce/products');
};
exports.productEditForm = async (req, res) => {
  const product = await ownProduct(req);
  const categories = await Category.find({ commerce: cid(req) }).sort({ name: 1 }).lean();
  res.render('commerce/product-form', { title: 'Editar producto', product: product.toObject(), categories, action: `/commerce/products/${product._id}/edit`, isEdit: true });
};
exports.productEdit = async (req, res) => {
  const p = await ownProduct(req);
  const cat = await ownCategoryById(req, req.body.categoryId);
  p.name = req.body.name; p.description = req.body.description; p.price = Number(req.body.price); p.category = cat._id;
  p.image = await fileService.replace(p.image, req.file);
  await p.save();
  req.flash('success', 'Producto actualizado.');
  res.redirect('/commerce/products');
};
exports.productDeleteConfirm = async (req, res) => {
  const p = await ownProduct(req);
  res.render('shared/confirm', {
    title: 'Eliminar producto', message: '¿Está seguro que desea eliminar este producto?', detail: p.name,
    action: `/commerce/products/${p._id}/delete`, cancel: '/commerce/products',
  });
};
exports.productDelete = async (req, res) => {
  const p = await ownProduct(req);
  await fileService.remove(p.image);
  await p.deleteOne();
  req.flash('success', 'Producto eliminado.');
  res.redirect('/commerce/products');
};
