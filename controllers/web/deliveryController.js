const { Order, User } = require('../../models');
const orderService = require('../../services/orderService');
const fileService = require('../../services/fileService');
const AppError = require('../../utils/AppError');
const { isValidId } = require('../../utils/helpers');

exports.home = async (req, res) => {
  const orders = await Order.find({ delivery: req.user._id }).sort({ createdAt: -1 }).populate('commerce', 'name logo');
  res.render('delivery/home', { title: 'Mis entregas', orders: orders.map((o) => o.toJSON()) });
};

exports.orderDetail = async (req, res) => {
  if (!isValidId(req.params.id)) throw new AppError(404, 'Pedido no encontrado.');
  const order = await orderService.findOrderFor({ _id: req.params.id, delivery: req.user._id });
  if (!order) throw new AppError(404, 'Pedido no encontrado.');
  res.render('shared/order-detail', {
    title: 'Detalle del pedido', order: orderService.deliveryView(order), back: '/delivery',
    canComplete: order.status === 'InProgress', showAddress: order.status === 'InProgress',
  });
};

exports.complete = async (req, res) => {
  try {
    await orderService.completeOrder(req.params.id, req.user._id);
    req.flash('success', 'Pedido completado. Ya estás disponible para nuevas entregas.');
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    req.flash('error', err.message);
  }
  res.redirect(`/delivery/orders/${req.params.id}`);
};

exports.profileForm = (req, res) => res.render('shared/profile-person', { title: 'Mi perfil', action: '/delivery/profile', back: '/delivery' });

exports.updateProfile = async (req, res) => {
  const user = await User.findById(req.user._id);
  user.firstName = req.body.firstName; user.lastName = req.body.lastName; user.phone = req.body.phone;
  user.profileImage = await fileService.replace(user.profileImage, req.file);
  await user.save();
  req.flash('success', 'Perfil actualizado.');
  res.redirect('/delivery/profile');
};
