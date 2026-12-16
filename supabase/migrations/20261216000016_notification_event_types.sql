-- Migration 00016: Novos valores no enum notification_event_type (separado em transação própria)
-- Nota: digital_certificate é reservado como stub para a Prioridade 2.

ALTER TYPE public.notification_event_type ADD VALUE IF NOT EXISTS 'sindico_mandate';
ALTER TYPE public.notification_event_type ADD VALUE IF NOT EXISTS 'ago_expected';
ALTER TYPE public.notification_event_type ADD VALUE IF NOT EXISTS 'digital_certificate';
