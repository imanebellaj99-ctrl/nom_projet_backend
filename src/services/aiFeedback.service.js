const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/**
 * Parse loosely a JSON string returned by an LLM.
 * Handles: raw JSON, markdown fences (```json...```), or embedded JSON object.
 */
function tryParseJsonLoose(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;

  // 1. Direct parse
  try { return JSON.parse(s); } catch { /* continue */ }

  // 2. Strip markdown code fences: ```json ... ``` or ``` ... ```
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try { return JSON.parse(fenced[1].trim()); } catch { /* continue */ }
  }

  // 3. Extract the largest {...} block
  const m = s.match(/\{[\s\S]*\}/);
  if (m) {
    try { return JSON.parse(m[0]); } catch { /* continue */ }
  }

  return null;
}

/**
 * Returns true if the parsed feedback has actual content
 * (not just an empty object or template values).
 */
function isFeedbackValid(feedback) {
  if (!feedback || typeof feedback !== "object") return false;
  const score = feedback.overall_score;
  const summary = String(feedback.summary || "").trim();
  const hasScore = typeof score === "number" && score > 0;
  const hasSummary = summary.length > 10 && summary !== "string";
  const hasIssues = Array.isArray(feedback.issues) && feedback.issues.length > 0;
  return hasScore || hasSummary || hasIssues;
}

function buildSystemPrompt({ language = "fr" } = {}) {
  const lang = String(language || "fr").toLowerCase().startsWith("ar") ? "ARABE" : "FRANÇAIS";

  return `Tu es un correcteur académique expert spécialisé dans les rapports PFE, stage et mémoire universitaire.
Tu lis le texte d'un rapport (extrait page par page) et tu produis un feedback PRÉCIS, ACTIONNABLE et PROFESSIONNEL.
Le texte contient des marqueurs [Page N] que tu utilises pour localiser exactement les problèmes.

═══════════════════════════════════════════════════════
RÈGLE ABSOLUE : Réponds UNIQUEMENT par un objet JSON valide.
- Aucun texte avant ou après le JSON.
- Aucune balise markdown, aucun bloc \`\`\`json.
- Toutes les valeurs numériques (scores, pages) doivent être des NOMBRES entiers, jamais des strings.
- Ne recopie pas les valeurs d'exemple ci-dessous : analyse le rapport et produis tes propres valeurs.
═══════════════════════════════════════════════════════

SCHÉMA JSON ATTENDU (valeurs entre <> = à remplacer par ton analyse réelle) :

{
  "language": "${lang}",
  "summary": "<Résumé global en 2-3 phrases : niveau général, points saillants, urgences>",
  "overall_score": <Entier 0-100 reflétant la qualité globale du rapport>,
  "readiness_verdict": "<Une seule valeur parmi : Non prêt | À retravailler | Presque prêt | Prêt avec retouches>",
  "document_health": {
    "structure": <Entier 0-100>,
    "writing": <Entier 0-100>,
    "methodology": <Entier 0-100>,
    "results": <Entier 0-100>,
    "references": <Entier 0-100>
  },
  "strengths": [
    "<Point fort concret observé dans le texte>"
  ],
  "priority_fixes": [
    {
      "title": "<Titre court de la correction prioritaire>",
      "why_it_matters": "<Pourquoi c'est important pour l'encadrant>",
      "expected_impact": "<Bénéfice concret si corrigé>",
      "page_start": <Numéro de page de début ou null>,
      "page_end": <Numéro de page de fin ou null>
    }
  ],
  "issues": [
    {
      "title": "<Titre du problème>",
      "category": "<Une valeur parmi : structure | writing | methodology | results | bibliography | formatting | consistency | evidence>",
      "severity": "<Une valeur parmi : low | medium | high | critical>",
      "page_start": <Numéro de page ou null>,
      "page_end": <Numéro de page ou null>,
      "evidence": "<Citation ou description précise du problème observé dans le texte>",
      "why_it_is_a_problem": "<Explication de l'impact négatif>",
      "how_to_fix": "<Instructions concrètes et actionnables>",
      "example_rewrite": "<Exemple de formulation améliorée>",
      "revised_text": "<Version corrigée proposée si applicable>",
      "confidence": <Entier 0-100>
    }
  ],
  "page_focus": [
    {
      "page": <Numéro de page>,
      "diagnosis": "<Diagnostic synthétique de la page>",
      "fix_now": ["<Action corrective prioritaire>"]
    }
  ],
  "structure_feedback": {
    "missing_sections": ["<Nom de section manquante ou mal positionnée>"],
    "recommended_outline": ["<1. Titre de section recommandée>"]
  },
  "writing_feedback": {
    "clarity": "<Commentaire sur la clarté de l'expression>",
    "grammar_spelling": "<Commentaire sur orthographe, grammaire, ponctuation>",
    "terminology": "<Commentaire sur la rigueur terminologique>",
    "academic_tone": "<Commentaire sur le registre académique>"
  },
  "methodology_feedback": "<Commentaire sur la rigueur et cohérence méthodologique>",
  "results_discussion_feedback": "<Commentaire sur la qualité des résultats et leur discussion>",
  "bibliography_feedback": "<Commentaire sur les références : format, diversité, récence, pertinence>",
  "final_recommendation": "<Recommandation finale concrète en 1-2 phrases>",
  "next_steps": [
    "<Action prioritaire numérotée à effectuer>"
  ]
}

RÈGLES DE QUALITÉ :
- overall_score doit refléter ton évaluation réelle (pas 0 ni 100).
- document_health scores : chaque dimension notée indépendamment sur 100.
- Produis entre 4 et 12 issues selon la richesse du texte.
- evidence doit citer un passage réel du texte ou décrire un manque précis.
- Si le texte est trop court ou semble incomplet, ajoute une issue "Contenu insuffisant" (severity: critical).
- Ne jamais inventer des informations absentes du texte fourni.`.trim();
}

async function openRouterReportFeedback({ role, userId, reportText, rubric = "", language = "fr" }) {
  const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (!apiKey) {
    return { configured: false, feedback: null, raw: null, model: null, note: "OPENROUTER_API_KEY manquante" };
  }

  const model = process.env.OPENROUTER_MODEL || "openrouter/free";
  const referer = process.env.OPENROUTER_HTTP_REFERER || process.env.FRONTEND_BASE_URL || "http://localhost:5173";
  const title = process.env.OPENROUTER_X_TITLE || "PFE-Rapports";

  const systemPrompt = buildSystemPrompt({ language });

  // Build the user message with context
  const userParts = [];
  if (rubric && rubric.trim()) {
    userParts.push(`CONSIGNES SUPPLÉMENTAIRES DE L'UTILISATEUR:\n${String(rubric).trim().slice(0, 2500)}\n`);
  }
  userParts.push(`TEXTE DU RAPPORT À ANALYSER:\n${String(reportText || "")}`);
  const userMessage = userParts.join("\n");

  const started = Date.now();

  const requestBody = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    temperature: 0.15,
    // response_format: json_object helps models that support it produce valid JSON
    // Some free models ignore it gracefully; tryParseJsonLoose handles the rest
    response_format: { type: "json_object" },
  };

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": referer,
      "X-Title": title,
    },
    body: JSON.stringify(requestBody),
  });

  const latencyMs = Date.now() - started;
  const text = await res.text();

  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }

  if (!res.ok) {
    const msg = data?.error?.message || data?.error || text || "Erreur OpenRouter (feedback)";
    const err = new Error(typeof msg === "object" ? JSON.stringify(msg) : String(msg));
    err.status = 502;
    throw err;
  }

  const raw = data?.choices?.[0]?.message?.content ?? "";
  const parsed = tryParseJsonLoose(raw);

  // If the model returned something parseable but clearly empty (template only),
  // keep raw for display but return feedback as null so the UI shows raw instead
  const feedback = isFeedbackValid(parsed) ? parsed : null;
  const rawToReturn = feedback ? undefined : String(raw || "");

  return {
    configured: true,
    feedback,
    raw: rawToReturn,
    model,
    latencyMs,
    usage: data?.usage || {},
  };
}

module.exports = { openRouterReportFeedback };
