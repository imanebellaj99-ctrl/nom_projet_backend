const router = require("express").Router();
const { authRequired, roleRequired } = require("../middlewares/auth.middleware");
const { buildDisposition } = require("../services/rapportFiles.service");
const { listFinalReports, getFinalFileForAccess } = require("../services/bibliotheque.service");

// Accès: utilisateurs authentifiés (étudiant/encadrant/admin)
router.use(authRequired, roleRequired("ETUDIANT", "ENCADRANT", "ADMIN"));

// Liste des rapports finaux accessibles par département (même département)
router.get("/rapports-finaux", async (req, res, next) => {
  try {
    const { q = "", limit = "20", offset = "0", departement = null } = req.query;
    const data = await listFinalReports({
      role: req.user.role,
      userId: req.user.id,
      q,
      limit: Number(limit),
      offset: Number(offset),
      departement: departement ? String(departement) : null,
    });
    res.json(data);
  } catch (e) {
    next(e);
  }
});

// View (inline)
router.get("/rapports-finaux/:versionId/view", async (req, res, next) => {
  try {
    const versionId = Number(req.params.versionId);
    const { absPath, meta } = await getFinalFileForAccess({
      role: req.user.role,
      userId: req.user.id,
      versionId,
    });
    res.setHeader("Content-Type", meta.mime_type || "application/pdf");
    res.setHeader("Content-Disposition", buildDisposition({ download: false, filename: meta.original_filename }));
    return res.sendFile(absPath);
  } catch (e) {
    next(e);
  }
});

// Download (attachment)
router.get("/rapports-finaux/:versionId/download", async (req, res, next) => {
  try {
    const versionId = Number(req.params.versionId);
    const { absPath, meta } = await getFinalFileForAccess({
      role: req.user.role,
      userId: req.user.id,
      versionId,
    });
    res.setHeader("Content-Type", meta.mime_type || "application/pdf");
    res.setHeader("Content-Disposition", buildDisposition({ download: true, filename: meta.original_filename }));
    return res.sendFile(absPath);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
