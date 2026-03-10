const rateLimit = require("express-rate-limit");

const rateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 10, // 10 tentatives max
  message: {
    error: "Trop de tentatives. Réessayez plus tard."
  },
  standardHeaders: true,
  legacyHeaders: false
});

module.exports = rateLimiter;
