const path = require('path');
const express = require('express');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const flash = require('connect-flash');
const { engine } = require('express-handlebars');
const mongoose = require('mongoose');

const env = require('./config/env');
const helpers = require('./utils/hbsHelpers');
const { loadSessionUser } = require('./middlewares/webAuth');
const { apiNotFound, apiErrorHandler, webNotFound, webErrorHandler } = require('./middlewares/errorHandlers');

function createApp({ sessionStore } = {}) {
  const app = express();
  app.set('trust proxy', 1); // Railway está detrás de un proxy

  // ---------- Vistas: Handlebars con layout base views/layouts/layout.hbs ----------
  app.engine('hbs', engine({
    extname: '.hbs',
    defaultLayout: 'layout',
    layoutsDir: path.join(__dirname, 'views/layouts'),
    partialsDir: path.join(__dirname, 'views/partials'),
    helpers,
  }));
  app.set('view engine', 'hbs');
  app.set('views', path.join(__dirname, 'views'));

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  const staticOpts = { maxAge: env.isProduction ? '7d' : 0 };
  app.use(express.static(path.join(__dirname, 'public'), staticOpts));
  // Bootstrap servido localmente desde node_modules (no depende de un CDN)
  app.use('/vendor/bootstrap', express.static(path.join(__dirname, 'node_modules/bootstrap/dist'), staticOpts));
  app.use('/vendor/bootstrap-icons', express.static(path.join(__dirname, 'node_modules/bootstrap-icons/font'), staticOpts));

  app.get('/health', (req, res) => res.json({ status: 'ok', env: env.NODE_ENV, db: mongoose.connection.readyState === 1 ? 'up' : 'down' }));

  // Archivos subidos (persisten en MongoDB)
  app.use('/files', require('./routes/files'));

  // ---------- API REST (JWT, sin sesión) ----------
  app.use('/api-docs', require('./routes/api/docs'));
  app.use('/api', require('./routes/api'));
  app.use('/api', apiNotFound);
  app.use('/api', apiErrorHandler);

  // ---------- Aplicación web (sesión) ----------
  app.use(session({
    name: 'appcenar.sid',
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: sessionStore || MongoStore.create({ client: mongoose.connection.getClient(), collectionName: 'sessions', ttl: 60 * 60 * 8 }),
    cookie: { httpOnly: true, sameSite: 'lax', secure: env.isProduction, maxAge: 1000 * 60 * 60 * 8 },
  }));
  app.use(flash());
  app.use(loadSessionUser);
  app.use((req, res, next) => {
    res.locals.appName = env.APP_NAME;
    res.locals.currentPath = req.path;
    res.locals.success = req.flash('success');
    res.locals.error = req.flash('error');
    res.locals.errors = req.flash('errors');
    const old = req.flash('old')[0];
    res.locals.old = old ? JSON.parse(old) : null;
    next();
  });

  app.use('/', require('./routes/web'));
  app.use(webNotFound);
  app.use(webErrorHandler);
  return app;
}

module.exports = { createApp };
