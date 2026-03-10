const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

// Optionnel: log si la DB a un problème réseau
pool.on("error", (err) => {
  console.error("❌ Unexpected PG pool error:", err);
});

module.exports = pool;
