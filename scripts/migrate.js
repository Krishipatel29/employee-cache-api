const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const config = require("../src/config/env");

async function migrate() {
  const connection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    allowPublicKeyRetrieval: config.db.allowPublicKeyRetrieval,
    multipleStatements: true,
  });

  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${config.db.database}\``);
  await connection.query(`USE \`${config.db.database}\``);

  const dir = path.join(__dirname, "..", "db", "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    await connection.query(fs.readFileSync(path.join(dir, file), "utf8"));
    console.log(`Applied ${file}`);
  }

  await connection.end();
  console.log(`Database "${config.db.database}" is ready.`);
}

migrate().catch((err) => {
  console.error(`Migration failed: ${err.message}`);
  process.exit(1);
});
