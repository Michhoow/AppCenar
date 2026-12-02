const { Schema, model } = require('mongoose');

const commerceTypeSchema = new Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: '' },
  icon: String,
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

commerceTypeSchema.set('toJSON', { virtuals: true, transform: (_d, r) => { delete r._id; delete r.__v; return r; } });
module.exports = model('CommerceType', commerceTypeSchema);
