const AppError = require('../utils/AppError');
const env = require('../config/env');

function apiNotFound(req, res) {
  res.status(404).json({ message: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
}

function apiErrorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'JSON inválido.' });
  if (err.name === 'CastError') return res.status(404).json({ message: 'Recurso no encontrado.' });
  if (err.code === 11000) return res.status(409).json({ message: 'El registro ya existe.' });
  const status = err instanceof AppError ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).json({ message: status === 500 && env.isProduction ? 'Error interno del servidor.' : err.message, ...(err.details ? { details: err.details } : {}) });
}

function webNotFound(req, res) {
  res.status(404).render('errors/error', { title: 'No encontrado', status: 404, message: 'La página que buscas no existe.', back: res.locals.homeUrl || '/login' });
}

/** Errores de negocio en la web: se notifican con flash y se vuelve atrás */
function webErrorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof AppError && err.status < 500) {
    req.flash('error', err.message);
    if (req.method === 'POST' && req.body && Object.keys(req.body).length) {
      const old = { ...req.body }; delete old.password; delete old.confirmPassword;
      req.flash('old', JSON.stringify(old));
    }
    // Los formularios usan la misma ruta para GET y POST (…/create, …/edit, /profile, /register…)
    const formRoute = req.method === 'POST' && /\/(create|edit|profile|register|register-commerce|config\/edit)$/.test(req.path);
    const back = formRoute ? req.originalUrl : (req.get('Referrer') || res.locals.homeUrl || '/login');
    return res.redirect(back);
  }
  if (err.name === 'CastError') return webNotFound(req, res);
  console.error(err);
  res.status(500).render('errors/error', { title: 'Error', status: 500, message: env.isProduction ? 'Ocurrió un error inesperado.' : err.message, back: res.locals.homeUrl || '/login' });
}

module.exports = { apiNotFound, apiErrorHandler, webNotFound, webErrorHandler };
