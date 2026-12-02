const { CommerceType, Commerce, Category, Product, Favorite } = require('../../models');
const AppError = require('../../utils/AppError');
const { listParams, paged, isValidId } = require('../../utils/helpers');
const dto = require('../../utils/dto');

// GET /api/commerce-types  (tipos activos para el home del cliente)
exports.commerceTypes = async (req, res) => {
  const p = listParams(req.query, { searchFields: ['name', 'description'], sortFields: ['name', 'createdAt'], defaultSort: 'name', defaultDirection: 'asc' });
  const filter = { isActive: true, ...p.searchFilter };
  const [items, total] = await Promise.all([CommerceType.find(filter).sort(p.sort).skip(p.skip).limit(p.pageSize), CommerceType.countDocuments(filter)]);
  res.json(paged(items.map((t) => ({ id: String(t._id), name: t.name, icon: dto.abs(req, t.icon), description: t.description })), total, p));
};

// GET /api/commerce?commerceTypeId=&search=
exports.commerces = async (req, res) => {
  const p = listParams(req.query, { searchFields: ['name'], sortFields: ['name', 'createdAt', 'openingTime'], defaultSort: 'name', defaultDirection: 'asc' });
  const filter = { isActive: true, ...p.searchFilter };
  if (req.query.commerceTypeId !== undefined) {
    if (!isValidId(req.query.commerceTypeId)) throw new AppError(400, 'commerceTypeId no es válido.');
    filter.commerceType = req.query.commerceTypeId;
  }
  const [items, total, favs] = await Promise.all([
    Commerce.find(filter).populate('commerceType', 'name').sort(p.sort).skip(p.skip).limit(p.pageSize),
    Commerce.countDocuments(filter),
    Favorite.find({ client: req.user._id }).distinct('commerce'),
  ]);
  const favSet = new Set(favs.map(String));
  res.json(paged(items.map((c) => dto.commerce(req, c, { isFavorite: favSet.has(String(c._id)) })), total, p));
};

// GET /api/commerce/:commerceId/catalog  (productos activos agrupados por categoría)
exports.catalog = async (req, res) => {
  const commerce = isValidId(req.params.commerceId) && await Commerce.findOne({ _id: req.params.commerceId, isActive: true }).populate('commerceType', 'name');
  if (!commerce) throw new AppError(404, 'Comercio no encontrado o inactivo.');
  const [categories, products, fav] = await Promise.all([
    Category.find({ commerce: commerce._id }).sort({ name: 1 }),
    Product.find({ commerce: commerce._id, isActive: true }).sort({ name: 1 }),
    Favorite.exists({ client: req.user._id, commerce: commerce._id }),
  ]);
  res.json({
    commerce: dto.commerce(req, commerce, { isFavorite: Boolean(fav) }),
    categories: categories.map((c) => ({
      id: String(c._id), name: c.name, description: c.description,
      products: products.filter((p) => String(p.category) === String(c._id)).map((p) => dto.product(req, p)),
    })).filter((c) => c.products.length),
  });
};
