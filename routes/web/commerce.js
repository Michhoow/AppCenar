const router = require('express').Router();
const c = require('../../controllers/web/commerceController');
const v = require('../../validators');
const { validateWeb } = require('../../middlewares/validate');
const { single } = require('../../config/multer');

router.get('/', c.home);
router.get('/orders/:id', c.orderDetail);
router.post('/orders/:id/assign', c.assignDelivery);

router.get('/profile', c.profileForm);
router.post('/profile', single('logo'), v.profileCommerce, validateWeb, c.updateProfile);

router.get('/categories', c.categories);
router.get('/categories/create', c.categoryCreateForm);
router.post('/categories/create', v.category, validateWeb, c.categoryCreate);
router.get('/categories/:id/edit', c.categoryEditForm);
router.post('/categories/:id/edit', v.category, validateWeb, c.categoryEdit);
router.get('/categories/:id/delete', c.categoryDeleteConfirm);
router.post('/categories/:id/delete', c.categoryDelete);

router.get('/products', c.products);
router.get('/products/create', c.productCreateForm);
router.post('/products/create', single('image'), v.product({ imageRequired: true }), validateWeb, c.productCreate);
router.get('/products/:id/edit', c.productEditForm);
router.post('/products/:id/edit', single('image'), v.product({ imageRequired: false }), validateWeb, c.productEdit);
router.get('/products/:id/delete', c.productDeleteConfirm);
router.post('/products/:id/delete', c.productDelete);

module.exports = router;
