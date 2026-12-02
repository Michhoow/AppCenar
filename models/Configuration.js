const { Schema, model } = require('mongoose');

// Colección extensible de configuraciones (hoy: ITBIS)
const configurationSchema = new Schema({
  key: { type: String, required: true, unique: true, uppercase: true, trim: true },
  value: { type: String, required: true },
  type: { type: String, enum: ['number', 'string', 'boolean'], default: 'string' },
  description: String,
  min: Number,
  max: Number,
}, { timestamps: true });

configurationSchema.set('toJSON', { virtuals: true, transform: (_d, r) => { delete r._id; delete r.__v; return r; } });
module.exports = model('Configuration', configurationSchema);
