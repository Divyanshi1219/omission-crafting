const { Server } = require("socket.io");

let ioInstance = null;

function buildCorsOriginValidator() {
  const raw = (process.env.CORS_ORIGINS || "*").trim();
  if (!raw || raw === "*") return "*";
  const allowed = raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  return (origin, callback) => {
    if (!origin || allowed.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed by CORS"));
  };
}

/**
 * Initializes Socket.IO on the shared HTTP server, tuned for 200+ concurrent clients.
 */
function initRealtime(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: buildCorsOriginValidator(),
      methods: ["GET", "POST"],
      credentials: true,
    },
    transports: ["websocket", "polling"],
    pingInterval: 25000,
    pingTimeout: 20000,
    maxHttpBufferSize: 1e6,
  });

  ioInstance.on("connection", (socket) => {
    socket.emit("realtime:connected", {
      status: "connected",
      timestamp: Date.now(),
    });
  });

  return ioInstance;
}

function getRealtimeIO() {
  return ioInstance;
}

function getConnectedClientCount() {
  if (!ioInstance || !ioInstance.engine) return 0;
  return ioInstance.engine.clientsCount || 0;
}

function emitDataUpdated(resource, action = "update", extra = {}) {
  if (!ioInstance) return;
  ioInstance.emit("data:updated", {
    resource,
    action,
    timestamp: Date.now(),
    ...extra,
  });
}

/**
 * Express middleware that broadcasts a lightweight `data:updated` Socket.IO event
 * whenever any data-mutating `/api/*` request succeeds (HTTP 2xx).
 * Fires on `res.on("finish")` so in-memory caches and MongoDB writes are already committed.
 */
function realtimeMutationBroadcastMiddleware(req, res, next) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    return next();
  }

  // Skip session handshake and raw media upload calls (the subsequent record save triggers the broadcast)
  if (req.path.startsWith("/auth") || req.path.startsWith("/uploads")) {
    return next();
  }

  res.on("finish", () => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      const cleanPath = (req.path || "").replace(/^\/+/, "");
      const resource = cleanPath.split("/")[0] || "general";
      emitDataUpdated(resource, req.method.toLowerCase(), {
        path: req.originalUrl,
      });
    }
  });

  return next();
}

module.exports = {
  buildCorsOriginValidator,
  initRealtime,
  getRealtimeIO,
  getConnectedClientCount,
  emitDataUpdated,
  realtimeMutationBroadcastMiddleware,
};
