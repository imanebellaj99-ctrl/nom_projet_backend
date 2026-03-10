CREATE TABLE IF NOT EXISTS public.password_reset (
  id            SERIAL PRIMARY KEY,
  role          VARCHAR(15) NOT NULL CHECK (role IN ('ADMIN','ETUDIANT','ENCADRANT')),
  user_id       INTEGER NOT NULL,
  token_hash    VARCHAR(64) NOT NULL UNIQUE,
  expires_at    TIMESTAMPTZ NOT NULL,
  used_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user ON public.password_reset(role, user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_expires ON public.password_reset(expires_at);
