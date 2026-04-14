const router = require("express").Router();
const pool = require("../db");
const { authRequired } = require("../middlewares/auth.middleware");

const { openRouterChat } = require("../services/ai.agent");
const { searchRapportsAI } = require("../services/aiSearch.service");
const { openRouterReportFeedback } = require("../services/aiFeedback.service");
const { buildFileResponseForRapport, buildFileResponseForVersion } = require("../services/rapportFiles.service");
const { extractPdfTextDetailed } = require("../services/pdfText.service");
const { ensureLatestVersionsIndexedForUser, indexRapportVersion } = require("../services/pdfIndex.service");

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getRapportMeta(rapportId) {
  const { rows } = await pool.query(
    `SELECT r.id_rapport,
            r.titre,
            r.type_rapport,
            r.format_academique,
            r.resume,
            r.sujet,
            r.mots_cles,
            r.statut_rapport,
            r.date_depot,
            e.nom_etudiant,
            e.prenom_etudiant,
            e.departement AS departement_etudiant,
            en.nom_encadrant,
            en.prenom_encadrant,
            en.type_encadrant,
            ent.nom_entreprise
     FROM public.rapport r
     JOIN public.etudiant e ON e.id_etudiant = r.id_etudiant
     JOIN public.encadrant en ON en.id_encadrant = r.id_encadrant
     LEFT JOIN public.entreprise ent ON ent.id_entreprise = r.id_entreprise
     WHERE r.id_rapport = $1`,
    [Number(rapportId)]
  );
  return rows[0] || null;
}

/**
 * Save AI feedback JSON to the version_rapport row.
 */
async function saveFeedbackToDb({ versionId, feedback, model }) {
  try {
    await pool.query(
      `UPDATE public.version_rapport
       SET ai_feedback = $1,
           ai_feedback_at = NOW(),
           ai_feedback_model = $2
       WHERE id_version = $3`,
      [JSON.stringify(feedback), String(model || ""), Number(versionId)]
    );
  } catch (e) {
    // Non-fatal: log but don't crash the request
    console.error("[ai.routes] saveFeedbackToDb error:", e?.message || e);
  }
}

/**
 * Load the saved AI feedback for the latest version of a rapport.
 */
async function loadSavedFeedback(rapportId) {
  try {
    const { rows } = await pool.query(
      `SELECT id_version,
              ai_feedback,
              ai_feedback_at,
              ai_feedback_model
       FROM public.version_rapport
       WHERE id_rapport = $1
         AND ai_feedback IS NOT NULL
       ORDER BY numero_version DESC, id_version DESC
       LIMIT 1`,
      [Number(rapportId)]
    );
    if (!rows[0] || !rows[0].ai_feedback) return null;
    return {
      versionId: rows[0].id_version,
      feedback: rows[0].ai_feedback,
      savedAt: rows[0].ai_feedback_at,
      model: rows[0].ai_feedback_model || null,
    };
  } catch (e) {
    // Non-fatal (columns may not exist yet if migration not run)
    return null;
  }
}

// ─── POST /ai/chat ─────────────────────────────────────────────────────────────
router.post("/chat", authRequired, async (req, res, next) => {
  try {
    const { message, history } = req.body || {};
    if (!message || String(message).trim().length === 0) {
      return res.status(400).json({ error: "message est obligatoire" });
    }
    const out = await openRouterChat({
      role: req.user.role,
      userId: req.user.id,
      message,
      history,
    });
    return res.json(out);
  } catch (e) {
    return next(e);
  }
});

// ─── POST /ai/search/rapports ──────────────────────────────────────────────────
router.post("/search/rapports", authRequired, async (req, res, next) => {
  try {
    const role = req.user?.role;
    if (role !== "ETUDIANT" && role !== "ENCADRANT") {
      return res.status(403).json({ error: "Accès interdit" });
    }
    const query = String(req.body?.query || "").trim();
    if (!query) {
      return res.status(400).json({ error: "query est obligatoire" });
    }
    const limit = Math.min(50, Math.max(1, Number(req.body?.limit || 20)));
    const offset = Math.max(0, Number(req.body?.offset || 0));
    const out = await searchRapportsAI({ role, userId: req.user.id, query, limit, offset });
    return res.json(out);
  } catch (e) {
    return next(e);
  }
});

// ─── POST /ai/search/reindex ───────────────────────────────────────────────────
router.post("/search/reindex", authRequired, async (req, res, next) => {
  try {
    const role = req.user?.role;
    if (role !== "ETUDIANT" && role !== "ENCADRANT") {
      return res.status(403).json({ error: "Accès interdit" });
    }
    const forceVersionId = req.body?.versionId != null ? Number(req.body.versionId) : null;
    if (forceVersionId) {
      const out = await indexRapportVersion({ versionId: forceVersionId, role, userId: req.user.id });
      return res.json({ indexed: 1, versionId: forceVersionId, extraction: out });
    }
    const out = await ensureLatestVersionsIndexedForUser({ role, userId: req.user.id, limit: 100 });
    return res.json(out);
  } catch (e) {
    return next(e);
  }
});

// ─── GET /ai/feedback/rapport/:rapportId ──────────────────────────────────────
// Returns the last saved AI feedback for a rapport (without re-generating).
router.get("/feedback/rapport/:rapportId", authRequired, async (req, res, next) => {
  try {
    const role = req.user?.role;
    if (role !== "ETUDIANT" && role !== "ENCADRANT") {
      return res.status(403).json({ error: "Accès interdit" });
    }
    const rapportId = Number(req.params.rapportId);
    if (!rapportId) return res.status(400).json({ error: "rapportId invalide" });

    const saved = await loadSavedFeedback(rapportId);
    if (!saved) {
      return res.status(404).json({ error: "Aucun feedback sauvegardé pour ce rapport." });
    }
    return res.json({
      feedback: saved.feedback,
      savedAt: saved.savedAt,
      model: saved.model,
    });
  } catch (e) {
    return next(e);
  }
});

// ─── POST /ai/feedback/rapport ────────────────────────────────────────────────
// body: { rapportId?, versionId?, rubric?, language?, maxChars?, text? }
router.post("/feedback/rapport", authRequired, async (req, res, next) => {
  try {
    const role = req.user?.role;
    if (role !== "ETUDIANT" && role !== "ENCADRANT") {
      return res.status(403).json({ error: "Accès interdit" });
    }

    const rapportId  = req.body?.rapportId  != null ? Number(req.body.rapportId)  : null;
    const versionId  = req.body?.versionId  != null ? Number(req.body.versionId)  : null;
    if (!rapportId && !versionId) {
      return res.status(400).json({ error: "rapportId ou versionId est obligatoire" });
    }

    const rubric    = String(req.body?.rubric    || "").trim();
    const language  = String(req.body?.language  || "fr").trim() || "fr";
    const maxChars  = Math.min(180000, Math.max(5000, Number(req.body?.maxChars || 90000)));
    const providedText = String(req.body?.text || "").trim();

    // Resolve file path
    const fileResp = versionId
      ? await buildFileResponseForVersion({ role, userId: req.user.id, versionId })
      : await buildFileResponseForRapport({ role, userId: req.user.id, rapportId });

    const absPath  = fileResp?.absPath;
    const fileMeta = fileResp?.meta || {};
    const resolvedVersionId = Number(fileMeta?.id_version || versionId || 0) || null;

    // Extract text from PDF
    let reportText = "";
    let extraction = { ok: false, limited: false, reason: null, chars: 0 };

    if (providedText && providedText.length >= 50) {
      reportText = providedText.slice(0, maxChars);
      extraction = { ok: true, limited: true, reason: "Texte fourni manuellement", chars: reportText.length, totalPages: null, extractor: "manuel" };
    } else {
      const pdfOut = await extractPdfTextDetailed(absPath, { maxChars });
      if (pdfOut?.ok && pdfOut.text && pdfOut.text.trim().length >= 50) {
        reportText = pdfOut.text;
        extraction = {
          ok: true,
          limited: false,
          reason: null,
          chars: reportText.length,
          totalPages: pdfOut.pages?.length || 0,
          extractor: pdfOut.engine || "pdfjs-dist",
        };
      } else {
        extraction = {
          ok: false,
          limited: true,
          reason: pdfOut?.reason || "Extraction PDF échouée (PDF scanné / vide)",
          chars: 0,
          totalPages: 0,
          extractor: null,
        };
      }
    }

    // Stop if no text available
    const effectiveRapportId = Number(fileMeta?.id_rapport || rapportId || 0) || null;
    let rapportMeta = null;
    if (!reportText) {
      if (effectiveRapportId) rapportMeta = await getRapportMeta(effectiveRapportId);
      return res.status(422).json({
        error: "Extraction du texte PDF impossible. Le feedback IA nécessite le texte complet du rapport.",
        extraction,
        fileMeta,
        rapportMeta,
        hint: "Vérifiez que pdfjs-dist et pdf-parse sont installés, puis réessayez. Si le PDF est scanné, utilisez un PDF avec OCR.",
      });
    }

    if (effectiveRapportId) rapportMeta = await getRapportMeta(effectiveRapportId);

    // Call AI
    const out = await openRouterReportFeedback({ role, userId: req.user.id, reportText, rubric, language });

    if (!out.configured) {
      return res.status(500).json({
        error: "OPENROUTER_API_KEY manquante. Ajoutez-la dans .env puis redémarrez le serveur.",
      });
    }

    // Persist feedback to DB if successful
    if (out.feedback && resolvedVersionId) {
      await saveFeedbackToDb({ versionId: resolvedVersionId, feedback: out.feedback, model: out.model });
    }

    return res.json({
      configured: out.configured,
      model: out.model,
      latencyMs: out.latencyMs,
      usage: out.usage,
      fileMeta,
      rapportMeta,
      extraction,
      feedback: out.feedback,
      raw: out.feedback ? undefined : out.raw,
      savedAt: out.feedback && resolvedVersionId ? new Date().toISOString() : null,
    });
  } catch (e) {
    return next(e);
  }
});

module.exports = router;
