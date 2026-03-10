require("dotenv").config();

const fs = require("fs");
const path = require("path");

// ✅ si ton fichier DB est ailleurs, on adaptera, mais essaye d’abord ça :
const pool = require("./src/db");

async function main() {
  const sqlPath = path.join(__dirname, "sql", "password_reset.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");

  await pool.query(sql);
  console.log("✅ Table password_reset créée (ou déjà existante).");
  process.exit(0);
}

main().catch((e) => {
  console.error("❌ Erreur exécution SQL:", e.message || e);
  process.exit(1);
});
