const { Address, Favorite, Commerce } = require('../../models');
const AppError = require('../../utils/AppError');
const { listParams, paged, isValidId } = require('../../utils/helpers');
const dto = require('../../utils/dto');

const FIELDS = ['label', 'street', 'sector', 'city', 'reference'];
const pick = (b) => Object.fromEntries(FIELDS.map((f) => [f, b[f]]));

async function own(req) {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Dirección no encontrada.');
  const a = await Address.findOne({ _id: req.params.id, client: req.user._id });
  if (!a) throw new AppError(404, 'Dirección no encontrada.');
  return a;
}

// ---------- Addresses ----------
exports.addresses = async (req, res) => {
  const p = listParams(req.query, { searchFields: FIELDS, sortFields: ['label', 'city', 'createdAt'], defaultSort: 'createdAt' });
  const filter = { client: req.user._id, ...p.searchFilter };
  if (req.query.city) filter.city = req.query.city;
  const [items, total] = await Promise.all([Address.find(filter).sort(p.sort).skip(p.skip).limit(p.pageSize), Address.countDocuments(filter)]);
  res.json(paged(items.map(dto.address), total, p));
};
exports.address = async (req, res) => res.json(dto.address(await own(req)));
exports.createAddress = async (req, res) => {
  const a = await Address.create({ client: req.user._id, ...pick(req.body) });
  res.status(201).json(dto.address(a));
};
exports.updateAddress = async (req, res) => {
  const a = await own(req);
  Object.assign(a, pick(req.body));
  await a.save();
  res.json(dto.address(a));
};
exports.deleteAddress = async (req, res) => {
  const a = await own(req);
  await a.deleteOne();
  res.status(204).end();
};

// ---------- Favorites ----------
exports.favorites = async (req, res) => {
  const p = listParams(req.query, { sortFields: ['createdAt'], defaultSort: 'createdAt' });
  const favs = await Favorite.find({ client: req.user._id }).sort(p.sort).populate({ path: 'commerce', populate: { path: 'commerceType', select: 'name' } });
  let rows = favs.filter((f) => f.commerce && f.commerce.isActive);
  if (req.query.commerceTypeId) rows = rows.filter((f) => String(f.commerce.commerceType?._id || f.commerce.commerceType) === String(req.query.commerceTypeId));
  if (p.search) rows = rows.filter((f) => f.commerce.name.toLowerCase().includes(p.search.toLowerCase()));
  const total = rows.length;
  rows = rows.slice(p.skip, p.skip + p.pageSize);
  res.json(paged(rows.map((f) => ({ id: String(f._id), createdAt: f.createdAt, commerce: dto.commerce(req, f.commerce, { isFavorite: true }) })), total, p));
};
exports.addFavorite = async (req, res) => {
  const commerce = await Commerce.findById(req.body.commerceId);
  if (!commerce) throw new AppError(404, 'El comercio no existe.');
  if (!commerce.isActive) throw new AppError(400, 'El comercio está inactivo.');
  if (await Favorite.exists({ client: req.user._id, commerce: commerce._id })) throw new AppError(409, 'El comercio ya está en tus favoritos.');
  const fav = await Favorite.create({ client: req.user._id, commerce: commerce._id });
  res.status(201).json({ id: String(fav._id), commerceId: String(commerce._id), createdAt: fav.createdAt });
};
exports.removeFavorite = async (req, res) => {
  if (!isValidId(req.params.commerceId)) throw new AppError(404, 'Favorito no encontrado.');
  const r = await Favorite.deleteOne({ client: req.user._id, commerce: req.params.commerceId });
  if (!r.deletedCount) throw new AppError(404, 'Favorito no encontrado.');
  res.status(204).end();
};
