const multer = require("multer");
const path = require("path");
const fs = require("fs");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(process.cwd(), "uploads", "rapports");
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "");
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
  fileFilter: (req, file, cb) => {
    const mime = String(file.mimetype || "").toLowerCase();
    const ok = mime === "application/pdf";
    cb(ok ? null : new Error("Format non supporté. PDF uniquement."), ok);
  },
});

const router = require("express").Router();
const { authRequired, roleRequired } = require("../middlewares/auth.middleware");
const {
  listEncadrants,
  listMyRapports,
  createRapport,
  addRapportVersion,
  submitFinalVersion,
  listMyNotifications,
  markNotificationRead,
} = require("../services/etudiant.service");

const {
  buildFileResponseForRapport,
  buildFileResponseForVersion,
  buildDisposition,
  listVersions,
} = require("../services/rapportFiles.service");

const {
  listConversationsForEtudiant,
  listMessagesBetween,
  sendMessageFromEtudiant,
  markReadAllForEtudiant,
} = require("../services/messagerie.service");

// sécurité: étudiant only
router.use(authRequired, roleRequired("ETUDIANT"));

// Encadrants (pour dropdown)
router.get("/encadrants", async (req, res, next) => {
  try {
    const { q = "", limit = "30", offset = "0" } = req.query;
    const data = await listEncadrants({ q, limit: Number(limit), offset: Number(offset) });
    res.json(data);
  } catch (e) { next(e); }
});

// Mes rapports
router.get("/rapports", async (req, res, next) => {
  try {
    const { q = "", limit = "20", offset = "0" } = req.query;
    const data = await listMyRapports({
      etudiantId: req.user.id,
      q,
      limit: Number(limit),
      offset: Number(offset),
    });
    res.json(data);
  } catch (e) { next(e); }
});

router.post("/rapports", upload.single("file"), async (req, res, next) => {
  try {
    const item = await createRapport({
      etudiantId: req.user.id,
      payload: req.body || {},
      file: req.file || null,
    });
    res.status(201).json({ item });
  } catch (e) { next(e); }
});

// ---------------- Fichiers / Versions ----------------
router.get("/rapports/:id/versions", async (req, res, next) => {
  try {
    const rapportId = Number(req.params.id);
    // access check via buildFileResponseForRapport
    await buildFileResponseForRapport({ role: "ETUDIANT", userId: req.user.id, rapportId });
    const items = await listVersions(rapportId);
    res.json({ items });
  } catch (e) { next(e); }
});

router.get("/rapports/:id/file", async (req, res, next) => {
  try {
    const rapportId = Number(req.params.id);
    const download = req.query.download === "1" || req.query.disposition === "attachment";
    const { absPath, meta } = await buildFileResponseForRapport({
      role: "ETUDIANT",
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
      role: "ETUDIANT",
      userId: req.user.id,
      versionId,
    });
    res.setHeader("Content-Type", meta.mime_type || "application/pdf");
    res.setHeader("Content-Disposition", buildDisposition({ download, filename: meta.original_filename }));
    return res.sendFile(absPath);
  } catch (e) { next(e); }
});

router.post("/rapports/:id/versions", upload.single("file"), async (req, res, next) => {
  try {
    const rapportId = Number(req.params.id);
    const version = await addRapportVersion({ etudiantId: req.user.id, rapportId, file: req.file || null });
    res.status(201).json({ version });
  } catch (e) { next(e); }
});

// Dépôt de la version finale (PDF) - sans changer la DB: on marque via original_filename
router.post("/rapports/:id/version-finale", upload.single("file"), async (req, res, next) => {
  try {
    const rapportId = Number(req.params.id);
    const version = await submitFinalVersion({ etudiantId: req.user.id, rapportId, file: req.file || null });
    res.status(201).json({ version });
  } catch (e) { next(e); }
});

// ---------------- Messagerie ----------------
router.get("/messages/conversations", async (req, res, next) => {
  try {
    const items = await listConversationsForEtudiant(req.user.id);
    res.json({ items });
  } catch (e) { next(e); }
});

router.get("/messages/with/:encadrantId", async (req, res, next) => {
  try {
    const encadrantId = Number(req.params.encadrantId);
    const { limit, offset } = req.query;
    const items = await listMessagesBetween({ etudiantId: req.user.id, encadrantId, limit, offset });
    res.json({ items });
  } catch (e) { next(e); }
});

router.post("/messages/with/:encadrantId", async (req, res, next) => {
  try {
    const encadrantId = Number(req.params.encadrantId);
    const message = await sendMessageFromEtudiant({ etudiantId: req.user.id, encadrantId, text: req.body?.text });
    res.status(201).json({ message });
  } catch (e) { next(e); }
});

router.post("/messages/with/:encadrantId/read-all", async (req, res, next) => {
  try {
    const encadrantId = Number(req.params.encadrantId);
    const updated = await markReadAllForEtudiant({ etudiantId: req.user.id, encadrantId });
    res.json({ updated });
  } catch (e) { next(e); }
});

// Notifications
router.get("/notifications", async (req, res, next) => {
  try {
    const { limit = "30", offset = "0" } = req.query;
    const data = await listMyNotifications({ etudiantId: req.user.id, limit: Number(limit), offset: Number(offset) });
    res.json(data);
  } catch (e) { next(e); }
});

router.put("/notifications/:id/read", async (req, res, next) => {
  try {
    const item = await markNotificationRead({ etudiantId: req.user.id, notificationId: Number(req.params.id) });
    res.json({ item });
  } catch (e) { next(e); }
});

module.exports = router;
