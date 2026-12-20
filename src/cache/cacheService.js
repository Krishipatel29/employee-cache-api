const { client, isRedisReady } = require("./redisClient");
const config = require("../config/env");
const logger = require("../utils/logger");

const KEYS = {
  employee: (id) => `employee:${id}`, // e.g. employee:101
  list: (page, limit) => `employees:list:page:${page}:limit:${limit}`,
  listPattern: "employees:list:*", // matches every cached list page
};

async function getJSON(key) {
  if (!isRedisReady()) {
    logger.cache("SKIP", `${key} (Redis down, using MySQL)`);
    return null;
  }
  try {
    const raw = await client.get(key);
    if (raw === null) {
      logger.cache("MISS", key);
      return null;
    }
    logger.cache("HIT", key);
    return JSON.parse(raw); // JSON deserialization
  } catch (err) {
    logger.warn(`Cache read failed for ${key}: ${err.message}. Using MySQL.`);
    return null;
  }
}

async function setJSON(key, value, ttlSeconds = config.redis.ttlSeconds) {
  if (!isRedisReady()) return;
  try {
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
    logger.cache("SET", `${key} (TTL ${ttlSeconds}s)`);
  } catch (err) {
    logger.warn(`Cache write failed for ${key}: ${err.message}`);
  }
}

async function del(...keys) {
  if (!isRedisReady() || keys.length === 0) return;
  try {
    await client.del(keys);
    logger.cache("DEL", keys.join(", "));
  } catch (err) {
    logger.warn(`Cache delete failed for ${keys.join(", ")}: ${err.message}`);
  }
}

// SCAN instead of KEYS so Redis is not blocked
async function delByPattern(pattern) {
  if (!isRedisReady()) return;
  try {
    const found = [];
    for await (const batch of client.scanIterator({ MATCH: pattern, COUNT: 100 })) {
      // node-redis v5+ yields arrays of keys per batch
      found.push(...(Array.isArray(batch) ? batch : [batch]));
    }
    if (found.length > 0) {
      await client.del(found);
      logger.cache("DEL", `${pattern} (${found.length} key${found.length > 1 ? "s" : ""})`);
    }
  } catch (err) {
    logger.warn(`Cache delete failed for ${pattern}: ${err.message}`);
  }
}

module.exports = { KEYS, getJSON, setJSON, del, delByPattern };
