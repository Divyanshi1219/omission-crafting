/**
 * Production Security Utilities & Middleware
 * - Prevents NoSQL operator injection ($gt, $ne, $where, $expr) & prototype pollution
 * - Safely mutates objects in place (Express 5 compatible, where req.query is a getter)
 * - Escapes user input used in RegExp queries to prevent ReDoS & SyntaxError crashes
 * - Provides a production-safe global error handler that hides internal stack traces
 */

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function escapeRegex(value = "", maxLen = 200) {
  return String(value || "")
    .slice(0, maxLen)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeObjectInPlace(target, depth = 0) {
  if (!target || typeof target !== "object" || depth > 15) return target;

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i++) {
      if (target[i] && typeof target[i] === "object") {
        sanitizeObjectInPlace(target[i], depth + 1);
      }
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    if (key.startsWith("$") || DANGEROUS_KEYS.has(key)) {
      try {
        delete target[key];
      } catch (_) {}
      continue;
    }
    const val = target[key];
    if (val && typeof val === "object") {
      sanitizeObjectInPlace(val, depth + 1);
    }
  }
  return target;
}

function sanitizeMongoInputMiddleware(req, res, next) {
  try {
    if (req.body && typeof req.body === "object") {
      sanitizeObjectInPlace(req.body);
    }
    if (req.params && typeof req.params === "object") {
      sanitizeObjectInPlace(req.params);
    }
    if (req.query && typeof req.query === "object") {
      sanitizeObjectInPlace(req.query);
    }
  } catch (_) {}
  return next();
}

function globalErrorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err && err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      success: false,
      message: "Uploaded file exceeds the 25 MB size limit.",
    });
  }

  if (err && err.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request payload exceeds the maximum allowed size.",
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Malformed JSON payload.",
    });
  }

  if (err && String(err.message || "").includes("Origin not allowed by CORS")) {
    return res.status(403).json({
      success: false,
      message: "Cross-origin request blocked by CORS policy.",
    });
  }

  console.error("[API Error]", err?.message || err);
  const isProd = process.env.NODE_ENV === "production";
  return res.status(err?.status || 500).json({
    success: false,
    message: isProd ? "An unexpected server error occurred." : err?.message || "Internal server error",
  });
}

module.exports = {
  escapeRegex,
  sanitizeMongoInputMiddleware,
  globalErrorHandler,
};
