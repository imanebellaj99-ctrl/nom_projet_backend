-- Migration: ajouter table departement + valeurs par défaut (Informatique, Management)
-- + (Optionnel) renommer contrainte encadrant_specialite_not_null vers encadrant_departement_not_null

BEGIN;

-- 1) Table departement (si elle n'existe pas)
CREATE TABLE IF NOT EXISTS public.departement (
  id_departement SERIAL PRIMARY KEY,
  nom_departement VARCHAR(200) NOT NULL UNIQUE
);

-- 2) Seed valeurs de base
INSERT INTO public.departement (nom_departement)
VALUES ('Informatique'), ('Management')
ON CONFLICT (nom_departement) DO NOTHING;

-- 3) Optionnel: si la contrainte porte encore l'ancien nom (ne change pas le comportement)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname='public'
      AND t.relname='encadrant'
      AND c.conname='encadrant_specialite_not_null'
  ) THEN
    ALTER TABLE public.encadrant RENAME CONSTRAINT encadrant_specialite_not_null TO encadrant_departement_not_null;
  END IF;
END $$;

COMMIT;
