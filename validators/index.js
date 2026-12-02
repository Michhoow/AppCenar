const { body, param } = require('express-validator');
const { ROLES } = require('../models/Role');

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const required = (field, label) => body(field).trim().notEmpty().withMessage(`${label} es requerido.`);
const optional = (field) => body(field).optional({ values: 'falsy' }).trim();
const email = (field = 'email') => required(field, 'El correo').bail().isEmail().withMessage('El correo no es válido.').customSanitizer((v) => String(v).toLowerCase());
const fileRequired = (field, label) => body(field).custom((_v, { req }) => Boolean(req.file)).withMessage(`${label} es requerido.`);
const userName = () => required('userName', 'El nombre de usuario').bail()
  .matches(/^[a-zA-Z0-9._-]{3,30}$/).withMessage('El nombre de usuario debe tener de 3 a 30 caracteres (letras, números, punto, guion).');
const password = (field = 'password') => body(field).notEmpty().withMessage('La contraseña es requerida.').bail()
  .isLength({ min: 6 }).withMessage('La contraseña debe tener al menos 6 caracteres.');
const confirmPassword = (field = 'confirmPassword', of = 'password') => body(field)
  .notEmpty().withMessage('Debes confirmar la contraseña.').bail()
  .custom((v, { req }) => v === req.body[of]).withMessage('Las contraseñas no coinciden.');
const time = (field, label) => required(field, label).bail().matches(TIME).withMessage(`${label} debe tener el formato HH:mm.`);
const mongoId = (field, label) => required(field, label).bail().isMongoId().withMessage(`${label} no es válido.`);

module.exports = {
  login: [required('userNameOrEmail', 'El usuario o correo'), body('password').notEmpty().withMessage('La contraseña es requerida.')],

  registerUser: ({ withRole = false } = {}) => [
    required('firstName', 'El nombre'), required('lastName', 'El apellido'), required('phone', 'El teléfono'),
    email(), userName(),
    ...(withRole ? [required('role', 'El rol').bail().isIn([ROLES.CLIENT, ROLES.DELIVERY]).withMessage('El rol debe ser cliente o delivery.')] : []),
    password(), confirmPassword(), fileRequired('profileImage', 'La foto de perfil'),
  ],

  registerCommerce: [
    required('name', 'El nombre del comercio'), optional('description'), required('phone', 'El teléfono'), email(), userName(),
    time('openingTime', 'La hora de apertura'), time('closingTime', 'La hora de cierre'),
    mongoId('commerceTypeId', 'El tipo de comercio'), password(), confirmPassword(), fileRequired('logo', 'El logo del comercio'),
  ],

  forgotPassword: [required('userNameOrEmail', 'El usuario o correo')],
  resetPassword: ({ withToken = false } = {}) => [...(withToken ? [required('token', 'El token')] : []), password(), confirmPassword()],
  confirmEmail: [required('token', 'El token')],

  profilePerson: [required('firstName', 'El nombre'), required('lastName', 'El apellido'), required('phone', 'El teléfono')],
  profileCommerce: [email(), required('phone', 'El teléfono'), time('openingTime', 'La hora de apertura'), time('closingTime', 'La hora de cierre')],

  address: [
    required('label', 'El nombre de la dirección'), required('street', 'La calle'), required('sector', 'El sector'),
    required('city', 'La ciudad'), required('reference', 'La referencia'),
  ],

  category: [required('name', 'El nombre de la categoría'), required('description', 'La descripción')],

  product: ({ imageRequired }) => [
    required('name', 'El nombre del producto'), required('description', 'La descripción'),
    required('price', 'El precio').bail().isFloat({ min: 0 }).withMessage('El precio debe ser un número mayor o igual a 0.'),
    mongoId('categoryId', 'La categoría'),
    ...(imageRequired ? [fileRequired('image', 'La foto del producto')] : []),
  ],

  commerceType: ({ iconRequired, descriptionRequired = true }) => [
    required('name', 'El nombre del tipo'),
    descriptionRequired ? required('description', 'La descripción') : optional('description'),
    ...(iconRequired ? [fileRequired('icon', 'El icono')] : []),
  ],

  configurationValue: [required('value', 'El valor')],

  adminCreate: ({ cedulaRequired = true } = {}) => [
    required('firstName', 'El nombre'), required('lastName', 'El apellido'),
    cedulaRequired ? required('cedula', 'La cédula') : optional('cedula'), optional('phone'),
    email(), userName(), password(), confirmPassword(),
  ],
  adminUpdate: ({ cedulaRequired = true } = {}) => [
    required('firstName', 'El nombre'), required('lastName', 'El apellido'),
    cedulaRequired ? required('cedula', 'La cédula') : optional('cedula'), optional('phone'),
    email(), userName(),
    body('password').optional({ values: 'falsy' }).isLength({ min: 6 }).withMessage('La contraseña debe tener al menos 6 caracteres.'),
    body('confirmPassword').custom((v, { req }) => !req.body.password || v === req.body.password).withMessage('Las contraseñas no coinciden.'),
  ],

  // API
  createOrder: [
    mongoId('addressId', 'La dirección'),
    body('items').isArray({ min: 1 }).withMessage('El pedido debe contener al menos un item.'),
    body('items.*.productId').isMongoId().withMessage('productId no es válido.'),
    body('items.*.quantity').isInt({ gt: 0 }).withMessage('quantity debe ser un entero mayor que 0.').toInt(),
  ],
  favorite: [mongoId('commerceId', 'El comercio')],
  userStatus: [body('isActive').exists().withMessage('isActive es requerido.').bail().isBoolean({ strict: false }).withMessage('isActive debe ser booleano.').toBoolean()],
  idParam: (name = 'id') => [param(name).isMongoId().withMessage('El id no es válido.')],
};
