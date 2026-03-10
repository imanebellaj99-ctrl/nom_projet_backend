const crypto = require("crypto");

function generateResetToken() {
  // URL-safe token
  return crypto.randomBytes(32).toString("base64url");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

module.exports = { generateResetToken, hashToken };
