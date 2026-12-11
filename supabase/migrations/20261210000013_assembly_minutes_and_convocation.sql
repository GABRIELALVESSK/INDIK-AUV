-- Migration 00013: Campos de convocação (arquivo) e ata (texto + arquivo) em assemblies

ALTER TABLE public.assemblies
  ADD COLUMN IF NOT EXISTS minutes_text text,
  ADD COLUMN IF NOT EXISTS convocation_path text,
  ADD COLUMN IF NOT EXISTS convocation_share_url text,
  ADD COLUMN IF NOT EXISTS minutes_path text,
  ADD COLUMN IF NOT EXISTS minutes_share_url text;
