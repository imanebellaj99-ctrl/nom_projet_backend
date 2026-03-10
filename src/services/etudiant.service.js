const pool = require("../db");
const fs = require("fs");
const crypto = require("crypto");
const { rankRapportRowsHybrid } = require('./rapportSearch.service');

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
  const qq = String(q || "").trim();
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  if (qq) {
    const { rows } = await pool.query(
      `SELECT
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
        r.id_encadrant,
        e.nom_encadrant AS encadrant_nom,
        e.prenom_encadrant AS encadrant_prenom,
        e.type_encadrant AS encadrant_type,
        v.id_version AS latest_version_id,
        v.numero_version AS latest_version_num,
        v.date_version AS latest_version_date,
        v.fichier_path AS latest_file_path,
        v.original_filename AS latest_original_filename,
        v.mime_type AS latest_mime,
        v.file_size AS latest_size
      FROM public.rapport r
      JOIN public.encadrant e ON e.id_encadrant = r.id_encadrant
      LEFT JOIN LATERAL (
        SELECT id_version, numero_version, date_version, fichier_path, original_filename, mime_type, file_size
        FROM public.version_rapport vr
        WHERE vr.id_rapport = r.id_rapport
        ORDER BY numero_version DESC, id_version DESC
        LIMIT 1
      ) v ON true
      WHERE r.id_etudiant = $1
      ORDER BY r.updated_at DESC, r.id_rapport DESC`,
      [etudiantId]
    );

    const ranked = await rankRapportRowsHybrid({
      rows,
      query: qq,
      role: 'ETUDIANT',
      userId: etudiantId,
      limit: safeLimit,
      offset: safeOffset,
    });

    return {
      items: ranked.rows.map(({ row }) => ({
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
        encadrant: {
          id: row.id_encadrant,
          nom: row.encadrant_nom,
          prenom: row.encadrant_prenom,
          type: row.encadrant_type,
        },
        latest_version: row.latest_version_id
          ? {
              id: row.latest_version_id,
              numero_version: row.latest_version_num,
              date_version: row.latest_version_date,
              fichier_path: row.latest_file_path,
              original_filename: row.latest_original_filename,
              mime_type: row.latest_mime,
              file_size: row.latest_size,
            }
          : null,
        download_url: row.latest_file_path || null,
      })),
      total: ranked.total,
      searchMode: ranked.searchMode,
      ai: ranked.ai,
    };
  }

  const params = [etudiantId, safeLimit, safeOffset];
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
      v.id_version AS latest_version_id,
      v.numero_version AS latest_version_num,
      v.date_version AS latest_version_date,
      v.fichier_path AS latest_file_path,
      v.original_filename AS latest_original_filename,
      v.mime_type AS latest_mime,
      v.file_size AS latest_size,
      COUNT(*) OVER()::int AS total
    FROM public.rapport r
    JOIN public.encadrant e ON e.id_encadrant = r.id_encadrant
    LEFT JOIN LATERAL (
      SELECT id_version, numero_version, date_version, fichier_path, original_filename, mime_type, file_size
      FROM public.version_rapport vr
      WHERE vr.id_rapport = r.id_rapport
      ORDER BY numero_version DESC, id_version DESC
      LIMIT 1
    ) v ON true
    WHERE r.id_etudiant = $1
    ORDER BY r.updated_at DESC, r.id_rapport DESC
    LIMIT $2 OFFSET $3
  `;

  const { rows } = await pool.query(sql, params);
  const total = rows[0]?.total ?? 0;

  const items = rows.map(({ total, ...rest }) => ({
    id: rest.id,
    titre: rest.titre,
    type_rapport: rest.type_rapport,
    format_academique: rest.format_academique,
    resume: rest.resume,
    sujet: rest.sujet,
    mots_cles: rest.mots_cles,
    date_depot: rest.date_depot,
    updated_at: rest.updated_at,
    statut_rapport: rest.statut_rapport,
    feedback_encadrant: rest.feedback_encadrant,
    encadrant: {
      id: rest.id_encadrant,
      nom: rest.encadrant_nom,
      prenom: rest.encadrant_prenom,
      type: rest.encadrant_type,
    },
    latest_version: rest.latest_version_id
      ? {
          id: rest.latest_version_id,
          numero_version: rest.latest_version_num,
          date_version: rest.latest_version_date,
          fichier_path: rest.latest_file_path,
          original_filename: rest.latest_original_filename,
          mime_type: rest.latest_mime,
          file_size: rest.latest_size,
        }
      : null,
    download_url: rest.latest_file_path || null,
  }));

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
    const err = new Error("Fichier rapport obligatoire (PDF)");
    err.status = 400;
    throw err;
  }

  // hard rule: PDF uniquement
  const isPdfByMime = String(file.mimetype || "").toLowerCase() === "application/pdf";
  const isPdfByExt = String(file.originalname || "").toLowerCase().endsWith(".pdf");
  if (!isPdfByMime && !isPdfByExt) {
    const err = new Error("Format non supporté. Merci d'envoyer un fichier PDF.");
    err.status = 400;
    throw err;
  }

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

  // 4) notifications (best-effort)
  try {
    await pool.query(
      `
      INSERT INTO public.notification (type_notification, id_encadrant, related_type, related_id)
      VALUES ('Nouveau rapport déposé', $1, 'rapport', $2)
      `,
      [Number(id_encadrant), rapport.id]
    );
  } catch {}

  try {
    await pool.query(
      `
      INSERT INTO public.notification (type_notification, id_etudiant, related_type, related_id)
      VALUES ('Rapport déposé avec succès', $1, 'rapport', $2)
      `,
      [etudiantId, rapport.id]
    );
  } catch {}

  return {
    ...rapport,
    latest_version: vRows[0],
    download_url: relPath,
  };
}

/**
 * Ajouter une nouvelle version sur un rapport existant (étudiant propriétaire).
 * Utile après un statut "retour".
 */
async function addRapportVersion({ etudiantId, rapportId, file }) {
  if (!rapportId) {
    const err = new Error("Rapport invalide");
    err.status = 400;
    throw err;
  }
  if (!file) {
    const err = new Error("Fichier PDF obligatoire");
    err.status = 400;
    throw err;
  }

  const isPdfByMime = String(file.mimetype || "").toLowerCase() === "application/pdf";
  const isPdfByExt = String(file.originalname || "").toLowerCase().endsWith(".pdf");
  if (!isPdfByMime && !isPdfByExt) {
    const err = new Error("Format non supporté. Merci d'envoyer un fichier PDF.");
    err.status = 400;
    throw err;
  }

  // verify ownership + find encadrant
  const { rows: rr } = await pool.query(
    `SELECT id_encadrant, statut_rapport FROM public.rapport WHERE id_rapport=$1 AND id_etudiant=$2`,
    [Number(rapportId), etudiantId]
  );
  if (!rr[0]) {
    const err = new Error("Rapport introuvable");
    err.status = 404;
    throw err;
  }
  const encadrantId = rr[0].id_encadrant;

  // next version number
  const { rows: mx } = await pool.query(
    `SELECT COALESCE(MAX(numero_version), 0)::int AS m FROM public.version_rapport WHERE id_rapport=$1`,
    [Number(rapportId)]
  );
  const nextNum = (mx[0]?.m ?? 0) + 1;

  const relPath = `/uploads/rapports/${file.filename}`;
  const mime = file.mimetype || "application/pdf";
  const size = file.size || null;
  const buf = fs.readFileSync(file.path);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

  const { rows: vRows } = await pool.query(
    `
    INSERT INTO public.version_rapport
      (numero_version, id_rapport, fichier_path, original_filename, mime_type, file_size, checksum_sha256)
    VALUES
      ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id_version AS id, numero_version, date_version, fichier_path, original_filename, mime_type, file_size
    `,
    [nextNum, Number(rapportId), relPath, file.originalname || null, mime, size, sha256]
  );

  // update rapport updated_at + reset statut -> en_attente (si corrections)
  try {
    await pool.query(
      `UPDATE public.rapport SET updated_at=now(), statut_rapport='en_attente' WHERE id_rapport=$1`,
      [Number(rapportId)]
    );
  } catch {}

  // notify encadrant
  try {
    await pool.query(
      `
      INSERT INTO public.notification (type_notification, id_encadrant, related_type, related_id)
      VALUES ('Nouvelle version déposée', $1, 'rapport', $2)
      `,
      [encadrantId, Number(rapportId)]
    );
  } catch {}

  return vRows[0];
}

/**
 * Déposer la version finale d'un rapport (PDF).
 * ⚠️ Sans changer la base de données: on marque la version finale via original_filename.
 * Convention: original_filename commence par "VERSION_FINALE__".
 */
async function submitFinalVersion({ etudiantId, rapportId, file }) {
  if (!rapportId) {
    const err = new Error("Rapport invalide");
    err.status = 400;
    throw err;
  }
  if (!file) {
    const err = new Error("Fichier PDF obligatoire");
    err.status = 400;
    throw err;
  }

  const isPdfByMime = String(file.mimetype || "").toLowerCase() === "application/pdf";
  const isPdfByExt = String(file.originalname || "").toLowerCase().endsWith(".pdf");
  if (!isPdfByMime && !isPdfByExt) {
    const err = new Error("Format non supporté. Merci d'envoyer un fichier PDF.");
    err.status = 400;
    throw err;
  }

  // verify ownership + find encadrant + statut
  const { rows: rr } = await pool.query(
    `SELECT id_encadrant, statut_rapport FROM public.rapport WHERE id_rapport=$1 AND id_etudiant=$2`,
    [Number(rapportId), etudiantId]
  );
  if (!rr[0]) {
    const err = new Error("Rapport introuvable");
    err.status = 404;
    throw err;
  }
  const encadrantId = rr[0].id_encadrant;
  const statutRapport = String(rr[0].statut_rapport || "");

  // next version number
  const { rows: mx } = await pool.query(
    `SELECT COALESCE(MAX(numero_version), 0)::int AS m FROM public.version_rapport WHERE id_rapport=$1`,
    [Number(rapportId)]
  );
  const nextNum = (mx[0]?.m ?? 0) + 1;

  const relPath = `/uploads/rapports/${file.filename}`;
  const mime = file.mimetype || "application/pdf";
  const size = file.size || null;
  const buf = fs.readFileSync(file.path);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

  const FINAL_PREFIX = "VERSION_FINALE__";
  const baseName = (file.originalname || "rapport.pdf").trim();
  const markedName = baseName.startsWith(FINAL_PREFIX) ? baseName : `${FINAL_PREFIX}${baseName}`;

  const { rows: vRows } = await pool.query(
    `
    INSERT INTO public.version_rapport
      (numero_version, id_rapport, fichier_path, original_filename, mime_type, file_size, checksum_sha256)
    VALUES
      ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id_version AS id, numero_version, date_version, fichier_path, original_filename, mime_type, file_size
    `,
    [nextNum, Number(rapportId), relPath, markedName, mime, size, sha256]
  );

  // update rapport updated_at (sans toucher au statut)
  try {
    await pool.query(`UPDATE public.rapport SET updated_at=now() WHERE id_rapport=$1`, [Number(rapportId)]);
  } catch {}

  // notify encadrant (best-effort)
  try {
    await pool.query(
      `
      INSERT INTO public.notification (type_notification, id_encadrant, related_type, related_id)
      VALUES ('Version finale déposée', $1, 'rapport', $2)
      `,
      [encadrantId, Number(rapportId)]
    );
  } catch {}

  // notify student
  try {
    await pool.query(
      `
      INSERT INTO public.notification (type_notification, id_etudiant, related_type, related_id)
      VALUES ('Version finale déposée avec succès', $1, 'rapport', $2)
      `,
      [etudiantId, Number(rapportId)]
    );
  } catch {}

  return {
    ...vRows[0],
    note: statutRapport !== "valide" ? "Rapport non marqué 'valide' (vérifie le workflow soutenance)." : null,
  };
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
  addRapportVersion,
  submitFinalVersion,
  listMyNotifications,
  markNotificationRead,
};
