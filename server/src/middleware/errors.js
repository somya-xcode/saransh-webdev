const { HttpError } = require('../utils/http');

function onError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) return res.status(error.status).json({ message: error.message });
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: 'One or more fields are invalid.' });
  }
  if (error.code === 11000 || error.name === 'VersionError') {
    return res.status(409).json({ message: 'This record already exists or has changed. Please retry.' });
  }
  if (error.name === 'MulterError') return res.status(400).json({ message: 'Upload rejected: check the file size and number of images.' });
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ message: error.status === 413 ? 'Request is too large.' : 'Invalid request.' });
  }
  console.error(error.name, error.code || 'unexpected error');
  return res.status(500).json({ message: 'Something went wrong. Please try again.' });
}

module.exports = { onError };
