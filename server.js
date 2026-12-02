const env = require('./config/env');
const { connectDB } = require('./config/db');
const { seedBase } = require('./services/seedService');

(async () => {
  try {
    await connectDB();
    await seedBase();
    if (env.SEED_DEMO) await require('./scripts/seed-demo').seedDemo({ onlyIfEmpty: true });
    const { createApp } = require('./app');
    const app = createApp();
    app.listen(env.PORT, () => {
      console.log(`[app] ${env.APP_NAME} escuchando en el puerto ${env.PORT} (${env.NODE_ENV})`);
      console.log(`[app] Web: http://localhost:${env.PORT}   ·   Swagger: http://localhost:${env.PORT}/api-docs`);
    });
  } catch (err) {
    console.error('[app] No se pudo iniciar:', err);
    process.exit(1);
  }
})();
