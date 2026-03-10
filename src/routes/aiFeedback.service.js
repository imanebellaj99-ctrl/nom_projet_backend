const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

function tryParseJsonLoose(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;

  try { return JSON.parse(s); } catch { /* ignore */ }

  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try { return JSON.parse(fenced[1]); } catch { /* ignore */ }
  }

  const m = s.match(/\{[\s\S]*\}/);
  if (m) {
    try { return JSON.parse(m[0]); } catch { /* ignore */ }
  }
  return null;
}

function buildSystemPrompt({ language = "fr" } = {}) {
  const lang = String(language || "fr").toLowerCase().startsWith("ar") ? "ARABE" : "FRANÇAIS";
  return `
Tu es un correcteur académique expert (rapports PFE / stage) et un relecteur exigeant.
Tu lis le contenu d'un rapport et tu produis un feedback PRÉCIS, ACTIONNABLE, CRÉDIBLE et IMPRESSIONNANT.
Le texte peut contenir des marqueurs comme [Page 3]. Tu dois t'en servir pour localiser les problèmes.

Contraintes de sortie (TRÈS IMPORTANT):
- Réponds uniquement par un JSON valide, sans texte autour.
- N'invente jamais une page. Si la page est inconnue, mets null.
- Le JSON doit respecter exactement ce schéma:

{
  "language": "${lang}",
  "summary": "string",
  "overall_score": 0,
  "top_pages_to_review": [
    {
      "page": 0,
      "reason": "string",
      "priority": "high|medium|low"
    }
  ],
  "strengths": ["string"],
  "issues": [
    {
      "title": "string",
      "severity": "low|medium|high",
      "page_start": 0,
      "page_end": 0,
      "evidence": "string",
      "why_it_matters": "string",
      "how_to_fix": "string",
      "example_rewrite": "string"
    }
  ],
  "structure_feedback": {
    "missing_sections": ["string"],
    "recommended_outline": ["string"]
  },
  "writing_feedback": {
    "clarity": "string",
    "grammar_spelling": "string",
    "terminology": "string"
  },
  "methodology_feedback": "string",
  "results_discussion_feedback": "string",
  "bibliography_feedback": "string",
  "next_steps": ["string"]
}

Règles de qualité:
- Base-toi uniquement sur le texte fourni.
- Sois concret: propose des corrections, reformulations et priorités.
- Donne entre 5 et 12 issues si le texte est assez riche.
- Privilégie les problèmes vraiment utiles à corriger pour impressionner l'encadrant.
- Si le texte est incomplet (PDF scanné / métadonnées seulement), ajoute une issue "Contenu incomplet".
`.trim();
}

async function openRouterReportFeedback({ role, userId, reportText, rubric = "", language = "fr" }) {
  const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (!apiKey) {
    return {
      configured: false,
      feedback: null,
      raw: null,
      model: null,
      note: "OPENROUTER_API_KEY manquante",
    };
  }

  const model = process.env.OPENROUTER_MODEL || "openrouter/free";
  const referer = process.env.OPENROUTER_HTTP_REFERER || process.env.FRONTEND_BASE_URL || "http://localhost:5173";
  const title = process.env.OPENROUTER_X_TITLE || "PFE-Rapports";

  const system = buildSystemPrompt({ language });

  const payload = {
    language: String(language || "fr"),
    rubric: String(rubric || "").slice(0, 2500),
    reportText: String(reportText || ""),
    meta: { role: role || null, userId: userId || null },
  };

  const started = Date.now();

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
        { role: "system", content: system },
        { role: "user", content: JSON.stringify(payload) },
      ],
      temperature: 0.2,
      response_format: { type: "json_object" },
    }),
  });

  const latencyMs = Date.now() - started;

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
  const parsed = tryParseJsonLoose(raw);

  return {
    configured: true,
    feedback: parsed,
    raw: String(raw || ""),
    model,
    latencyMs,
    usage: data?.usage || {},
  };
}

module.exports = { openRouterReportFeedback };
