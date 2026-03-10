const router = require("express").Router();
const { getAll, create } = require("../controllers/annonces.controller");
const { authRequired, roleRequired } = require("../middlewares/auth.middleware");

// tout connecté peut voir
router.get("/", authRequired, getAll);

// admin seul peut créer
router.post("/", authRequired, roleRequired("ADMIN"), create);

module.exports = router;
