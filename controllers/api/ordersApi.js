const { Order, Commerce } = require('../../models');
const orderService = require('../../services/orderService');
const AppError = require('../../utils/AppError');
const { listParams, paged, isValidId, escapeRegex } = require('../../utils/helpers');
const dto = require('../../utils/dto');

const STATUSES = ['Pending', 'InProgress', 'Completed'];

async function list(req, res, baseFilter) {
  const p = listParams(req.query, { sortFields: ['createdAt', 'total', 'status'], defaultSort: 'createdAt', defaultDirection: 'desc' });
  const filter = { ...baseFilter };
  if (req.query.status) {
    if (!STATUSES.includes(req.query.status)) throw new AppError(400, `status debe ser uno de: ${STATUSES.join(', ')}.`);
    filter.status = req.query.status;
  }
  if (req.query.commerceId) filter.commerce = req.query.commerceId;
  // Rango de fechas (YYYY-MM-DD, hora de RD)
  if (req.query.fromDate || req.query.toDate) {
    filter.createdAt = {};
    if (req.query.fromDate) filter.createdAt.$gte = new Date(`${req.query.fromDate.slice(0, 10)}T00:00:00-04:00`);
    if (req.query.toDate) filter.createdAt.$lte = new Date(`${req.query.toDate.slice(0, 10)}T23:59:59.999-04:00`);
  }
  // Búsqueda por nombre del comercio o de un producto del pedido
  if (p.search) {
    const rx = { $regex: escapeRegex(p.search), $options: 'i' };
    const commerceIds = await Commerce.find({ name: rx }).distinct('_id');
    filter.$or = [{ 'items.name': rx }, { commerce: { $in: commerceIds } }];
  }
  const [items, total] = await Promise.all([
    Order.find(filter).populate('commerce', 'name logo').sort(p.sort).skip(p.skip).limit(p.pageSize),
    Order.countDocuments(filter),
  ]);
  res.json(paged(items.map((o) => dto.orderSummary(req, o)), total, p));
}

async function detail(filter) {
  if (!isValidId(filter._id)) throw new AppError(404, 'Pedido no encontrado.');
  const order = await orderService.findOrderFor(filter);
  if (!order) throw new AppError(404, 'Pedido no encontrado.');
  return order;
}

// ---------- Client ----------
exports.create = async (req, res) => {
  const order = await orderService.createOrder(req.user._id, req.body.addressId, req.body.items);
  res.status(201).json({
    id: String(order._id), status: order.status, commerceId: String(order.commerce), clientId: String(order.client), addressId: String(order.address),
    items: order.items.map((i) => ({ productId: String(i.product), name: i.name, price: i.price, quantity: i.quantity })),
    subtotal: order.subtotal, itbisPercentage: order.itbisPercentage, itbisAmount: order.itbisAmount, total: order.total, createdAt: order.createdAt,
  });
};
exports.myOrders = (req, res) => list(req, res, { client: req.user._id });
exports.myOrderDetail = async (req, res) => {
  const o = await detail({ _id: req.params.id, client: req.user._id });
  res.json(dto.orderDetail(req, o));
};

// ---------- Commerce ----------
exports.commerceOrders = (req, res) => list(req, res, { commerce: req.commerce._id });
exports.commerceOrderDetail = async (req, res) => {
  const o = await detail({ _id: req.params.id, commerce: req.commerce._id });
  res.json({ ...dto.orderDetail(req, o), canAssignDelivery: o.status === 'Pending',
    delivery: o.delivery ? { id: String(o.delivery._id), firstName: o.delivery.firstName, lastName: o.delivery.lastName, phone: o.delivery.phone } : null });
};
exports.assignDelivery = async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Pedido no encontrado.');
  // Si el pedido existe pero es de otro comercio → 403
  const exists = await Order.findById(req.params.id, 'commerce').lean();
  if (!exists) throw new AppError(404, 'Pedido no encontrado.');
  if (String(exists.commerce) !== String(req.commerce._id)) return res.status(403).json({ message: 'Solo el comercio dueño del pedido puede asignar un delivery.' });
  const { order, delivery } = await orderService.assignDelivery(req.params.id, req.commerce._id);
  res.json({ message: 'Delivery asignado.', id: String(order._id), status: order.status, deliveryId: String(delivery._id), deliveryName: `${delivery.firstName} ${delivery.lastName}`, assignedAt: order.assignedAt });
};

// ---------- Delivery ----------
exports.deliveryOrders = (req, res) => list(req, res, { delivery: req.user._id });
exports.deliveryOrderDetail = async (req, res) => {
  const o = await detail({ _id: req.params.id, delivery: req.user._id });
  const body = dto.orderDetail(req, o, { includeAddress: o.status === 'InProgress' });
  res.json({ ...body, canComplete: o.status === 'InProgress' });
};
exports.complete = async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Pedido no encontrado.');
  const exists = await Order.findById(req.params.id, 'delivery').lean();
  if (!exists) throw new AppError(404, 'Pedido no encontrado.');
  if (String(exists.delivery) !== String(req.user._id)) return res.status(403).json({ message: 'Solo el delivery asignado puede completar el pedido.' });
  const order = await orderService.completeOrder(req.params.id, req.user._id);
  res.json({ message: 'Pedido completado.', id: String(order._id), status: order.status, completedAt: order.completedAt });
};
