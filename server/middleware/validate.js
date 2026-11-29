const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

/**
 * Validates req.body against a Zod schema.
 * @param {import('zod').ZodTypeAny} schema
 */
function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(parsed.error);
    }
    req.body = parsed.data;
    return next();
  };
}

function validateQuery(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      return next(parsed.error);
    }
    req.query = parsed.data;
    return next();
  };
}

/**
 * Validates that req.params[paramName] is a valid MongoDB ObjectId.
 * @param {string} paramName
 */
function validateObjectIdParam(paramName) {
  return (req, _res, next) => {
    if (!mongoose.Types.ObjectId.isValid(req.params[paramName])) {
      return next(new AppError('Invalid ID format', 400));
    }
    return next();
  };
}

module.exports = { validateBody, validateQuery, validateObjectIdParam };
