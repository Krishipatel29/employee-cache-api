const { createClient } = require("redis");
const config = require("../config/env");
const logger = require("../utils/logger");

const client = createClient({
  url: config.redis.url,
  // Fail fast while Redis is down so reads can fall back to MySQL
  disableOfflineQueue: true,
  socket: {
    connectTimeout: 2000,
    reconnectStrategy: (retries) => Math.min(retries * 500, 5000),
  },
});

// Throttle error logs to one every 10s
let lastErrorLog = 0;
client.on("error", (err) => {
  if (Date.now() - lastErrorLog > 10000) {
    logger.warn(`Redis unavailable (${err.code || err.message}). Reads will use MySQL.`);
    lastErrorLog = Date.now();
  }
});
client.on("ready", () => logger.info("Redis connected"));

function connectRedis() {
  return client.connect().catch((err) => {
    logger.warn(`Could not connect to Redis: ${err.message}`);
  });
}

function isRedisReady() {
  return client.isReady;
}

module.exports = { client, connectRedis, isRedisReady };
