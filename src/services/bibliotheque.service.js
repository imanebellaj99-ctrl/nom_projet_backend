const pool = require("../db");
const path = require("path");
const fs = require("fs");

const FINAL_PREFIX = "VERSION_FINALE__";

async function getColumns(table) {
  const { rows } = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema='public' AND table_name=$1`,
    [String(table)]
  );
  return new Set(rows.map((r) => r.column_name));
}

async function getEtudiantDeptCol() {
  const cols = await getColumns("etudiant");
  if (cols.has("departement")) return "departement";
  if (cols.has("filiere")) return "filiere";
  return null;
}

async function getEncadrantDeptCol() {
  const cols = await getColumns("encadrant");
  if (cols.has("departement")) return "departement";
  // fallback legacy schemas
  if (cols.has("specialite")) return "specialite";
  return null;
}

function absFromStoredPath(storedPath) {
  if (!storedPath) return null;
  const p = String(storedPath).replace(/\\/g, "/");
  if (!p.startsWith("/uploads/")) return null;
  if (p.includes("..")) return null;
  const rel = p.replace(/^\/uploads\//, "uploads/");
  return path.join(process.cwd(), rel);
}

async function getUserDepartement({ role, userId }) {
  if (role === "ADMIN") return null;

  if (role === "ETUDIANT") {
    const deptCol = await getEtudiantDeptCol();
    if (!deptCol) return null;
    const { rows } = await pool.query(
      `SELECT ${deptCol} AS departement FROM public.etudiant WHERE id_etudiant=$1`,
      [Number(userId)]
    );
    return rows[0]?.departement || null;
  }

  if (role === "ENCADRANT") {
    const deptCol = await getEncadrantDeptCol();
    if (!deptCol) return null;
    const { rows } = await pool.query(
      `SELECT ${deptCol} AS departement FROM public.encadrant WHERE id_encadrant=$1`,
      [Number(userId)]
    );
    return rows[0]?.departement || null;
  }

  return null;
}

function normDep(dep) {
  return String(dep || "").trim().toLowerCase();
}

/**
 * Liste des rapports finaux accessibles (même département).
 * Sans changement DB: "final" = version_rapport.original_filename commence par VERSION_FINALE__
 */
async function listFinalReports({ role, userId, q = "", limit = 20, offset = 0, departement: depOverride = null }) {
  const etuDeptCol = await getEtudiantDeptCol();
  if (!etuDeptCol) {
    const err = new Error("Colonne département introuvable dans la table etudiant (departement/filiere)");
    err.status = 500;
    throw err;
  }

  const depUser = await getUserDepartement({ role, userId });
  const dep = role === "ADMIN" ? depOverride : depUser;
  if (role !== "ADMIN" && !dep) {
    const err = new Error("Département introuvable pour cet utilisateur");
    err.status = 400;
    throw err;
  }

  const qq = String(q || "").trim();

  const params = [];
  let p = 1;

  let where = `WHERE vr.original_filename ILIKE $${p++}`;
  params.push(`${FINAL_PREFIX}%`);

  if (dep) {
    where += ` AND lower(trim(e.${etuDeptCol})) = lower(trim($${p++}))`;
    params.push(dep);
  }

  if (qq) {
    where += ` AND (
      lower(r.titre) LIKE lower($${p})
      OR lower(coalesce(r.sujet,'')) LIKE lower($${p})
      OR lower(coalesce(r.mots_cles,'')) LIKE lower($${p})
      OR lower(e.nom_etudiant) LIKE lower($${p})
      OR lower(e.prenom_etudiant) LIKE lower($${p})
      OR lower(en.nom_encadrant) LIKE lower($${p})
      OR lower(en.prenom_encadrant) LIKE lower($${p})
    )`;
    params.push(`%${qq}%`);
    p++;
  }

  params.push(Number(limit));
  params.push(Number(offset));

  // DISTINCT ON: garder la plus récente version finale par rapport
  const sql = `
    WITH finals AS (
      SELECT DISTINCT ON (r.id_rapport)
        r.id_rapport,
        r.titre,
        r.sujet,
        r.mots_cles,
        r.type_rapport,
        r.format_academique,
        r.id_etudiant,
        r.id_encadrant,
        e.${etuDeptCol} AS departement,
        e.nom_etudiant,
        e.prenom_etudiant,
        en.nom_encadrant,
        en.prenom_encadrant,
        vr.id_version,
        vr.numero_version,
        vr.date_version,
        vr.fichier_path,
        vr.original_filename,
        vr.mime_type,
        vr.file_size
      FROM public.version_rapport vr
      JOIN public.rapport r ON r.id_rapport = vr.id_rapport
      JOIN public.etudiant e ON e.id_etudiant = r.id_etudiant
      LEFT JOIN public.encadrant en ON en.id_encadrant = r.id_encadrant
      ${where}
      ORDER BY r.id_rapport, vr.date_version DESC, vr.numero_version DESC, vr.id_version DESC
    )
    SELECT
      *,
      COUNT(*) OVER()::int AS total
    FROM finals
    ORDER BY date_version DESC, id_rapport DESC
    LIMIT $${p} OFFSET $${p + 1}
  `;

  const { rows } = await pool.query(sql, params);
  const total = rows[0]?.total ?? 0;
  const items = rows.map(({ total, ...r }) => ({
    rapport: {
      id: r.id_rapport,
      titre: r.titre,
      sujet: r.sujet,
      mots_cles: r.mots_cles,
      type_rapport: r.type_rapport,
      format_academique: r.format_academique,
    },
    auteur: {
      id: r.id_etudiant,
      nom: r.nom_etudiant,
      prenom: r.prenom_etudiant,
      departement: r.departement,
    },
    encadrant: r.id_encadrant ? {
      id: r.id_encadrant,
      nom: r.nom_encadrant,
      prenom: r.prenom_encadrant,
    } : null,
    version_finale: {
      id: r.id_version,
      numero_version: r.numero_version,
      date_version: r.date_version,
      fichier_path: r.fichier_path,
      original_filename: r.original_filename,
      mime_type: r.mime_type,
      file_size: r.file_size,
    },
  }));

  return { items, total, departement: dep || null };
}

async function getFinalFileForAccess({ role, userId, versionId }) {
  const etuDeptCol = await getEtudiantDeptCol();
  if (!etuDeptCol) {
    const err = new Error("Colonne département introuvable dans la table etudiant (departement/filiere)");
    err.status = 500;
    throw err;
  }

  const { rows } = await pool.query(
    `
    SELECT
      vr.id_version,
      vr.fichier_path,
      vr.original_filename,
      vr.mime_type,
      vr.file_size,
      e.${etuDeptCol} AS departement
    FROM public.version_rapport vr
    JOIN public.rapport r ON r.id_rapport = vr.id_rapport
    JOIN public.etudiant e ON e.id_etudiant = r.id_etudiant
    WHERE vr.id_version=$1
      AND vr.original_filename ILIKE $2
    `,
    [Number(versionId), `${FINAL_PREFIX}%`]
  );

  const row = rows[0];
  if (!row) {
    const err = new Error("Version finale introuvable");
    err.status = 404;
    throw err;
  }

  // access
  if (role !== "ADMIN") {
    const depUser = await getUserDepartement({ role, userId });
    if (!depUser || normDep(depUser) !== normDep(row.departement)) {
      const err = new Error("Accès interdit");
      err.status = 403;
      throw err;
    }
  }

  const absPath = absFromStoredPath(row.fichier_path);
  if (!absPath || !fs.existsSync(absPath)) {
    const err = new Error("Fichier introuvable sur le serveur");
    err.status = 404;
    throw err;
  }

  return {
    absPath,
    meta: {
      id_version: row.id_version,
      original_filename: row.original_filename,
      mime_type: row.mime_type,
      file_size: row.file_size,
    },
  };
}

module.exports = {
  listFinalReports,
  getFinalFileForAccess,
};
