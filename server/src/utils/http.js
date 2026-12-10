const { z } = require('zod');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier.');
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(180);
const identifier = z.union([objectId, slug]);
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const text = (min, max) => z.string().trim().min(min).max(max);
const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const paging = {
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
};

function missing(entity) {
  return new HttpError(404, `${entity} not found.`);
}

function validate(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const { path, message } = result.error.issues[0];
    throw new HttpError(400, path.length ? `${path.join('.')}: ${message}` : message);
  }
  return result.data;
}

module.exports = { HttpError, missing, validate, objectId, slug, identifier, email, text, paging, escaped };
