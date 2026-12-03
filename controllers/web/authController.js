const authService = require('../../services/authService');
const { CommerceType } = require('../../models');
const { homeFor } = require('../../middlewares/webAuth');
const { baseUrl } = require('../../utils/web');
const AppError = require('../../utils/AppError');

exports.root = (req, res) => res.redirect(req.user ? homeFor(req.user.role) : '/login');

exports.loginForm = (req, res) => res.render('auth/login', { title: 'Iniciar sesión', layoutAuth: true });

exports.login = async (req, res) => {
  try {
    const user = await authService.login(req.body.userNameOrEmail, req.body.password);
    req.session.regenerate(() => {
      req.session.userId = String(user._id);
      req.session.role = user.role;
      req.session.save(() => res.redirect(homeFor(user.role)));
    });
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    req.flash('error', err.message);
    req.flash('old', JSON.stringify({ userNameOrEmail: req.body.userNameOrEmail }));
    res.redirect('/login');
  }
};

exports.logout = (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('appcenar.sid');
    res.redirect('/login');
  });
};

exports.registerForm = (req, res) => res.render('auth/register', { title: 'Registro de cliente o delivery', layoutAuth: true });

exports.register = async (req, res) => {
  const user = await authService.registerUser(req.body, req.file, baseUrl(req));
  req.session.registered = { email: user.email, kind: user.role === 'Delivery' ? 'delivery' : 'cliente' };
  res.redirect('/register/success');
};

// Pantalla de confirmación después de registrarse (cliente, delivery o comercio)
exports.registered = (req, res) => {
  const info = req.session.registered;
  if (!info) return res.redirect('/login');
  delete req.session.registered;
  res.render('auth/registered', { title: 'Cuenta creada', layoutAuth: true, info });
};

exports.registerCommerceForm = async (req, res) => {
  const types = await CommerceType.find({ isActive: true }).sort({ name: 1 }).lean();
  res.render('auth/register-commerce', { title: 'Registro de comercio', layoutAuth: true, types });
};

exports.registerCommerce = async (req, res) => {
  const { user } = await authService.registerCommerce(req.body, req.file, baseUrl(req));
  req.session.registered = { email: user.email, kind: 'comercio' };
  res.redirect('/register/success');
};

exports.activate = async (req, res) => {
  try {
    await authService.confirmEmail(req.params.token);
    req.flash('success', '¡Cuenta activada! Ya puedes iniciar sesión.');
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect('/login');
};

exports.forgotForm = (req, res) => res.render('auth/forgot-password', { title: 'Restablecer contraseña', layoutAuth: true });

exports.forgot = async (req, res) => {
  const user = await authService.forgotPassword(req.body.userNameOrEmail, baseUrl(req));
  if (!user) {
    req.flash('error', 'No existe ningún usuario con ese nombre de usuario o correo.');
    req.flash('old', JSON.stringify({ userNameOrEmail: req.body.userNameOrEmail }));
    return res.redirect('/forgot-password');
  }
  req.flash('success', 'Te enviamos un correo con el enlace para cambiar tu contraseña.');
  res.redirect('/login');
};

exports.resetForm = async (req, res) => {
  const user = await authService.findValidResetUser(req.params.token);
  if (!user) {
    req.flash('error', 'El enlace para restablecer la contraseña es inválido o expiró.');
    return res.redirect('/forgot-password');
  }
  res.render('auth/reset-password', { title: 'Nueva contraseña', layoutAuth: true, token: req.params.token });
};

exports.reset = async (req, res) => {
  try {
    await authService.resetPassword(req.params.token, req.body.password);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    req.flash('error', err.message);
    return res.redirect(`/reset-password/${req.params.token}`);
  }
  req.flash('success', 'Tu contraseña fue cambiada. Inicia sesión con la nueva contraseña.');
  res.redirect('/login');
};
