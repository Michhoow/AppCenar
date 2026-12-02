const { Configuration } = require('../models');
const AppError = require('../utils/AppError');
const env = require('../config/env');

const DEFAULTS = [
  { key: 'ITBIS', value: env.DEFAULT_ITBIS, type: 'number', description: 'Porcentaje de ITBIS aplicado al subtotal de los pedidos', min: 0, max: 100 },
];

async function ensureDefaults() {
  for (const d of DEFAULTS) {
    await Configuration.updateOne({ key: d.key }, { $setOnInsert: d }, { upsert: true });
  }
}

async function getItbis() {
  const c = await Configuration.findOne({ key: 'ITBIS' }).lean();
  const n = Number(c?.value);
  return Number.isFinite(n) ? n : Number(env.DEFAULT_ITBIS);
}

const list = () => Configuration.find().sort({ key: 1 });

async function getByKey(key) {
  const c = await Configuration.findOne({ key: String(key).toUpperCase() });
  if (!c) throw new AppError(404, `La configuración ${key} no existe.`);
  return c;
}

async function update(key, value) {
  const c = await getByKey(key);
  const raw = String(value ?? '').trim();
  if (!raw) throw new AppError(400, 'El valor es requerido.');
  if (c.type === 'number') {
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new AppError(400, 'El valor debe ser numérico.');
    if (c.min != null && n < c.min) throw new AppError(400, `El valor mínimo es ${c.min}.`);
    if (c.max != null && n > c.max) throw new AppError(400, `El valor máximo es ${c.max}.`);
    c.value = String(n);
  } else if (c.type === 'boolean') {
    if (!['true', 'false'].includes(raw.toLowerCase())) throw new AppError(400, 'El valor debe ser true o false.');
    c.value = raw.toLowerCase();
  } else c.value = raw;
  await c.save();
  return c;
}

module.exports = { ensureDefaults, getItbis, list, getByKey, update };
