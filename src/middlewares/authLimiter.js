const rateLimit = require("express-rate-limit");

/**
 * Rate limit configurable via env:
 * - AUTH_RATE_LIMIT_WINDOW_MS (default 10 minutes)
 * - AUTH_RATE_LIMIT_MAX (default 25)
 */
const authLimiter = rateLimit({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS || 10 * 60 * 1000),
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 25),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Trop de tentatives. Réessayez plus tard." },
});

module.exports = { authLimiter };
