const pool = require("../db");
const bcrypt = require("bcrypt");

// Cherche l'email dans admin, etudiant, encadrant (compatible a.sql)
async function findAccountsByEmail(email) {
  const q = `
    SELECT id, email, password, role
    FROM (
      SELECT id_admin AS id, email_admin AS email, password_admin AS password, 'ADMIN' AS role
      FROM public.admin
      WHERE email_admin = $1

      UNION ALL

      SELECT id_etudiant AS id, email_etudiant AS email, password AS password, 'ETUDIANT' AS role
      FROM public.etudiant
      WHERE email_etudiant = $1

      UNION ALL

      SELECT id_encadrant AS id, email_encadrant AS email, password_encadrant AS password, 'ENCADRANT' AS role
      FROM public.encadrant
      WHERE email_encadrant = $1
    ) u;
  `;
  const res = await pool.query(q, [email]);
  return res.rows; // 0, 1 (normal), ou >1 (si email dupliqué entre tables)
}

function looksLikeBcrypt(hash) {
  return typeof hash === "string" && hash.startsWith("$2");
}

async function verifyPassword(plain, stored) {
  if (!stored) return false;

  // ✅ Cas normal: passwords hashés bcrypt
  if (looksLikeBcrypt(stored)) {
    return bcrypt.compare(plain, stored);
  }

  // ⚠️ Cas "dev": password en clair (pas recommandé)
  // Si tu hashes correctement, ce bloc ne servira plus.
  return plain === stored;
}

async function updateLastLogin(role, id) {
  if (role === "ETUDIANT") {
    await pool.query(
      "UPDATE public.etudiant SET date_connexion = now() WHERE id_etudiant = $1",
      [id]
    );
  } else if (role === "ENCADRANT") {
    await pool.query(
      "UPDATE public.encadrant SET date_connexion_last = now() WHERE id_encadrant = $1",
      [id]
    );
  }
  // ADMIN: pas de champ dans a.sql → on ne fait rien
}

// ---------------- Helpers: account by role/id ----------------

async function getAccountByRoleAndId(role, id) {
  if (!role || !id) return null;

  if (role === "ETUDIANT") {
    const { rows } = await pool.query(
      `SELECT id_etudiant AS id, email_etudiant AS email, password AS password
       FROM public.etudiant WHERE id_etudiant=$1`,
      [id]
    );
    return rows[0] || null;
  }

  if (role === "ENCADRANT") {
    const { rows } = await pool.query(
      `SELECT id_encadrant AS id, email_encadrant AS email, password_encadrant AS password
       FROM public.encadrant WHERE id_encadrant=$1`,
      [id]
    );
    return rows[0] || null;
  }

  if (role === "ADMIN") {
    const { rows } = await pool.query(
      `SELECT id_admin AS id, email_admin AS email, password_admin AS password
       FROM public.admin WHERE id_admin=$1`,
      [id]
    );
    return rows[0] || null;
  }

  return null;
}

async function updatePasswordForRole(role, id, passwordHash) {
  if (role === "ETUDIANT") {
    await pool.query("UPDATE public.etudiant SET password=$1 WHERE id_etudiant=$2", [passwordHash, id]);
    return;
  }
  if (role === "ENCADRANT") {
    await pool.query(
      "UPDATE public.encadrant SET password_encadrant=$1 WHERE id_encadrant=$2",
      [passwordHash, id]
    );
    return;
  }
  if (role === "ADMIN") {
    await pool.query("UPDATE public.admin SET password_admin=$1 WHERE id_admin=$2", [passwordHash, id]);
    return;
  }

  const err = new Error("Role invalide");
  err.status = 400;
  throw err;
}

module.exports = {
  findAccountsByEmail,
  verifyPassword,
  updateLastLogin,
  // ✅ utilisé par change-password / reset-password (sans nouvelle table)
  getAccountByRoleAndId,
  updatePasswordForRole,
};
