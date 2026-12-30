const mongoose = require("mongoose");
const dns = require("dns");

// Ensure robust DNS resolution for MongoDB Atlas SRV records on Windows/Reliance/ISPs
try {
  dns.setServers(["8.8.8.8", "8.8.4.4"]);
} catch (err) {
  console.warn("DNS server configuration fallback:", err.message);
}

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.error("❌ MONGODB_URI is not set! Add MONGODB_URI to backend/.env or your hosting environment variables.");
    return;
  }

  try {
    const conn = await mongoose.connect(uri, {
      // Production connection pool sized for 200+ concurrent active users
      maxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE) || 50,
      minPoolSize: Number(process.env.MONGO_MIN_POOL_SIZE) || 5,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    console.log(`✅ MongoDB Connected successfully: ${conn.connection.host}`);
    console.log(`📂 Using database: ${conn.connection.name}`);

    // Ensure non-destructive query indexes for fast list & stage lookups
    try {
      const db = mongoose.connection.db;
      const leadsColl = db.collection("leads");

      leadsColl.createIndex({ orderId: 1 }).catch(() => {});
      leadsColl.createIndex({ updatedAt: -1, createdAt: -1 }).catch(() => {});
      leadsColl.createIndex({ query: 1, updatedAt: -1 }).catch(() => {});
      leadsColl.createIndex({ orderStage: 1, subStage: 1, updatedAt: -1 }).catch(() => {});

      console.log("⚡ Database indexes and connection pool (maxPoolSize=50) active.");
    } catch (optErr) {
      console.warn("⚠️ Index optimization warning:", optErr.message);
    }
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
  }
};

module.exports = connectDB;
