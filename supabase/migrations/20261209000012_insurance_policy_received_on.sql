-- Migration 00012: Data de recebimento da apólice em insurance_policies

ALTER TABLE public.insurance_policies
  ADD COLUMN IF NOT EXISTS received_on date;
