const pool = require("../db");
const bcrypt = require("bcrypt");

async function getColumns(table) {
  const { rows } = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema='public' AND table_name=$1`,
    [table]
  );
  return new Set(rows.map((r) => r.column_name));
}

function pickExisting(existingCols, desiredCols) {
  return desiredCols.filter((c) => existingCols.has(c));
}

function normRow(role, row) {
  // normalise les clés pour le front (id/email/nom/prenom + extras)
  return {
    id: row.id ?? row.id_etudiant ?? row.id_encadrant ?? row.id_admin ?? null,
    role,
    email: row.email ?? row.email_etudiant ?? row.email_encadrant ?? row.email_admin ?? null,
    nom: row.nom ?? row.nom_etudiant ?? row.nom_encadrant ?? row.nom_admin ?? null,
    prenom: row.prenom ?? row.prenom_etudiant ?? row.prenom_encadrant ?? row.prenom_admin ?? null,

    // extras possibles (si présents)
    code: row.code_etudiant ?? row.code ?? null,
    // "departement" est le champ cible. On garde filiere/specialite en fallback
    // pour compat avec d'anciennes versions / anciens noms de colonnes.
    departement: row.departement ?? row.filiere ?? row.specialite ?? null,
    filiere: row.filiere ?? row.departement ?? null,
    niveau: row.niveau ?? null,
    type: row.type_encadrant ?? row.type ?? null,
    statut: row.statut_etudiant ?? row.statut ?? null,
    specialite: row.specialite ?? row.departement ?? null,
    date_creation: row.date_creation ?? null,
    date_connexion: row.date_connexion ?? row.date_connexion_last ?? null,
  };
}

async function listUsers({ kind, q = "", limit = 20, offset = 0 }) {
  const table = kind === "etudiants" ? "etudiant" : "encadrant";
  const role = kind === "etudiants" ? "ETUDIANT" : "ENCADRANT";

  const cols = await getColumns(table);

  // colonnes "probables" — on prend seulement celles qui existent
  const wanted = kind === "etudiants"
    ? [
        "id_etudiant",
        "email_etudiant",
        "nom_etudiant",
        "prenom_etudiant",
        "code_etudiant",
        // ancien: filiere, nouveau: departement
        "departement",
        "filiere",
        "niveau",
        "statut_etudiant",
        "date_creation",
        "date_connexion",
      ]
    : [
        "id_encadrant",
        "email_encadrant",
        "nom_encadrant",
        "prenom_encadrant",
        "type_encadrant",
        // ancien: specialite, nouveau: departement
        "departement",
        "specialite",
        "date_creation",
        "date_connexion_last",
      ];

  const selected = pickExisting(cols, wanted);
  if (selected.length === 0) {
    return { items: [], total: 0 };
  }

  // recherche sur les champs existants
  const searchable = selected.filter((c) => c.includes("email") || c.includes("nom") || c.includes("prenom") || c.includes("code"));
  const where =
    q && searchable.length
      ? `WHERE ${searchable.map((c) => `LOWER(${c}) LIKE LOWER($1)`).join(" OR ")}`
      : "";

  const params = [];
  if (where) params.push(`%${q}%`);
  params.push(limit);
  params.push(offset);

  const sql = `
    SELECT ${selected.join(", ")},
           COUNT(*) OVER()::int AS total
    FROM public.${table}
    ${where}
    ORDER BY ${selected[0]} DESC
    LIMIT $${where ? 2 : 1} OFFSET $${where ? 3 : 2}
  `;

  const { rows } = await pool.query(sql, params);
  const total = rows[0]?.total ?? 0;
  const items = rows.map((r) => normRow(role, r));

  return { items, total };
}

async function createUser({ kind, payload }) {
  const table = kind === "etudiants" ? "etudiant" : "encadrant";
  const role = kind === "etudiants" ? "ETUDIANT" : "ENCADRANT";
  const cols = await getColumns(table);

  const emailCol = cols.has("email_etudiant") ? "email_etudiant" : "email_encadrant";
  const passCol = cols.has("password") ? "password" : "password_encadrant";

  if (!payload.email || !payload.password) {
    const err = new Error("email + password sont obligatoires");
    err.status = 400;
    throw err;
  }

  const hashed = await bcrypt.hash(payload.password, 10);

  // mapping champs -> colonnes (on ignore ce qui n’existe pas)
  const map = {};
  map[emailCol] = payload.email;
  map[passCol] = hashed;

  // noms
  if (cols.has(kind === "etudiants" ? "nom_etudiant" : "nom_encadrant")) {
    map[kind === "etudiants" ? "nom_etudiant" : "nom_encadrant"] = payload.nom || null;
  }
  if (cols.has(kind === "etudiants" ? "prenom_etudiant" : "prenom_encadrant")) {
    map[kind === "etudiants" ? "prenom_etudiant" : "prenom_encadrant"] = payload.prenom || null;
  }

  // extras
  if (kind === "etudiants") {
    if (cols.has("code_etudiant")) map["code_etudiant"] = payload.code || null;
    // departement (nouveau) + compat (ancien filiere)
    const dept = payload.departement ?? payload.filiere ?? null;
    if (cols.has("departement")) map["departement"] = dept;
    else if (cols.has("filiere")) map["filiere"] = dept;
    if (cols.has("niveau")) map["niveau"] = payload.niveau || null;
    if (cols.has("statut_etudiant")) map["statut_etudiant"] = payload.statut || null;
  } else {
    if (cols.has("type_encadrant")) map["type_encadrant"] = payload.type || null;
    // departement (nouveau) + compat (ancien specialite)
    const dept = payload.departement ?? payload.specialite ?? null;
    if (cols.has("departement")) map["departement"] = dept;
    else if (cols.has("specialite")) map["specialite"] = dept;
  }

  const keys = Object.keys(map);
  const values = Object.values(map);

  const sql = `
    INSERT INTO public.${table} (${keys.join(", ")})
    VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})
    RETURNING *
  `;

  const { rows } = await pool.query(sql, values);
  return normRow(role, rows[0]);
}

async function updateUser({ kind, id, payload }) {
  const table = kind === "etudiants" ? "etudiant" : "encadrant";
  const role = kind === "etudiants" ? "ETUDIANT" : "ENCADRANT";
  const cols = await getColumns(table);

  const idCol = kind === "etudiants" ? "id_etudiant" : "id_encadrant";
  const emailCol = kind === "etudiants" ? "email_etudiant" : "email_encadrant";
  const passCol = kind === "etudiants" ? "password" : "password_encadrant";

  const map = {};

  if (payload.email && cols.has(emailCol)) map[emailCol] = payload.email;
  if (payload.nom && cols.has(kind === "etudiants" ? "nom_etudiant" : "nom_encadrant"))
    map[kind === "etudiants" ? "nom_etudiant" : "nom_encadrant"] = payload.nom;

  if (payload.prenom && cols.has(kind === "etudiants" ? "prenom_etudiant" : "prenom_encadrant"))
    map[kind === "etudiants" ? "prenom_etudiant" : "prenom_encadrant"] = payload.prenom;

  if (kind === "etudiants") {
    if (payload.code && cols.has("code_etudiant")) map["code_etudiant"] = payload.code;
    // departement (nouveau) + compat (ancien filiere)
    const dept = payload.departement ?? payload.filiere;
    if (dept && cols.has("departement")) map["departement"] = dept;
    if (dept && !cols.has("departement") && cols.has("filiere")) map["filiere"] = dept;
    if (payload.niveau && cols.has("niveau")) map["niveau"] = payload.niveau;
    if (payload.statut && cols.has("statut_etudiant")) map["statut_etudiant"] = payload.statut;
  } else {
    if (payload.type && cols.has("type_encadrant")) map["type_encadrant"] = payload.type;
    // departement (nouveau) + compat (ancien specialite)
    const dept = payload.departement ?? payload.specialite;
    if (dept && cols.has("departement")) map["departement"] = dept;
    if (dept && !cols.has("departement") && cols.has("specialite")) map["specialite"] = dept;
  }

  if (payload.password && cols.has(passCol)) {
    map[passCol] = await bcrypt.hash(payload.password, 10);
  }

  const keys = Object.keys(map);
  if (keys.length === 0) {
    const { rows } = await pool.query(`SELECT * FROM public.${table} WHERE ${idCol}=$1`, [id]);
    return normRow(role, rows[0]);
  }

  const values = keys.map((k) => map[k]);
  values.push(id);

  const sql = `
    UPDATE public.${table}
    SET ${keys.map((k, i) => `${k}=$${i + 1}`).join(", ")}
    WHERE ${idCol}=$${keys.length + 1}
    RETURNING *
  `;

  const { rows } = await pool.query(sql, values);
  if (!rows[0]) {
    const err = new Error("Utilisateur introuvable");
    err.status = 404;
    throw err;
  }

  return normRow(role, rows[0]);
}

async function deleteUser({ kind, id }) {
  const table = kind === "etudiants" ? "etudiant" : "encadrant";
  const idCol = kind === "etudiants" ? "id_etudiant" : "id_encadrant";

  const { rowCount } = await pool.query(
    `DELETE FROM public.${table} WHERE ${idCol}=$1`,
    [id]
  );
  return rowCount > 0;
}

async function getStats() {
  // compteurs simples (robustes)
  async function safeCount(table) {
    try {
      const { rows } = await pool.query(`SELECT COUNT(*)::int AS c FROM public.${table}`);
      return rows[0].c;
    } catch {
      return null;
    }
  }

  // top recherches (si table + colonne existent)
  async function safeTopSearches() {
    try {
      const cols = await getColumns("historique_recherche");
      const reqCol = cols.has("requete") ? "requete" : null;
      if (!reqCol) return [];

      const { rows } = await pool.query(`
        SELECT ${reqCol} AS term, COUNT(*)::int AS cnt
        FROM public.historique_recherche
        GROUP BY ${reqCol}
        ORDER BY cnt DESC
        LIMIT 5
      `);
      return rows;
    } catch {
      return [];
    }
  }

  // rapports par statut (si possible)
  async function safeRapportsByStatus() {
    try {
      const cols = await getColumns("rapport");
      const statusCol = cols.has("statut_rapport") ? "statut_rapport" : (cols.has("statut") ? "statut" : (cols.has("status") ? "status" : null));
      if (!statusCol) return [];

      const { rows } = await pool.query(`
        SELECT ${statusCol} AS status, COUNT(*)::int AS cnt
        FROM public.rapport
        GROUP BY ${statusCol}
        ORDER BY cnt DESC
      `);
      return rows;
    } catch {
      return [];
    }
  }

  return {
    counts: {
      admins: await safeCount("admin"),
      etudiants: await safeCount("etudiant"),
      encadrants: await safeCount("encadrant"),
      entreprises: await safeCount("entreprise"),
      annonces: await safeCount("annonce"),
      rapports: await safeCount("rapport"),
      notifications: await safeCount("notification"),
    },
    topSearches: await safeTopSearches(),
    rapportsByStatus: await safeRapportsByStatus(),
  };
}



// ---- NOTIFICATIONS (admin) ----
async function listNotifications({ limit = 50, offset = 0, onlyUnread = false } = {}) {
  const where = onlyUnread ? "WHERE lu = false" : "";
  const { rows } = await pool.query(
    `
    SELECT id_notification, date_notification, type_notification, lu,
           id_etudiant, id_encadrant, id_admin, related_type, related_id,
           COUNT(*) OVER()::int AS total
    FROM public.notification
    ${where}
    ORDER BY date_notification DESC
    LIMIT $1 OFFSET $2
    `,
    [limit, offset]
  );

  const total = rows[0]?.total ?? 0;
  const items = rows.map((r) => ({
    id: r.id_notification,
    time: r.date_notification,
    title: r.type_notification,
    lu: r.lu,
    id_etudiant: r.id_etudiant,
    id_encadrant: r.id_encadrant,
    id_admin: r.id_admin,
    related_type: r.related_type,
    related_id: r.related_id,
  }));

  return { items, total };
}

async function markNotificationRead(id) {
  const { rowCount } = await pool.query(
    `UPDATE public.notification SET lu=true WHERE id_notification=$1`,
    [id]
  );
  return rowCount > 0;
}

async function markAllNotificationsRead() {
  const { rowCount } = await pool.query(
    `UPDATE public.notification SET lu=true WHERE lu=false`
  );
  return rowCount;
}

module.exports = {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getStats,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
