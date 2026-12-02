const authService = require('../../services/authService');
const { signToken } = require('../../middlewares/apiAuth');
const { ROLES } = require('../../models/Role');
const { baseUrl } = require('../../utils/web');
const dto = require('../../utils/dto');

exports.login = async (req, res) => {
  const user = await authService.login(req.body.userNameOrEmail, req.body.password);
  const { token, expiresAt } = signToken(user);
  res.json({ token, expiresAt, user: { id: String(user._id), userName: user.userName, email: user.email, role: user.role } });
};

const registerAs = (role) => async (req, res) => {
  const user = await authService.registerUser({ ...req.body, role }, req.file, baseUrl(req));
  res.status(201).json({ message: 'Usuario registrado. Revisa tu correo para activar la cuenta.', user: dto.user(req, user) });
};
exports.registerClient = registerAs(ROLES.CLIENT);
exports.registerDelivery = registerAs(ROLES.DELIVERY);

exports.registerCommerce = async (req, res) => {
  const { user, commerce } = await authService.registerCommerce(req.body, req.file, baseUrl(req));
  res.status(201).json({ message: 'Comercio registrado. Revisa tu correo para activar la cuenta.', user: dto.user(req, user), commerce: dto.commerce(req, commerce) });
};

exports.confirmEmail = async (req, res) => {
  await authService.confirmEmail(req.body.token);
  res.json({ message: 'Cuenta activada correctamente.' });
};

exports.forgotPassword = async (req, res) => {
  await authService.forgotPassword(req.body.userNameOrEmail, baseUrl(req));
  // Respuesta genérica para no revelar si el usuario existe
  res.json({ message: 'Si el usuario existe, se envió un correo con las instrucciones para restablecer la contraseña.' });
};

exports.resetPassword = async (req, res) => {
  await authService.resetPassword(req.body.token, req.body.password);
  res.json({ message: 'Contraseña actualizada correctamente.' });
};
