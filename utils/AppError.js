// Error de negocio con código HTTP; lo usan tanto la web como la API
class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
module.exports = AppError;
