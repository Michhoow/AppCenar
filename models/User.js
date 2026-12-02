const { Schema, model } = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES } = require('./Role');

const userSchema = new Schema({
  firstName: { type: String, trim: true },
  lastName: { type: String, trim: true },
  userName: { type: String, required: true, unique: true, trim: true, lowercase: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  phone: { type: String, trim: true },
  cedula: { type: String, trim: true },            // solo administradores
  profileImage: String,                            // cliente / delivery
  password: { type: String, required: true },
  role: { type: String, enum: Object.values(ROLES), required: true },
  isActive: { type: Boolean, default: false },
  isDefault: { type: Boolean, default: false },    // admin por defecto (no modificable)
  isAvailable: { type: Boolean, default: true },   // delivery: libre / ocupado

  activationToken: String,
  activationTokenExpires: Date,
  resetToken: String,
  resetTokenExpires: Date,
}, { timestamps: true });

userSchema.index({ role: 1, isActive: 1 });

userSchema.virtual('fullName').get(function () {
  return [this.firstName, this.lastName].filter(Boolean).join(' ');
});

userSchema.pre('save', async function () {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret.password; delete ret.activationToken; delete ret.activationTokenExpires;
    delete ret.resetToken; delete ret.resetTokenExpires; delete ret.__v; delete ret._id;
    return ret;
  },
});

module.exports = model('User', userSchema);
