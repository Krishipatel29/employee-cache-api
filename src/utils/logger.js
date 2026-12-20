const silent = process.env.NODE_ENV === "test";

function log(tag, message) {
  if (silent) return;
  console.log(`${new Date().toISOString()} [${tag}] ${message}`);
}

module.exports = {
  info: (message) => log("INFO", message),
  warn: (message) => log("WARN", message),
  error: (message) => log("ERROR", message),
  cache: (event, key) => log(`CACHE ${event}`, key),
};
