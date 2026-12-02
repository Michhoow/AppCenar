const router = require('express').Router();
const { File } = require('../models');
const { isValidId } = require('../utils/helpers');

router.get('/:id', async (req, res) => {
  if (!isValidId(req.params.id)) return res.sendStatus(404);
  const file = await File.findById(req.params.id).lean();
  if (!file) return res.sendStatus(404);
  res.set('Content-Type', file.contentType);
  res.set('Cache-Control', 'public, max-age=604800, immutable');
  if (file.contentType === 'image/svg+xml') res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  res.send(file.data.buffer ? Buffer.from(file.data.buffer) : file.data);
});

module.exports = router;
