// Generic Zod validator. Stores parsed values in req.validated so controllers
// read req.validated.{body,query,params}. Does not assign req.query
// (read-only getter in Express 5).
export function validate(schemas = {}) {
  return (req, res, next) => {
    const parsed = {};
    try {
      if (schemas.params) {
        parsed.params = schemas.params.parse(req.params);
      }
      if (schemas.query) {
        parsed.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        parsed.body = schemas.body.parse(req.body);
        req.body = parsed.body;
      }
      req.validated = { ...(req.validated || {}), ...parsed };
      next();
    } catch (err) {
      next(err);
    }
  };
}
