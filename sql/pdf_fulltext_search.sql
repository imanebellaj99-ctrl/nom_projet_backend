ALTER TABLE public.version_rapport
ADD COLUMN IF NOT EXISTS extracted_text TEXT,
ADD COLUMN IF NOT EXISTS extracted_pages JSONB,
ADD COLUMN IF NOT EXISTS extracted_text_tsv tsvector,
ADD COLUMN IF NOT EXISTS extraction_status VARCHAR(30),
ADD COLUMN IF NOT EXISTS extracted_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS extraction_error TEXT;

CREATE INDEX IF NOT EXISTS idx_version_rapport_extracted_text_tsv
ON public.version_rapport USING GIN (extracted_text_tsv);

CREATE INDEX IF NOT EXISTS idx_version_rapport_id_rapport_num_desc
ON public.version_rapport (id_rapport, numero_version DESC, id_version DESC);

CREATE INDEX IF NOT EXISTS idx_version_rapport_extraction_status
ON public.version_rapport (extraction_status, extracted_at DESC);
