const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

function tryParseJsonLoose(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  try { return JSON.parse(s); } catch {}
  const m = s.match(/\{[\s\S]*\}/);
  if (m) {
    try { return JSON.parse(m[0]); } catch {}
  }
  return null;
}

function buildSystemPrompt({ language = "fr" } = {}) {
  const lang = String(language || "fr").toLowerCase().startsWith("ar") ? "ARABE" : "FRANÇAIS";
  return `
Tu es un expert senior en relecture académique et en amélioration éditoriale de rapports PFE / stage.
Tu dois produire un diagnostic très haut niveau, très concret, très crédible pour impressionner un encadrant exigeant.

Contraintes de sortie:
- Réponds uniquement par un JSON valide, sans aucun texte avant/après.
- N'invente jamais un numéro de page si tu n'as pas d'indice textuel fort. Quand l'information est incertaine, laisse null.
- Base-toi uniquement sur le contenu fourni.
- Donne des corrections actionnables, élégantes et professionnelles.
- Mets en avant les problèmes les plus importants d'abord.

JSON attendu exactement:
{
  "language": "${lang}",
  "summary": "string",
  "overall_score": 0,
  "readiness_verdict": "Non prêt|À retravailler|Presque prêt|Prêt avec retouches",
  "document_health": {
    "structure": 0,
    "writing": 0,
    "methodology": 0,
    "results": 0,
    "references": 0
  },
  "strengths": ["string"],
  "priority_fixes": [
    {
      "title": "string",
      "why_it_matters": "string",
      "expected_impact": "string",
      "page_start": 0,
      "page_end": 0
    }
  ],
  "issues": [
    {
      "title": "string",
      "category": "structure|writing|methodology|results|bibliography|formatting|consistency|evidence",
      "severity": "low|medium|high|critical",
      "page_start": 0,
      "page_end": 0,
      "evidence": "string",
      "why_it_is_a_problem": "string",
      "how_to_fix": "string",
      "example_rewrite": "string",
      "revised_text": "string",
      "confidence": 0-100
    }
  ],
  "page_focus": [
    {
      "page": 0,
      "diagnosis": "string",
      "fix_now": ["string"]
    }
  ],
  "structure_feedback": {
    "missing_sections": ["string"],
    "recommended_outline": ["string"]
  },
  "writing_feedback": {
    "clarity": "string",
    "grammar_spelling": "string",
    "terminology": "string",
    "academic_tone": "string"
  },
  "methodology_feedback": "string",
  "results_discussion_feedback": "string",
  "bibliography_feedback": "string",
  "final_recommendation": "string",
  "next_steps": ["string"]
}

Règles de qualité:
- Le champ evidence doit citer un passage ou décrire le manque observé.
- revised_text doit proposer une version améliorée quand c'est possible.
- page_focus doit cibler les pages qui méritent une correction prioritaire.
- S'il manque du contenu ou si le PDF semble partiellement extractible, ajoute un problème explicite sur ce point.
`.trim();
}

async function openRouterReportFeedback({ role, userId, reportText, rubric = "", language = "fr", analysisContext = {} }) {
  const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (!apiKey) {
    return { configured: false, feedback: null, raw: null, model: null, note: "OPENROUTER_API_KEY manquante" };
  }

  const model = process.env.OPENROUTER_MODEL || "openrouter/free";
  const referer = process.env.OPENROUTER_HTTP_REFERER || process.env.FRONTEND_BASE_URL || "http://localhost:5173";
  const title = process.env.OPENROUTER_X_TITLE || "PFE-Rapports";

  const payload = {
    language: String(language || "fr"),
    rubric: String(rubric || "").slice(0, 4000),
    reportText: String(reportText || ""),
    analysisContext,
    meta: { role: role || null, userId: userId || null },
  };

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": referer,
      "X-Title": title,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: buildSystemPrompt({ language }) },
        { role: "user", content: JSON.stringify(payload) },
      ],
      temperature: 0.15,
      response_format: { type: "json_object" },
    }),
  });

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const msg = data?.error?.message || data?.error || text || "Erreur OpenRouter (feedback)";
    const err = new Error(msg);
    err.status = 502;
    throw err;
  }

  const raw = data?.choices?.[0]?.message?.content ?? "";
  return {
    configured: true,
    feedback: tryParseJsonLoose(raw),
    raw: String(raw || ""),
    model,
    latencyMs: Number(data?.usage?.latency_ms || 0) || undefined,
    usage: data?.usage || {},
  };
}

module.exports = { openRouterReportFeedback };
