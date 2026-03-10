const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const path = require("path");

const annoncesRoutes = require("./routes/annonces.routes");
const healthRoutes = require("./routes/health.routes");
const authRoutes = require("./routes/auth.routes");
const meRoutes = require("./routes/me.routes");
const adminRoutes = require("./routes/admin.routes");
const encadrantRoutes = require("./routes/encadrant.routes");
const etudiantRoutes = require("./routes/etudiant.routes");
const bibliothequeRoutes = require("./routes/bibliotheque.routes");
const aiRoutes = require("./routes/ai.routes");

const { notFoundHandler, errorHandler } = require("./middlewares/error.middleware");

const app = express();

// 1) Middlewares
app.use(cors());
app.use(express.json());
app.use(morgan("dev"));

// 2) Static files (uploads)
// ðŸ”’ On interdit l'accès direct aux PDF de rapports (ils passent par /etudiant/.../file et /encadrant/.../file)
app.use("/uploads/rapports", (req, res) => res.status(403).json({ error: "Accès interdit" }));
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// 3) Routes
app.use("/health", healthRoutes);
app.use("/auth", authRoutes);
app.use("/me", meRoutes);

app.use("/annonces", annoncesRoutes);
app.use("/admin", adminRoutes);
app.use("/encadrant", encadrantRoutes);
app.use("/etudiant", etudiantRoutes);
app.use("/bibliotheque", bibliothequeRoutes);
app.use("/ai", aiRoutes);

// 4) Errors
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
