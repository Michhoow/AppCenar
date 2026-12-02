const { File } = require('../models');
const { isValidId } = require('../utils/helpers');

async function save(file) {
  if (!file) return undefined;
  const doc = await File.create({ data: file.buffer, contentType: file.mimetype, size: file.size, originalName: file.originalname });
  return `/files/${doc._id}`;
}

async function saveBuffer(buffer, contentType, originalName) {
  const doc = await File.create({ data: buffer, contentType, size: buffer.length, originalName });
  return `/files/${doc._id}`;
}

async function remove(url) {
  const id = typeof url === 'string' && url.startsWith('/files/') ? url.slice(7) : null;
  if (id && isValidId(id)) await File.deleteOne({ _id: id });
}

async function removeMany(urls = []) {
  const ids = urls.filter((u) => typeof u === 'string' && u.startsWith('/files/')).map((u) => u.slice(7)).filter(isValidId);
  if (ids.length) await File.deleteMany({ _id: { $in: ids } });
}

/** Reemplaza el archivo anterior por el nuevo (si se subió uno) */
async function replace(oldUrl, file) {
  if (!file) return oldUrl;
  const url = await save(file);
  await remove(oldUrl);
  return url;
}

module.exports = { save, saveBuffer, remove, removeMany, replace };
