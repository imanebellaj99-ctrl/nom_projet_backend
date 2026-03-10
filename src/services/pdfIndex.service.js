const pool = require('../db');
const { buildFileResponseForVersion } = require('./rapportFiles.service');
const { extractPdfTextDetailed, normalizeText } = require('./pdfText.service');

let schemaEnsured = false;

async function ensurePdfSearchSchema() {
  if (schemaEnsured) return;
  await pool.query(`
    ALTER TABLE public.version_rapport
    ADD COLUMN IF NOT EXISTS extracted_text TEXT,
    ADD COLUMN IF NOT EXISTS extracted_pages JSONB,
    ADD COLUMN IF NOT EXISTS extracted_text_tsv tsvector,
    ADD COLUMN IF NOT EXISTS extraction_status VARCHAR(30),
    ADD COLUMN IF NOT EXISTS extracted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS extraction_error TEXT
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_version_rapport_extracted_text_tsv
    ON public.version_rapport USING GIN (extracted_text_tsv)
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_version_rapport_id_rapport_num_desc
    ON public.version_rapport (id_rapport, numero_version DESC, id_version DESC)
  `);

  schemaEnsured = true;
}

function sanitizePages(pages = [], maxPages = 250, maxPerPage = 12000) {
  return (Array.isArray(pages) ? pages : [])
    .slice(0, maxPages)
    .map((p) => ({
      page: Number(p?.page || 0),
      text: normalizeText(String(p?.text || '')).slice(0, maxPerPage),
    }))
    .filter((p) => p.page > 0 && p.text);
}

async function saveVersionExtraction(versionId, extraction) {
  const pages = sanitizePages(extraction.pages || []);
  const text = normalizeText(extraction.text || '').slice(0, 250000);
  const status = extraction.ok && text ? 'ready' : 'failed';
  const error = extraction.ok ? null : String(extraction.reason || 'Extraction échouée');

  await pool.query(
    `UPDATE public.version_rapport
        SET extracted_text=$2,
            extracted_pages=$3::jsonb,
            extracted_text_tsv=to_tsvector('simple', COALESCE($2,'')),
            extraction_status=$4,
            extracted_at=now(),
            extraction_error=$5
      WHERE id_version=$1`,
    [Number(versionId), text || null, JSON.stringify(pages), status, error]
  );
}

async function indexRapportVersion({ versionId, role = 'ETUDIANT', userId = null }) {
  await ensurePdfSearchSchema();

  const { absPath } = await buildFileResponseForVersion({ role, userId, versionId: Number(versionId) });
  const extraction = await extractPdfTextDetailed(absPath, { maxChars: 200000 });
  await saveVersionExtraction(versionId, extraction);
  return extraction;
}

async function indexRapportVersionById(versionId) {
  await ensurePdfSearchSchema();
  const { rows } = await pool.query(
    `SELECT vr.id_version, r.id_etudiant, r.id_encadrant
       FROM public.version_rapport vr
       JOIN public.rapport r ON r.id_rapport = vr.id_rapport
      WHERE vr.id_version=$1`,
    [Number(versionId)]
  );
  const row = rows[0];
  if (!row) {
    const err = new Error('Version introuvable');
    err.status = 404;
    throw err;
  }
  return indexRapportVersion({ versionId: row.id_version, role: 'ETUDIANT', userId: row.id_etudiant });
}

async function ensureLatestVersionsIndexedForUser({ role, userId, limit = 25 }) {
  await ensurePdfSearchSchema();
  const roleWhere = role === 'ETUDIANT' ? 'r.id_etudiant = $1' : 'r.id_encadrant = $1';
  const { rows } = await pool.query(
    `SELECT v.id_version
       FROM public.rapport r
       JOIN LATERAL (
          SELECT vr.id_version, vr.extraction_status, vr.extracted_at, vr.extracted_text
          FROM public.version_rapport vr
          WHERE vr.id_rapport = r.id_rapport
          ORDER BY vr.numero_version DESC, vr.id_version DESC
          LIMIT 1
       ) v ON true
      WHERE ${roleWhere}
        AND (
          v.extraction_status IS NULL
          OR v.extraction_status <> 'ready'
          OR v.extracted_text IS NULL
          OR length(trim(v.extracted_text)) = 0
        )
      ORDER BY r.updated_at DESC, r.id_rapport DESC
      LIMIT $2`,
    [Number(userId), Number(limit)]
  );

  for (const row of rows) {
    try {
      await indexRapportVersion({ versionId: row.id_version, role, userId });
    } catch {
      // leave best-effort indexing status in DB if possible
      try {
        await pool.query(
          `UPDATE public.version_rapport
              SET extraction_status='failed', extracted_at=now(), extraction_error=COALESCE(extraction_error, 'indexation best-effort échouée')
            WHERE id_version=$1`,
          [Number(row.id_version)]
        );
      } catch {}
    }
  }

  return { indexed: rows.length };
}

module.exports = {
  ensurePdfSearchSchema,
  indexRapportVersion,
  indexRapportVersionById,
  ensureLatestVersionsIndexedForUser,
};
