const router = require('express').Router();
const c = require('../../controllers/web/adminController');
const v = require('../../validators');
const { validateWeb } = require('../../middlewares/validate');
const { single } = require('../../config/multer');

router.get('/', c.dashboard);
router.get('/clients', c.clients);
router.get('/deliveries', c.deliveries);
router.get('/commerces', c.commerces);
router.post('/users/:id/toggle-status', c.toggleUserStatus);

router.get('/config', c.config);
router.get('/config/edit', c.configEditForm);
router.post('/config/edit', v.configurationValue, validateWeb, c.configEdit);

router.get('/admins', c.admins);
router.get('/admins/create', c.adminCreateForm);
router.post('/admins/create', v.adminCreate(), validateWeb, c.adminCreate);
router.get('/admins/:id/edit', c.adminEditForm);
router.post('/admins/:id/edit', v.adminUpdate(), validateWeb, c.adminEdit);
router.get('/admins/:id/status', c.adminStatusConfirm);
router.post('/admins/:id/status', c.adminStatus);

router.get('/commerce-types', c.types);
router.get('/commerce-types/create', c.typeCreateForm);
router.post('/commerce-types/create', single('icon'), v.commerceType({ iconRequired: true }), validateWeb, c.typeCreate);
router.get('/commerce-types/:id/edit', c.typeEditForm);
router.post('/commerce-types/:id/edit', single('icon'), v.commerceType({ iconRequired: false }), validateWeb, c.typeEdit);
router.get('/commerce-types/:id/delete', c.typeDeleteConfirm);
router.post('/commerce-types/:id/delete', c.typeDelete);

module.exports = router;
