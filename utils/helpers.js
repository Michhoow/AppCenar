const crypto = require('crypto');
const mongoose = require('mongoose');

const generateToken = () => crypto.randomBytes(32).toString('hex');
const escapeRegex = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isValidId = (id) => mongoose.isValidObjectId(id) && String(new mongoose.Types.ObjectId(id)) === String(id);
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// Fórmula del documento: total = subtotal * (itbis / 100) + subtotal
function calculateTotals(subtotal, itbisPercentage) {
  const s = round2(subtotal);
  const itbisAmount = round2(s * (Number(itbisPercentage) / 100));
  return { subtotal: s, itbisPercentage: Number(itbisPercentage), itbisAmount, total: round2(s + itbisAmount) };
}

/**
 * Paginación, búsqueda, filtros y ordenamiento para los listados de la API.
 * query: req.query  |  opts: { searchFields, sortFields, defaultSort, maxPageSize }
 */
function listParams(query, { searchFields = [], sortFields = ['createdAt'], defaultSort = 'createdAt', defaultDirection = 'desc', maxPageSize = 100 } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = Math.min(maxPageSize, Math.max(1, parseInt(query.pageSize, 10) || 10));
  const sortBy = sortFields.includes(query.sortBy) ? query.sortBy : defaultSort;
  const dir = String(query.sortDirection || defaultDirection).toLowerCase() === 'asc' ? 1 : -1;
  const search = (query.search || '').toString().trim();
  const searchFilter = search && searchFields.length
    ? { $or: searchFields.map((f) => ({ [f]: { $regex: escapeRegex(search), $options: 'i' } })) }
    : {};
  return { page, pageSize, skip: (page - 1) * pageSize, sort: { [sortBy]: dir, _id: dir }, sortBy, sortDirection: dir === 1 ? 'asc' : 'desc', search, searchFilter };
}

function paged(data, totalItems, p) {
  return {
    data,
    page: p.page,
    pageSize: p.pageSize,
    totalItems,
    totalPages: Math.max(1, Math.ceil(totalItems / p.pageSize)),
    sortBy: p.sortBy,
    sortDirection: p.sortDirection,
    search: p.search || undefined,
  };
}

const parseBool = (v) => (v === undefined || v === '' ? undefined : ['true', '1', 'yes'].includes(String(v).toLowerCase()));

module.exports = { generateToken, escapeRegex, isValidId, round2, calculateTotals, listParams, paged, parseBool };
