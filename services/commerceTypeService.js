const { CommerceType, Commerce, Category, Product, Order, Favorite, User } = require('../models');
const { ORDER_STATUS } = require('../models/Order');
const AppError = require('../utils/AppError');
const fileService = require('./fileService');

/**
 * Hard delete en cascada: tipo de comercio → comercios (y sus usuarios) →
 * categorías, productos, pedidos y favoritos relacionados.
 */
async function deleteCascade(typeId) {
  const type = await CommerceType.findById(typeId);
  if (!type) throw new AppError(404, 'Tipo de comercio no encontrado.');

  const commerces = await Commerce.find({ commerceType: type._id });
  const commerceIds = commerces.map((c) => c._id);
  const userIds = commerces.map((c) => c.user);

  // Liberar deliveries que tenían pedidos en proceso de estos comercios
  const busyDeliveries = await Order.distinct('delivery', { commerce: { $in: commerceIds }, status: ORDER_STATUS.IN_PROGRESS });
  if (busyDeliveries.length) await User.updateMany({ _id: { $in: busyDeliveries } }, { isAvailable: true });

  const products = await Product.find({ commerce: { $in: commerceIds } }, 'image').lean();
  await fileService.removeMany([...products.map((p) => p.image), ...commerces.map((c) => c.logo), type.icon]);

  const [p, c, o, f] = await Promise.all([
    Product.deleteMany({ commerce: { $in: commerceIds } }),
    Category.deleteMany({ commerce: { $in: commerceIds } }),
    Order.deleteMany({ commerce: { $in: commerceIds } }),
    Favorite.deleteMany({ commerce: { $in: commerceIds } }),
  ]);
  await Commerce.deleteMany({ _id: { $in: commerceIds } });
  await User.deleteMany({ _id: { $in: userIds } });
  await type.deleteOne();

  return { commerces: commerceIds.length, products: p.deletedCount, categories: c.deletedCount, orders: o.deletedCount, favorites: f.deletedCount };
}

module.exports = { deleteCascade };
