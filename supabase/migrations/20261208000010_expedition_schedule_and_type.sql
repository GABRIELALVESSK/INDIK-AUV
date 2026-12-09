-- Migration 00010: Horário padrão de passagem no condomínio + Tipo (entrega/retirada), horário e observação na expedição

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'shipment_operation_type') THEN
    CREATE TYPE public.shipment_operation_type AS ENUM ('entrega', 'retirada');
  END IF;
END
$$;

ALTER TABLE public.condominiums
  ADD COLUMN IF NOT EXISTS default_visit_time text
  CHECK (default_visit_time IS NULL OR default_visit_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS operation_type public.shipment_operation_type NOT NULL DEFAULT 'entrega';

ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS scheduled_time text
  CHECK (scheduled_time IS NULL OR scheduled_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS notes text;
