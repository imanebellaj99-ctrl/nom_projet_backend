const crypto = require("crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const { findAccountsByEmail, getAccountByRoleAndId, updatePasswordForRole } = require("./auth.service");

function sha256Hex(s) {
  return crypto.createHash("sha256").update(String(s || "")).digest("hex");
}

function ttlMinutes() {
  const v = Number(process.env.RESET_TOKEN_TTL_MIN || 30);
  return Number.isFinite(v) && v > 0 ? v : 30;
}

function buildResetLink(token) {
  const base = process.env.FRONTEND_BASE_URL || "http://localhost:5173";
  return `${base.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
}

// ✅ Reset password SANS nouvelle table:
// - Token = JWT signé (exp court)
// - Contient un "fingerprint" du password courant pour empêcher la réutilisation après changement.
async function requestPasswordReset(email) {
  const accounts = await findAccountsByEmail(email);
  if (!accounts || accounts.length === 0) return null;

  if (accounts.length > 1) {
    const err = new Error("Email utilisé par plusieurs comptes (ambigu)");
    err.code = "RESET_AMBIGUOUS";
    throw err;
  }

  if (!process.env.JWT_SECRET) {
    const err = new Error("JWT_SECRET manquant dans .env");
    err.code = "RESET_INVALID";
    throw err;
  }

  const user = accounts[0];
  const fp = sha256Hex(user.password);

  const token = jwt.sign(
    { typ: "pwdreset", role: user.role, id: user.id, fp },
    process.env.JWT_SECRET,
    { expiresIn: `${ttlMinutes()}m` }
  );

  return { token, role: user.role, userId: user.id };
}

async function resetPasswordWithToken(token, newPassword) {
  if (!process.env.JWT_SECRET) {
    const err = new Error("JWT_SECRET manquant dans .env");
    err.code = "RESET_INVALID";
    throw err;
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    const err = new Error("Token invalide ou expiré");
    err.code = "RESET_EXPIRED";
    throw err;
  }

  if (!payload || payload.typ !== "pwdreset" || !payload.role || !payload.id || !payload.fp) {
    const err = new Error("Token invalide");
    err.code = "RESET_INVALID";
    throw err;
  }

  const acc = await getAccountByRoleAndId(payload.role, payload.id);
  if (!acc) {
    const err = new Error("Compte introuvable");
    err.code = "RESET_INVALID";
    throw err;
  }

  // ✅ Si le mot de passe a changé depuis la génération du token, on invalide
  const currentFp = sha256Hex(acc.password);
  if (currentFp !== payload.fp) {
    const err = new Error("Token invalide (déjà utilisé ou ancien)");
    err.code = "RESET_INVALID";
    throw err;
  }

  const hash = await bcrypt.hash(newPassword, 10);
  await updatePasswordForRole(payload.role, payload.id, hash);
}

module.exports = { requestPasswordReset, resetPasswordWithToken, buildResetLink };
