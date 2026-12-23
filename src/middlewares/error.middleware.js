// Central error types and handlers for the whole API.
export class AppError extends Error {
  constructor(status, message, options = {}) {
    super(message);
    this.status = status;
    this.code = options.code;
    this.errors = options.errors;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({ success: false, message: "Route not found" });
}

export function errorHandler(err, req, res, next) {
  // Headers already sent: let Express close the connection.
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      ...(err.code ? { code: err.code } : {}),
      ...(err.errors ? { errors: err.errors } : {}),
    });
  }

  if (err?.name === "ZodError") {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: (err.issues || []).map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Invalid JSON body" });
  }

  // MongoDB duplicate key error (unique indexes are the final guard for races).
  if (err?.code === 11000) {
    const key = Object.keys(err.keyPattern || err.keyValue || {})[0];
    let message = "Duplicate value already exists";
    if (key === "email") {
      message = "An account with this email already exists. Please log in instead.";
    } else if (key === "username") {
      message = "Username is already taken";
    } else if (key === "slug") {
      message = "A course with this title already exists";
    } else if (key === "courseId") {
      message = "You are already enrolled in this course";
    }
    return res.status(409).json({ success: false, message });
  }

  // Invalid ObjectId or malformed query value from the driver.
  if (err?.name === "BSONError" || err?.name === "BSONTypeError") {
    return res.status(400).json({ success: false, message: "Invalid id" });
  }

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) console.error("Unhandled error:", err);

  return res.status(500).json({
    success: false,
    message: isProd ? "Internal server error" : err?.message || "Internal server error",
  });
}

// Sets Cache-Control: no-store on auth/private routes.
export function noStore(req, res, next) {
  res.set("Cache-Control", "no-store");
  next();
}
