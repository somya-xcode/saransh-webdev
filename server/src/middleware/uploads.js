const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const multer = require('multer');
const sharp = require('sharp');
const { HttpError } = require('../utils/http');

const formats = ['jpeg', 'png', 'webp'];
const receiveImages = multer({
  storage: multer.memoryStorage(),
  limits: { files: 8, fileSize: 5 * 1024 * 1024, fields: 0, parts: 9 },
  fileFilter(req, file, done) {
    if (!formats.some((format) => file.mimetype === `image/${format}`)) return done(new HttpError(400, 'Upload JPG, PNG or WebP images only.'));
    done(null, true);
  },
}).array('images', 8);

async function saveImages(files, destination) {
  if (!files?.length) throw new HttpError(400, 'Select at least one image.');
  const encoded = [];
  // Decode and re-encode all images before storing any files.
  for (const file of files) {
    try {
      const image = sharp(file.buffer, { limitInputPixels: 24_000_000 });
      const { format } = await image.metadata();
      if (!formats.includes(format)) throw new Error('Unsupported format');
      encoded.push(await image.rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer());
    } catch { throw new HttpError(400, 'One image is invalid or too large to process.'); }
  }
  await fs.mkdir(destination, { recursive: true });
  const written = [];
  try {
    for (const image of encoded) {
      const name = `${randomUUID()}.webp`;
      await fs.writeFile(path.join(destination, name), image, { flag: 'wx' });
      written.push(name);
    }
  } catch (error) {
    await Promise.allSettled(written.map((name) => fs.unlink(path.join(destination, name))));
    throw error;
  }
  return written.map((name) => `/uploads/${name}`);
}

module.exports = { receiveImages, saveImages };
