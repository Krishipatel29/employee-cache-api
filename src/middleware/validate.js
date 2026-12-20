const AppError = require("../utils/AppError");

function validate(schema, source = "body") {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || source,
        message: issue.message,
      }));
      return next(new AppError("Validation failed", 400, details));
    }
    req.valid = { ...req.valid, [source]: result.data };
    next();
  };
}

module.exports = validate;
