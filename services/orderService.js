const { Order, Product, Address, Commerce, User } = require('../models');
const { ORDER_STATUS } = require('../models/Order');
const { ROLES } = require('../models/Role');
const AppError = require('../utils/AppError');
const { isValidId, calculateTotals } = require('../utils/helpers');
const configService = require('./configService');

/**
 * Crea un pedido en estado Pending.
 * items: [{ productId, quantity }]
 */
async function createOrder(clientId, addressId, items) {
  if (!Array.isArray(items) || items.length === 0) throw new AppError(400, 'El pedido debe contener al menos un producto.');
  for (const it of items) {
    if (!isValidId(it.productId)) throw new AppError(400, `Producto inválido: ${it.productId}`);
    if (!Number.isInteger(Number(it.quantity)) || Number(it.quantity) <= 0) throw new AppError(400, 'La cantidad de cada producto debe ser mayor que 0.');
  }
  if (!isValidId(addressId)) throw new AppError(400, 'La dirección es requerida.');

  const address = await Address.findOne({ _id: addressId, client: clientId });
  if (!address) throw new AppError(400, 'La dirección no existe o no pertenece al cliente autenticado.');

  // Agrupar cantidades por producto (si viene repetido)
  const qty = new Map();
  for (const it of items) qty.set(String(it.productId), (qty.get(String(it.productId)) || 0) + Number(it.quantity));

  const products = await Product.find({ _id: { $in: [...qty.keys()] }, isActive: true });
  if (products.length !== qty.size) throw new AppError(404, 'Uno o más productos no existen o no están disponibles.');

  const commerceIds = new Set(products.map((p) => String(p.commerce)));
  if (commerceIds.size > 1) throw new AppError(400, 'Todos los productos del pedido deben pertenecer al mismo comercio.');

  const commerce = await Commerce.findOne({ _id: [...commerceIds][0], isActive: true });
  if (!commerce) throw new AppError(404, 'El comercio no existe o está inactivo.');

  const lines = products.map((p) => ({ product: p._id, name: p.name, image: p.image, price: p.price, quantity: qty.get(String(p._id)) }));
  const subtotal = lines.reduce((acc, l) => acc + l.price * l.quantity, 0);
  const totals = calculateTotals(subtotal, await configService.getItbis());

  return Order.create({
    client: clientId,
    commerce: commerce._id,
    address: address._id,
    deliveryAddress: { label: address.label, street: address.street, sector: address.sector, city: address.city, reference: address.reference },
    items: lines,
    ...totals,
    status: ORDER_STATUS.PENDING,
  });
}

/** Asigna automáticamente el primer delivery activo y disponible */
async function assignDelivery(orderId, commerceId) {
  if (!isValidId(orderId)) throw new AppError(404, 'Pedido no encontrado.');
  const order = await Order.findOne({ _id: orderId, commerce: commerceId });
  if (!order) throw new AppError(404, 'Pedido no encontrado.');
  if (order.status !== ORDER_STATUS.PENDING) throw new AppError(400, 'Solo se puede asignar delivery a pedidos pendientes.');

  // Deliveries con un pedido en proceso no son elegibles (aunque su bandera esté desfasada)
  const busy = await Order.distinct('delivery', { status: ORDER_STATUS.IN_PROGRESS, delivery: { $ne: null } });
  const delivery = await User.findOneAndUpdate(
    { role: ROLES.DELIVERY, isActive: true, isAvailable: true, _id: { $nin: busy } },
    { $set: { isAvailable: false } },
    { sort: { updatedAt: 1 }, returnDocument: 'after' },
  );
  if (!delivery) throw new AppError(409, 'No hay delivery disponible en este momento, intenta más tarde.');

  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: ORDER_STATUS.PENDING },
    { $set: { status: ORDER_STATUS.IN_PROGRESS, delivery: delivery._id, assignedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!updated) {
    await User.updateOne({ _id: delivery._id }, { isAvailable: true }); // revertir
    throw new AppError(409, 'El pedido cambió de estado mientras se asignaba. Recarga la página.');
  }
  return { order: updated, delivery };
}

/** El delivery asignado completa el pedido y queda disponible */
async function completeOrder(orderId, deliveryId) {
  if (!isValidId(orderId)) throw new AppError(404, 'Pedido no encontrado.');
  const order = await Order.findOne({ _id: orderId, delivery: deliveryId });
  if (!order) throw new AppError(404, 'Pedido no encontrado.');
  if (order.status !== ORDER_STATUS.IN_PROGRESS) throw new AppError(400, 'Solo se pueden completar pedidos en proceso.');
  order.status = ORDER_STATUS.COMPLETED;
  order.completedAt = new Date();
  await order.save();
  await User.updateOne({ _id: deliveryId }, { isAvailable: true });
  return order;
}

const populateCommerce = { path: 'commerce', select: 'name logo phone' };

async function findOrderFor(filter) {
  return Order.findOne(filter).populate(populateCommerce).populate('delivery', 'firstName lastName phone').populate('client', 'firstName lastName phone');
}

/** Detalle para el delivery: la dirección solo se muestra mientras está en proceso */
function deliveryView(order) {
  const o = order.toJSON();
  if (order.status !== ORDER_STATUS.IN_PROGRESS) delete o.deliveryAddress;
  delete o.address;
  return o;
}

module.exports = { createOrder, assignDelivery, completeOrder, findOrderFor, deliveryView, populateCommerce };
