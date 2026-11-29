/**
 * Standardized JSON response helpers.
 */

/**
 * Sends a consistent JSON success response.
 *
 * @param {import('express').Response} res - Express response object.
 * @param {Object} [options] - Response payload options.
 * @param {number} [options.statusCode=200] - HTTP status code.
 * @param {string} [options.message] - Optional status message.
 * @param {unknown} [options.data] - Optional response data payload.
 * @returns {import('express').Response} Express response.
 */
function sendSuccess(res, { statusCode = 200, message, data } = {}) {
  const body = { success: true };
  if (message !== undefined) body.message = message;
  if (data !== undefined) body.data = data;
  return res.status(statusCode).json(body);
}

module.exports = { sendSuccess };
