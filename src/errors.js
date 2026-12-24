export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export function requireThat(condition, status, code, message) {
  if (!condition) throw new ApiError(status, code, message);
}
export function errorHandler(err, req, res, next) {
  let status = err.status || 500,
    code = err.code || "INTERNAL_ERROR",
    message = err.message,
    details = err.details;
  if (err.name === "ZodError") {
    status = 422;
    code = "VALIDATION_ERROR";
    message = "Datos no válidos";
    details = err.issues;
  } else if (err.code === "ER_DUP_ENTRY") {
    status = 409;
    code = "DUPLICATE";
    message = "El registro ya existe";
  } else if (err.type === "entity.parse.failed") {
    status = 400;
    code = "INVALID_JSON";
    message = "JSON no válido";
  }
  if (err.type === "entity.too.large") {
    status = 413;
    code = "BODY_TOO_LARGE";
    message = "La solicitud excede el límite de 4 MB";
  }
  if (status >= 500) {
    req.log?.error(
      { err: { message: err.message, code: err.code }, requestId: req.id },
      "Fallo de solicitud",
    );
    message = "No se pudo completar la operación";
    details = undefined;
  }
  res.status(status).json({
    error: {
      code,
      message,
      ...(details ? { details } : {}),
      requestId: req.id,
    },
  });
}
