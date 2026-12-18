-- Migration 00024: Mídia, validade variável (1-3 anos) e campos de importação legada em digital_certificates

ALTER TABLE public.digital_certificates
  ADD COLUMN IF NOT EXISTS media text NOT NULL DEFAULT 'virtual',
  ADD COLUMN IF NOT EXISTS validity_years smallint NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS portfolio_owner text,
  ADD COLUMN IF NOT EXISTS legacy_status_note text,
  ADD COLUMN IF NOT EXISTS handled_by_sindico boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduling_pending boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fee_service numeric(10, 2),
  ADD COLUMN IF NOT EXISTS fee_certifier numeric(10, 2),
  ADD COLUMN IF NOT EXISTS fee_billing numeric(10, 2),
  ADD COLUMN IF NOT EXISTS legacy_source text,
  ADD COLUMN IF NOT EXISTS legacy_row integer;

ALTER TABLE public.digital_certificates
  DROP CONSTRAINT IF EXISTS digital_certificates_media_check;
ALTER TABLE public.digital_certificates
  ADD CONSTRAINT digital_certificates_media_check
  CHECK (media IN ('virtual', 'cartao', 'token'));

ALTER TABLE public.digital_certificates
  DROP CONSTRAINT IF EXISTS digital_certificates_validity_years_check;
ALTER TABLE public.digital_certificates
  ADD CONSTRAINT digital_certificates_validity_years_check
  CHECK (validity_years BETWEEN 1 AND 3);

ALTER TABLE public.digital_certificates
  DROP CONSTRAINT IF EXISTS digital_certificates_virtual_validity_chk;
ALTER TABLE public.digital_certificates
  ADD CONSTRAINT digital_certificates_virtual_validity_chk
  CHECK (media IN ('cartao', 'token') OR validity_years = 1);

ALTER TABLE public.digital_certificates
  DROP CONSTRAINT IF EXISTS digital_certificates_dates_required_chk;
ALTER TABLE public.digital_certificates
  ADD CONSTRAINT digital_certificates_dates_required_chk
  CHECK (
    status = 'pendente'
    OR (issued_at IS NOT NULL AND expires_at IS NOT NULL)
  );

CREATE INDEX IF NOT EXISTS digital_certificates_portfolio_owner_idx
  ON public.digital_certificates (organization_id, portfolio_owner)
  WHERE deleted_at IS NULL AND portfolio_owner IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS digital_certificates_legacy_uidx
  ON public.digital_certificates (organization_id, condominium_id, legacy_source, legacy_row)
  WHERE deleted_at IS NULL AND legacy_source IS NOT NULL AND legacy_row IS NOT NULL;
