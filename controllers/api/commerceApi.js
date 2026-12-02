const { Category, Product } = require('../../models');
const fileService = require('../../services/fileService');
const AppError = require('../../utils/AppError');
const { listParams, paged, isValidId, parseBool } = require('../../utils/helpers');
const dto = require('../../utils/dto');

const cid = (req) => req.commerce._id;

// ---------- Categories ----------
async function ownCategory(req, catId = req.params.id, status = 404) {
  if (!isValidId(catId)) throw new AppError(status, status === 404 ? 'Categoría no encontrada.' : 'categoryId no es válido.');
  const c = await Category.findOne({ _id: catId, commerce: cid(req) });
  if (!c) throw new AppError(status, status === 404 ? 'Categoría no encontrada.' : 'La categoría no pertenece al comercio autenticado.');
  return c;
}
async function productCounts(ids) {
  const rows = await Product.aggregate([{ $match: { category: { $in: ids } } }, { $group: { _id: '$category', n: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.n]));
}

exports.categories = async (req, res) => {
  const p = listParams(req.query, { searchFields: ['name', 'description'], sortFields: ['name', 'createdAt'], defaultSort: 'name', defaultDirection: 'asc' });
  const filter = { commerce: cid(req), ...p.searchFilter };
  const [items, total] = await Promise.all([Category.find(filter).sort(p.sort).skip(p.skip).limit(p.pageSize), Category.countDocuments(filter)]);
  const counts = await productCounts(items.map((c) => c._id));
  res.json(paged(items.map((c) => dto.category(c, counts[String(c._id)] || 0)), total, p));
};
exports.category = async (req, res) => {
  const c = await ownCategory(req);
  res.json(dto.category(c, await Product.countDocuments({ category: c._id })));
};
exports.createCategory = async (req, res) => {
  const c = await Category.create({ commerce: cid(req), name: req.body.name, description: req.body.description });
  res.status(201).json(dto.category(c, 0));
};
exports.updateCategory = async (req, res) => {
  const c = await ownCategory(req);
  c.name = req.body.name; c.description = req.body.description;
  await c.save();
  res.json(dto.category(c, await Product.countDocuments({ category: c._id })));
};
exports.deleteCategory = async (req, res) => {
  const c = await ownCategory(req);
  // Integridad: los productos de la categoría se eliminan con ella (los pedidos guardan copia de los productos)
  const products = await Product.find({ category: c._id }, 'image').lean();
  await fileService.removeMany(products.map((p) => p.image));
  await Product.deleteMany({ category: c._id });
  await c.deleteOne();
  res.status(204).end();
};

// ---------- Products ----------
async function ownProduct(req) {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Producto no encontrado.');
  const p = await Product.findOne({ _id: req.params.id, commerce: cid(req) }).populate('category', 'name');
  if (!p) throw new AppError(404, 'Producto no encontrado.');
  return p;
}

exports.products = async (req, res) => {
  const p = listParams(req.query, { searchFields: ['name', 'description'], sortFields: ['name', 'price', 'createdAt'], defaultSort: 'createdAt' });
  const filter = { commerce: cid(req), ...p.searchFilter };
  if (req.query.categoryId) { if (!isValidId(req.query.categoryId)) throw new AppError(400, 'categoryId no es válido.'); filter.category = req.query.categoryId; }
  const active = parseBool(req.query.isActive); if (active !== undefined) filter.isActive = active;
  const price = {};
  if (req.query.minPrice) price.$gte = Number(req.query.minPrice);
  if (req.query.maxPrice) price.$lte = Number(req.query.maxPrice);
  if (Object.keys(price).length) filter.price = price;
  const [items, total] = await Promise.all([Product.find(filter).populate('category', 'name').sort(p.sort).skip(p.skip).limit(p.pageSize), Product.countDocuments(filter)]);
  res.json(paged(items.map((x) => dto.product(req, x)), total, p));
};
exports.product = async (req, res) => res.json(dto.product(req, await ownProduct(req)));
exports.createProduct = async (req, res) => {
  const cat = await ownCategory(req, req.body.categoryId, 400);
  const image = await fileService.save(req.file);
  const p = await Product.create({ commerce: cid(req), category: cat._id, name: req.body.name, description: req.body.description, price: Number(req.body.price), image });
  p.category = cat;
  res.status(201).json(dto.product(req, p));
};
exports.updateProduct = async (req, res) => {
  const p = await ownProduct(req);
  const cat = await ownCategory(req, req.body.categoryId, 400);
  p.name = req.body.name; p.description = req.body.description; p.price = Number(req.body.price); p.category = cat._id;
  const active = parseBool(req.body.isActive); if (active !== undefined) p.isActive = active;
  p.image = await fileService.replace(p.image, req.file);
  await p.save();
  p.category = cat;
  res.json(dto.product(req, p));
};
exports.deleteProduct = async (req, res) => {
  const p = await ownProduct(req);
  await fileService.remove(p.image);
  await p.deleteOne();
  res.status(204).end();
};
