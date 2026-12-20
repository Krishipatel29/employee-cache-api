const AppError = require("../utils/AppError");
const logger = require("../utils/logger");

function notFound(req, res, next) {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404));
}

function errorHandler(err, req, res, next) {
  if (err.type === "entity.parse.failed") {
    err = new AppError("Request body is not valid JSON", 400);
  }
  if (err.code === "ER_DUP_ENTRY") {
    err = new AppError("An employee with this email already exists", 409);
  }

  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) logger.error(err.stack || err.message);

  res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? "Internal server error" : err.message,
    ...(err.details && { errors: err.details }),
  });
}

module.exports = { notFound, errorHandler };
