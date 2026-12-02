const { User, Commerce } = require('../models');
const { ROLES } = require('../models/Role');
const AppError = require('../utils/AppError');
const { isValidId } = require('../utils/helpers');
const authService = require('./authService');

/** Activar / inactivar usuarios (reglas del admin) */
async function setStatus(targetId, isActive, actingAdminId) {
  if (!isValidId(targetId)) throw new AppError(404, 'Usuario no encontrado.');
  const user = await User.findById(targetId);
  if (!user) throw new AppError(404, 'Usuario no encontrado.');
  if (String(user._id) === String(actingAdminId)) throw new AppError(400, 'No puedes cambiar el estado de tu propio usuario.');
  if (user.isDefault) throw new AppError(400, 'El administrador por defecto no puede ser modificado.');
  user.isActive = Boolean(isActive);
  if (user.isActive) { user.activationToken = undefined; user.activationTokenExpires = undefined; }
  await user.save();
  if (user.role === ROLES.COMMERCE) await Commerce.updateOne({ user: user._id }, { isActive: user.isActive });
  return user;
}

async function createAdmin(data) {
  await authService.ensureUnique(data.userName, data.email);
  return User.create({
    firstName: data.firstName, lastName: data.lastName, cedula: data.cedula, phone: data.phone,
    email: data.email, userName: data.userName, password: data.password,
    role: ROLES.ADMIN, isActive: true,
  });
}

async function updateAdmin(targetId, data, actingAdminId) {
  if (!isValidId(targetId)) throw new AppError(404, 'Administrador no encontrado.');
  const admin = await User.findOne({ _id: targetId, role: ROLES.ADMIN });
  if (!admin) throw new AppError(404, 'Administrador no encontrado.');
  if (String(admin._id) === String(actingAdminId)) throw new AppError(400, 'No puedes editar tu propio usuario.');
  if (admin.isDefault) throw new AppError(400, 'El administrador por defecto no puede ser modificado.');
  await authService.ensureUnique(data.userName, data.email, admin._id);
  for (const f of ['firstName', 'lastName', 'cedula', 'email', 'userName', 'phone']) {
    if (data[f] !== undefined) admin[f] = data[f];
  }
  if (data.password) admin.password = data.password;
  await admin.save();
  return admin;
}

module.exports = { setStatus, createAdmin, updateAdmin };
