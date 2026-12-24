// Minimal request logger for local dev and Vercel function logs.
// Logs method, URL, status code, and duration only — never cookies or bodies
// (auth tokens live in HttpOnly cookies and must not be printed).
export function requestLogger(req, res, next) {
  const startedAt = Date.now();
  res.on("finish", () => {
    const ms = Date.now() - startedAt;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)`,
    );
  });
  next();
}
