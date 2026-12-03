const { Order, Commerce, User, Product } = require('../models');
const { ROLES } = require('../models/Role');

async function getMetrics() {
  // Inicio del día en República Dominicana (UTC-4, sin horario de verano), aunque el servidor esté en UTC
  const RD_OFFSET_MS = 4 * 3600 * 1000;
  const rdNow = new Date(Date.now() - RD_OFFSET_MS);
  const start = new Date(Date.UTC(rdNow.getUTCFullYear(), rdNow.getUTCMonth(), rdNow.getUTCDate()) + RD_OFFSET_MS);
  const count = (role, isActive) => User.countDocuments({ role, isActive });
  const [total, today, cA, cI, clA, clI, dA, dI, products] = await Promise.all([
    Order.countDocuments(),
    Order.countDocuments({ createdAt: { $gte: start } }),
    Commerce.countDocuments({ isActive: true }),
    Commerce.countDocuments({ isActive: false }),
    count(ROLES.CLIENT, true), count(ROLES.CLIENT, false),
    count(ROLES.DELIVERY, true), count(ROLES.DELIVERY, false),
    Product.countDocuments(),
  ]);
  return {
    orders: { total, today },
    commerces: { active: cA, inactive: cI },
    clients: { active: clA, inactive: clI },
    deliveries: { active: dA, inactive: dI },
    products: { total: products },
  };
}

module.exports = { getMetrics };
