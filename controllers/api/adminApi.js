const { User, Order, Commerce, CommerceType } = require('../../models');
const { ROLES } = require('../../models/Role');
const dashboardService = require('../../services/dashboardService');
const userService = require('../../services/userService');
const configService = require('../../services/configService');
const commerceTypeService = require('../../services/commerceTypeService');
const fileService = require('../../services/fileService');
const AppError = require('../../utils/AppError');
const { listParams, paged, isValidId, parseBool, escapeRegex } = require('../../utils/helpers');
const dto = require('../../utils/dto');

exports.dashboard = async (req, res) => res.json(await dashboardService.getMetrics());

// ---------- Usuarios ----------
async function orderCounts(field, ids, match = {}) {
  const rows = await Order.aggregate([{ $match: { [field]: { $in: ids }, ...match } }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.n]));
}

async function listUsers(req, res, role, { countField, countMatch, countKey } = {}) {
  const p = listParams(req.query, { searchFields: ['firstName', 'lastName', 'userName', 'email', 'phone'], sortFields: ['firstName', 'lastName', 'userName', 'email', 'createdAt'], defaultSort: 'createdAt' });
  const filter = { role, ...p.searchFilter };
  const active = parseBool(req.query.isActive); if (active !== undefined) filter.isActive = active;
  if (role === ROLES.DELIVERY) { const av = parseBool(req.query.isAvailable); if (av !== undefined) filter.isAvailable = av; }
  const [items, total] = await Promise.all([User.find(filter).sort(p.sort).skip(p.skip).limit(p.pageSize), User.countDocuments(filter)]);
  const counts = countField ? await orderCounts(countField, items.map((u) => u._id), countMatch) : {};
  res.json(paged(items.map((u) => ({ ...dto.user(req, u), ...(countKey ? { [countKey]: counts[String(u._id)] || 0 } : {}) })), total, p));
}

exports.clients = (req, res) => listUsers(req, res, ROLES.CLIENT, { countField: 'client', countKey: 'orderCount' });
exports.deliveries = (req, res) => listUsers(req, res, ROLES.DELIVERY, { countField: 'delivery', countMatch: { status: 'Completed' }, countKey: 'deliveredOrderCount' });
exports.admins = async (req, res) => {
  await listUsers(req, res, ROLES.ADMIN);
};

exports.commerces = async (req, res) => {
  const p = listParams(req.query, { searchFields: ['name', 'phone'], sortFields: ['name', 'openingTime', 'closingTime', 'createdAt'], defaultSort: 'createdAt' });
  const filter = { ...p.searchFilter };
  const active = parseBool(req.query.isActive); if (active !== undefined) filter.isActive = active;
  if (req.query.commerceTypeId) { if (!isValidId(req.query.commerceTypeId)) throw new AppError(400, 'commerceTypeId no es válido.'); filter.commerceType = req.query.commerceTypeId; }
  if (p.search) {
    const users = await User.find({ role: ROLES.COMMERCE, email: { $regex: escapeRegex(p.search), $options: 'i' } }).distinct('_id');
    filter.$or = [...filter.$or, { user: { $in: users } }];
  }
  const [items, total] = await Promise.all([
    Commerce.find(filter).populate('user', 'email userName isActive').populate('commerceType', 'name').sort(p.sort).skip(p.skip).limit(p.pageSize),
    Commerce.countDocuments(filter),
  ]);
  const counts = await orderCounts('commerce', items.map((c) => c._id));
  res.json(paged(items.map((c) => dto.commerce(req, c, { email: c.user?.email, userName: c.user?.userName, orderCount: counts[String(c._id)] || 0 })), total, p));
};

exports.createAdmin = async (req, res) => {
  const a = await userService.createAdmin(req.body);
  res.status(201).json(dto.user(req, a));
};
exports.updateAdmin = async (req, res) => {
  const a = await userService.updateAdmin(req.params.id, req.body, req.user._id);
  res.json(dto.user(req, a));
};
exports.updateStatus = async (req, res) => {
  const u = await userService.setStatus(req.params.id, req.body.isActive, req.user._id);
  res.json({ id: String(u._id), userName: u.userName, role: u.role, isActive: u.isActive });
};

// ---------- Configurations ----------
exports.configurations = async (req, res) => {
  const p = listParams(req.query, { searchFields: ['key', 'description'], sortFields: ['key', 'updatedAt'], defaultSort: 'key', defaultDirection: 'asc' });
  const filter = { ...p.searchFilter };
  if (req.query.type) filter.type = req.query.type;
  const { Configuration } = require('../../models');
  const [items, total] = await Promise.all([Configuration.find(filter).sort(p.sort).skip(p.skip).limit(p.pageSize), Configuration.countDocuments(filter)]);
  res.json(paged(items.map(dto.configuration), total, p));
};
exports.configuration = async (req, res) => res.json(dto.configuration(await configService.getByKey(req.params.key)));
exports.updateConfiguration = async (req, res) => {
  if (req.body.key && String(req.body.key).toUpperCase() !== String(req.params.key).toUpperCase()) throw new AppError(400, 'El key del body no coincide con el de la ruta.');
  res.json(dto.configuration(await configService.update(req.params.key, req.body.value)));
};

// ---------- Commerce types (admin) ----------
async function getType(id) {
  const t = isValidId(id) && await CommerceType.findById(id);
  if (!t) throw new AppError(404, 'Tipo de comercio no encontrado.');
  return t;
}
async function withCount(req, t) {
  return { ...dto.commerceType(req, t), commerceCount: await Commerce.countDocuments({ commerceType: t._id }) };
}
exports.types = async (req, res) => {
  const p = listParams(req.query, { searchFields: ['name', 'description'], sortFields: ['name', 'createdAt'], defaultSort: 'name', defaultDirection: 'asc' });
  const filter = { ...p.searchFilter };
  const active = parseBool(req.query.isActive); if (active !== undefined) filter.isActive = active;
  if (req.user.role === ROLES.CLIENT) filter.isActive = true; // el cliente solo ve tipos activos
  const [items, total] = await Promise.all([CommerceType.find(filter).sort(p.sort).skip(p.skip).limit(p.pageSize), CommerceType.countDocuments(filter)]);
  const rows = await Commerce.aggregate([{ $match: { commerceType: { $in: items.map((t) => t._id) } } }, { $group: { _id: '$commerceType', n: { $sum: 1 } } }]);
  const map = Object.fromEntries(rows.map((r) => [String(r._id), r.n]));
  res.json(paged(items.map((t) => ({ ...dto.commerceType(req, t), commerceCount: map[String(t._id)] || 0 })), total, p));
};
exports.type = async (req, res) => {
  const t = await getType(req.params.id);
  if (req.user.role === ROLES.CLIENT && !t.isActive) throw new AppError(404, 'Tipo de comercio no encontrado.');
  res.json(await withCount(req, t));
};
exports.createType = async (req, res) => {
  const icon = await fileService.save(req.file);
  const t = await CommerceType.create({ name: req.body.name, description: req.body.description || '', icon });
  res.status(201).json(await withCount(req, t));
};
exports.updateType = async (req, res) => {
  const t = await getType(req.params.id);
  t.name = req.body.name;
  if (req.body.description !== undefined) t.description = req.body.description;
  const active = parseBool(req.body.isActive); if (active !== undefined) t.isActive = active;
  t.icon = await fileService.replace(t.icon, req.file);
  await t.save();
  res.json(await withCount(req, t));
};
exports.deleteType = async (req, res) => {
  await commerceTypeService.deleteCascade(req.params.id);
  res.status(204).end();
};
