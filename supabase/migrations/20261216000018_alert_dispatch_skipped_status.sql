-- Migration 00018: Adiciona valor 'skipped' ao enum notification_queue_status para registros de backfill

ALTER TYPE public.notification_queue_status ADD VALUE IF NOT EXISTS 'skipped';
