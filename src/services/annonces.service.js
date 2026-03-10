const pool = require("../db");

async function listAnnonces() {
  const { rows } = await pool.query(
    `SELECT id_annonce, titre_annonce, date_annonce, text_annonce, fichier_annonce, id_admin
     FROM public.annonce
     ORDER BY date_annonce DESC
     LIMIT 50`
  );
  return rows;
}

async function createAnnonce({ titre_annonce, text_annonce, fichier_annonce, id_admin }) {
  // ⚠️ IMPORTANT
  // Dans la DB, `id_annonce` est un IDENTITY (GENERATED ALWAYS AS IDENTITY).
  // On ne doit donc PAS l'insérer manuellement (sinon erreur 500 côté serveur).
  // On laisse Postgres générer la valeur automatiquement.
  const { rows } = await pool.query(
    `INSERT INTO public.annonce
      (titre_annonce, text_annonce, fichier_annonce, id_admin)
     VALUES
      ($1, $2, $3, $4)
     RETURNING id_annonce, titre_annonce, date_annonce, text_annonce, fichier_annonce, id_admin`,
    [titre_annonce, text_annonce, fichier_annonce || null, id_admin]
  );

  return rows[0];
}

module.exports = { listAnnonces, createAnnonce };
