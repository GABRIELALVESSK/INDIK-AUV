-- Migration 00023: Armazena linha digitável/código de barras normalizado em documents para detecção de duplicidade
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS barcode text;

CREATE INDEX IF NOT EXISTS documents_org_barcode_idx
  ON public.documents (organization_id, barcode)
  WHERE deleted_at IS NULL AND barcode IS NOT NULL;
