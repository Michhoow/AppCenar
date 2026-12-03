const router = require('express').Router();
const c = require('../../controllers/web/clientController');
const v = require('../../validators');
const { validateWeb } = require('../../middlewares/validate');
const { single } = require('../../config/multer');

router.get('/', c.home);
router.get('/commerces', c.commerces);
router.post('/favorites/:commerceId/toggle', c.toggleFavorite);

router.get('/commerce/:id', c.catalog);
router.post('/commerce/:id/cart/add/:productId', c.addToCart);
router.post('/commerce/:id/cart/decrease/:productId', c.decreaseCart);
router.post('/commerce/:id/cart/remove/:productId', c.removeFromCart);
router.get('/commerce/:id/checkout', c.checkout);
router.post('/commerce/:id/checkout', c.placeOrder);

router.get('/profile', c.profileForm);
router.post('/profile', single('profileImage'), v.profilePerson, validateWeb, c.updateProfile);

router.get('/orders', c.orders);
router.get('/orders/:id', c.orderDetail);

router.get('/addresses', c.addresses);
router.get('/addresses/create', c.addressCreateForm);
router.post('/addresses/create', v.address, validateWeb, c.addressCreate);
router.get('/addresses/:id/edit', c.addressEditForm);
router.post('/addresses/:id/edit', v.address, validateWeb, c.addressEdit);
router.get('/addresses/:id/delete', c.addressDeleteConfirm);
router.post('/addresses/:id/delete', c.addressDelete);

router.get('/favorites', c.favorites);
router.post('/favorites/:commerceId/remove', c.removeFavorite);

module.exports = router;
