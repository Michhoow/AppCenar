const { Schema, model } = require('mongoose');

const favoriteSchema = new Schema({
  client: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  commerce: { type: Schema.Types.ObjectId, ref: 'Commerce', required: true },
}, { timestamps: true });

favoriteSchema.index({ client: 1, commerce: 1 }, { unique: true });
favoriteSchema.set('toJSON', { virtuals: true, transform: (_d, r) => { delete r._id; delete r.__v; return r; } });
module.exports = model('Favorite', favoriteSchema);
