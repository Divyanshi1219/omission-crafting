const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
require("dotenv").config();
const connectDB = require("./config/db");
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
app.set("etag", false);

// Connect to MongoDB
connectDB();

app.use(cors());
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Routes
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
    message: "Backend is running successfully 🚀",
  });
});

app.get("/", (req, res) => {
  res.json({
    message: "OMMISIONIT API Server is running 🚀",
    endpoints: ["/api/health", "/api/leads", "/api/items", "/api/fabrics"],
  });
});

app.get("/favicon.ico", (req, res) => res.status(204).end());

const PORT = process.env.PORT || 5001;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
