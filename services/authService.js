const { User, Commerce, CommerceType } = require('../models');
const { ROLES } = require('../models/Role');
const AppError = require('../utils/AppError');
const { generateToken, isValidId } = require('../utils/helpers');
const fileService = require('./fileService');
const emailService = require('./emailService');

const ACTIVATION_HOURS = 48;
const RESET_HOURS = 1;
const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000);

function findByIdentifier(identifier) {
  const v = String(identifier || '').trim().toLowerCase();
  return User.findOne({ $or: [{ userName: v }, { email: v }] });
}

async function login(identifier, password) {
  const user = await findByIdentifier(identifier);
  if (!user || !(await user.comparePassword(password))) throw new AppError(401, 'Usuario/correo o contraseña incorrectos.');
  if (!user.isActive) {
    throw new AppError(401, 'Tu cuenta está inactiva. Revisa tu correo para activarla o contacta a un administrador.', { inactive: true });
  }
  return user;
}

async function ensureUnique(userName, email, excludeId) {
  const or = [];
  if (userName) or.push({ userName: String(userName).trim().toLowerCase() });
  if (email) or.push({ email: String(email).trim().toLowerCase() });
  if (!or.length) return;
  const filter = { $or: or };
  if (excludeId) filter._id = { $ne: excludeId };
  const existing = await User.findOne(filter).lean();
  if (!existing) return;
  const field = existing.userName === String(userName || '').trim().toLowerCase() ? 'nombre de usuario' : 'correo';
  throw new AppError(409, `El ${field} ya está registrado en el sistema.`);
}

/** Registro de Client o Delivery */
async function registerUser(data, file, baseUrl) {
  const role = data.role === ROLES.DELIVERY ? ROLES.DELIVERY : ROLES.CLIENT;
  await ensureUnique(data.userName, data.email);
  const profileImage = await fileService.save(file);
  try {
    const user = await User.create({
      firstName: data.firstName, lastName: data.lastName, phone: data.phone,
      userName: data.userName, email: data.email, password: data.password,
      role, profileImage, isActive: false, isAvailable: true,
      activationToken: generateToken(), activationTokenExpires: hoursFromNow(ACTIVATION_HOURS),
    });
    emailService.sendActivation(user, baseUrl).catch(() => {}); // no bloquea la respuesta
    return user;
  } catch (err) {
    await fileService.remove(profileImage);
    if (err.code === 11000) throw new AppError(409, 'El nombre de usuario o correo ya existe.');
    throw err;
  }
}

/** Registro de Commerce: crea el User base + el perfil Commerce relacionado */
async function registerCommerce(data, file, baseUrl) {
  if (!isValidId(data.commerceTypeId) || !(await CommerceType.exists({ _id: data.commerceTypeId }))) {
    throw new AppError(400, 'El tipo de comercio seleccionado no existe.');
  }
  await ensureUnique(data.userName, data.email);
  const logo = await fileService.save(file);
  let user;
  try {
    user = await User.create({
      firstName: data.name, userName: data.userName, email: data.email, phone: data.phone,
      password: data.password, role: ROLES.COMMERCE, isActive: false,
      activationToken: generateToken(), activationTokenExpires: hoursFromNow(ACTIVATION_HOURS),
    });
    const commerce = await Commerce.create({
      user: user._id, name: data.name, description: data.description || '', phone: data.phone, logo,
      openingTime: data.openingTime, closingTime: data.closingTime, commerceType: data.commerceTypeId, isActive: false,
    });
    emailService.sendActivation(user, baseUrl).catch(() => {});
    return { user, commerce };
  } catch (err) {
    if (user) await User.deleteOne({ _id: user._id });
    await fileService.remove(logo);
    if (err.code === 11000) throw new AppError(409, 'El nombre de usuario o correo ya existe.');
    throw err;
  }
}

async function confirmEmail(token) {
  if (!token) throw new AppError(400, 'El token es requerido.');
  const user = await User.findOne({ activationToken: token });
  if (!user) throw new AppError(404, 'El enlace de activación no existe o ya fue utilizado.');
  if (user.activationTokenExpires && user.activationTokenExpires < new Date()) {
    throw new AppError(400, 'El enlace de activación expiró. Contacta a un administrador.');
  }
  user.isActive = true;
  user.activationToken = undefined;          // el token no puede reutilizarse
  user.activationTokenExpires = undefined;
  await user.save();
  if (user.role === ROLES.COMMERCE) await Commerce.updateOne({ user: user._id }, { isActive: true });
  return user;
}

async function forgotPassword(identifier, baseUrl) {
  const user = await findByIdentifier(identifier);
  if (!user) return null; // no se revela si el usuario existe
  user.resetToken = generateToken();
  user.resetTokenExpires = hoursFromNow(RESET_HOURS);
  await user.save();
  emailService.sendPasswordReset(user, baseUrl).catch(() => {});
  return user;
}

async function findValidResetUser(token) {
  if (!token) return null;
  return User.findOne({ resetToken: token, resetTokenExpires: { $gt: new Date() } });
}

async function resetPassword(token, password) {
  const user = await findValidResetUser(token);
  if (!user) throw new AppError(400, 'El enlace para restablecer la contraseña es inválido o expiró.');
  if (await user.comparePassword(password)) throw new AppError(400, 'La nueva contraseña no puede ser igual a la anterior.');
  user.password = password;
  user.resetToken = undefined;               // se invalida el token
  user.resetTokenExpires = undefined;
  await user.save();
  return user;
}

module.exports = { findByIdentifier, login, ensureUnique, registerUser, registerCommerce, confirmEmail, forgotPassword, findValidResetUser, resetPassword };
