-- Migration 00017: Prazo de edital por condomínio (notice_days), tabela alert_dispatches (com due_date e constraint única simples) e função atômica reserve_alert_dispatch

-- 1. Prazo de edital configurável por condomínio (provisório até confirmação pela convenção)
ALTER TABLE public.condominiums
  ADD COLUMN IF NOT EXISTS notice_days integer NOT NULL DEFAULT 10
    CONSTRAINT condominiums_notice_days_chk CHECK (notice_days >= 1 AND notice_days <= 90),
  ADD COLUMN IF NOT EXISTS notice_days_confirmed boolean NOT NULL DEFAULT false;

-- 2. Tabela de controle de disparos (sem soft delete; ciclo identificado por due_date)
CREATE TABLE IF NOT EXISTS public.alert_dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  alert_type text NOT NULL CHECK (char_length(trim(alert_type)) > 0),
  entity_id text NOT NULL CHECK (char_length(trim(entity_id)) > 0),
  due_date date NOT NULL,
  dispatch_date date NOT NULL,
  milestone_days integer NOT NULL,
  recipients text[] NOT NULL DEFAULT '{}'::text[],
  fallback_used boolean NOT NULL DEFAULT false,
  status public.notification_queue_status NOT NULL DEFAULT 'pending',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT alert_dispatches_cycle_unique
    UNIQUE (organization_id, alert_type, entity_id, due_date, milestone_days)
);

CREATE INDEX IF NOT EXISTS alert_dispatches_org_date_idx
  ON public.alert_dispatches (organization_id, dispatch_date DESC);

CREATE INDEX IF NOT EXISTS alert_dispatches_status_idx
  ON public.alert_dispatches (organization_id, status);

CREATE TRIGGER alert_dispatches_set_updated_at
  BEFORE UPDATE ON public.alert_dispatches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER alert_dispatches_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.alert_dispatches
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

ALTER TABLE public.alert_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_dispatches FORCE ROW LEVEL SECURITY;

CREATE POLICY alert_dispatches_select_org
  ON public.alert_dispatches
  FOR SELECT
  TO authenticated
  USING (organization_id = public.current_org_id());

CREATE POLICY alert_dispatches_insert_admin_gestor
  ON public.alert_dispatches
  FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

CREATE POLICY alert_dispatches_update_admin_gestor
  ON public.alert_dispatches
  FOR UPDATE
  TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

-- 3. Reserva atômica de disparo antes do envio SMTP (evita duplicidade em crons concorrentes)
-- Retorna o UUID reservado ou NULL se já houver disparo 'sent' ou 'pending' recente (< 15 min).
CREATE OR REPLACE FUNCTION public.reserve_alert_dispatch(
  p_organization_id uuid,
  p_alert_type text,
  p_entity_id text,
  p_due_date date,
  p_dispatch_date date,
  p_milestone_days integer,
  p_recipients text[],
  p_fallback_used boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO public.alert_dispatches (
    organization_id,
    alert_type,
    entity_id,
    due_date,
    dispatch_date,
    milestone_days,
    recipients,
    fallback_used,
    status,
    error_message
  )
  VALUES (
    p_organization_id,
    p_alert_type,
    p_entity_id,
    p_due_date,
    p_dispatch_date,
    p_milestone_days,
    COALESCE(p_recipients, '{}'::text[]),
    COALESCE(p_fallback_used, false),
    'pending',
    NULL
  )
  ON CONFLICT ON CONSTRAINT alert_dispatches_cycle_unique
  DO UPDATE SET
    dispatch_date = EXCLUDED.dispatch_date,
    recipients = EXCLUDED.recipients,
    fallback_used = EXCLUDED.fallback_used,
    status = 'pending',
    error_message = NULL,
    updated_at = now()
  WHERE alert_dispatches.status = 'failed'
     OR (
       alert_dispatches.status = 'pending'
       AND alert_dispatches.updated_at < now() - interval '15 minutes'
     )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_alert_dispatch(
  uuid, text, text, date, date, integer, text[], boolean
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.reserve_alert_dispatch(
  uuid, text, text, date, date, integer, text[], boolean
) TO service_role;
