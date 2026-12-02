const { validationResult } = require('express-validator');

const SENSITIVE = ['password', 'confirmPassword'];

/** Web: si hay errores, se guardan en flash junto a los valores escritos y se vuelve al formulario */
function validateWeb(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const messages = [...new Set(result.array().map((e) => e.msg))];
  const old = { ...req.body };
  SENSITIVE.forEach((k) => delete old[k]);
  req.flash('errors', messages);
  req.flash('old', JSON.stringify(old));
  res.redirect(req.originalUrl);
}

/** API: 400 con el detalle de cada campo */
function validateApi(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  res.status(400).json({
    message: 'Error de validación.',
    errors: result.array().map((e) => ({ field: e.path, message: e.msg })),
  });
}

module.exports = { validateWeb, validateApi };
