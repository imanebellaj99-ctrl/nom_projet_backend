const router = require("express").Router();
const { authRequired, roleRequired } = require("../middlewares/auth.middleware");
const {
  getEncadrantProfile,
  getEncadrantStats,
  listEncadrantRapports,
  getEncadrantRapport,
  updateRapportReview,
  listEncadrantNotifications,
  markNotifRead,
  markAllNotifsRead,
} = require("../services/encadrant.service");

const {
  buildFileResponseForRapport,
  buildFileResponseForVersion,
  buildDisposition,
  listVersions,
} = require("../services/rapportFiles.service");

const {
  listConversationsForEncadrant,
  listMessagesBetween,
  sendMessageFromEncadrant,
  markReadAllForEncadrant,
} = require("../services/messagerie.service");

// 🔒 encadrant only
router.use(authRequired, roleRequired("ENCADRANT"));

// --- Profile ---
router.get("/me", async (req, res, next) => {
  try {
    const me = await getEncadrantProfile(req.user.id);
    if (!me) return res.status(404).json({ error: "Encadrant introuvable" });
    res.json({ me });
  } catch (e) { next(e); }
});

// --- Stats ---
router.get("/stats", async (req, res, next) => {
  try {
    const stats = await getEncadrantStats(req.user.id);
    res.json(stats);
  } catch (e) { next(e); }
});

// --- Rapports ---
router.get("/rapports", async (req, res, next) => {
  try {
    const {
      q = "",
      etudiant = "",
      entreprise = "",
      statut = "",
      annee = "",
      sujet = "",
      id_etudiant = "",
      id_entreprise = "",
      limit = "20",
      offset = "0",
    } = req.query;

    const data = await listEncadrantRapports({
      encadrantId: req.user.id,
      q,
      etudiant,
      entreprise,
      statut,
      annee,
      sujet,
      id_etudiant,
      id_entreprise,
      limit: Number(limit),
      offset: Number(offset),
    });
    res.json(data);
  } catch (e) { next(e); }
});

router.get("/rapports/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const item = await getEncadrantRapport(req.user.id, id);
    if (!item) return res.status(404).json({ error: "Rapport introuvable" });
    res.json({ item });
  } catch (e) { next(e); }
});

// Update statut + feedback
router.put("/rapports/:id/review", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const item = await updateRapportReview(req.user.id, id, req.body || {});
    res.json({ item });
  } catch (e) { next(e); }
});

// --- Fichiers / Versions ---
router.get("/rapports/:id/versions", async (req, res, next) => {
  try {
    const rapportId = Number(req.params.id);
    await buildFileResponseForRapport({ role: "ENCADRANT", userId: req.user.id, rapportId });
    const items = await listVersions(rapportId);
    res.json({ items });
  } catch (e) { next(e); }
});

router.get("/rapports/:id/file", async (req, res, next) => {
  try {
    const rapportId = Number(req.params.id);
    const download = req.query.download === "1" || req.query.disposition === "attachment";
    const { absPath, meta } = await buildFileResponseForRapport({
      role: "ENCADRANT",
      userId: req.user.id,
      rapportId,
    });
    res.setHeader("Content-Type", meta.mime_type || "application/pdf");
    res.setHeader("Content-Disposition", buildDisposition({ download, filename: meta.original_filename }));
    return res.sendFile(absPath);
  } catch (e) { next(e); }
});

router.get("/versions/:versionId/file", async (req, res, next) => {
  try {
    const versionId = Number(req.params.versionId);
    const download = req.query.download === "1" || req.query.disposition === "attachment";
    const { absPath, meta } = await buildFileResponseForVersion({
      role: "ENCADRANT",
      userId: req.user.id,
      versionId,
    });
    res.setHeader("Content-Type", meta.mime_type || "application/pdf");
    res.setHeader("Content-Disposition", buildDisposition({ download, filename: meta.original_filename }));
    return res.sendFile(absPath);
  } catch (e) { next(e); }
});

// --- Messagerie ---
router.get("/messages/conversations", async (req, res, next) => {
  try {
    const items = await listConversationsForEncadrant(req.user.id);
    res.json({ items });
  } catch (e) { next(e); }
});

router.get("/messages/with/:etudiantId", async (req, res, next) => {
  try {
    const etudiantId = Number(req.params.etudiantId);
    const { limit, offset } = req.query;
    const items = await listMessagesBetween({ etudiantId, encadrantId: req.user.id, limit, offset });
    res.json({ items });
  } catch (e) { next(e); }
});

router.post("/messages/with/:etudiantId", async (req, res, next) => {
  try {
    const etudiantId = Number(req.params.etudiantId);
    const message = await sendMessageFromEncadrant({ encadrantId: req.user.id, etudiantId, text: req.body?.text });
    res.status(201).json({ message });
  } catch (e) { next(e); }
});

router.post("/messages/with/:etudiantId/read-all", async (req, res, next) => {
  try {
    const etudiantId = Number(req.params.etudiantId);
    const updated = await markReadAllForEncadrant({ encadrantId: req.user.id, etudiantId });
    res.json({ updated });
  } catch (e) { next(e); }
});

// --- Notifications ---
router.get("/notifs", async (req, res, next) => {
  try {
    const { limit = "20", offset = "0", unread = "0" } = req.query;
    const data = await listEncadrantNotifications(req.user.id, {
      limit: Number(limit),
      offset: Number(offset),
      onlyUnread: unread === "1" || unread === "true",
    });
    res.json(data);
  } catch (e) { next(e); }
});

router.put("/notifs/:id/read", async (req, res, next) => {
  try {
    const ok = await markNotifRead(req.user.id, Number(req.params.id));
    res.json({ ok });
  } catch (e) { next(e); }
});

router.put("/notifs/read-all", async (req, res, next) => {
  try {
    const n = await markAllNotifsRead(req.user.id);
    res.json({ ok: true, updated: n });
  } catch (e) { next(e); }
});

module.exports = router;
