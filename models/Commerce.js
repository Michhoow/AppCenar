const { Schema, model } = require('mongoose');

// Datos específicos del comercio; User es la entidad base (email, userName, password, isActive)
const commerceSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: '' },
  phone: { type: String, trim: true },
  logo: String,
  openingTime: { type: String, required: true },   // "08:00"
  closingTime: { type: String, required: true },   // "22:00"
  commerceType: { type: Schema.Types.ObjectId, ref: 'CommerceType', required: true },
  isActive: { type: Boolean, default: false },     // espejo de user.isActive para consultas rápidas
}, { timestamps: true });

commerceSchema.index({ commerceType: 1, isActive: 1, name: 1 });
commerceSchema.set('toJSON', { virtuals: true, transform: (_d, r) => { delete r._id; delete r.__v; return r; } });
module.exports = model('Commerce', commerceSchema);
