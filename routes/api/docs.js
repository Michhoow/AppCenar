const router = require('express').Router();
const swaggerUi = require('swagger-ui-express');
const spec = require('../../config/swagger');

router.get('/openapi.json', (req, res) => res.json(spec));
router.use('/', swaggerUi.serve, swaggerUi.setup(spec, {
  customSiteTitle: 'ApiCenar · Swagger',
  swaggerOptions: { persistAuthorization: true, docExpansion: 'none' },
}));
module.exports = router;
