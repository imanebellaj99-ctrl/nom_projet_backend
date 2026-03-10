const pool = require("../db");
const fs = require("fs");
const crypto = require("crypto");

/**
 * Liste des encadrants (pour que l'étudiant choisisse un encadrant lors du dépôt).
 * Retour normalisé: { items, total }
 */
async function listEncadrants({ q = "", limit = 20, offset = 0 }) {
  const where = q
    ? `WHERE LOWER(email_encadrant) LIKE LOWER($1)
        OR LOWER(nom_encadrant) LIKE LOWER($1)
        OR LOWER(prenom_encadrant) LIKE LOWER($1)
        OR LOWER(COALESCE(type_encadrant,'')) LIKE LOWER($1)`
    : "";

  const params = [];
  if (where) params.push(`%${q}%`);
  params.push(limit);
  params.push(offset);

  const sql = `
    SELECT
      id_encadrant AS id,
      email_encadrant AS email,
      nom_encadrant AS nom,
      prenom_encadrant AS prenom,
      type_encadrant AS type,
      COUNT(*) OVER()::int AS total
    FROM public.encadrant
    ${where}
    ORDER BY id_encadrant DESC
    LIMIT $${where ? 2 : 1}
    OFFSET $${where ? 3 : 2}
  `;

  const { rows } = await pool.query(sql, params);
  const total = rows[0]?.total ?? 0;
  const items = rows.map(({ total, ...rest }) => rest);
  return { items, total };
}

/**
 * Liste des rapports d'un étudiant.
 */
async function listMyRapports({ etudiantId, q = "", limit = 20, offset = 0 }) {
  const whereQ = q
    ? `AND (
        LOWER(r.titre) LIKE LOWER($2)
        OR LOWER(COALESCE(r.sujet,'')) LIKE LOWER($2)
        OR LOWER(COALESCE(r.mots_cles,'')) LIKE LOWER($2)
      )`
    : "";

  const params = [etudiantId];
  if (q) params.push(`%${q}%`);
  params.push(limit);
  params.push(offset);

  const sql = `
    SELECT
      r.id_rapport AS id,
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
      r.id_encadrant,
      e.nom_encadrant AS encadrant_nom,
      e.prenom_encadrant AS encadrant_prenom,
      e.type_encadrant AS encadrant_type,
      COUNT(*) OVER()::int AS total
    FROM public.rapport r
    JOIN public.encadrant e ON e.id_encadrant = r.id_encadrant
    WHERE r.id_etudiant = $1
    ${whereQ}
    ORDER BY r.date_depot DESC, r.id_rapport DESC
    LIMIT $${q ? 3 : 2}
    OFFSET $${q ? 4 : 3}
  `;

  const { rows } = await pool.query(sql, params);
  const total = rows[0]?.total ?? 0;
  const items = rows.map(({ total, ...rest }) => ({
    ...rest,
    encadrant: {
      id: rest.id_encadrant,
      nom: rest.encadrant_nom,
      prenom: rest.encadrant_prenom,
      type: rest.encadrant_type,
    },
  }));
  // enlever les colonnes doublons
  items.forEach((it) => {
    delete it.encadrant_nom;
    delete it.encadrant_prenom;
    delete it.encadrant_type;
  });

  return { items, total };
}

/**
 * Création d'un rapport par un étudiant.
 * Le statut démarre en "en_attente" (cohérent avec ck_statut_rapport).
 */
async function createRapport({ etudiantId, payload, file }) {
  const {
    titre,
    type_rapport,
    format_academique,
    resume,
    sujet,
    mots_cles,
    id_encadrant,
    id_entreprise,
  } = payload || {};

  if (!titre || !type_rapport || format_academique === undefined || format_academique === null) {
    const err = new Error("titre, type_rapport, format_academique sont obligatoires");
    err.status = 400;
    throw err;
  }
  if (!id_encadrant) {
    const err = new Error("id_encadrant est obligatoire");
    err.status = 400;
    throw err;
  }
  if (!file) {
    const err = new Error("Fichier rapport obligatoire (PDF/DOCX)");
    err.status = 400;
    throw err;
  }
/**
 * Notifications d'un étudiant.
 * Retour normalisé: { items, total }
 */
async function listMyNotifications({ etudiantId, limit = 30, offset = 0 }) {
  const sql = `
    SELECT
      id_notification AS id,
      date_notification,
      type_notification,
      lu,
      related_type,
      related_id,
      COUNT(*) OVER()::int AS total
    FROM public.notification
    WHERE id_etudiant = $1
    ORDER BY date_notification DESC, id_notification DESC
    LIMIT $2 OFFSET $3
  `;

  const { rows } = await pool.query(sql, [etudiantId, limit, offset]);

  const total = rows[0]?.total ?? 0;
  const items = rows.map(({ total, ...rest }) => rest);
  return { items, total };
}

async function markNotificationRead({ etudiantId, notificationId }) {
  const sql = `
    UPDATE public.notification
    SET lu = true
    WHERE id_notification = $1 AND id_etudiant = $2
    RETURNING id_notification AS id, lu
  `;
  const { rows } = await pool.query(sql, [notificationId, etudiantId]);
  if (!rows[0]) {
    const err = new Error("Notification introuvable");
    err.status = 404;
    throw err;
  }
  return rows[0];
}

module.exports = {
  listEncadrants,
  listMyRapports,
  createRapport,
  listMyNotifications,
  markNotificationRead,
};

  // 1) créer le rapport
  const insertRapportSql = `
    INSERT INTO public.rapport (
      titre, type_rapport, format_academique, resume, sujet, mots_cles,
      statut_rapport, id_etudiant, id_encadrant, id_entreprise
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    RETURNING id_rapport AS id, titre, type_rapport, format_academique, resume, sujet, mots_cles,
              date_depot, updated_at, statut_rapport, feedback_encadrant, id_encadrant, id_entreprise
  `;

  const rapportValues = [
    titre,
    type_rapport,
    Number(format_academique),
    resume || null,
    sujet || null,
    mots_cles || null,
    "en_attente",
    etudiantId,
    Number(id_encadrant),
    id_entreprise ? Number(id_entreprise) : null,
  ];

  const { rows: rRows } = await pool.query(insertRapportSql, rapportValues);
  const rapport = rRows[0];

  // 2) calcul metadata fichier
  const relPath = `/uploads/rapports/${file.filename}`; // IMPORTANT: URL-friendly
  const mime = file.mimetype || null;
  const size = file.size || null;

  // sha256 (simple)
  const buf = fs.readFileSync(file.path);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

  // 3) créer la version (numero_version = 1)
  const insertVersionSql = `
    INSERT INTO public.version_rapport
      (numero_version, id_rapport, fichier_path, original_filename, mime_type, file_size, checksum_sha256)
    VALUES
      (1, $1, $2, $3, $4, $5, $6)
    RETURNING id_version AS id, numero_version, date_version, fichier_path
  `;
  const { rows: vRows } = await pool.query(insertVersionSql, [
    rapport.id,
    relPath,
    file.originalname || null,
    mime,
    size,
    sha256,
  ]);

  return {
    ...rapport,
    latest_version: vRows[0],
    download_url: relPath,
  };
}

module.exports = {
  listEncadrants,
  listMyRapports,
  createRapport,
  listMyNotifications,
  markNotificationRead,
};
