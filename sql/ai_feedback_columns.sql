-- Migration: Ajoute les colonnes de feedback IA sur la table version_rapport
-- Exécuter une seule fois (idempotent grâce à IF NOT EXISTS)

ALTER TABLE public.version_rapport
  ADD COLUMN IF NOT EXISTS ai_feedback       JSONB,
  ADD COLUMN IF NOT EXISTS ai_feedback_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ai_feedback_model VARCHAR(120);

-- Index partiel pour retrouver rapidement les versions avec un feedback IA sauvegardé
CREATE INDEX IF NOT EXISTS idx_version_rapport_ai_feedback_at
  ON public.version_rapport (ai_feedback_at DESC)
  WHERE ai_feedback IS NOT NULL;

COMMENT ON COLUMN public.version_rapport.ai_feedback       IS 'Dernier feedback IA généré (JSON structuré)';
COMMENT ON COLUMN public.version_rapport.ai_feedback_at    IS 'Date/heure de la dernière génération du feedback IA';
COMMENT ON COLUMN public.version_rapport.ai_feedback_model IS 'Identifiant du modèle IA utilisé pour le dernier feedback';
