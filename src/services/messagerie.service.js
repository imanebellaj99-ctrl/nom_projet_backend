const pool = require("../db");

function toInt(v, def = null) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

function clamp(n, min, max) {
  n = Number(n);
  if (!Number.isFinite(n)) return min;
  return Math.min(Math.max(n, min), max);
}

async function listConversationsForEtudiant(etudiantId) {
  // conversations are grouped by encadrant
  const { rows } = await pool.query(
    `
    WITH conv AS (
      SELECT id_encadrant,
             COUNT(*) FILTER (WHERE sens='ENCADRANT' AND lu=false)::int AS unread,
             MAX(date_message) AS last_date
      FROM public.message
      WHERE id_etudiant=$1
      GROUP BY id_encadrant
    )
    SELECT
      e.id_encadrant AS id,
      e.email_encadrant AS email,
      e.nom_encadrant AS nom,
      e.prenom_encadrant AS prenom,
      COALESCE(c.unread,0)::int AS unread,
      c.last_date
    FROM conv c
    JOIN public.encadrant e ON e.id_encadrant = c.id_encadrant
    ORDER BY c.last_date DESC NULLS LAST, e.id_encadrant DESC
    `,
    [Number(etudiantId)]
  );
  return rows;
}

async function listConversationsForEncadrant(encadrantId) {
  const { rows } = await pool.query(
    `
    WITH conv AS (
      SELECT id_etudiant,
             COUNT(*) FILTER (WHERE sens='ETUDIANT' AND lu=false)::int AS unread,
             MAX(date_message) AS last_date
      FROM public.message
      WHERE id_encadrant=$1
      GROUP BY id_etudiant
    )
    SELECT
      e.id_etudiant AS id,
      e.email_etudiant AS email,
      e.nom_etudiant AS nom,
      e.prenom_etudiant AS prenom,
      COALESCE(c.unread,0)::int AS unread,
      c.last_date
    FROM conv c
    JOIN public.etudiant e ON e.id_etudiant = c.id_etudiant
    ORDER BY c.last_date DESC NULLS LAST, e.id_etudiant DESC
    `,
    [Number(encadrantId)]
  );
  return rows;
}

async function listMessagesBetween({ etudiantId, encadrantId, limit = 200, offset = 0 }) {
  const lim = clamp(limit, 1, 500);
  const off = clamp(offset, 0, 1000000);
  const { rows } = await pool.query(
    `
    SELECT
      id_message AS id,
      date_message,
      texte_message,
      auteur,
      sens,
      lu
    FROM public.message
    WHERE id_etudiant=$1 AND id_encadrant=$2
    ORDER BY date_message ASC, id_message ASC
    LIMIT $3 OFFSET $4
    `,
    [Number(etudiantId), Number(encadrantId), lim, off]
  );
  return rows;
}

async function sendMessageFromEtudiant({ etudiantId, encadrantId, text }) {
  const t = String(text || "").trim();
  if (!t) {
    const err = new Error("Message vide");
    err.status = 400;
    throw err;
  }

  const { rows } = await pool.query(
    `
    INSERT INTO public.message (texte_message, auteur, sens, id_etudiant, id_encadrant, lu)
    VALUES ($1, 'ETUDIANT', 'ETUDIANT', $2, $3, false)
    RETURNING id_message AS id, date_message, texte_message, auteur, sens, lu
    `,
    [t, Number(etudiantId), Number(encadrantId)]
  );

  const msg = rows[0];

  // notify encadrant (best-effort)
  try {
    await pool.query(
      `INSERT INTO public.notification (type_notification, id_encadrant, related_type, related_id)
       VALUES ('Nouveau message', $1, 'message', $2)`,
      [Number(encadrantId), msg.id]
    );
  } catch {}

  return msg;
}

async function sendMessageFromEncadrant({ encadrantId, etudiantId, text }) {
  const t = String(text || "").trim();
  if (!t) {
    const err = new Error("Message vide");
    err.status = 400;
    throw err;
  }

  const { rows } = await pool.query(
    `
    INSERT INTO public.message (texte_message, auteur, sens, id_etudiant, id_encadrant, lu)
    VALUES ($1, 'ENCADRANT', 'ENCADRANT', $2, $3, false)
    RETURNING id_message AS id, date_message, texte_message, auteur, sens, lu
    `,
    [t, Number(etudiantId), Number(encadrantId)]
  );

  const msg = rows[0];

  // notify etudiant (best-effort)
  try {
    await pool.query(
      `INSERT INTO public.notification (type_notification, id_etudiant, related_type, related_id)
       VALUES ('Nouveau message', $1, 'message', $2)`,
      [Number(etudiantId), msg.id]
    );
  } catch {}

  return msg;
}

async function markReadAllForEtudiant({ etudiantId, encadrantId }) {
  const { rowCount } = await pool.query(
    `
    UPDATE public.message
    SET lu=true
    WHERE id_etudiant=$1 AND id_encadrant=$2
      AND sens='ENCADRANT' AND lu=false
    `,
    [Number(etudiantId), Number(encadrantId)]
  );
  return rowCount;
}

async function markReadAllForEncadrant({ encadrantId, etudiantId }) {
  const { rowCount } = await pool.query(
    `
    UPDATE public.message
    SET lu=true
    WHERE id_etudiant=$1 AND id_encadrant=$2
      AND sens='ETUDIANT' AND lu=false
    `,
    [Number(etudiantId), Number(encadrantId)]
  );
  return rowCount;
}

module.exports = {
  listConversationsForEtudiant,
  listConversationsForEncadrant,
  listMessagesBetween,
  sendMessageFromEtudiant,
  sendMessageFromEncadrant,
  markReadAllForEtudiant,
  markReadAllForEncadrant,
};
