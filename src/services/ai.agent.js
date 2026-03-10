const pool = require("../db");

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

function requireEnv(name) {
  const v = process.env[name];
  if (!v) {
    const err = new Error(`Variable d'environnement manquante: ${name}`);
    err.status = 500;
    throw err;
  }
  return v;
}

function buildSystemPrompt(role) {
  // Prompt orienté "plateforme de gestion des rapports" + support rédaction.
  // IMPORTANT: garder général, pas de données sensibles.
  return `
Tu es un assistant IA intégré à une plateforme de gestion des rapports (PFE / stage).
Tu aides surtout les étudiants à:
- comprendre l'interface (rapports, annonces, notifications),
- rédiger un bon rapport (structure, résumé, mots-clés),
- comprendre les statuts (en_attente / valide / retour) et le feedback de l'encadrant,
- expliquer rapidement une partie technique (Node.js, PostgreSQL, API REST, JWT).

Règles:
- Réponds en FRANÇAIS.
- Sois clair, structuré (titres + puces), et concis.
- Si une info manque, pose 1 question courte.
- N'invente pas de données (pas de "statistiques" ou "contenu de DB" si non fourni).
`.trim();
}

async function openRouterChat({ role, userId, message, history = [] }) {
  const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (!apiKey) {
    return {
      answer: "⚠️ Le chatbot IA n\'est pas configuré. Ajoute OPENROUTER_API_KEY dans le fichier .env du backend puis redémarre le serveur (npm run dev).",
      configured: false,
    };
  }
const model = process.env.OPENROUTER_MODEL || "openrouter/free";
  const referer = process.env.OPENROUTER_HTTP_REFERER || process.env.FRONTEND_BASE_URL || "http://localhost:5173";
  const title = process.env.OPENROUTER_X_TITLE || "PFE-Rapports";

  const system = buildSystemPrompt(role);

  // hard limit: on garde les 8 derniers messages max
  const cleanHistory = Array.isArray(history) ? history.slice(-8) : [];

  const messages = [
    { role: "system", content: system },
    ...cleanHistory
      .filter(m => m && typeof m === "object" && typeof m.role === "string" && typeof m.content === "string")
      .map(m => ({ role: m.role, content: m.content })),
    { role: "user", content: String(message || "").slice(0, 5000) },
  ];

  const started = Date.now();

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": referer,   // recommandé par OpenRouter (attribution)
      "X-Title": title,          // recommandé par OpenRouter (attribution)
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.3,
    }),
  });

  const latencyMs = Date.now() - started;

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* ignore */ }

  if (!res.ok) {
    const err = new Error(data?.error?.message || data?.error || text || "Erreur OpenRouter");
    err.status = 502;
    throw err;
  }

  const answer = data?.choices?.[0]?.message?.content ?? "";
  const usage = data?.usage || {};

  // log en base dans chatbot_interaction (si table existe)
  try {
    const cols = await pool.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='chatbot_interaction'`
    );
    if (cols.rowCount) {
      const idCols = { ADMIN: "id_admin", ETUDIANT: "id_etudiant", ENCADRANT: "id_encadrant" };
      const col = idCols[role] || null;

      if (col) {
        await pool.query(
          `INSERT INTO public.chatbot_interaction
            (question, reponse, ${col}, provider, model_name, latency_ms, prompt_tokens, completion_tokens, error)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            String(message || ""),
            String(answer || ""),
            userId,
            "openrouter",
            model,
            latencyMs,
            usage.prompt_tokens ?? null,
            usage.completion_tokens ?? null,
            null,
          ]
        );
      }
    }
  } catch {
    // on n'échoue pas le chat si le log DB échoue
  }

  return { answer, model, latencyMs, usage };
}

/**
 * Best-effort reranking of report candidates using OpenRouter.
 * Returns null / configured:false if OPENROUTER_API_KEY is missing.
 */
async function openRouterRerankRapports({ role, userId, query, candidates = [] }) {
  const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (!apiKey) {
    return { configured: false, orderedIds: null, model: null, note: "OPENROUTER_API_KEY manquante" };
  }

  const model = process.env.OPENROUTER_MODEL || "openrouter/free";
  const referer = process.env.OPENROUTER_HTTP_REFERER || process.env.FRONTEND_BASE_URL || "http://localhost:5173";
  const title = process.env.OPENROUTER_X_TITLE || "PFE-Rapports";

  const short = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);

  // Keep it small (cost control)
  const safeCandidates = Array.isArray(candidates) ? candidates.slice(0, 25) : [];

  const system = `Tu es un assistant de recherche pour une plateforme de rapports (PFE / stage).
Objectif: classer des rapports selon la pertinence par rapport à la requête utilisateur.
Règles:
- Ne fabrique pas de données.
- Retourne UNIQUEMENT un JSON compact avec la forme: {"orderedIds":[...]}.
- orderedIds doit contenir les ids (entiers) présents dans la liste fournie, triés du plus pertinent au moins pertinent.
`.trim();

  const user = {
    query: String(query || "").slice(0, 400),
    candidates: safeCandidates.map((c) => ({
      id: c.id,
      titre: short(c.titre, 160),
      sujet: short(c.sujet, 220),
      mots_cles: short(c.mots_cles, 220),
      resume: short(c.resume, 500),
      etudiant: short(c.etudiant, 120),
      entreprise: short(c.entreprise, 120),
      snippet: short(c.snippet, 650),
      page_hits: Array.isArray(c.page_hits) ? c.page_hits.slice(0, 8) : [],
      hybridScore: Number(c.hybridScore || 0),
      fts_rank: Number(c.fts_rank || 0),
    })),
  };

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": referer,
      "X-Title": title,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: JSON.stringify(user) },
      ],
      temperature: 0.0,
    }),
  });

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    return { configured: true, orderedIds: null, model, note: "Erreur OpenRouter (rerank)" };
  }

  const raw = data?.choices?.[0]?.message?.content ?? "";
  let parsed = null;
  try {
    parsed = JSON.parse(String(raw).trim());
  } catch {
    // sometimes the model wraps JSON in text; attempt to extract
    const m = String(raw).match(/\{[\s\S]*\}/);
    if (m) {
      try { parsed = JSON.parse(m[0]); } catch { parsed = null; }
    }
  }

  const orderedIds = Array.isArray(parsed?.orderedIds) ? parsed.orderedIds : null;
  return { configured: true, orderedIds, model, note: null };
}

module.exports = { openRouterChat, openRouterRerankRapports, openRouterExpandSearchQuery };

async function openRouterExpandSearchQuery({ query, localAnalysis = null }) {
  const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (!apiKey) {
    return { configured: false, model: null, note: "OPENROUTER_API_KEY manquante" };
  }

  const model = process.env.OPENROUTER_MODEL || "openrouter/free";
  const referer = process.env.OPENROUTER_HTTP_REFERER || process.env.FRONTEND_BASE_URL || "http://localhost:5173";
  const title = process.env.OPENROUTER_X_TITLE || "PFE-Rapports";

  const system = `Tu am�liores une requ�te de recherche de rapports acad�miques.
Retourne UNIQUEMENT un JSON compact avec la forme:
{"intent":"...","domains":[...],"terms":[...],"expandedTerms":[...],"source":"openrouter"}
R�gles:
- Pas d'explication hors JSON.
- expandedTerms = synonymes, concepts proches, termes m�tier associ�s.
- domains = th�mes principaux d�tect�s.
- terms = termes centraux � conserver.
- Maximum 12 expandedTerms.`.trim();

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": referer,
      "X-Title": title,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: JSON.stringify({ query: String(query || "").slice(0, 400), localAnalysis }) },
      ],
      temperature: 0.1,
    }),
  });

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    return { configured: true, model, note: "Erreur OpenRouter (expansion)" };
  }

  const rawOut = data?.choices?.[0]?.message?.content ?? "";
  let parsed = null;
  try {
    parsed = JSON.parse(String(rawOut).trim());
  } catch {
    const match = String(rawOut).match(/\{[\s\S]*\}/);
    if (match) {
      try { parsed = JSON.parse(match[0]); } catch { parsed = null; }
    }
  }

  return {
    configured: true,
    model,
    intent: parsed?.intent || null,
    domains: Array.isArray(parsed?.domains) ? parsed.domains : [],
    terms: Array.isArray(parsed?.terms) ? parsed.terms : [],
    expandedTerms: Array.isArray(parsed?.expandedTerms) ? parsed.expandedTerms : [],
    source: parsed?.source || "openrouter",
    note: null,
  };
}


