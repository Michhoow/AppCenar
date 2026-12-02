const { Schema, model } = require('mongoose');

const productSchema = new Schema({
  commerce: { type: Schema.Types.ObjectId, ref: 'Commerce', required: true, index: true },
  category: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  image: String,
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

productSchema.set('toJSON', { virtuals: true, transform: (_d, r) => { delete r._id; delete r.__v; return r; } });
module.exports = model('Product', productSchema);
