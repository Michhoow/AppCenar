const { User, Commerce } = require('../../models');
const { ROLES } = require('../../models/Role');
const authService = require('../../services/authService');
const fileService = require('../../services/fileService');
const AppError = require('../../utils/AppError');
const dto = require('../../utils/dto');

async function profile(req, user) {
  const out = dto.user(req, user);
  if (user.role === ROLES.COMMERCE) {
    const c = await Commerce.findOne({ user: user._id }).populate('commerceType', 'name');
    out.commerce = dto.commerce(req, c);
  }
  return out;
}

exports.me = async (req, res) => res.json(await profile(req, req.user));

exports.updateMe = async (req, res) => {
  const user = await User.findById(req.user._id);
  const b = req.body;
  if (user.role === ROLES.COMMERCE) {
    const commerce = await Commerce.findOne({ user: user._id });
    if (!commerce) throw new AppError(404, 'Comercio no encontrado.');
    await authService.ensureUnique(null, b.email, user._id);
    user.email = b.email; user.phone = b.phone;
    commerce.phone = b.phone; commerce.openingTime = b.openingTime; commerce.closingTime = b.closingTime;
    commerce.logo = await fileService.replace(commerce.logo, req.file);
    await commerce.save();
  } else {
    user.firstName = b.firstName; user.lastName = b.lastName; user.phone = b.phone;
    user.profileImage = await fileService.replace(user.profileImage, req.file);
  }
  await user.save();
  res.json(await profile(req, user));
};
