const { Schema, model } = require('mongoose');

const addressSchema = new Schema({
  client: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  label: { type: String, required: true, trim: true },      // nombre de la dirección (Casa, Trabajo…)
  street: { type: String, required: true, trim: true },
  sector: { type: String, required: true, trim: true },
  city: { type: String, required: true, trim: true },
  reference: { type: String, required: true, trim: true },
}, { timestamps: true });

// Descripción legible de la dirección
addressSchema.virtual('description').get(function () {
  return `${this.street}, ${this.sector}, ${this.city}. Ref.: ${this.reference}`;
});

addressSchema.set('toJSON', { virtuals: true, transform: (_d, r) => { delete r._id; delete r.__v; return r; } });
module.exports = model('Address', addressSchema);
