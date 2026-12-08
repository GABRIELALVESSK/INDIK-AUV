-- Migration 00005: Destinatários de relatório (report_recipients) e histórico (report_runs)

CREATE TABLE IF NOT EXISTS public.report_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  email text NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS report_recipients_org_email_active_uidx
  ON public.report_recipients (organization_id, lower(email))
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS report_recipients_org_idx
  ON public.report_recipients (organization_id)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.report_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  report_date date NOT NULL,
  report_type text NOT NULL DEFAULT 'daily_triage' CHECK (report_type IN ('daily_triage')),
  recipients text[] NOT NULL DEFAULT '{}',
  total_items integer NOT NULL DEFAULT 0 CHECK (total_items >= 0),
  total_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  triggered_by text NOT NULL CHECK (triggered_by IN ('cron', 'manual')),
  status text NOT NULL CHECK (status IN ('sent', 'logged_test', 'skipped_empty', 'failed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id)
);

-- Garante idempotência do envio automático diário (não duplica no mesmo dia)
CREATE UNIQUE INDEX IF NOT EXISTS report_runs_cron_daily_uidx
  ON public.report_runs (organization_id, report_date, report_type)
  WHERE triggered_by = 'cron' AND status IN ('sent', 'logged_test');

CREATE INDEX IF NOT EXISTS report_runs_org_date_idx
  ON public.report_runs (organization_id, report_date DESC);

-- Triggers
CREATE TRIGGER report_recipients_set_updated_at
  BEFORE UPDATE ON public.report_recipients
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER report_recipients_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.report_recipients
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER report_runs_set_updated_at
  BEFORE UPDATE ON public.report_runs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS: report_recipients
ALTER TABLE public.report_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_recipients FORCE ROW LEVEL SECURITY;

CREATE POLICY report_recipients_select_admin_gestor
  ON public.report_recipients FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor')
  );

CREATE POLICY report_recipients_insert_admin
  ON public.report_recipients FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() = 'admin'
  );

CREATE POLICY report_recipients_update_admin
  ON public.report_recipients FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() = 'admin'
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() = 'admin'
  );

-- RLS: report_runs
ALTER TABLE public.report_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_runs FORCE ROW LEVEL SECURITY;

CREATE POLICY report_runs_select_admin_gestor
  ON public.report_runs FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );
