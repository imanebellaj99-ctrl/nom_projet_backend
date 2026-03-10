const router = require("express").Router();
const pool = require("../db");
const { authRequired } = require("../middlewares/auth.middleware");

const { openRouterChat } = require("../services/ai.agent");
const { searchRapportsAI } = require("../services/aiSearch.service");
const { openRouterReportFeedback } = require("../services/aiFeedback.service");
const { buildFileResponseForRapport, buildFileResponseForVersion } = require("../services/rapportFiles.service");
const { extractPdfTextDetailed } = require("../services/pdfText.service");
const { ensureLatestVersionsIndexedForUser, indexRapportVersion } = require("../services/pdfIndex.service");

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

function buildFallbackReportText(meta, reason) {
  const safe = (v) => String(v ?? "").trim();
  return [
    "[IMPORTANT] Le texte complet du PDF n'a PAS pu Ãªtre extrait.",
    `Raison probable: ${reason || "PDF scannÃ© / vide / non-extractible"}`,
    "Tu dois produire un feedback en te basant uniquement sur les MÃ‰TADONNÃ‰ES ci-dessous.",
    "Si c'est insuffisant, ajoute un item dans issues pour demander une version texte (PDF OCR).",
    "",
    `Titre: ${safe(meta?.titre) || "â€”"}`,
    `Type: ${safe(meta?.type_rapport) || "â€”"}`,
    `Format acadÃ©mique: ${safe(meta?.format_academique) || "â€”"}`,
    `Sujet: ${safe(meta?.sujet) || "â€”"}`,
    `RÃ©sumÃ©: ${safe(meta?.resume) || "â€”"}`,
    `Mots-clÃ©s: ${safe(meta?.mots_cles) || "â€”"}`,
    `Statut: ${safe(meta?.statut_rapport) || "â€”"}`,
    `Entreprise: ${safe(meta?.nom_entreprise) || "â€”"}`,
    `Ã‰tudiant: ${safe(meta?.prenom_etudiant)} ${safe(meta?.nom_etudiant)}`.trim(),
    `DÃ©partement: ${safe(meta?.departement_etudiant) || "â€”"}`,
    `Encadrant: ${safe(meta?.prenom_encadrant)} ${safe(meta?.nom_encadrant)} (${safe(meta?.type_encadrant) || "â€”"})`.trim(),
  ].join("\n");
}

// POST /ai/chat
// body: { message: string, history?: [{role:'user'|'assistant', content:string}] }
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

// POST /ai/search/rapports
// body: { query: string, limit?: number, offset?: number }
// roles: ETUDIANT | ENCADRANT
router.post("/search/rapports", authRequired, async (req, res, next) => {
  try {
    const role = req.user?.role;
    if (role !== "ETUDIANT" && role !== "ENCADRANT") {
      return res.status(403).json({ error: "AccÃ¨s interdit" });
    }

    const query = String(req.body?.query || "").trim();
    if (!query) {
      return res.status(400).json({ error: "query est obligatoire" });
    }

    const limit = Math.min(50, Math.max(1, Number(req.body?.limit || 20)));
    const offset = Math.max(0, Number(req.body?.offset || 0));

    const out = await searchRapportsAI({
      role,
      userId: req.user.id,
      query,
      limit,
      offset,
    });

    return res.json(out);
  } catch (e) {
    return next(e);
  }
});


// POST /ai/search/reindex
router.post("/search/reindex", authRequired, async (req, res, next) => {
  try {
    const role = req.user?.role;
    if (role !== "ETUDIANT" && role !== "ENCADRANT") {
      return res.status(403).json({ error: "AccÃ¨s interdit" });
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

// POST /ai/feedback/rapport
// body: { rapportId?: number, versionId?: number, rubric?: string, language?: 'fr'|'ar', maxChars?: number, text?: string }
// roles: ETUDIANT | ENCADRANT
router.post("/feedback/rapport", authRequired, async (req, res, next) => {
  try {
    const role = req.user?.role;
    if (role !== "ETUDIANT" && role !== "ENCADRANT") {
      return res.status(403).json({ error: "AccÃ¨s interdit" });
    }

    const rapportId = req.body?.rapportId != null ? Number(req.body.rapportId) : null;
    const versionId = req.body?.versionId != null ? Number(req.body.versionId) : null;
    if (!rapportId && !versionId) {
      return res.status(400).json({ error: "rapportId ou versionId est obligatoire" });
    }

    const rubric = String(req.body?.rubric || "").trim();
    const language = String(req.body?.language || "fr").trim() || "fr";
    const maxChars = Math.min(180000, Math.max(5000, Number(req.body?.maxChars || 90000)));

    // Optional: user can provide extracted text manually (useful for scanned PDFs)
    const providedText = String(req.body?.text || "").trim();

    const fileResp = versionId
      ? await buildFileResponseForVersion({ role, userId: req.user.id, versionId })
      : await buildFileResponseForRapport({ role, userId: req.user.id, rapportId });

    const absPath = fileResp?.absPath;
    const fileMeta = fileResp?.meta || {};

    let reportText = "";
    let extraction = {
      ok: false,
      limited: false,
      reason: null,
      chars: 0,
    };

    if (providedText && providedText.length >= 50) {
      reportText = providedText.slice(0, maxChars);
      extraction = { ok: true, limited: true, reason: "Texte fourni manuellement", chars: reportText.length };
    } else {
      const pdfOut = await extractPdfTextDetailed(absPath, { maxChars });
      if (pdfOut?.ok && pdfOut.text && pdfOut.text.trim().length >= 50) {
        reportText = pdfOut.text;
        extraction = { ok: true, limited: false, reason: null, chars: reportText.length, engine: pdfOut.engine, pages: pdfOut.pages?.length || 0 };
      } else {
        extraction = { ok: false, limited: true, reason: pdfOut?.reason || "Extraction PDF Ã©chouÃ©e (PDF scannÃ© / vide)", chars: 0 };
      }
    }

    // If extraction failed: stop with explicit error (avoid misleading feedback based only on metadata)
    let rapportMeta = null;
    const effectiveRapportId = Number(fileMeta?.id_rapport || rapportId || null);
    if (!reportText) {
      if (effectiveRapportId) {
        rapportMeta = await getRapportMeta(effectiveRapportId);
      }
      return res.status(422).json({
        error: "Extraction du texte PDF impossible. Le feedback IA a besoin du texte complet du rapport.",
        extraction,
        fileMeta,
        rapportMeta,
        hint: "Verifie que pdfjs-dist et pdf-parse sont installes, puis reessaie. Si le PDF est scanne, utilise un PDF avec OCR.",
      });
    } else if (effectiveRapportId) {
      // still useful to return
      rapportMeta = await getRapportMeta(effectiveRapportId);
    }

    const out = await openRouterReportFeedback({
      role,
      userId: req.user.id,
      reportText,
      rubric,
      language,
    });

    if (!out.configured) {
      return res.status(500).json({
        error: "OPENROUTER_API_KEY manquante. Ajoute-la dans .env puis redÃ©marre le serveur.",
      });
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
    });
  } catch (e) {
    return next(e);
  }
});

module.exports = router;

