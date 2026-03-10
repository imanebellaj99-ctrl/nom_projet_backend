const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");

function buildAuthResetRouter(pool) {
  const router = express.Router();

  // 🔒 Anti brute force
  const limiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 10,
    message: { error: "Trop de tentatives. Réessayez plus tard." },
  });

  // ==============================
  // 1️⃣ Vérification informations personnelles
  // ==============================
  router.post("/verify-identity", limiter, async (req, res) => {
    try {
      const { role, email, code, dateNaissance, nom, prenom } = req.body;

      if (!role || !email) {
        return res.status(400).json({ error: "Informations manquantes." });
      }

      let user = null;

      if (role === "etudiant") {
        const result = await pool.query(
          `
          SELECT id_etudiant 
          FROM etudiant 
          WHERE LOWER(email_etudiant)=LOWER($1)
          AND code_etudiant=$2
          AND date_naissance=$3
        `,
          [email, code, dateNaissance]
        );

        if (result.rows.length === 0)
          return res.status(401).json({ error: "Informations incorrectes." });

        user = result.rows[0];
      }

      if (role === "encadrant") {
        const result = await pool.query(
          `
          SELECT id_encadrant 
          FROM encadrant 
          WHERE LOWER(email_encadrant)=LOWER($1)
          AND LOWER(nom_encadrant)=LOWER($2)
          AND LOWER(prenom_encadrant)=LOWER($3)
        `,
          [email, nom, prenom]
        );

        if (result.rows.length === 0)
          return res.status(401).json({ error: "Informations incorrectes." });

        user = result.rows[0];
      }

      if (role === "admin") {
        const result = await pool.query(
          `
          SELECT id_admin 
          FROM admin 
          WHERE LOWER(email_admin)=LOWER($1)
          AND LOWER(nom_admin)=LOWER($2)
          AND LOWER(prenom_admin)=LOWER($3)
        `,
          [email, nom, prenom]
        );

        if (result.rows.length === 0)
          return res.status(401).json({ error: "Informations incorrectes." });

        user = result.rows[0];
      }

      const token = crypto.randomBytes(32).toString("hex");
      const hash = crypto.createHash("sha256").update(token).digest("hex");

      await pool.query(
        `
        INSERT INTO password_reset (token_hash, role, user_id, expires_at)
        VALUES ($1, $2, $3, NOW() + interval '15 minutes')
      `,
        [hash, role, Object.values(user)[0]]
      );

      res.json({ resetToken: token });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Erreur serveur." });
    }
  });

  // ==============================
  // 2️⃣ Changer mot de passe
  // ==============================
  router.post("/reset-password", limiter, async (req, res) => {
    try {
      const { token, newPassword } = req.body;

      if (!token || !newPassword) {
        return res.status(400).json({ error: "Données invalides." });
      }

      const hash = crypto.createHash("sha256").update(token).digest("hex");

      const result = await pool.query(
        `
        SELECT * FROM password_reset
        WHERE token_hash=$1
        AND expires_at > NOW()
        AND used=false
      `,
        [hash]
      );

      if (result.rows.length === 0) {
        return res.status(400).json({ error: "Token invalide ou expiré." });
      }

      const { role, user_id } = result.rows[0];
      const passwordHash = await bcrypt.hash(newPassword, 10);

      if (role === "etudiant") {
        await pool.query(
          `UPDATE etudiant SET password=$1 WHERE id_etudiant=$2`,
          [passwordHash, user_id]
        );
      }

      if (role === "encadrant") {
        await pool.query(
          `UPDATE encadrant SET password_encadrant=$1 WHERE id_encadrant=$2`,
          [passwordHash, user_id]
        );
      }

      if (role === "admin") {
        await pool.query(
          `UPDATE admin SET password_admin=$1 WHERE id_admin=$2`,
          [passwordHash, user_id]
        );
      }

      await pool.query(
        `UPDATE password_reset SET used=true WHERE token_hash=$1`,
        [hash]
      );

      res.json({ message: "Mot de passe modifié avec succès." });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Erreur serveur." });
    }
  });

  return router;
}

module.exports = buildAuthResetRouter;
