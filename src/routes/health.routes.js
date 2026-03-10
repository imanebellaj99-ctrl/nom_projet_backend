const router = require("express").Router();
const pool = require("../db"); // connexion PostgreSQL

router.get("/", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      api: "ok",
      db: "ok",
      time: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      api: "ok",
      db: "down",
      error: err.message,
      time: new Date().toISOString(),
    });
  }
});

module.exports = router;
