const router = require('express').Router();
const c = require('../../controllers/web/deliveryController');
const v = require('../../validators');
const { validateWeb } = require('../../middlewares/validate');
const { single } = require('../../config/multer');

router.get('/', c.home);
router.get('/orders/:id', c.orderDetail);
router.post('/orders/:id/complete', c.complete);
router.get('/profile', c.profileForm);
router.post('/profile', single('profileImage'), v.profilePerson, validateWeb, c.updateProfile);

module.exports = router;
