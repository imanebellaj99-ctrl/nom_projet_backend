const pool = require('../db');
const { rankRapportRowsHybrid } = require('./rapportSearch.service');

function clamp(n, min, max) {
  const x = Number(n);
  if (Number.isNaN(x)) return min;
  return Math.min(max, Math.max(min, x));
}

async function fetchAccessibleRapports({ role, userId }) {
  const whereRole = role === 'ETUDIANT' ? 'r.id_etudiant = $1' : 'r.id_encadrant = $1';
  const { rows } = await pool.query(
    `SELECT r.id_rapport AS id,
            r.id_rapport,
            r.titre, r.type_rapport, r.format_academique, r.resume, r.sujet, r.mots_cles,
            r.date_depot, r.updated_at, r.statut_rapport, r.feedback_encadrant,
            r.id_etudiant, r.id_encadrant,
            e.nom_etudiant, e.prenom_etudiant, e.email_etudiant,
            enc.nom_encadrant, enc.prenom_encadrant, enc.type_encadrant,
            en.nom_entreprise,
            v.id_version AS latest_version_id,
            v.numero_version AS latest_version_num,
            v.date_version AS latest_version_date,
            v.original_filename AS latest_original_filename,
            v.mime_type AS latest_mime,
            v.file_size AS latest_size,
            v.fichier_path AS latest_file_path
     FROM public.rapport r
     LEFT JOIN public.etudiant e ON e.id_etudiant = r.id_etudiant
     LEFT JOIN public.encadrant enc ON enc.id_encadrant = r.id_encadrant
     LEFT JOIN public.entreprise en ON en.id_entreprise = r.id_entreprise
     LEFT JOIN LATERAL (
       SELECT id_version, numero_version, date_version, original_filename, mime_type, file_size, fichier_path
       FROM public.version_rapport vr
       WHERE vr.id_rapport = r.id_rapport
       ORDER BY numero_version DESC, id_version DESC
       LIMIT 1
     ) v ON true
     WHERE ${whereRole}
     ORDER BY r.updated_at DESC, r.id_rapport DESC`,
    [Number(userId)]
  );
  return rows;
}

function contentSummaryFromHits(hit) {
  if (!hit?.pageHits?.length) return null;
  return {
    pages: hit.pageHits.map((p) => p.page),
    best_snippet: hit.bestSnippet || '',
    matches: hit.totalHits || 0,
  };
}

async function searchRapportsAI({ role, userId, query, limit = 20, offset = 0 }) {
  const q = String(query || '').trim().slice(0, 400);
  const lim = clamp(limit, 1, 50);
  const off = Math.max(0, Number(offset || 0));
  if (!q) return { query: q, ai: { configured: false, model: null, note: 'Requête vide' }, items: [], total: 0 };

  const rows = await fetchAccessibleRapports({ role, userId });
  const ranked = await rankRapportRowsHybrid({ rows, query: q, role, userId, limit: lim, offset: off });

  return {
    query: q,
    ai: ranked.ai,
    searchMode: ranked.searchMode,
    total: ranked.total,
    items: ranked.rows.map(({ row, metadataScore, content, hybridScore }) => ({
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
      latest_version: row.latest_version_id ? {
        id: row.latest_version_id,
        numero_version: row.latest_version_num,
        date_version: row.latest_version_date,
        original_filename: row.latest_original_filename,
        mime_type: row.latest_mime,
        file_size: row.latest_size,
      } : null,
      etudiant: row.prenom_etudiant || row.nom_etudiant ? { nom: row.nom_etudiant, prenom: row.prenom_etudiant } : null,
      entreprise: row.nom_entreprise ? { nom: row.nom_entreprise } : null,
      encadrant: row.id_encadrant ? { id: row.id_encadrant, nom: row.nom_encadrant, prenom: row.prenom_encadrant, type: row.type_encadrant } : null,
      score: hybridScore,
      metadata_score: metadataScore,
      content_score: content.totalScore,
      content_matches: contentSummaryFromHits(content),
      page_hits: content.pageHits,
    })),
  };
}

module.exports = { searchRapportsAI };
