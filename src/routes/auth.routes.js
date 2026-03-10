const router = require("express").Router();
const { authRequired } = require("../middlewares/auth.middleware");
const { login, forgotPassword, resetPassword, changePassword } = require("../controllers/auth.controller");

router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.post("/change-password", authRequired, changePassword);

module.exports = router;
