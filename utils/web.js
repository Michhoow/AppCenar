const env = require('../config/env');
const baseUrl = (req) => env.APP_URL || `${req.protocol}://${req.get('host')}`;
module.exports = { baseUrl };
