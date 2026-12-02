// Mapeo de documentos a respuestas JSON del API (propiedades en inglés)
const env = require('../config/env');

const abs = (req, path) => {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${env.APP_URL || `${req.protocol}://${req.get('host')}`}${path}`;
};
const id = (v) => (v && v._id ? String(v._id) : v ? String(v) : null);

const user = (req, u) => u && ({
  id: id(u), firstName: u.firstName ?? null, lastName: u.lastName ?? null, userName: u.userName, email: u.email,
  phone: u.phone ?? null, role: u.role, isActive: u.isActive, profileImage: abs(req, u.profileImage),
  ...(u.role === 'Admin' ? { cedula: u.cedula ?? null, isDefault: Boolean(u.isDefault) } : {}),
  ...(u.role === 'Delivery' ? { isAvailable: Boolean(u.isAvailable) } : {}),
  createdAt: u.createdAt,
});

const commerceType = (req, t) => t && ({ id: id(t), name: t.name, description: t.description || '', icon: abs(req, t.icon), isActive: t.isActive, createdAt: t.createdAt });

const commerce = (req, c, extra = {}) => c && ({
  id: id(c), userId: id(c.user), name: c.name, description: c.description || '', phone: c.phone, logo: abs(req, c.logo),
  openingTime: c.openingTime, closingTime: c.closingTime,
  commerceTypeId: id(c.commerceType), commerceTypeName: c.commerceType?.name,
  isActive: c.isActive, ...extra,
});

const category = (c, productCount) => c && ({ id: id(c), commerceId: id(c.commerce), name: c.name, description: c.description, ...(productCount !== undefined ? { productCount } : {}), createdAt: c.createdAt });

const product = (req, p) => p && ({
  id: id(p), commerceId: id(p.commerce), categoryId: id(p.category), categoryName: p.category?.name,
  name: p.name, description: p.description, price: p.price, image: abs(req, p.image), isActive: p.isActive, createdAt: p.createdAt,
});

const address = (a) => a && ({ id: id(a), label: a.label, street: a.street, sector: a.sector, city: a.city, reference: a.reference, createdAt: a.createdAt });

const orderSummary = (req, o) => ({
  id: id(o), status: o.status,
  commerceId: id(o.commerce), commerceName: o.commerce?.name, commerceLogo: abs(req, o.commerce?.logo),
  total: o.total, productCount: (o.items || []).reduce((a, i) => a + i.quantity, 0), createdAt: o.createdAt,
});

const orderDetail = (req, o, { includeAddress = true } = {}) => ({
  id: id(o), status: o.status,
  commerce: o.commerce?.name ? { id: id(o.commerce), name: o.commerce.name, logo: abs(req, o.commerce.logo), phone: o.commerce.phone } : { id: id(o.commerce) },
  clientId: id(o.client), deliveryId: id(o.delivery),
  addressId: includeAddress ? id(o.address) : undefined,
  deliveryAddress: includeAddress ? (o.deliveryAddress?.label ? { ...o.deliveryAddress } : null) : undefined,
  items: (o.items || []).map((i) => ({ productId: id(i.product), name: i.name, image: abs(req, i.image), price: i.price, quantity: i.quantity, lineTotal: Math.round(i.price * i.quantity * 100) / 100 })),
  subtotal: o.subtotal, itbisPercentage: o.itbisPercentage, itbisAmount: o.itbisAmount, total: o.total,
  createdAt: o.createdAt, assignedAt: o.assignedAt, completedAt: o.completedAt,
});

const configuration = (c) => c && ({ key: c.key, value: c.value, type: c.type, description: c.description, updatedAt: c.updatedAt });

module.exports = { abs, user, commerceType, commerce, category, product, address, orderSummary, orderDetail, configuration };
