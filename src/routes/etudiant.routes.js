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

// ─── GET /etudiant/search-suggestions ─────────────────────────────────────────
// Returns smart keyword suggestions for the search bar, based on:
//   1. The student's own reports (mots_cles + sujet + type_rapport)
//   2. All finalized reports from the student's department (bibliothèque)
// Returns up to 15 unique, clean keywords ordered by relevance/frequency.
router.get("/search-suggestions", async (req, res, next) => {
  try {
    const etudiantId = req.user.id;
    const pool = require("../db");

    // 1. Fetch student's own rapports keywords + department
    const { rows: studentRows } = await pool.query(
      `SELECT r.mots_cles, r.sujet, r.type_rapport, e.departement
       FROM public.rapport r
       JOIN public.etudiant e ON e.id_etudiant = r.id_etudiant
       WHERE r.id_etudiant = $1`,
      [etudiantId]
    );

    const departement = studentRows[0]?.departement || null;

    // 2. Fetch keywords from public finalized reports of the same department
    let deptRows = [];
    if (departement) {
      const { rows } = await pool.query(
        `SELECT r.mots_cles, r.sujet, r.type_rapport
         FROM public.rapport r
         JOIN public.etudiant e ON e.id_etudiant = r.id_etudiant
         WHERE e.departement = $1
           AND r.statut_rapport = 'accepte'
         LIMIT 100`,
        [departement]
      );
      deptRows = rows;
    }

    // 3. Parse and count keyword frequency
    const freq = new Map();

    function addKeyword(word) {
      const k = String(word || "").trim();
      if (!k || k.length < 3 || k.length > 60) return;
      // Normalize: capitalize first letter
      const norm = k.charAt(0).toUpperCase() + k.slice(1);
      freq.set(norm, (freq.get(norm) || 0) + 1);
    }

    // Department as top keyword
    if (departement) addKeyword(departement);

    // Process student's own reports (weighted higher)
    for (const row of studentRows) {
      if (row.mots_cles) {
        String(row.mots_cles).split(/[,;|/\n]+/).forEach(k => { addKeyword(k); addKeyword(k); }); // double weight
      }
      if (row.sujet) addKeyword(row.sujet);
      if (row.type_rapport) addKeyword(row.type_rapport);
    }

    // Process department's public reports
    for (const row of deptRows) {
      if (row.mots_cles) {
        String(row.mots_cles).split(/[,;|/\n]+/).forEach(k => addKeyword(k));
      }
      if (row.sujet) addKeyword(row.sujet);
    }

    // 4. Sort by frequency and return top 15
    const suggestions = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([keyword]) => keyword);

    return res.json({ suggestions, departement });
  } catch (e) {
    return next(e);
  }
});

module.exports = router;
