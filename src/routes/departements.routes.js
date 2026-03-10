const router = require("express").Router();
const { authRequired } = require("../middlewares/auth.middleware");
const { listDepartements, addDepartement } = require("../services/departement.service");

// GET /departements
// Liste pour autocomplete (admin + étudiant + encadrant). Pas de création dédiée:
// un nouveau département est créé dès qu'il est saisi puis sauvegardé sur un utilisateur.
router.get("/", authRequired, async (req, res, next) => {
  try {
    const items = await listDepartements();
    res.json({ items });
  } catch (e) {
    next(e);
  }
});

// POST /departements : créer un département (même logique que /admin/departements)
router.post("/", authRequired, async (req, res, next) => {
  try {
    // Dans ton projet, l'ajout existait déjà côté admin.
    // Ici on l'ouvre aux utilisateurs connectés pour garder le même UX partout.
    const saved = await addDepartement({ nom: req.body?.nom });
    res.status(201).json(saved);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
