const { listAnnonces, createAnnonce } = require("../services/annonces.service");

async function getAll(req, res, next) {
  try {
    const annonces = await listAnnonces();
    res.json({ annonces });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const { titre_annonce, text_annonce, fichier_annonce } = req.body;

    if (!titre_annonce || !text_annonce) {
      return res.status(400).json({ error: "titre_annonce et text_annonce sont obligatoires" });
    }

    // req.user vient du middleware JWT (authRequired)
    const id_admin = req.user.id;

    const annonce = await createAnnonce({
      titre_annonce,
      text_annonce,
      fichier_annonce,
      id_admin,
    });

    res.status(201).json({ annonce });
  } catch (err) {
    next(err);
  }
}

module.exports = { getAll, create };
