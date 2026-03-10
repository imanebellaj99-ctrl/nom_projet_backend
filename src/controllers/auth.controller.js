const jwt = require("jsonwebtoken");

const {
  findAccountsByEmail,
  verifyPassword,
  updateLastLogin,
  getAccountByRoleAndId,
  updatePasswordForRole,
} = require("../services/auth.service");

const {
  requestPasswordReset,
  resetPasswordWithToken,
  buildResetLink,
} = require("../services/passwordReset.service");

function isValidEmail(email) {
  return typeof email === "string" && email.includes("@") && email.length <= 100;
}

// ---------------- LOGIN ----------------
async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || typeof password !== "string" || password.length < 1) {
      return res.status(400).json({ error: "email et password sont obligatoires" });
    }

    const accounts = await findAccountsByEmail(email);

    if (accounts.length === 0) {
      return res.status(401).json({ error: "Identifiants invalides" });
    }

    if (accounts.length > 1) {
      return res.status(409).json({
        error: "Email utilisé par plusieurs comptes. Choisis un email unique dans toute l'application.",
      });
    }

    const user = accounts[0];

    const ok = await verifyPassword(password, user.password);
    if (!ok) return res.status(401).json({ error: "Identifiants invalides" });

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ error: "JWT_SECRET manquant dans .env" });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
    );

    await updateLastLogin(user.role, user.id);

    return res.json({
      token,
      user: { id: user.id, role: user.role, email: user.email },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------- FORGOT PASSWORD ----------------
// POST /auth/forgot-password { email }
async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: "Email invalide" });
    }

    // ✅ message générique: ne révèle jamais si l'email existe
    const result = await requestPasswordReset(email);

    // Toujours renvoyer une réponse OK (anti user-enum)
    const payload = { message: "Si un compte existe, un lien de réinitialisation a été envoyé." };

    if (result) {
      const link = buildResetLink(result.token);

      // ✅ DEV: afficher le lien en console
      console.log("🔐 RESET LINK:", link);

      // ✅ N'exposer le lien que si explicitement demandé
      if (process.env.RESET_DEBUG === "1" || process.env.NODE_ENV !== "production") {
        payload.debugResetLink = link;
      }
    }

    return res.json(payload);
  } catch (err) {
    next(err);
  }
}

// ---------------- RESET PASSWORD ----------------
// POST /auth/reset-password { token, password }
async function resetPassword(req, res, next) {
  try {
    const { token, password, newPassword } = req.body || {};
    const nextPassword = typeof password === "string" ? password : newPassword;

    if (typeof token !== "string" || token.length < 20) {
      return res.status(400).json({ error: "Token invalide" });
    }
    if (typeof nextPassword !== "string" || nextPassword.length < 8) {
      return res.status(400).json({ error: "Mot de passe: 8 caractères minimum" });
    }

    await resetPasswordWithToken(token, nextPassword);

    return res.json({ message: "Mot de passe mis à jour" });
  } catch (err) {
    if (err && (err.code === "RESET_INVALID" || err.code === "RESET_EXPIRED")) {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
}

// ---------------- CHANGE PASSWORD (connecté) ----------------
// POST /auth/change-password { currentPassword, newPassword }
async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (!req.user || !req.user.role || !req.user.id) {
      return res.status(401).json({ error: "Non authentifié" });
    }

    if (typeof currentPassword !== "string" || currentPassword.length < 1) {
      return res.status(400).json({ error: "Mot de passe actuel obligatoire" });
    }

    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return res.status(400).json({ error: "Nouveau mot de passe: 8 caractères minimum" });
    }

    const acc = await getAccountByRoleAndId(req.user.role, req.user.id);
    if (!acc) return res.status(404).json({ error: "Compte introuvable" });

    const ok = await verifyPassword(currentPassword, acc.password);
    if (!ok) return res.status(401).json({ error: "Mot de passe actuel incorrect" });

    const bcrypt = require("bcrypt");
    const hash = await bcrypt.hash(newPassword, 10);
    await updatePasswordForRole(req.user.role, req.user.id, hash);

    return res.json({ message: "Mot de passe mis à jour" });
  } catch (err) {
    next(err);
  }
}

module.exports = { login, forgotPassword, resetPassword, changePassword };
