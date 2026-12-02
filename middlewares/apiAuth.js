const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User, Commerce } = require('../models');
const { ROLES } = require('../models/Role');

function signToken(user) {
  const token = jwt.sign({ sub: String(user._id), role: user.role, userName: user.userName }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
  const { exp } = jwt.decode(token);
  return { token, expiresAt: new Date(exp * 1000).toISOString() };
}

/** Authorization: Bearer <token>  →  401 si falta, es inválido, expiró o el usuario está inactivo */
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ message: 'Token no proporcionado.' });
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ message: err.name === 'TokenExpiredError' ? 'El token expiró.' : 'Token inválido.' });
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) return res.status(401).json({ message: 'Usuario no autorizado o inactivo.' });
  req.user = user;
  if (user.role === ROLES.COMMERCE) req.commerce = await Commerce.findOne({ user: user._id });
  next();
}

/** 403 si el rol no tiene permiso */
const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) return res.status(403).json({ message: 'No tienes permisos para este recurso.' });
  if (req.user.role === ROLES.COMMERCE && !req.commerce) return res.status(403).json({ message: 'El usuario no tiene un comercio asociado.' });
  next();
};

module.exports = { signToken, authenticate, authorize };
