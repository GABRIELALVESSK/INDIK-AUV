-- Migration 00003: Condomínios e políticas de RLS

CREATE TABLE IF NOT EXISTS public.condominiums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  cnpj text NOT NULL CHECK (cnpj ~ '^[0-9]{14}$'),
  manager_name text NOT NULL CHECK (char_length(trim(manager_name)) > 0),
  manager_email text NOT NULL CHECK (manager_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address text NOT NULL CHECK (char_length(trim(address)) > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS condominiums_org_cnpj_active_uidx
  ON public.condominiums (organization_id, cnpj)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS condominiums_org_idx
  ON public.condominiums (organization_id);

CREATE INDEX IF NOT EXISTS condominiums_org_active_idx
  ON public.condominiums (organization_id, active)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS condominiums_org_name_idx
  ON public.condominiums (organization_id, name)
  WHERE deleted_at IS NULL;

CREATE TRIGGER condominiums_set_updated_at
  BEFORE UPDATE ON public.condominiums
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER condominiums_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.condominiums
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

-- RLS: condominiums
ALTER TABLE public.condominiums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.condominiums FORCE ROW LEVEL SECURITY;

CREATE POLICY condominiums_select_org
  ON public.condominiums
  FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
  );

CREATE POLICY condominiums_insert_admin_gestor
  ON public.condominiums
  FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

CREATE POLICY condominiums_update_admin_gestor
  ON public.condominiums
  FOR UPDATE
  TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );
