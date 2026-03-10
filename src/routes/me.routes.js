const router = require("express").Router();
const { authRequired } = require("../middlewares/auth.middleware");
const pool = require("../db");

async function getColumns(table) {
  const { rows } = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema='public' AND table_name=$1`,
    [table]
  );
  return new Set(rows.map((r) => r.column_name));
}

router.get("/", authRequired, async (req, res, next) => {
  try {
    const { id, role } = req.user;

    let q = null;
    if (role === "ADMIN") {
      q = `
        SELECT id_admin AS id, 'ADMIN' AS role,
               email_admin AS email, nom_admin AS nom, prenom_admin AS prenom
        FROM public.admin
        WHERE id_admin = $1
      `;
    } else if (role === "ETUDIANT") {
      const cols = await getColumns("etudiant");
      const deptCol = cols.has("departement") ? "departement" : (cols.has("filiere") ? "filiere" : null);
      q = `
        SELECT id_etudiant AS id, 'ETUDIANT' AS role,
               email_etudiant AS email, nom_etudiant AS nom, prenom_etudiant AS prenom
               ${cols.has("code_etudiant") ? "code_etudiant AS code," : "NULL::text AS code,"}
               ${cols.has("niveau") ? "niveau," : "NULL::text AS niveau,"}
               ${deptCol ? `${deptCol} AS departement` : "NULL::text AS departement"}
        FROM public.etudiant
        WHERE id_etudiant = $1
      `;
    } else if (role === "ENCADRANT") {
      const cols = await getColumns("encadrant");
      const deptCol = cols.has("departement") ? "departement" : (cols.has("specialite") ? "specialite" : null);
      q = `
        SELECT id_encadrant AS id, 'ENCADRANT' AS role,
               email_encadrant AS email, nom_encadrant AS nom, prenom_encadrant AS prenom
               ${cols.has("type_encadrant") ? "type_encadrant AS type," : "NULL::text AS type,"}
               ${deptCol ? `${deptCol} AS departement` : "NULL::text AS departement"}
        FROM public.encadrant
        WHERE id_encadrant = $1
      `;
    } else {
      return res.status(400).json({ error: "Role inconnu" });
    }

    const { rows } = await pool.query(q, [id]);
    if (!rows[0]) return res.status(404).json({ error: "Utilisateur introuvable" });

    return res.json({ me: rows[0] });
  } catch (err) {
    next(err);
  }
});

// PUT /me (ETUDIANT) : met à jour des infos profil (sans nouvelle table)
router.put("/", authRequired, async (req, res, next) => {
  try {
    const { id, role } = req.user;
    if (role !== "ETUDIANT") {
      return res.status(403).json({ error: "Réservé à l'étudiant" });
    }

    const cols = await getColumns("etudiant");
    const idCol = "id_etudiant";
    const deptCol = cols.has("departement") ? "departement" : (cols.has("filiere") ? "filiere" : null);

    const updates = {};

    // dept: on accepte departement, et fallback filiere
    const dept = (req.body.departement ?? req.body.filiere);
    if (deptCol && typeof dept === "string") {
      const v = dept.trim();
      if (!v) return res.status(400).json({ error: "Département obligatoire" });
      updates[deptCol] = v;
    }

    if (cols.has("niveau") && typeof req.body.niveau === "string") {
      const v = req.body.niveau.trim();
      updates["niveau"] = v || null;
    }

    const keys = Object.keys(updates);
    if (!keys.length) {
      return res.status(400).json({ error: "Aucune modification" });
    }

    const values = keys.map((k) => updates[k]);
    values.push(id);

    const sql = `
      UPDATE public.etudiant
      SET ${keys.map((k, i) => `${k}=$${i + 1}`).join(", ")}
      WHERE ${idCol}=$${keys.length + 1}
      RETURNING id_etudiant AS id, 'ETUDIANT' AS role,
                email_etudiant AS email, nom_etudiant AS nom, prenom_etudiant AS prenom,
                ${cols.has("code_etudiant") ? "code_etudiant AS code," : "NULL::text AS code,"}
                ${cols.has("niveau") ? "niveau," : "NULL::text AS niveau,"}
                ${deptCol ? `${deptCol} AS departement` : "NULL::text AS departement"}
    `;

    const { rows } = await pool.query(sql, values);
    if (!rows[0]) return res.status(404).json({ error: "Utilisateur introuvable" });
    return res.json({ me: rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
