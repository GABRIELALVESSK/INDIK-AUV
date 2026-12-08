-- Migration 00009: Expedição (shipments) e configurações de produto (organization_settings)

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'shipment_status') THEN
    CREATE TYPE public.shipment_status AS ENUM ('pendente', 'em_rota', 'entregue');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  document_id uuid REFERENCES public.documents(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  description text NOT NULL CHECK (char_length(trim(description)) > 0),
  sent_on date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  assigned_to uuid REFERENCES auth.users(id),
  delivered_at timestamptz,
  delivered_by uuid REFERENCES auth.users(id),
  receiver_name text,
  status public.shipment_status NOT NULL DEFAULT 'pendente',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS shipments_org_idx ON public.shipments (organization_id);
CREATE INDEX IF NOT EXISTS shipments_condo_idx ON public.shipments (condominium_id);
CREATE INDEX IF NOT EXISTS shipments_status_idx ON public.shipments (status);
CREATE INDEX IF NOT EXISTS shipments_assigned_idx ON public.shipments (assigned_to) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.organization_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE RESTRICT,
  daily_email_limit integer NOT NULL DEFAULT 400 CHECK (daily_email_limit BETWEEN 10 AND 5000),
  daily_report_time text NOT NULL DEFAULT '18:00' CHECK (daily_report_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  plan text NOT NULL DEFAULT 'starter' CHECK (plan IN ('starter', 'pro', 'enterprise')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

-- Triggers
CREATE TRIGGER shipments_set_updated_at
  BEFORE UPDATE ON public.shipments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER shipments_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.shipments
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER organization_settings_set_updated_at
  BEFORE UPDATE ON public.organization_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER organization_settings_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.organization_settings
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

-- RLS: shipments (entregador vê e atualiza apenas suas próprias entregas)
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments FORCE ROW LEVEL SECURITY;

CREATE POLICY shipments_select_policy
  ON public.shipments FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND (
      public."current_role"() IN ('admin', 'gestor', 'operador')
      OR (public."current_role"() = 'entregador' AND assigned_to = auth.uid())
    )
  );

CREATE POLICY shipments_insert_roles
  ON public.shipments FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );

CREATE POLICY shipments_update_policy
  ON public.shipments FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND (
      public."current_role"() IN ('admin', 'gestor', 'operador')
      OR (public."current_role"() = 'entregador' AND assigned_to = auth.uid())
    )
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (
      deleted_at IS NULL
      OR public."current_role"() IN ('admin', 'gestor')
    )
  );

-- RLS: organization_settings
ALTER TABLE public.organization_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_settings FORCE ROW LEVEL SECURITY;

CREATE POLICY org_settings_select
  ON public.organization_settings FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor')
  );

CREATE POLICY org_settings_manage_admin
  ON public.organization_settings FOR ALL TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND public."current_role"() = 'admin'
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() = 'admin'
  );
