const { Schema, model } = require('mongoose');

const categorySchema = new Schema({
  commerce: { type: Schema.Types.ObjectId, ref: 'Commerce', required: true, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
}, { timestamps: true });

categorySchema.set('toJSON', { virtuals: true, transform: (_d, r) => { delete r._id; delete r.__v; return r; } });
module.exports = model('Category', categorySchema);
