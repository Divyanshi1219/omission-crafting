const http = require("http");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const { rateLimit } = require("express-rate-limit");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
require("dotenv").config();

const connectDB = require("./config/db");
const { authMiddleware } = require("./middleware/auth");
const { sanitizeMongoInputMiddleware, globalErrorHandler } = require("./middleware/security");
const { getUploadRootDir, offloadBase64Middleware } = require("./utils/storage");
const {
  buildCorsOriginValidator,
  initRealtime,
  getConnectedClientCount,
  realtimeMutationBroadcastMiddleware,
} = require("./utils/realtime");

const authRoutes = require("./routes/authRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const leadRoutes = require("./routes/leadRoutes");
const employeeRoutes = require("./routes/employeeRoutes");
const invoiceRoutes = require("./routes/invoiceRoutes");
const inventoryRoutes = require("./routes/inventoryRoutes");
const taskRoutes = require("./routes/taskRoutes");
const itemRoutes = require("./routes/itemRoutes");
const fabricRoutes = require("./routes/fabricRoutes");
const stockRoomRoutes = require("./routes/stockRoomRoutes");
const roleRoutes = require("./routes/roleRoutes");
const leaveRoutes = require("./routes/leaveRoutes");
const vendorBillRoutes = require("./routes/vendorBillRoutes");

const app = express();
app.disable("x-powered-by");
app.set("etag", false);
app.set("trust proxy", 1);

// Connect to MongoDB with production connection pool
connectDB();

// Security headers (allowing cross-origin images & PDF iframe previews for web/mobile)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    frameguard: false,
    contentSecurityPolicy: false,
  })
);

// Gzip response compression (reduces JSON payload sizes by ~75-85% for 200+ concurrent users)
app.use(compression());

// Configurable CORS
app.use(
  cors({
    origin: buildCorsOriginValidator(),
    credentials: true,
  })
);

// Serve uploaded images & PDFs with long-lived cache headers and active-script sandboxing
app.use(
  "/uploads",
  express.static(getUploadRootDir(), {
    maxAge: "30d",
    immutable: true,
    setHeaders: (res, filePath) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      if (String(filePath || "").toLowerCase().endsWith(".svg")) {
        res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      }
    },
  })
);

// Rate limiting tuned so 200+ active employees sharing a single office Wi-Fi NAT IP are never throttled
const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute window
  max: Number(process.env.RATE_LIMIT_PER_MINUTE) || 3000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests from this network, please retry shortly.",
  },
});

app.use("/api", apiLimiter);
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Strip NoSQL injection operators ($gt, $ne, $where) and prototype pollution keys
app.use(sanitizeMongoInputMiddleware);

// Auth & media upload endpoints
app.use("/api/auth", authRoutes);
app.use("/api/uploads", authMiddleware, uploadRoutes);

// Global API middleware: JWT verification, automatic base64-to-file offload, and Socket.IO broadcast
app.use("/api", authMiddleware);
app.use("/api", offloadBase64Middleware);
app.use("/api", realtimeMutationBroadcastMiddleware);

// Domain Routes (100% preserved paths and behavior)
app.use("/api/leads", leadRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/fabrics", fabricRoutes);
app.use("/api/stock-room", stockRoomRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/vendor-bills", vendorBillRoutes);

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "Backend is running successfully 🚀",
    realtimeClients: getConnectedClientCount(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.get("/", (req, res) => {
  res.json({
    message: "OMMISIONIT API Server is running 🚀",
    realtime: true,
    endpoints: ["/api/health", "/api/auth/session", "/api/uploads", "/api/leads", "/api/items", "/api/fabrics"],
  });
});

app.get("/favicon.ico", (req, res) => res.status(204).end());

// Global error handler (prevents raw stack traces from leaking in production)
app.use(globalErrorHandler);

const PORT = process.env.PORT || 5001;
const server = http.createServer(app);

// Attach Socket.IO real-time engine
initRealtime(server);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Server & Socket.IO real-time engine running on port ${PORT}`);
});

// Prevent unhandled async errors from crashing the server while 200+ users are active
process.on("unhandledRejection", (reason) => {
  console.error("[Process] Unhandled Promise Rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[Process] Uncaught Exception:", err);
});

// Graceful shutdown for zero-downtime production deployments
const gracefulShutdown = (signal) => {
  console.log(`Received ${signal}. Closing HTTP server gracefully...`);
  server.close(() => {
    process.exit(0);
  });
};
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
