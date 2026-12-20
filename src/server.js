const app = require("./app");
const config = require("./config/env");
const pool = require("./db/mysql");
const { client, connectRedis } = require("./cache/redisClient");
const logger = require("./utils/logger");

async function start() {
  try {
    await pool.query("SELECT 1"); // MySQL is required: stop if it is not reachable
    logger.info(`MySQL connected (${config.db.host}:${config.db.port}/${config.db.database})`);
  } catch (err) {
    logger.error(`Cannot connect to MySQL: ${err.message}`);
    process.exit(1);
  }

  // Redis is optional; do not block startup on it
  connectRedis();

  const server = app.listen(config.port, () => {
    logger.info(`Employee API running on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    logger.info("Shutting down...");
    server.close();
    await pool.end().catch(() => {});
    if (client.isOpen) await client.close().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start();
