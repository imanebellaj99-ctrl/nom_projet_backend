const pool = require("../db");
const { rankRapportRowsHybrid } = require('./rapportSearch.service');

// --- small helpers (same spirit as admin.service) ---
// Cache columns lookups (information_schema) to avoid repeated queries.
const _colsCache = new Map(); // table -> { at:number, cols:Set<string> }
async function getColumns(table) {
  const now = Date.now();
  const hit = _colsCache.get(table);
  if (hit && now - hit.at < 5 * 60 * 1000) return hit.cols;

  try {
    const { rows } = await pool.query(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema='public' AND table_name=$1`,
      [table]
    );
    const cols = new Set(rows.map((r) => r.column_name));
    _colsCache.set(table, { at: now, cols });
    return cols;
  } catch {
    // fallback: minimal expected columns (keeps app working on schema variations)
    const fallback = new Set([
      "id_rapport",
      "titre",
      "resume",
      "sujet",
      "mots_cles",
      "updated_at",
      "date_depot",
      "search_vector",
    ]);
    _colsCache.set(table, { at: now, cols: fallback });
    return fallback;
  }
}

function safeInt(v, def = null) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

function normalizeRapport(row) {
  return {
    id: row.id_rapport ?? row.id ?? null,
    titre: row.titre ?? null,
    type_rapport: row.type_rapport ?? null,
    format_academique: row.format_academique ?? null,
    resume: row.resume ?? null,
    sujet: row.sujet ?? null,
    mots_cles: row.mots_cles ?? null,
    date_depot: row.date_depot ?? null,
    updated_at: row.updated_at ?? null,
    statut_rapport: row.statut_rapport ?? row.statut ?? row.status ?? null,
    feedback_encadrant: row.feedback_encadrant ?? null,

    // joins
    etudiant: row.id_etudiant ? {
      id: row.id_etudiant,
      nom: row.nom_etudiant ?? null,
      prenom: row.prenom_etudiant ?? null,
      email: row.email_etudiant ?? null,
      // nouveau champ: departement (fallback filiere)
      departement: row.departement ?? row.filiere ?? null,
      // compat anciens écrans
      filiere: row.filiere ?? row.departement ?? null,
      niveau: row.niveau ?? null,
      code: row.code_etudiant ?? null,
    } : null,

    entreprise: row.id_entreprise ? {
      id: row.id_entreprise,
      nom: row.nom_entreprise ?? null,
      secteur: row.secteur ?? null,
      ville: row.ville ?? null,
    } : null,

    latest_version: row.latest_version_id ? {
      id: row.latest_version_id,
      numero_version: row.latest_version_num ?? null,
      date_version: row.latest_version_date ?? null,
      fichier_path: row.latest_file_path ?? null,
      original_filename: row.latest_original_filename ?? null,
      mime_type: row.latest_mime ?? null,
      file_size: row.latest_size ?? null,
    } : null,
    download_url: row.latest_file_path ?? null,
  };
}

async function logSearchIfPossible({ encadrantId, requete }) {
  if (!requete || !String(requete).trim()) return;
  try {
    const cols = await getColumns("historique_recherche");
    if (!cols.has("requete") || !cols.has("id_encadrant")) return;

    await pool.query(
      `INSERT INTO public.historique_recherche (requete, id_encadrant, date_recherche)
       VALUES ($1, $2, now())`,
      [String(requete).slice(0, 500), encadrantId]
    );
  } catch {
    // ignore
  }
}

async function getEncadrantProfile(encadrantId) {
  const cols = await getColumns("encadrant");
  const select = [
    "id_encadrant AS id",
    "'ENCADRANT' AS role",
    "email_encadrant AS email",
    "nom_encadrant AS nom",
    "prenom_encadrant AS prenom",
  ];
  if (cols.has("type_encadrant")) select.push("type_encadrant AS type");
  // nouveau champ: departement (fallback specialite)
  if (cols.has("departement")) select.push("departement");
  else if (cols.has("specialite")) select.push("specialite AS departement");
  if (cols.has("image_encadrant")) select.push("image_encadrant AS image");

  const { rows } = await pool.query(
    `SELECT ${select.join(", ")} FROM public.encadrant WHERE id_encadrant=$1`,
    [encadrantId]
  );
  return rows[0] || null;
}

async function getEncadrantStats(encadrantId) {
  // rapports par statut pour cet encadrant
  const { rows } = await pool.query(
    `
    SELECT
      COUNT(*)::int AS total,
      SUM(CASE WHEN statut_rapport='en_attente' THEN 1 ELSE 0 END)::int AS en_attente,
      SUM(CASE WHEN statut_rapport='valide' THEN 1 ELSE 0 END)::int AS valide,
      SUM(CASE WHEN statut_rapport='retour' THEN 1 ELSE 0 END)::int AS retour
    FROM public.rapport
    WHERE id_encadrant = $1
    `,
    [encadrantId]
  );

  // notifs non lues
  let unread = null;
  try {
    const n = await pool.query(
      `SELECT COUNT(*)::int AS c FROM public.notification WHERE id_encadrant=$1 AND lu=false`,
      [encadrantId]
    );
    unread = n.rows[0]?.c ?? 0;
  } catch {
    unread = null;
  }

  return {
    rapports: rows[0] || { total: 0, en_attente: 0, valide: 0, retour: 0 },
    notifications_unread: unread,
  };
}

async function listEncadrantRapports({
  encadrantId,
  q = "",
  etudiant = "",
  entreprise = "",
  statut = "",
  annee = "",
  sujet = "",
  id_etudiant = "",
  id_entreprise = "",
  limit = 20,
  offset = 0,
}) {
  const colsRapport = await getColumns("rapport");
  const colsEtudiant = await getColumns("etudiant");
  const colsEntreprise = await getColumns("entreprise");

  const qq = String(q || "").trim();
  const etq = String(etudiant || "").trim();
  const enq = String(entreprise || "").trim();
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  const select = [
    "r.id_rapport",
    "r.titre",
    "r.type_rapport",
    "r.format_academique",
    "r.resume",
    "r.date_depot",
    "r.updated_at",
    "r.feedback_encadrant",
    "r.statut_rapport",
    "r.id_etudiant",
    "r.id_encadrant",
    "r.id_entreprise",
    "vr.id_version AS latest_version_id",
    "vr.numero_version AS latest_version_num",
    "vr.date_version AS latest_version_date",
    "vr.fichier_path AS latest_file_path",
    "vr.original_filename AS latest_original_filename",
    "vr.mime_type AS latest_mime",
    "vr.file_size AS latest_size",
  ];
  if (colsRapport.has("sujet")) select.push("r.sujet");
  if (colsRapport.has("mots_cles")) select.push("r.mots_cles");

  const joins = [];
  joins.push(`LEFT JOIN LATERAL (
    SELECT id_version, numero_version, date_version, fichier_path, original_filename, mime_type, file_size
    FROM public.version_rapport v
    WHERE v.id_rapport = r.id_rapport
    ORDER BY numero_version DESC, id_version DESC
    LIMIT 1
  ) vr ON true`);
  if (colsEtudiant.has("id_etudiant")) {
    joins.push(`LEFT JOIN public.etudiant e ON e.id_etudiant = r.id_etudiant`);
    const eFields = [
      "e.nom_etudiant",
      "e.prenom_etudiant",
      "e.email_etudiant",
      "e.niveau",
      "e.code_etudiant",
    ].filter((f) => colsEtudiant.has(f.split(".")[1]));

    const deptExpr = colsEtudiant.has("departement")
      ? "e.departement"
      : (colsEtudiant.has("filiere") ? "e.filiere" : null);

    if (deptExpr) eFields.push(`${deptExpr} AS departement`);
    select.push(...eFields);
  }
  if (colsEntreprise.has("id_entreprise")) {
    joins.push(`LEFT JOIN public.entreprise en ON en.id_entreprise = r.id_entreprise`);
    const enFields = [
      "en.nom_entreprise",
      "en.secteur",
      "en.ville",
    ].filter((f) => colsEntreprise.has(f.split(".")[1]));
    select.push(...enFields);
  }

  const where = ["r.id_encadrant = $1"];
  const params = [encadrantId];
  let p = 2;

  if (statut) {
    where.push(`r.statut_rapport = $${p++}`);
    params.push(statut);
  }
  if (annee && String(annee).trim()) {
    where.push(`EXTRACT(YEAR FROM r.date_depot) = $${p++}::int`);
    params.push(String(annee).trim());
  }
  if (sujet && String(sujet).trim()) {
    if (colsRapport.has("sujet")) {
      where.push(`LOWER(COALESCE(r.sujet,'')) LIKE LOWER($${p++})`);
      params.push(`%${String(sujet).trim().slice(0, 200)}%`);
    } else {
      where.push(`LOWER(COALESCE(r.titre,'')) LIKE LOWER($${p++})`);
      params.push(`%${String(sujet).trim().slice(0, 200)}%`);
    }
  }

  const sid = safeInt(id_etudiant);
  if (sid) {
    where.push(`r.id_etudiant = $${p++}::int`);
    params.push(sid);
  }
  const eid = safeInt(id_entreprise);
  if (eid) {
    where.push(`r.id_entreprise = $${p++}::int`);
    params.push(eid);
  }

  if (etq && colsEtudiant.has("id_etudiant")) {
    const likeParamIndex = p;
    params.push(`%${etq.slice(0, 200)}%`);
    p++;

    const parts = [];
    if (colsEtudiant.has("nom_etudiant")) parts.push(`LOWER(COALESCE(e.nom_etudiant,'')) LIKE LOWER($${likeParamIndex})`);
    if (colsEtudiant.has("prenom_etudiant")) parts.push(`LOWER(COALESCE(e.prenom_etudiant,'')) LIKE LOWER($${likeParamIndex})`);
    if (colsEtudiant.has("email_etudiant")) parts.push(`LOWER(COALESCE(e.email_etudiant,'')) LIKE LOWER($${likeParamIndex})`);
    if (colsEtudiant.has("code_etudiant")) parts.push(`LOWER(COALESCE(e.code_etudiant,'')) LIKE LOWER($${likeParamIndex})`);
    if (parts.length) where.push(`(${parts.join(" OR ")})`);
  }

  if (enq && colsEntreprise.has("id_entreprise")) {
    const likeParamIndex = p;
    params.push(`%${enq.slice(0, 200)}%`);
    p++;

    const parts = [];
    if (colsEntreprise.has("nom_entreprise")) parts.push(`LOWER(COALESCE(en.nom_entreprise,'')) LIKE LOWER($${likeParamIndex})`);
    if (colsEntreprise.has("secteur")) parts.push(`LOWER(COALESCE(en.secteur,'')) LIKE LOWER($${likeParamIndex})`);
    if (colsEntreprise.has("ville")) parts.push(`LOWER(COALESCE(en.ville,'')) LIKE LOWER($${likeParamIndex})`);
    if (parts.length) where.push(`(${parts.join(" OR ")})`);
  }

  await logSearchIfPossible({
    encadrantId,
    requete:
      qq || etq || enq
        ? `q=${qq || "-"}; etudiant=${etq || "-"}; entreprise=${enq || "-"}; statut=${statut || "-"}; annee=${annee || "-"}; sujet=${String(sujet || "-").slice(0, 80)}`
        : `filters: statut=${statut || "-"} annee=${annee || "-"} sujet=${String(sujet || "-").slice(0, 80)}`,
  });

  if (qq) {
    const sql = `
      SELECT ${select.join(", ")}
      FROM public.rapport r
      ${joins.join("\n")}
      WHERE ${where.join(" AND ")}
      ORDER BY r.updated_at DESC, r.id_rapport DESC
    `;
    const { rows } = await pool.query(sql, params);
    const ranked = await rankRapportRowsHybrid({
      rows,
      query: qq,
      role: 'ENCADRANT',
      userId: encadrantId,
      limit: safeLimit,
      offset: safeOffset,
    });
    return {
      items: ranked.rows.map(({ row }) => normalizeRapport(row)),
      total: ranked.total,
      searchMode: ranked.searchMode,
      ai: ranked.ai,
    };
  }

  params.push(safeLimit);
  params.push(safeOffset);

  const sql = `
    SELECT ${select.join(", ")},
           COUNT(*) OVER()::int AS total
    FROM public.rapport r
    ${joins.join("\n")}
    WHERE ${where.join(" AND ")}
    ORDER BY r.updated_at DESC, r.id_rapport DESC
    LIMIT $${p++} OFFSET $${p++}
  `;

  const { rows } = await pool.query(sql, params);
  const total = rows[0]?.total ?? 0;
  const items = rows.map(normalizeRapport);
  return { items, total };
}

async function getEncadrantRapport(encadrantId, rapportId) {
  const data = await listEncadrantRapports({
    encadrantId,
    limit: 1,
    offset: 0,
    // we will filter by id via a dedicated query for accuracy:
  });

  // Dedicated query (simpler & safer)
  const colsEtudiant = await getColumns("etudiant");
  const deptExpr = colsEtudiant.has("departement")
    ? "e.departement"
    : (colsEtudiant.has("filiere") ? "e.filiere" : "NULL");

  const { rows } = await pool.query(
    `
    SELECT r.*,
           e.nom_etudiant, e.prenom_etudiant, e.email_etudiant,
           ${deptExpr} AS departement,
           e.niveau, e.code_etudiant,
           en.nom_entreprise, en.secteur, en.ville
           ,vr.id_version AS latest_version_id
           ,vr.numero_version AS latest_version_num
           ,vr.date_version AS latest_version_date
           ,vr.fichier_path AS latest_file_path
           ,vr.original_filename AS latest_original_filename
           ,vr.mime_type AS latest_mime
           ,vr.file_size AS latest_size
    FROM public.rapport r
    LEFT JOIN public.etudiant e ON e.id_etudiant = r.id_etudiant
    LEFT JOIN public.entreprise en ON en.id_entreprise = r.id_entreprise
    LEFT JOIN LATERAL (
      SELECT id_version, numero_version, date_version, fichier_path, original_filename, mime_type, file_size
      FROM public.version_rapport v
      WHERE v.id_rapport = r.id_rapport
      ORDER BY numero_version DESC, id_version DESC
      LIMIT 1
    ) vr ON true
    WHERE r.id_rapport = $1 AND r.id_encadrant = $2
    `,
    [rapportId, encadrantId]
  );

  return rows[0] ? normalizeRapport(rows[0]) : null;
}

function validateStatut(value) {
  const v = String(value || "").trim();
  const ok = ["en_attente", "valide", "retour", ""];
  return ok.includes(v) ? v : null;
}

async function updateRapportReview(encadrantId, rapportId, { statut_rapport, feedback_encadrant }) {
  const statut = validateStatut(statut_rapport);
  if (statut === null) {
    const err = new Error("Statut invalide (en_attente | valide | retour)");
    err.status = 400;
    throw err;
  }

  const feedback = (feedback_encadrant ?? "").toString();

  // ensure report belongs to encadrant + fetch student id for notif
  const { rows: existingRows } = await pool.query(
    `SELECT id_etudiant FROM public.rapport WHERE id_rapport=$1 AND id_encadrant=$2`,
    [rapportId, encadrantId]
  );
  if (!existingRows[0]) {
    const err = new Error("Rapport introuvable");
    err.status = 404;
    throw err;
  }
  const idEtudiant = existingRows[0].id_etudiant;

  const { rows } = await pool.query(
    `
    UPDATE public.rapport
    SET statut_rapport = COALESCE($1, statut_rapport),
        feedback_encadrant = $2,
        updated_at = now()
    WHERE id_rapport=$3 AND id_encadrant=$4
    RETURNING *
    `,
    [statut || null, feedback, rapportId, encadrantId]
  );

  // create a notification for student (best-effort)
  try {
    await pool.query(
      `
      INSERT INTO public.notification (type_notification, id_etudiant, related_type, related_id)
      VALUES ($1, $2, 'rapport', $3)
      `,
      [
        statut === "valide"
          ? "Votre rapport a été validé"
          : statut === "retour"
          ? "Votre rapport nécessite des corrections"
          : "Mise à jour du rapport",
        idEtudiant,
        rapportId,
      ]
    );
  } catch {
    // ignore
  }

  return rows[0] ? normalizeRapport(rows[0]) : null;
}

async function listEncadrantNotifications(encadrantId, { limit = 20, offset = 0, onlyUnread = false }) {
  const params = [encadrantId];
  let where = "WHERE id_encadrant=$1";
  if (onlyUnread) where += " AND lu=false";

  params.push(Math.min(Math.max(Number(limit) || 20, 1), 100));
  params.push(Math.max(Number(offset) || 0, 0));

  const { rows } = await pool.query(
    `
    SELECT id_notification AS id,
           type_notification AS type,
           date_notification AS date,
           lu,
           related_type,
           related_id,
           COUNT(*) OVER()::int AS total
    FROM public.notification
    ${where}
    ORDER BY date_notification DESC, id_notification DESC
    LIMIT $2 OFFSET $3
    `,
    params
  );

  return {
    items: rows.map((r) => ({
      id: r.id,
      type: r.type,
      date: r.date,
      lu: r.lu,
      related_type: r.related_type,
      related_id: r.related_id,
    })),
    total: rows[0]?.total ?? 0,
  };
}

async function markNotifRead(encadrantId, notifId) {
  const { rows } = await pool.query(
    `
    UPDATE public.notification
    SET lu=true
    WHERE id_notification=$1 AND id_encadrant=$2
    RETURNING id_notification
    `,
    [notifId, encadrantId]
  );
  return !!rows[0];
}

async function markAllNotifsRead(encadrantId) {
  const { rowCount } = await pool.query(
    `UPDATE public.notification SET lu=true WHERE id_encadrant=$1 AND lu=false`,
    [encadrantId]
  );
  return rowCount;
}

module.exports = {
  getEncadrantProfile,
  getEncadrantStats,
  listEncadrantRapports,
  getEncadrantRapport,
  updateRapportReview,
  listEncadrantNotifications,
  markNotifRead,
  markAllNotifsRead,
};
