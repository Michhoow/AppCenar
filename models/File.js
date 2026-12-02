const { Schema, model } = require('mongoose');

// Archivos subidos con Multer, persistidos en MongoDB para que sobrevivan a
// los redeploys (el disco de Railway es efímero). Se sirven en /files/:id
const fileSchema = new Schema({
  data: { type: Buffer, required: true },
  contentType: { type: String, required: true },
  size: Number,
  originalName: String,
}, { timestamps: true });

module.exports = model('File', fileSchema);
