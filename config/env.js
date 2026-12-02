// Carga las variables de entorno según NODE_ENV (development | qa | production)
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const NODE_ENV = process.env.NODE_ENV || 'development';
const root = path.join(__dirname, '..');

// .env.<entorno> tiene prioridad; .env sirve como respaldo / secretos locales
for (const file of [`.env.${NODE_ENV}`, '.env']) {
  const full = path.join(root, file);
  if (fs.existsSync(full)) dotenv.config({ path: full, quiet: true });
}

const env = {
  NODE_ENV,
  PORT: Number(process.env.PORT) || 3000,
  APP_NAME: process.env.APP_NAME || 'AppCenar',
  // URL pública de la app, usada en los enlaces de los correos
  APP_URL: (process.env.APP_URL || process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` || '').replace(/\/$/, ''),
  MONGO_URI: process.env.MONGO_URI || process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/appcenar_dev',
  SESSION_SECRET: process.env.SESSION_SECRET || 'appcenar-session-secret',
  JWT_SECRET: process.env.JWT_SECRET || 'appcenar-jwt-secret',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '8h',

  DEFAULT_ADMIN_USERNAME: process.env.DEFAULT_ADMIN_USERNAME || 'admin',
  DEFAULT_ADMIN_EMAIL: process.env.DEFAULT_ADMIN_EMAIL || 'admin@appcenar.com',
  DEFAULT_ADMIN_PASSWORD: process.env.DEFAULT_ADMIN_PASSWORD || 'Admin123!',
  DEFAULT_ITBIS: process.env.DEFAULT_ITBIS || '18',
  SEED_DEMO: process.env.SEED_DEMO === 'true',

  // Correo: smtp | brevo | console
  MAIL_PROVIDER: process.env.MAIL_PROVIDER || (process.env.SMTP_HOST ? 'smtp' : 'console'),
  MAIL_FROM: process.env.MAIL_FROM || 'AppCenar <no-reply@appcenar.com>',
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_SECURE: process.env.SMTP_SECURE === 'true',
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  BREVO_API_KEY: process.env.BREVO_API_KEY,

  MAX_UPLOAD_MB: Number(process.env.MAX_UPLOAD_MB) || 3,
};

env.isProduction = NODE_ENV === 'production';
module.exports = env;
