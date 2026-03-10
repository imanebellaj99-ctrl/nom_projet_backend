const pool = require("../db");

/**
 * Table: public.departement (id_departement SERIAL PK, nom_departement VARCHAR UNIQUE NOT NULL)
 * On stocke les valeurs de "département" disponibles pour l'inscription encadrant.
 */

async function listDepartements() {
  const { rows } = await pool.query(
    `SELECT nom_departement AS nom
     FROM public.departement
     ORDER BY nom_departement ASC`
  );
  return rows.map(r => r.nom);
}

async function addDepartement({ nom }) {
  const clean = String(nom || "").trim();
  if (!clean) {
    const err = new Error("Nom de département requis");
    err.status = 400;
    throw err;
  }

  const { rows } = await pool.query(
    `INSERT INTO public.departement (nom_departement)
     VALUES ($1)
     ON CONFLICT (nom_departement) DO UPDATE SET nom_departement = EXCLUDED.nom_departement
     RETURNING nom_departement AS nom`,
    [clean]
  );

  return rows[0];
}

module.exports = { listDepartements, addDepartement };
