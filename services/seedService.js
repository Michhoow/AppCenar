const { Role, User } = require('../models');
const { ROLES } = require('../models/Role');
const env = require('../config/env');
const configService = require('./configService');

/** Datos base obligatorios: roles, admin por defecto (no modificable) y configuración ITBIS */
async function seedBase() {
  const descriptions = { Admin: 'Administrador del sistema', Client: 'Cliente', Delivery: 'Repartidor', Commerce: 'Comercio' };
  for (const name of Object.values(ROLES)) {
    await Role.updateOne({ name }, { $setOnInsert: { name, description: descriptions[name] } }, { upsert: true });
  }
  if (!(await User.exists({ isDefault: true }))) {
    await User.create({
      firstName: 'Administrador', lastName: 'Principal', cedula: '000-0000000-0',
      userName: env.DEFAULT_ADMIN_USERNAME, email: env.DEFAULT_ADMIN_EMAIL, password: env.DEFAULT_ADMIN_PASSWORD,
      role: ROLES.ADMIN, isActive: true, isDefault: true, phone: '809-000-0000',
    });
    console.log(`[seed] Admin por defecto creado → usuario: ${env.DEFAULT_ADMIN_USERNAME}`);
  }
  await configService.ensureDefaults();
}

module.exports = { seedBase };
