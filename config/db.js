const mongoose = require('mongoose');
const env = require('./env');

async function connectDB(uri = env.MONGO_URI) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  const { name, host } = mongoose.connection;
  console.log(`[db] MongoDB conectado → ${host}/${name} (${env.NODE_ENV})`);
  return mongoose.connection;
}

module.exports = { connectDB };
