/**
 * Datos de demostración (tipos de comercio, comercios, productos, cliente y delivery).
 * Uso: npm run seed:demo   — o SEED_DEMO=true para crearlos al iniciar si la base está vacía.
 */
const { CommerceType, Commerce, Category, Product, User, Address } = require('../models');
const { ROLES } = require('../models/Role');
const fileService = require('../services/fileService');

const svg = (inner, bg = '#fdeee9') => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="40" fill="${bg}"/>${inner}</svg>`,
);
const emojiSvg = (emoji, bg) => svg(`<text x="100" y="128" font-size="96" text-anchor="middle" font-family="Apple Color Emoji,Segoe UI Emoji,Noto Color Emoji,sans-serif">${emoji}</text>`, bg);
const logoSvg = (initials, bg, fg = '#fff') => svg(`<text x="100" y="124" font-size="72" font-weight="800" text-anchor="middle" fill="${fg}" font-family="Arial,Helvetica,sans-serif">${initials}</text>`, bg);
const store = (buf, name) => fileService.saveBuffer(buf, 'image/svg+xml', name);

const DEMO = [
  {
    type: { name: 'Restaurantes', description: 'Comida preparada para llevar', emoji: '🍔' },
    commerces: [
      {
        user: 'pizzeria', name: 'Pizzería Don Nino', color: '#c0392b', initials: 'DN', open: '11:00', close: '23:00', phone: '809-555-0101',
        categories: [
          { name: 'Pizzas', description: 'Masa artesanal al horno de piedra', items: [['Pizza Margarita', 'Salsa de tomate, mozzarella y albahaca', 450, '🍕'], ['Pizza Pepperoni', 'Doble pepperoni y queso mozzarella', 520, '🍕'], ['Pizza Hawaiana', 'Jamón y piña caramelizada', 540, '🍍']] },
          { name: 'Bebidas', description: 'Refrescos y jugos naturales', items: [['Refresco 20 oz', 'Coca-Cola, Sprite o Fanta', 80, '🥤'], ['Jugo de chinola', 'Natural, hecho al momento', 120, '🧃']] },
        ],
      },
      {
        user: 'burgerhouse', name: 'Burger House', color: '#d35400', initials: 'BH', open: '12:00', close: '00:00', phone: '809-555-0102',
        categories: [
          { name: 'Hamburguesas', description: 'Carne 100% res a la parrilla', items: [['Clásica', 'Carne, queso cheddar, lechuga y tomate', 390, '🍔'], ['Doble bacon', 'Doble carne, tocineta y salsa de la casa', 560, '🥓']] },
          { name: 'Acompañantes', description: 'Para completar tu combo', items: [['Papas fritas', 'Porción grande con sal de mar', 150, '🍟'], ['Aros de cebolla', 'Crujientes, con salsa ranch', 170, '🧅']] },
        ],
      },
    ],
  },
  {
    type: { name: 'Supermercados', description: 'Compras del hogar y despensa', emoji: '🛒' },
    commerces: [
      {
        user: 'supermercado', name: 'Súper Fresco', color: '#27ae60', initials: 'SF', open: '07:00', close: '22:00', phone: '809-555-0201',
        categories: [
          { name: 'Frutas y vegetales', description: 'Frescos del día', items: [['Guineos (mano)', 'Mano de guineos maduros', 90, '🍌'], ['Aguacate', 'Aguacate criollo grande', 75, '🥑']] },
          { name: 'Despensa', description: 'Básicos del hogar', items: [['Arroz 5 lb', 'Arroz selecto', 210, '🍚'], ['Leche 1 L', 'Leche entera', 85, '🥛']] },
        ],
      },
    ],
  },
  {
    type: { name: 'Farmacias', description: 'Medicamentos y cuidado personal', emoji: '💊' },
    commerces: [
      {
        user: 'farmacia', name: 'Farmacia Salud+', color: '#2980b9', initials: 'S+', open: '08:00', close: '21:00', phone: '809-555-0301',
        categories: [
          { name: 'Cuidado personal', description: 'Higiene y cuidado diario', items: [['Protector solar', 'FPS 50, 120 ml', 650, '🧴'], ['Cepillo dental', 'Cerdas suaves', 120, '🪥']] },
        ],
      },
    ],
  },
  { type: { name: 'Cafeterías', description: 'Café, postres y meriendas', emoji: '☕' }, commerces: [] },
];

async function seedDemo({ onlyIfEmpty = false } = {}) {
  if (onlyIfEmpty && (await CommerceType.exists({}))) return false;
  console.log('[seed-demo] Creando datos de demostración…');

  for (const block of DEMO) {
    let type = await CommerceType.findOne({ name: block.type.name });
    if (!type) type = await CommerceType.create({ name: block.type.name, description: block.type.description, icon: await store(emojiSvg(block.type.emoji, '#fdeee9'), `${block.type.name}.svg`) });

    for (const c of block.commerces) {
      if (await User.exists({ userName: c.user })) continue;
      const user = await User.create({ firstName: c.name, userName: c.user, email: `${c.user}@appcenar.com`, phone: c.phone, password: 'Comercio123!', role: ROLES.COMMERCE, isActive: true });
      const commerce = await Commerce.create({
        user: user._id, name: c.name, phone: c.phone, openingTime: c.open, closingTime: c.close, commerceType: type._id, isActive: true,
        logo: await store(logoSvg(c.initials, c.color), `${c.user}.svg`),
      });
      for (const cat of c.categories) {
        const category = await Category.create({ commerce: commerce._id, name: cat.name, description: cat.description });
        for (const [name, description, price, emoji] of cat.items) {
          await Product.create({ commerce: commerce._id, category: category._id, name, description, price, image: await store(emojiSvg(emoji, '#fff6ef'), `${name}.svg`) });
        }
      }
    }
  }

  if (!(await User.exists({ userName: 'cliente' }))) {
    const client = await User.create({ firstName: 'María', lastName: 'Rodríguez', userName: 'cliente', email: 'cliente@appcenar.com', phone: '829-555-0001', password: 'Cliente123!', role: ROLES.CLIENT, isActive: true });
    await Address.create({ client: client._id, label: 'Casa', street: 'Calle 27 #10', sector: 'Mirador Norte', city: 'Santo Domingo', reference: 'Edificio azul, apto 3B' });
  }
  if (!(await User.exists({ userName: 'delivery' }))) {
    await User.create({ firstName: 'Carlos', lastName: 'Méndez', userName: 'delivery', email: 'delivery@appcenar.com', phone: '849-555-0002', password: 'Delivery123!', role: ROLES.DELIVERY, isActive: true, isAvailable: true });
  }
  console.log('[seed-demo] Listo. Usuarios demo: cliente / Cliente123!, delivery / Delivery123!, pizzeria / Comercio123!');
  return true;
}

module.exports = { seedDemo };

if (require.main === module) {
  (async () => {
    const { connectDB } = require('../config/db');
    const { seedBase } = require('../services/seedService');
    const mongoose = require('mongoose');
    await connectDB();
    await seedBase();
    await seedDemo();
    await mongoose.disconnect();
  })().catch((e) => { console.error(e); process.exit(1); });
}
