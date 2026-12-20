require("dotenv").config({ quiet: true });

const toInt = (value, fallback) => {
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
};

const config = {
  port: toInt(process.env.PORT, 3000),
  nodeEnv: process.env.NODE_ENV || "development",

  db: {
    host: process.env.DB_HOST || "localhost",
    port: toInt(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "employee_db",
    // Needed for MySQL 8 auth without TLS (local/Docker only)
    allowPublicKeyRetrieval: (process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL || "true") === "true",
  },

  redis: {
    url: process.env.REDIS_URL || "redis://localhost:6379",
    ttlSeconds: toInt(process.env.CACHE_TTL_SECONDS, 300),
  },
};

module.exports = config;
