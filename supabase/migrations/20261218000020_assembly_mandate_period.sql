-- Adiciona período do mandato nas assembleias realizadas
ALTER TABLE public.assemblies
  ADD COLUMN IF NOT EXISTS mandate_months integer,
  ADD COLUMN IF NOT EXISTS mandate_start date,
  ADD COLUMN IF NOT EXISTS mandate_end date;

ALTER TABLE public.assemblies
  DROP CONSTRAINT IF EXISTS assemblies_mandate_months_positive_chk,
  ADD CONSTRAINT assemblies_mandate_months_positive_chk
    CHECK (mandate_months IS NULL OR mandate_months > 0);

ALTER TABLE public.assemblies
  DROP CONSTRAINT IF EXISTS assemblies_mandate_dates_order_chk,
  ADD CONSTRAINT assemblies_mandate_dates_order_chk
    CHECK (mandate_start IS NULL OR mandate_end IS NULL OR mandate_end >= mandate_start);

ALTER TABLE public.assemblies
  DROP CONSTRAINT IF EXISTS assemblies_mandate_only_realizada_chk,
  ADD CONSTRAINT assemblies_mandate_only_realizada_chk
    CHECK (
      status = 'realizada'
      OR (mandate_months IS NULL AND mandate_start IS NULL AND mandate_end IS NULL)
    );
