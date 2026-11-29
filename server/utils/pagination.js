const { PAGINATION_DEFAULTS } = require('../constants');

/**
 * Parses and clamps `page` and `limit` query parameters.
 *
 * @param {Record<string, unknown>} query - Express `req.query` object.
 * @param {Object} [defaults] - Optional override defaults.
 * @param {number} [defaults.page] - Default page number.
 * @param {number} [defaults.limit] - Default page size.
 * @param {number} [defaults.maxLimit] - Maximum allowed page size.
 * @returns {{ page: number, limit: number, skip: number }} Normalized pagination values.
 */
function parsePagination(query = {}, defaults = {}) {
  const defaultPage = defaults.page || PAGINATION_DEFAULTS.PAGE;
  const defaultLimit = defaults.limit || PAGINATION_DEFAULTS.LIMIT;
  const maxLimit = defaults.maxLimit || PAGINATION_DEFAULTS.MAX_LIMIT;

  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : defaultPage;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(maxLimit, Math.floor(rawLimit))
      : defaultLimit;

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

module.exports = { parsePagination };
