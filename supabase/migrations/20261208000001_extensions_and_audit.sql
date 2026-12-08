-- Migration 00001: Tipos base, função updated_at e tabela de auditoria

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM (
      'admin',
      'gestor',
      'operador',
      'seguros',
      'entregador'
    );
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  table_name text NOT NULL,
  record_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'SOFT_DELETE', 'DELETE')),
  old_data jsonb,
  new_data jsonb,
  performed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_log_org_created_idx
  ON public.audit_log (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS audit_log_table_record_idx
  ON public.audit_log (table_name, record_id);

CREATE OR REPLACE FUNCTION public.audit_trigger_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid;
  v_record_id uuid;
  v_action text;
  v_old_json jsonb;
  v_new_json jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_new_json := to_jsonb(NEW);
    v_record_id := NEW.id;
    v_org_id := COALESCE(
      NULLIF(v_new_json->>'organization_id', '')::uuid,
      CASE WHEN TG_TABLE_NAME = 'organizations' THEN NEW.id ELSE NULL END
    );
    v_action := 'INSERT';
  ELSIF TG_OP = 'UPDATE' THEN
    v_old_json := to_jsonb(OLD);
    v_new_json := to_jsonb(NEW);
    v_record_id := NEW.id;
    v_org_id := COALESCE(
      NULLIF(v_new_json->>'organization_id', '')::uuid,
      CASE WHEN TG_TABLE_NAME = 'organizations' THEN NEW.id ELSE NULL END
    );
    IF (v_old_json->>'deleted_at') IS NULL AND (v_new_json->>'deleted_at') IS NOT NULL THEN
      v_action := 'SOFT_DELETE';
    ELSE
      v_action := 'UPDATE';
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    v_old_json := to_jsonb(OLD);
    v_record_id := OLD.id;
    v_org_id := COALESCE(
      NULLIF(v_old_json->>'organization_id', '')::uuid,
      CASE WHEN TG_TABLE_NAME = 'organizations' THEN OLD.id ELSE NULL END
    );
    v_action := 'DELETE';
  END IF;

  IF v_org_id IS NOT NULL THEN
    INSERT INTO public.audit_log (
      organization_id,
      table_name,
      record_id,
      action,
      old_data,
      new_data,
      performed_by
    ) VALUES (
      v_org_id,
      TG_TABLE_NAME,
      v_record_id,
      v_action,
      v_old_json,
      v_new_json,
      auth.uid()
    );
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;
