const path = require("path");
const fs = require("fs");
const pool = require("../db");

function normalizeStoredPath(storedPath) {
  // storedPath expected like '/uploads/rapports/<file>'
  if (!storedPath) return null;
  const p = String(storedPath).replace(/\\/g, "/");
  // ensure it starts with '/uploads/'
  if (!p.startsWith("/uploads/")) return null;
  // prevent path traversal
  if (p.includes("..")) return null;
  return p;
}

function absFromStoredPath(storedPath) {
  const p = normalizeStoredPath(storedPath);
  if (!p) return null;
  // '/uploads/rapports/x.pdf' -> '<cwd>/uploads/rapports/x.pdf'
  const rel = p.replace(/^\/uploads\//, "uploads/");
  const abs = path.join(process.cwd(), rel);
  return abs;
}

function buildDisposition({ download, filename }) {
  const safeName = (filename || "rapport.pdf").replace(/[\r\n"]/g, "").trim() || "rapport.pdf";
  const type = download ? "attachment" : "inline";
  // RFC 5987 basic support
  const encoded = encodeURIComponent(safeName);
  return `${type}; filename=\"${safeName}\"; filename*=UTF-8''${encoded}`;
}

async function getRapportAccess({ role, userId, rapportId }) {
  const { rows } = await pool.query(
    `SELECT id_rapport, id_etudiant, id_encadrant FROM public.rapport WHERE id_rapport=$1`,
    [Number(rapportId)]
  );
  const r = rows[0];
  if (!r) {
    const err = new Error("Rapport introuvable");
    err.status = 404;
    throw err;
  }

  if (role === "ETUDIANT" && Number(r.id_etudiant) !== Number(userId)) {
    const err = new Error("Accès interdit");
    err.status = 403;
    throw err;
  }
  if (role === "ENCADRANT" && Number(r.id_encadrant) !== Number(userId)) {
    const err = new Error("Accès interdit");
    err.status = 403;
    throw err;
  }

  return r;
}

async function getLatestVersionMeta(rapportId) {
  const { rows } = await pool.query(
    `SELECT id_version, numero_version, date_version, fichier_path, original_filename, mime_type, file_size
     FROM public.version_rapport
     WHERE id_rapport=$1
     ORDER BY numero_version DESC, id_version DESC
     LIMIT 1`,
    [Number(rapportId)]
  );
  return rows[0] || null;
}

async function buildFileResponseForRapport({ role, userId, rapportId }) {
  await getRapportAccess({ role, userId, rapportId });

  const meta = await getLatestVersionMeta(rapportId);
  if (!meta || !meta.fichier_path) {
    const err = new Error("Aucun fichier lié à ce rapport");
    err.status = 404;
    throw err;
  }

  const absPath = absFromStoredPath(meta.fichier_path);
  if (!absPath || !fs.existsSync(absPath)) {
    const err = new Error("Fichier introuvable sur le serveur");
    err.status = 404;
    throw err;
  }

  return {
    absPath,
    meta: {
      id_version: meta.id_version,
      numero_version: meta.numero_version,
      date_version: meta.date_version,
      fichier_path: meta.fichier_path,
      original_filename: meta.original_filename,
      mime_type: meta.mime_type,
      file_size: meta.file_size,
    },
  };
}

async function buildFileResponseForVersion({ role, userId, versionId }) {
  const { rows } = await pool.query(
    `SELECT vr.id_version, vr.numero_version, vr.date_version, vr.fichier_path, vr.original_filename, vr.mime_type, vr.file_size,
            r.id_rapport, r.id_etudiant, r.id_encadrant
     FROM public.version_rapport vr
     JOIN public.rapport r ON r.id_rapport = vr.id_rapport
     WHERE vr.id_version=$1`,
    [Number(versionId)]
  );

  const row = rows[0];
  if (!row) {
    const err = new Error("Version introuvable");
    err.status = 404;
    throw err;
  }

  // access check
  if (role === "ETUDIANT" && Number(row.id_etudiant) !== Number(userId)) {
    const err = new Error("Accès interdit");
    err.status = 403;
    throw err;
  }
  if (role === "ENCADRANT" && Number(row.id_encadrant) !== Number(userId)) {
    const err = new Error("Accès interdit");
    err.status = 403;
    throw err;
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
      numero_version: row.numero_version,
      date_version: row.date_version,
      fichier_path: row.fichier_path,
      original_filename: row.original_filename,
      mime_type: row.mime_type,
      file_size: row.file_size,
      id_rapport: row.id_rapport,
    },
  };
}

async function listVersions(rapportId) {
  const { rows } = await pool.query(
    `SELECT id_version AS id,
            numero_version,
            date_version,
            fichier_path,
            original_filename,
            mime_type,
            file_size
     FROM public.version_rapport
     WHERE id_rapport=$1
     ORDER BY numero_version DESC, id_version DESC`,
    [Number(rapportId)]
  );
  return rows;
}

module.exports = {
  buildFileResponseForRapport,
  buildFileResponseForVersion,
  buildDisposition,
  listVersions,
  absFromStoredPath,
};
