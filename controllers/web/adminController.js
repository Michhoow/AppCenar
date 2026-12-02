const { User, Order, Commerce, CommerceType } = require('../../models');
const { ROLES } = require('../../models/Role');
const dashboardService = require('../../services/dashboardService');
const configService = require('../../services/configService');
const userService = require('../../services/userService');
const commerceTypeService = require('../../services/commerceTypeService');
const fileService = require('../../services/fileService');
const AppError = require('../../utils/AppError');
const { isValidId } = require('../../utils/helpers');

const countMap = async (field, match = {}) => {
  const rows = await Order.aggregate([{ $match: match }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.n]));
};

exports.dashboard = async (req, res) => {
  res.render('admin/dashboard', { title: 'Dashboard', metrics: await dashboardService.getMetrics() });
};

exports.clients = async (req, res) => {
  const [users, counts] = await Promise.all([User.find({ role: ROLES.CLIENT }).sort({ createdAt: -1 }).lean(), countMap('client')]);
  users.forEach((u) => { u.orderCount = counts[String(u._id)] || 0; });
  res.render('admin/users', { title: 'Clientes', users, kind: 'clients', countLabel: 'Pedidos realizados' });
};

exports.deliveries = async (req, res) => {
  const [users, counts] = await Promise.all([User.find({ role: ROLES.DELIVERY }).sort({ createdAt: -1 }).lean(), countMap('delivery', { status: 'Completed' })]);
  users.forEach((u) => { u.orderCount = counts[String(u._id)] || 0; });
  res.render('admin/users', { title: 'Deliveries', users, kind: 'deliveries', countLabel: 'Pedidos entregados', isDeliveryList: true });
};

exports.commerces = async (req, res) => {
  const [commerces, counts] = await Promise.all([
    Commerce.find().sort({ createdAt: -1 }).populate('user', 'email isActive userName').populate('commerceType', 'name').lean(),
    countMap('commerce'),
  ]);
  commerces.forEach((c) => { c.orderCount = counts[String(c._id)] || 0; });
  res.render('admin/commerces', { title: 'Comercios', commerces: commerces.filter((c) => c.user) });
};

// Activar / inactivar cliente, delivery o comercio
exports.toggleUserStatus = async (req, res) => {
  const target = isValidId(req.params.id) && await User.findById(req.params.id);
  if (!target || target.role === ROLES.ADMIN) throw new AppError(404, 'Usuario no encontrado.');
  const u = await userService.setStatus(target._id, !target.isActive, req.user._id);
  req.flash('success', `Usuario ${u.userName} ${u.isActive ? 'activado' : 'inactivado'}.`);
  const back = { [ROLES.CLIENT]: '/admin/clients', [ROLES.DELIVERY]: '/admin/deliveries', [ROLES.COMMERCE]: '/admin/commerces' };
  res.redirect(back[u.role]);
};

// ---------------- Configuración ----------------
exports.config = async (req, res) => {
  const itbis = await configService.getByKey('ITBIS');
  res.render('admin/config', { title: 'Configuración', itbis: itbis.toObject() });
};
exports.configEditForm = async (req, res) => {
  const itbis = await configService.getByKey('ITBIS');
  res.render('admin/config-form', { title: 'Editar configuración', itbis: itbis.toObject() });
};
exports.configEdit = async (req, res) => {
  await configService.update('ITBIS', req.body.value);
  req.flash('success', 'Configuración actualizada.');
  res.redirect('/admin/config');
};

// ---------------- Administradores ----------------
exports.admins = async (req, res) => {
  const admins = await User.find({ role: ROLES.ADMIN }).sort({ isDefault: -1, createdAt: 1 }).lean();
  admins.forEach((a) => { a.isSelf = String(a._id) === String(req.user._id); a.locked = a.isSelf || a.isDefault; });
  res.render('admin/admins', { title: 'Administradores', admins });
};
exports.adminCreateForm = (req, res) => res.render('admin/admin-form', { title: 'Nuevo administrador', action: '/admin/admins/create' });
exports.adminCreate = async (req, res) => {
  await userService.createAdmin(req.body);
  req.flash('success', 'Administrador creado.');
  res.redirect('/admin/admins');
};
async function editableAdmin(req) {
  const a = isValidId(req.params.id) && await User.findOne({ _id: req.params.id, role: ROLES.ADMIN });
  if (!a) throw new AppError(404, 'Administrador no encontrado.');
  if (String(a._id) === String(req.user._id)) throw new AppError(400, 'No puedes editar ni inactivar tu propio usuario.');
  if (a.isDefault) throw new AppError(400, 'El administrador por defecto no puede ser modificado.');
  return a;
}
exports.adminEditForm = async (req, res) => {
  const admin = await editableAdmin(req);
  res.render('admin/admin-form', { title: 'Editar administrador', admin: admin.toObject(), action: `/admin/admins/${admin._id}/edit`, isEdit: true });
};
exports.adminEdit = async (req, res) => {
  await userService.updateAdmin(req.params.id, req.body, req.user._id);
  req.flash('success', 'Administrador actualizado.');
  res.redirect('/admin/admins');
};
exports.adminStatusConfirm = async (req, res) => {
  const a = await editableAdmin(req);
  res.render('shared/confirm', {
    title: a.isActive ? 'Inactivar administrador' : 'Activar administrador',
    message: `¿Está seguro que desea ${a.isActive ? 'inactivar' : 'activar'} este usuario?`,
    detail: `${a.firstName} ${a.lastName} (@${a.userName})`,
    action: `/admin/admins/${a._id}/status`, cancel: '/admin/admins',
    yes: 'Sí', no: 'No', danger: a.isActive,
  });
};
exports.adminStatus = async (req, res) => {
  const a = await editableAdmin(req);
  await userService.setStatus(a._id, !a.isActive, req.user._id);
  req.flash('success', `Administrador ${a.isActive ? 'inactivado' : 'activado'}.`);
  res.redirect('/admin/admins');
};

// ---------------- Tipos de comercio ----------------
async function getType(req) {
  const t = isValidId(req.params.id) && await CommerceType.findById(req.params.id);
  if (!t) throw new AppError(404, 'Tipo de comercio no encontrado.');
  return t;
}
exports.types = async (req, res) => {
  const [types, counts] = await Promise.all([
    CommerceType.find().sort({ name: 1 }).lean(),
    Commerce.aggregate([{ $group: { _id: '$commerceType', n: { $sum: 1 } } }]),
  ]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  types.forEach((t) => { t.commerceCount = map[String(t._id)] || 0; });
  res.render('admin/types', { title: 'Tipos de comercio', types });
};
exports.typeCreateForm = (req, res) => res.render('admin/type-form', { title: 'Nuevo tipo de comercio', action: '/admin/commerce-types/create' });
exports.typeCreate = async (req, res) => {
  const icon = await fileService.save(req.file);
  await CommerceType.create({ name: req.body.name, description: req.body.description, icon });
  req.flash('success', 'Tipo de comercio creado.');
  res.redirect('/admin/commerce-types');
};
exports.typeEditForm = async (req, res) => {
  const type = await getType(req);
  res.render('admin/type-form', { title: 'Editar tipo de comercio', type: type.toObject(), action: `/admin/commerce-types/${type._id}/edit`, isEdit: true });
};
exports.typeEdit = async (req, res) => {
  const t = await getType(req);
  t.name = req.body.name; t.description = req.body.description;
  t.icon = await fileService.replace(t.icon, req.file);
  await t.save();
  req.flash('success', 'Tipo de comercio actualizado.');
  res.redirect('/admin/commerce-types');
};
exports.typeDeleteConfirm = async (req, res) => {
  const t = await getType(req);
  const n = await Commerce.countDocuments({ commerceType: t._id });
  res.render('shared/confirm', {
    title: 'Eliminar tipo de comercio', message: '¿Está seguro que desea eliminar este tipo de comercio y todos los comercios asociado a este tipo?',
    detail: `${t.name} — ${n} comercio(s) asociado(s) serán eliminados con sus productos, categorías, pedidos y favoritos.`,
    action: `/admin/commerce-types/${t._id}/delete`, cancel: '/admin/commerce-types',
  });
};
exports.typeDelete = async (req, res) => {
  const r = await commerceTypeService.deleteCascade(req.params.id);
  req.flash('success', `Tipo de comercio eliminado junto a ${r.commerces} comercio(s).`);
  res.redirect('/admin/commerce-types');
};
