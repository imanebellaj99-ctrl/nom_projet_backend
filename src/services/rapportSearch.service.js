const pool = require("../db");
const { normalizeSearchText } = require("./pdfText.service");

const { buildLocalExpansion, mergeSemanticAnalyses, uniqueTerms } = require("./semanticDomains.service");
const { openRouterExpandSearchQuery, openRouterRerankRapports } = require("./ai.agent");

const _colsCache = new Map();

function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

async function getColumns(table) {
  const hit = _colsCache.get(table);
  const now = Date.now();
  if (hit && now - hit.at < 5 * 60 * 1000) return hit.cols;

  const { rows } = await pool.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`,
    [table]
  );
  const cols = new Set(rows.map((row) => row.column_name));
  _colsCache.set(table, { at: now, cols });
  return cols;
}

async function getDynamicColumns() {
  const [etudiantCols, encadrantCols] = await Promise.all([getColumns("etudiant"), getColumns("encadrant")]);
  return {
    etudiantDeptExpr: etudiantCols.has("departement") ? "e.departement" : (etudiantCols.has("filiere") ? "e.filiere" : "NULL"),
    encadrantDeptExpr: encadrantCols.has("departement") ? "enc.departement" : (encadrantCols.has("specialite") ? "enc.specialite" : "NULL"),
  };
}

function quoteWebsearchTerm(term) {
  const safe = String(term || "").replace(/"/g, " ").trim();
  if (!safe) return "";
  return safe.includes(" ") ? `"${safe}"` : safe;
}

function buildWebsearchOrQuery(terms = []) {
  const cleaned = uniqueTerms(terms).slice(0, 12).map(quoteWebsearchTerm).filter(Boolean);
  return cleaned.join(" OR ");
}

function countOccurrences(haystack, needle) {
  if (!haystack || !needle) return 0;
  let count = 0;
  let pos = 0;
  while (true) {
    const found = haystack.indexOf(needle, pos);
    if (found < 0) break;
    count += 1;
    pos = found + needle.length;
  }
  return count;
}

function buildMetadataBlob(row) {
  return [
    row?.titre,
    row?.resume,
    row?.sujet,
    row?.mots_cles,
    row?.type_rapport,
    row?.format_academique,
    row?.statut_rapport,
    row?.feedback_encadrant,
    row?.nom_etudiant,
    row?.prenom_etudiant,
    row?.email_etudiant,
    row?.code_etudiant,
    row?.departement,
    row?.nom_entreprise,
    row?.secteur,
    row?.ville,
    row?.nom_encadrant,
    row?.prenom_encadrant,
    row?.type_encadrant,
    row?.encadrant_departement,
    row?.latest_original_filename,
  ].filter(Boolean).join(" \\n ");
}

function scoreMetadataMatch(query, row, semanticTerms = []) {
  const normQuery = normalizeSearchText(query);
  const normText = normalizeSearchText(buildMetadataBlob(row));
  const titleNorm = normalizeSearchText(row?.titre || "");
  if (!normQuery && !semanticTerms.length) {
    return { score: 0, exactPhrase: false, matchedTerms: [] };
  }

  let score = 0;
  const matchedTerms = [];
  if (normQuery && normText.includes(normQuery)) score += 24;
  if (normQuery && titleNorm.includes(normQuery)) score += 16;

  for (const term of uniqueTerms([normQuery, ...semanticTerms])) {
    if (!term || term.length < 2) continue;
    const count = countOccurrences(normText, term);
    if (!count) continue;
    matchedTerms.push(term);
    score += Math.min(12, count * (term === normQuery ? 4 : 2));
    if (titleNorm.includes(term)) score += term === normQuery ? 6 : 3;
  }

  return {
    score,
    exactPhrase: Boolean(normQuery && normText.includes(normQuery)),
    matchedTerms: uniqueTerms(matchedTerms),
  };
}

async function analyzeQuerySemantics(query) {
  const localAnalysis = buildLocalExpansion(query);
  try {
    const aiAnalysis = await openRouterExpandSearchQuery({ query, localAnalysis });
    return mergeSemanticAnalyses(localAnalysis, aiAnalysis?.configured ? aiAnalysis : null);
  } catch {
    return localAnalysis;
  }
}

function buildSnippetFromText(text, terms = []) {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  const foundTerm = uniqueTerms(terms).find((term) => lower.includes(String(term || "").toLowerCase()));
  const start = foundTerm ? Math.max(0, lower.indexOf(foundTerm.toLowerCase()) - 120) : 0;
  return raw.slice(start, start + 320).trim();
}

function findPageHits(row, terms = []) {
  const pages = Array.isArray(row?.extracted_pages) ? row.extracted_pages : [];
  const hits = [];
  for (const page of pages) {
    const text = normalizeSearchText(page?.text || "");
    if (!text) continue;
    const matched = uniqueTerms(terms).filter((term) => text.includes(term));
    if (!matched.length) continue;
    hits.push({
      page: Number(page?.page || 0),
      matched_terms: matched,
      snippet: buildSnippetFromText(page?.text || "", matched),
      score: matched.length,
    });
  }
  hits.sort((a, b) => b.score - a.score || a.page - b.page);
  return hits.slice(0, 3);
}

function scoreSemanticCoverage(row, analysis) {
  const semanticTerms = uniqueTerms(analysis?.expandedTerms || []);
  const domainTerms = uniqueTerms(analysis?.domains || []);
  const text = normalizeSearchText([buildMetadataBlob(row), String(row?.extracted_text || "").slice(0, 6000)].join(" "));
  const matchedSemanticTerms = semanticTerms.filter((term) => term.length >= 2 && text.includes(term));
  const matchedDomains = domainTerms.filter((term) => text.includes(term));

  return {
    score: Math.min(40, matchedSemanticTerms.length * 4 + matchedDomains.length * 7),
    matchedSemanticTerms: matchedSemanticTerms.slice(0, 8),
    matchedDomains: matchedDomains.slice(0, 4),
  };
}

function computeFinalScore(row, metadata, semantic) {
  const ftsScore = Number(row?.fts_exact_score || 0) * 100 + Number(row?.fts_expanded_score || 0) * 65;
  const metadataSqlScore = Number(row?.metadata_exact_score || 0) * 60 + Number(row?.metadata_expanded_score || 0) * 35;
  return {
    fts: Number((ftsScore / 10).toFixed(2)),
    metadata: Number(((metadata.score + metadataSqlScore) / 10).toFixed(2)),
    semantic: Number(semantic.score.toFixed(2)),
  };
}

function buildRelevanceLabel(finalScore) {
  if (finalScore >= 70) return "Très pertinent";
  if (finalScore >= 45) return "Pertinent";
  if (finalScore >= 25) return "À examiner";
  return "Faible correspondance";
}

function buildReason({ metadata, semantic, pageHits, extractionFallback }) {
  const reasons = [];
  if (metadata.exactPhrase) reasons.push("correspondance directe dans les métadonnées");
  if (semantic.matchedDomains.length) reasons.push("domaine reconnu: " + semantic.matchedDomains.join(", "));
  if (semantic.matchedSemanticTerms.length) reasons.push("concepts associés: " + semantic.matchedSemanticTerms.slice(0, 4).join(", "));
  if (pageHits.length) reasons.push("contenu PDF trouvé aux pages " + pageHits.map((hit) => hit.page).join(", "));
  if (extractionFallback) reasons.push("contenu PDF indisponible, classement basé sur les métadonnées");
  return reasons.join(" · ") || "Pertinence calculée par recherche hybride";
}

async function fetchHybridCandidates({ role, userId, query, expandedQuery, filters = {}, candidateLimit = 80 }) {
  const { etudiantDeptExpr, encadrantDeptExpr } = await getDynamicColumns();
  const params = [Number(userId), String(query || ""), String(expandedQuery || query || ""), `%${String(query || "").trim()}%`, Number(candidateLimit)];
  const where = [role === "ETUDIANT" ? "r.id_etudiant = $1" : "r.id_encadrant = $1"];

  if (role === "ENCADRANT") {
    if (filters.statut) {
      params.push(String(filters.statut));
      where.push("r.statut_rapport = $" + params.length);
    }
    if (filters.annee) {
      params.push(Number(filters.annee));
      where.push("EXTRACT(YEAR FROM r.date_depot) = $" + params.length);
    }
    if (filters.sujet) {
      params.push("%" + String(filters.sujet).trim() + "%");
      where.push("LOWER(COALESCE(r.sujet, '')) LIKE LOWER($" + params.length + ")");
    }
    if (filters.etudiant) {
      params.push("%" + String(filters.etudiant).trim() + "%");
      where.push("(LOWER(COALESCE(e.nom_etudiant, '')) LIKE LOWER($" + params.length + ") OR LOWER(COALESCE(e.prenom_etudiant, '')) LIKE LOWER($" + params.length + ") OR LOWER(COALESCE(e.email_etudiant, '')) LIKE LOWER($" + params.length + "))");
    }
    if (filters.entreprise) {
      params.push("%" + String(filters.entreprise).trim() + "%");
      where.push("(LOWER(COALESCE(en.nom_entreprise, '')) LIKE LOWER($" + params.length + ") OR LOWER(COALESCE(en.secteur, '')) LIKE LOWER($" + params.length + ") OR LOWER(COALESCE(en.ville, '')) LIKE LOWER($" + params.length + "))");
    }
  }

  const sql = `WITH base AS (
    SELECT
      r.id_rapport AS id,
      r.id_rapport,
      r.titre,
      r.type_rapport,
      r.format_academique,
      r.resume,
      r.sujet,
      r.mots_cles,
      r.date_depot,
      r.updated_at,
      r.statut_rapport,
      r.feedback_encadrant,
      r.id_etudiant,
      r.id_encadrant,
      e.nom_etudiant,
      e.prenom_etudiant,
      e.email_etudiant,
      e.code_etudiant,
      e.niveau,
      ${etudiantDeptExpr} AS departement,
      enc.nom_encadrant,
      enc.prenom_encadrant,
      enc.type_encadrant,
      ${encadrantDeptExpr} AS encadrant_departement,
      en.nom_entreprise,
      en.secteur,
      en.ville,
      v.id_version AS latest_version_id,
      v.numero_version AS latest_version_num,
      v.date_version AS latest_version_date,
      v.fichier_path AS latest_file_path,
      v.original_filename AS latest_original_filename,
      v.mime_type AS latest_mime,
      v.file_size AS latest_size,
      v.extracted_text,
      v.extracted_pages,
      v.extracted_text_tsv,
      v.extraction_status,
      v.extraction_error,
      to_tsvector('simple', concat_ws(' ',
        coalesce(r.titre, ''), coalesce(r.resume, ''), coalesce(r.sujet, ''), coalesce(r.mots_cles, ''),
        coalesce(e.nom_etudiant, ''), coalesce(e.prenom_etudiant, ''), coalesce(e.email_etudiant, ''),
        coalesce(enc.nom_encadrant, ''), coalesce(enc.prenom_encadrant, ''), coalesce(enc.type_encadrant, ''),
        coalesce(en.nom_entreprise, ''), coalesce(en.secteur, ''), coalesce(en.ville, ''),
        coalesce(${etudiantDeptExpr}, ''), coalesce(${encadrantDeptExpr}, '')
      )) AS metadata_tsv
    FROM public.rapport r
    LEFT JOIN public.etudiant e ON e.id_etudiant = r.id_etudiant
    LEFT JOIN public.encadrant enc ON enc.id_encadrant = r.id_encadrant
    LEFT JOIN public.entreprise en ON en.id_entreprise = r.id_entreprise
    LEFT JOIN LATERAL (
      SELECT id_version, numero_version, date_version, fichier_path, original_filename, mime_type, file_size,
             extracted_text, extracted_pages, extracted_text_tsv, extraction_status, extraction_error
      FROM public.version_rapport vr
      WHERE vr.id_rapport = r.id_rapport
      ORDER BY vr.numero_version DESC, vr.id_version DESC
      LIMIT 1
    ) v ON true
    WHERE ${where.join(" AND ")}
  ), ranked AS (
    SELECT
      base.*,
      ts_rank_cd(coalesce(base.extracted_text_tsv, to_tsvector('simple', '')), websearch_to_tsquery('simple', $2)) AS fts_exact_score,
      ts_rank_cd(coalesce(base.extracted_text_tsv, to_tsvector('simple', '')), websearch_to_tsquery('simple', $3)) AS fts_expanded_score,
      ts_rank_cd(base.metadata_tsv, websearch_to_tsquery('simple', $2)) AS metadata_exact_score,
      ts_rank_cd(base.metadata_tsv, websearch_to_tsquery('simple', $3)) AS metadata_expanded_score,
      CASE
        WHEN coalesce(base.extracted_text, '') <> '' THEN ts_headline('simple', base.extracted_text, websearch_to_tsquery('simple', $2),
          'MaxWords=36, MinWords=12, ShortWord=2, HighlightAll=false, MaxFragments=2, FragmentDelimiter= … ')
        ELSE NULL
      END AS sql_snippet
    FROM base
  )
  SELECT * FROM ranked
  WHERE (
    fts_exact_score > 0
    OR fts_expanded_score > 0
    OR metadata_exact_score > 0
    OR metadata_expanded_score > 0
    OR LOWER(concat_ws(' ', coalesce(titre, ''), coalesce(resume, ''), coalesce(sujet, ''), coalesce(mots_cles, ''))) LIKE LOWER($4)
  )
  ORDER BY (fts_exact_score * 12 + fts_expanded_score * 8 + metadata_exact_score * 5 + metadata_expanded_score * 3) DESC, updated_at DESC
  LIMIT $5`;

  const { rows } = await pool.query(sql, params);
  return rows;
}

function normalizeHybridItem(row, scores, analysis, metadata, semantic, pageHits) {
  const snippet = row?.sql_snippet || pageHits[0]?.snippet || buildSnippetFromText(row?.extracted_text || "", [analysis?.terms?.[0], ...(analysis?.expandedTerms || []).slice(0, 4)]);
  const extractionFallback = !String(row?.extracted_text || "").trim();
  const finalScore = Number((scores.fts + scores.metadata + scores.semantic).toFixed(2));
  const relevanceLabel = buildRelevanceLabel(finalScore);
  return {
    id: row.id,
    titre: row.titre,
    type_rapport: row.type_rapport,
    format_academique: row.format_academique,
    resume: row.resume,
    sujet: row.sujet,
    mots_cles: row.mots_cles,
    date_depot: row.date_depot,
    updated_at: row.updated_at,
    statut_rapport: row.statut_rapport,
    feedback_encadrant: row.feedback_encadrant,
    etudiant: row.prenom_etudiant || row.nom_etudiant ? {
      nom: row.nom_etudiant,
      prenom: row.prenom_etudiant,
      email: row.email_etudiant,
      code: row.code_etudiant,
      departement: row.departement || null,
    } : null,
    encadrant: row.prenom_encadrant || row.nom_encadrant ? {
      id: row.id_encadrant,
      nom: row.nom_encadrant,
      prenom: row.prenom_encadrant,
      type: row.type_encadrant,
      departement: row.encadrant_departement || null,
    } : null,
    entreprise: row.nom_entreprise ? { nom: row.nom_entreprise, secteur: row.secteur, ville: row.ville } : null,
    latest_version: row.latest_version_id ? {
      id: row.latest_version_id,
      numero_version: row.latest_version_num,
      date_version: row.latest_version_date,
      original_filename: row.latest_original_filename,
      mime_type: row.latest_mime,
      file_size: row.latest_size,
    } : null,
    search: {
      mode: "hybrid_postgres_semantic",
      snippet: snippet || (extractionFallback ? "Texte PDF non extractible. Résultat basé sur les métadonnées du rapport." : null),
      pages: pageHits.map((hit) => hit.page).filter((page) => page > 0),
      reason: buildReason({ metadata, semantic, pageHits, extractionFallback }),
      relevance_label: relevanceLabel,
      extraction_status: row.extraction_status || (extractionFallback ? "missing" : "ready"),
      extraction_fallback: extractionFallback,
      scores: {
        full_text: scores.fts,
        metadata: scores.metadata,
        semantic: scores.semantic,
        final: finalScore,
      },
      matched_terms: metadata.matchedTerms,
      semantic_terms: semantic.matchedSemanticTerms,
      semantic_domains: semantic.matchedDomains,
      page_hits: pageHits,
    },
    score: finalScore,
    metadata_score: scores.metadata,
    content_score: scores.fts,
    semantic_score: scores.semantic,
  };
}

function toRerankCandidate(item) {
  return {
    id: item.id,
    titre: item.titre,
    resume: item.resume,
    sujet: item.sujet,
    mots_cles: item.mots_cles,
    etudiant: item.etudiant ? `${item.etudiant.prenom || ""} ${item.etudiant.nom || ""}`.trim() : null,
    entreprise: item.entreprise?.nom || null,
    snippet: item.search?.snippet || null,
    page_hits: item.search?.pages || [],
    fts_rank: item.search?.scores?.full_text || 0,
    hybridScore: item.search?.scores?.final || 0,
  };
}

async function searchRapportsHybrid({ role, userId, query, limit = 20, offset = 0, filters = {} }) {
  const q = String(query || "").trim().slice(0, 400);
  if (!q) return { query: q, items: [], total: 0, searchMode: "hybrid_postgres_semantic", ai: { configured: false, model: null, note: "Requête vide" } };

  const safeLimit = clamp(limit, 1, 50);
  const safeOffset = Math.max(0, Number(offset || 0));
  const analysis = await analyzeQuerySemantics(q);
  const expandedQuery = buildWebsearchOrQuery([q, ...(analysis.expandedTerms || [])]) || q;
  const candidateLimit = Math.max(40, Math.min(120, safeOffset + safeLimit * 6));
  const rows = await fetchHybridCandidates({ role, userId, query: q, expandedQuery, filters, candidateLimit });

  const items = rows.map((row) => {
    const metadata = scoreMetadataMatch(q, row, analysis.expandedTerms || []);
    const semantic = scoreSemanticCoverage(row, analysis);
    const scores = computeFinalScore(row, metadata, semantic);
    const pageHits = findPageHits(row, [q, ...(analysis.expandedTerms || [])]);
    return normalizeHybridItem(row, scores, analysis, metadata, semantic, pageHits);
  }).sort((a, b) => b.score - a.score || new Date(b.updated_at || 0) - new Date(a.updated_at || 0));

  const reranked = await openRouterRerankRapports({
    role,
    userId,
    query: q,
    candidates: items.slice(0, 20).map(toRerankCandidate),
  });

  let ranked = items;
  if (Array.isArray(reranked?.orderedIds) && reranked.orderedIds.length) {
    const order = new Map();
    reranked.orderedIds.forEach((id, index) => order.set(String(id), index));
    ranked = [...items].sort((a, b) => {
      const left = order.has(String(a.id)) ? order.get(String(a.id)) : Number.MAX_SAFE_INTEGER;
      const right = order.has(String(b.id)) ? order.get(String(b.id)) : Number.MAX_SAFE_INTEGER;
      if (left !== right) return left - right;
      return b.score - a.score;
    });
  }

  return {
    query: q,
    total: ranked.length,
    items: ranked.slice(safeOffset, safeOffset + safeLimit),
    analysis,
    ai: {
      configured: Boolean(reranked?.configured),
      model: reranked?.model || null,
      note: reranked?.note || "Classement hybride full-text PostgreSQL + expansion sémantique + reranking IA",
    },
    searchMode: "hybrid_postgres_semantic",
    expandedQuery,
  };
}

module.exports = {
  buildMetadataBlob,
  scoreMetadataMatch,
  searchRapportsHybrid,
  analyzeQuerySemantics,
};
