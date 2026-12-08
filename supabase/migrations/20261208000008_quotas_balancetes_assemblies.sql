-- Migration 00008: Cotas (quota_controls), Balancetes (balance_sheets) e Assembleias (assemblies)

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'quota_status') THEN
    CREATE TYPE public.quota_status AS ENUM ('pendente', 'parcial', 'completo');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'balance_sheet_status') THEN
    CREATE TYPE public.balance_sheet_status AS ENUM ('pendente', 'recebido', 'enviado', 'atrasado');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'assembly_type') THEN
    CREATE TYPE public.assembly_type AS ENUM ('AGO', 'AGE');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'assembly_status') THEN
    CREATE TYPE public.assembly_status AS ENUM ('agendada', 'convocada', 'realizada', 'cancelada');
  END IF;
END
$$;

-- Cotas mensais (único por condomínio e mês)
CREATE TABLE IF NOT EXISTS public.quota_controls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  reference_month text NOT NULL CHECK (reference_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  expected_qty integer NOT NULL DEFAULT 0 CHECK (expected_qty >= 0),
  received_qty integer NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  due_date date NOT NULL,
  status public.quota_status NOT NULL DEFAULT 'pendente',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS quota_controls_org_condo_month_uidx
  ON public.quota_controls (organization_id, condominium_id, reference_month)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS quota_controls_org_idx ON public.quota_controls (organization_id);
CREATE INDEX IF NOT EXISTS quota_controls_due_idx ON public.quota_controls (due_date);
CREATE INDEX IF NOT EXISTS quota_controls_status_idx ON public.quota_controls (status);

-- Balancetes (somente controle, sem arquivo no Nextcloud)
CREATE TABLE IF NOT EXISTS public.balance_sheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  reference_month text NOT NULL CHECK (reference_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  received_on date,
  due_date date NOT NULL,
  sent_on date,
  status public.balance_sheet_status NOT NULL DEFAULT 'pendente',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS balance_sheets_org_condo_month_uidx
  ON public.balance_sheets (organization_id, condominium_id, reference_month)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS balance_sheets_org_idx ON public.balance_sheets (organization_id);
CREATE INDEX IF NOT EXISTS balance_sheets_due_idx ON public.balance_sheets (due_date);
CREATE INDEX IF NOT EXISTS balance_sheets_status_idx ON public.balance_sheets (status);

-- Assembleias (AGO / AGE)
CREATE TABLE IF NOT EXISTS public.assemblies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  type public.assembly_type NOT NULL DEFAULT 'AGO',
  assembly_date date NOT NULL,
  notice_deadline date NOT NULL,
  status public.assembly_status NOT NULL DEFAULT 'agendada',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz,
  CONSTRAINT assemblies_notice_before_date_chk CHECK (notice_deadline <= assembly_date)
);

CREATE INDEX IF NOT EXISTS assemblies_org_idx ON public.assemblies (organization_id);
CREATE INDEX IF NOT EXISTS assemblies_condo_idx ON public.assemblies (condominium_id);
CREATE INDEX IF NOT EXISTS assemblies_date_idx ON public.assemblies (assembly_date);
CREATE INDEX IF NOT EXISTS assemblies_status_idx ON public.assemblies (status);

-- Triggers
CREATE TRIGGER quota_controls_set_updated_at
  BEFORE UPDATE ON public.quota_controls
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER quota_controls_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.quota_controls
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER balance_sheets_set_updated_at
  BEFORE UPDATE ON public.balance_sheets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER balance_sheets_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.balance_sheets
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER assemblies_set_updated_at
  BEFORE UPDATE ON public.assemblies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER assemblies_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.assemblies
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

-- RLS: quota_controls
ALTER TABLE public.quota_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quota_controls FORCE ROW LEVEL SECURITY;

CREATE POLICY quota_controls_select_org
  ON public.quota_controls FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY quota_controls_insert_roles
  ON public.quota_controls FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );

CREATE POLICY quota_controls_update_roles
  ON public.quota_controls FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (deleted_at IS NULL OR public."current_role"() IN ('admin', 'gestor'))
  );

-- RLS: balance_sheets
ALTER TABLE public.balance_sheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.balance_sheets FORCE ROW LEVEL SECURITY;

CREATE POLICY balance_sheets_select_org
  ON public.balance_sheets FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY balance_sheets_insert_roles
  ON public.balance_sheets FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );

CREATE POLICY balance_sheets_update_roles
  ON public.balance_sheets FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (deleted_at IS NULL OR public."current_role"() IN ('admin', 'gestor'))
  );

-- RLS: assemblies
ALTER TABLE public.assemblies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assemblies FORCE ROW LEVEL SECURITY;

CREATE POLICY assemblies_select_org
  ON public.assemblies FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY assemblies_insert_roles
  ON public.assemblies FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );

CREATE POLICY assemblies_update_roles
  ON public.assemblies FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (deleted_at IS NULL OR public."current_role"() IN ('admin', 'gestor'))
  );
