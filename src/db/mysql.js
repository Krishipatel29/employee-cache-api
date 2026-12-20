const mysql = require("mysql2/promise");
const config = require("../config/env");

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  allowPublicKeyRetrieval: config.db.allowPublicKeyRetrieval,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true, // return DATE columns as "2025-01-15" instead of JS Date objects
});

module.exports = pool;
