const { User, Commerce } = require('../models');
const { ROLES } = require('../models/Role');

const HOME_BY_ROLE = { [ROLES.ADMIN]: '/admin', [ROLES.CLIENT]: '/client', [ROLES.DELIVERY]: '/delivery', [ROLES.COMMERCE]: '/commerce' };
const homeFor = (role) => HOME_BY_ROLE[role] || '/';

/** Valida la sesión en CADA solicitud: recarga el usuario y expulsa si ya no existe o fue inactivado */
async function loadSessionUser(req, res, next) {
  res.locals.currentUser = null;
  if (!req.session?.userId) return next();
  const user = await User.findById(req.session.userId).lean();
  if (!user || !user.isActive) {
    return req.session.regenerate(() => {
      req.flash('error', user ? 'Tu cuenta fue inactivada. Contacta a un administrador.' : 'Tu sesión expiró.');
      next();
    });
  }
  user.id = String(user._id);
  user.fullName = [user.firstName, user.lastName].filter(Boolean).join(' ');
  if (user.role === ROLES.COMMERCE) req.commerce = await Commerce.findOne({ user: user._id }).lean();
  req.user = user;
  res.locals.currentUser = user;
  res.locals.currentCommerce = req.commerce || null;
  res.locals.isAdmin = user.role === ROLES.ADMIN;
  res.locals.isClient = user.role === ROLES.CLIENT;
  res.locals.isDelivery = user.role === ROLES.DELIVERY;
  res.locals.isCommerce = user.role === ROLES.COMMERCE;
  res.locals.homeUrl = homeFor(user.role);
  next();
}

function isAuthenticated(req, res, next) {
  if (req.user) return next();
  req.flash('error', 'Debes iniciar sesión para acceder.');
  res.redirect('/login');
}

/** Si ya hay sesión, no se puede ver login/registro: se envía al home de su rol */
function redirectIfAuthenticated(req, res, next) {
  if (req.user) return res.redirect(homeFor(req.user.role));
  next();
}

const hasRole = (...roles) => (req, res, next) => {
  if (!req.user) { req.flash('error', 'Debes iniciar sesión para acceder.'); return res.redirect('/login'); }
  if (roles.includes(req.user.role)) {
    if (req.user.role === ROLES.COMMERCE && !req.commerce) return res.status(403).render('errors/error', { title: 'Sin perfil', status: 403, message: 'Tu usuario no tiene un comercio asociado.' });
    return next();
  }
  res.status(403).render('errors/error', { title: 'Acceso denegado', status: 403, message: 'No tienes permiso para acceder a esta sección.', back: homeFor(req.user.role) });
};

module.exports = { loadSessionUser, isAuthenticated, redirectIfAuthenticated, hasRole, homeFor };
