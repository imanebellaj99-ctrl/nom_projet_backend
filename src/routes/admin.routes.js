const router = require("express").Router();
const { authRequired, roleRequired } = require("../middlewares/auth.middleware");
const {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getStats,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} = require("../services/admin.service");

const { listDepartements, addDepartement } = require("../services/departement.service");

// sécurité: admin only pour tout /admin/*
router.use(authRequired, roleRequired("ADMIN"));

// ---- DEPARTEMENTS (pour inscription encadrant) ----
router.get("/departements", async (req, res, next) => {
  try {
    const items = await listDepartements();
    res.json({ items });
  } catch (e) { next(e); }
});

router.post("/departements", async (req, res, next) => {
  try {
    const item = await addDepartement({ nom: (req.body || {}).nom });
    res.status(201).json({ item });
  } catch (e) { next(e); }
});


// ---- USERS ----
router.get("/etudiants", async (req, res, next) => {
  try {
    const { q = "", limit = "20", offset = "0" } = req.query;
    const data = await listUsers({ kind: "etudiants", q, limit: Number(limit), offset: Number(offset) });
    res.json(data);
  } catch (e) { next(e); }
});

router.post("/etudiants", async (req, res, next) => {
  try {
    const item = await createUser({ kind: "etudiants", payload: req.body || {} });
    res.status(201).json({ item });
  } catch (e) { next(e); }
});

router.put("/etudiants/:id", async (req, res, next) => {
  try {
    const item = await updateUser({ kind: "etudiants", id: Number(req.params.id), payload: req.body || {} });
    res.json({ item });
  } catch (e) { next(e); }
});

router.delete("/etudiants/:id", async (req, res, next) => {
  try {
    const ok = await deleteUser({ kind: "etudiants", id: Number(req.params.id) });
    res.json({ ok });
  } catch (e) { next(e); }
});

// Encadrants
router.get("/encadrants", async (req, res, next) => {
  try {
    const { q = "", limit = "20", offset = "0" } = req.query;
    const data = await listUsers({ kind: "encadrants", q, limit: Number(limit), offset: Number(offset) });
    res.json(data);
  } catch (e) { next(e); }
});

router.post("/encadrants", async (req, res, next) => {
  try {
    const item = await createUser({ kind: "encadrants", payload: req.body || {} });
    res.status(201).json({ item });
  } catch (e) { next(e); }
});

router.put("/encadrants/:id", async (req, res, next) => {
  try {
    const item = await updateUser({ kind: "encadrants", id: Number(req.params.id), payload: req.body || {} });
    res.json({ item });
  } catch (e) { next(e); }
});

router.delete("/encadrants/:id", async (req, res, next) => {
  try {
    const ok = await deleteUser({ kind: "encadrants", id: Number(req.params.id) });
    res.json({ ok });
  } catch (e) { next(e); }
});

// ---- STATS ----
router.get("/stats", async (req, res, next) => {
  try {
    const stats = await getStats();
    res.json(stats);
  } catch (e) { next(e); }
});


// ---- NOTIFICATIONS ----
router.get("/notifications", async (req, res, next) => {
  try {
    const { limit = "50", offset = "0", onlyUnread = "0" } = req.query;
    const data = await listNotifications({
      limit: Number(limit),
      offset: Number(offset),
      onlyUnread: String(onlyUnread) === "1",
    });
    res.json(data);
  } catch (e) { next(e); }
});

router.put("/notifications/:id/read", async (req, res, next) => {
  try {
    const ok = await markNotificationRead(Number(req.params.id));
    res.json({ ok });
  } catch (e) { next(e); }
});

router.put("/notifications/read-all", async (req, res, next) => {
  try {
    const count = await markAllNotificationsRead();
    res.json({ ok: true, count });
  } catch (e) { next(e); }
});


module.exports = router;
