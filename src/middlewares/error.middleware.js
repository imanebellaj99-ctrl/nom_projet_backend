function notFoundHandler(req, res) {
  res.status(404).json({ error: "Route not found" });
}

function errorHandler(err, req, res, next) {
  console.error("❌ Error:", err);

  if (err.status) {
    return res.status(err.status).json({ error: err.message });
  }

  // Multer (upload errors)
  if (err && (err.name === "MulterError" || String(err.message||"").toLowerCase().includes("format") || String(err.message||"").toLowerCase().includes("pdf"))) {
    return res.status(400).json({ error: err.message });
  }

  // Conflit unique (ex: email déjà utilisé)
  if (err.code === "23505") {
    return res.status(409).json({ error: "Conflit: donnée déjà existante (ex: email)" });
  }

  // Trigger Postgres (unicité globale email etc.)
  if (err.code === "P0001") {
    return res.status(409).json({ error: err.message });
  }

  // ✅ En DEV, renvoyer un peu plus de contexte (sans stack) pour éviter les "Erreur serveur" impossibles à debug.
  const payload = { error: "Internal server error" };
  if ((process.env.NODE_ENV || "development") !== "production") {
    payload.details = err?.detail || err?.message || String(err);
    if (err?.constraint) payload.constraint = err.constraint;
  }
  return res.status(500).json(payload);
}


module.exports = { notFoundHandler, errorHandler };
