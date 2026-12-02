const { Schema, model } = require('mongoose');

const ORDER_STATUS = Object.freeze({ PENDING: 'Pending', IN_PROGRESS: 'InProgress', COMPLETED: 'Completed' });

const orderItemSchema = new Schema({
  product: { type: Schema.Types.ObjectId, ref: 'Product' },
  name: { type: String, required: true },
  image: String,
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
}, { _id: false });

const orderSchema = new Schema({
  client: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  commerce: { type: Schema.Types.ObjectId, ref: 'Commerce', required: true, index: true },
  delivery: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  address: { type: Schema.Types.ObjectId, ref: 'Address' },
  // Copia de la dirección al momento del pedido (por si luego se edita o elimina)
  deliveryAddress: {
    label: String, street: String, sector: String, city: String, reference: String,
  },
  items: { type: [orderItemSchema], validate: (v) => Array.isArray(v) && v.length > 0 },
  subtotal: { type: Number, required: true },
  itbisPercentage: { type: Number, required: true },
  itbisAmount: { type: Number, required: true },
  total: { type: Number, required: true },
  status: { type: String, enum: Object.values(ORDER_STATUS), default: ORDER_STATUS.PENDING, index: true },
  assignedAt: Date,
  completedAt: Date,
}, { timestamps: true });

orderSchema.virtual('productCount').get(function () {
  return (this.items || []).reduce((acc, i) => acc + (i.quantity || 1), 0);
});

orderSchema.set('toJSON', { virtuals: true, transform: (_d, r) => { delete r._id; delete r.__v; return r; } });
module.exports = model('Order', orderSchema);
module.exports.ORDER_STATUS = ORDER_STATUS;
