const multer = require('multer');
const env = require('./env');
const AppError = require('../utils/AppError');

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];

// memoryStorage: el buffer se guarda luego en MongoDB (services/fileService)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.includes(file.mimetype)) return cb(null, true);
    cb(new AppError(400, 'Formato de imagen no permitido (usa JPG, PNG, WEBP, GIF o SVG).'));
  },
});

/** Envuelve upload.single para convertir errores de Multer en AppError 400 */
const single = (field) => (req, res, next) => {
  upload.single(field)(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? `La imagen supera el máximo de ${env.MAX_UPLOAD_MB} MB.` : `Error al subir el archivo: ${err.message}`;
      return next(new AppError(400, msg));
    }
    next(err);
  });
};

module.exports = { upload, single, ALLOWED };
