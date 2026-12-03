const router = require('express').Router();
const { redirectIfAuthenticated, isAuthenticated, hasRole } = require('../../middlewares/webAuth');
const { ROLES } = require('../../models/Role');
const auth = require('../../controllers/web/authController');
const v = require('../../validators');
const { validateWeb } = require('../../middlewares/validate');
const { single } = require('../../config/multer');

// ---------- Públicas ----------
router.get('/', auth.root);
router.get('/login', redirectIfAuthenticated, auth.loginForm);
router.post('/login', redirectIfAuthenticated, v.login, validateWeb, auth.login);
router.get('/register', redirectIfAuthenticated, auth.registerForm);
router.post('/register', redirectIfAuthenticated, single('profileImage'), v.registerUser({ withRole: true }), validateWeb, auth.register);
router.get('/register/success', redirectIfAuthenticated, auth.registered);
router.get('/register-commerce', redirectIfAuthenticated, auth.registerCommerceForm);
router.post('/register-commerce', redirectIfAuthenticated, single('logo'), v.registerCommerce, validateWeb, auth.registerCommerce);
router.get('/activate/:token', auth.activate);
router.get('/forgot-password', redirectIfAuthenticated, auth.forgotForm);
router.post('/forgot-password', redirectIfAuthenticated, v.forgotPassword, validateWeb, auth.forgot);
router.get('/reset-password/:token', auth.resetForm);
router.post('/reset-password/:token', v.resetPassword(), validateWeb, auth.reset);
router.post('/logout', isAuthenticated, auth.logout);
router.get('/logout', isAuthenticated, auth.logout);

// ---------- Protegidas por rol (validación de sesión en cada solicitud) ----------
router.use('/client', hasRole(ROLES.CLIENT), require('./client'));
router.use('/commerce', hasRole(ROLES.COMMERCE), require('./commerce'));
router.use('/delivery', hasRole(ROLES.DELIVERY), require('./delivery'));
router.use('/admin', hasRole(ROLES.ADMIN), require('./admin'));

module.exports = router;
