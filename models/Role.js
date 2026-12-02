const { Schema, model } = require('mongoose');

const ROLES = Object.freeze({ ADMIN: 'Admin', CLIENT: 'Client', DELIVERY: 'Delivery', COMMERCE: 'Commerce' });

const roleSchema = new Schema({
  name: { type: String, required: true, unique: true, enum: Object.values(ROLES) },
  description: String,
}, { timestamps: true });

module.exports = model('Role', roleSchema);
module.exports.ROLES = ROLES;
