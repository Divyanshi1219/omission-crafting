const jwt = require("jsonwebtoken");

const getJwtSecret = () =>
  process.env.JWT_SECRET || "omission_default_jwt_secret_please_set_in_env";

/**
 * Signs a session JWT for an authenticated web or mobile user profile.
 */
function signUserToken(userPayload = {}) {
  const payload = {
    id: String(userPayload.id || "admin"),
    name: String(userPayload.name || "User"),
    email: String(userPayload.email || ""),
    role: String(userPayload.role || ""),
    department: String(userPayload.department || ""),
  };
  return jwt.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}

/**
 * Verifies Bearer JWT token when provided.
 * - Attaches decoded user to `req.user`
 * - When STRICT_AUTH=true, blocks unauthenticated requests to protected API routes
 * - When STRICT_AUTH=false (default rollout mode), stays 100% backward-compatible with
 *   existing web & mobile sessions so ongoing operations are never interrupted.
 */
function authMiddleware(req, res, next) {
  // Public endpoints that must always be reachable prior to login
  const openPaths = ["/health", "/auth/session", "/auth/verify"];
  if (
    req.method === "OPTIONS" ||
    openPaths.some((p) => req.path === p || req.path.startsWith("/auth/")) ||
    (req.method === "GET" && req.path.startsWith("/employees"))
  ) {
    return next();
  }

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

  if (token) {
    try {
      req.user = jwt.verify(token, getJwtSecret());
      return next();
    } catch (err) {
      if (String(process.env.STRICT_AUTH).toLowerCase() === "true") {
        return res.status(401).json({
          success: false,
          message: "Invalid or expired session token. Please sign in again.",
        });
      }
    }
  }

  if (String(process.env.STRICT_AUTH).toLowerCase() === "true") {
    return res.status(401).json({
      success: false,
      message: "Authentication required.",
    });
  }

  return next();
}

module.exports = {
  signUserToken,
  authMiddleware,
};
