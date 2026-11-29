const { ZodError } = require('zod');
const AppError = require('../utils/AppError');
const { env } = require('../config/env');

function mapZodError(err) {
  return {
    statusCode: 400,
    message: 'Validation failed',
    details: err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    })),
  };
}

function mapMongooseValidationError(err) {
  return {
    statusCode: 400,
    message: 'Validation failed',
    details: Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    })),
  };
}

const NAMED_ERROR_MAPPERS = {
  ValidationError: mapMongooseValidationError,
  CastError: (err) => ({ statusCode: 400, message: `Invalid ${err.path}: ${err.value}` }),
  MulterError: (err) => ({
    statusCode: 400,
    message:
      err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds the 10MB size limit' : err.message,
  }),
  JsonWebTokenError: () => ({ statusCode: 401, message: 'Invalid or expired authentication session' }),
  TokenExpiredError: () => ({ statusCode: 401, message: 'Invalid or expired authentication session' }),
};

function resolveErrorResponse(err) {
  if (err instanceof ZodError) return mapZodError(err);
  if (err.code === 11000) {
    const dupFields = Object.keys(err.keyValue || {});
    return {
      statusCode: 409,
      message: dupFields.length ? `${dupFields.join(', ')} already exists` : 'Duplicate record exists',
    };
  }
  const mapper = NAMED_ERROR_MAPPERS[err.name];
  if (mapper) return mapper(err);

  const statusCode = err.statusCode || 500;
  const message =
    !(err instanceof AppError) && statusCode === 500
      ? 'Internal server error'
      : err.message || 'Internal server error';
  return { statusCode, message, details: err.details };
}

/**
 * Global Express error-handling middleware normalizing Zod, Mongoose, Multer, JWT,
 * and AppError exceptions into consistent JSON responses.
 */
function errorHandler(err, _req, res, _next) {
  const { statusCode, message, details } = resolveErrorResponse(err);
  const payload = { success: false, message };
  if (details) payload.errors = details;
  if (env.NODE_ENV === 'development' && statusCode >= 500 && err.stack) {
    payload.stack = err.stack;
  }
  res.status(statusCode).json(payload);
}

/**
 * Fallback middleware for unmatched API routes.
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

module.exports = { errorHandler, notFoundHandler };
