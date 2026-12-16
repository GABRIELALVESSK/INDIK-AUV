-- Migration 00015: Informações do Síndico em condominiums e tabela de Conselheiros (condominium_council_members)

ALTER TABLE public.condominiums
  ADD COLUMN IF NOT EXISTS sindico_name text,
  ADD COLUMN IF NOT EXISTS sindico_cpf text,
  ADD COLUMN IF NOT EXISTS sindico_email text,
  ADD COLUMN IF NOT EXISTS sindico_phone text,
  ADD COLUMN IF NOT EXISTS sindico_term_start date,
  ADD COLUMN IF NOT EXISTS sindico_term_end date,
  ADD COLUMN IF NOT EXISTS sindico_is_professional boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.condominium_council_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  role text NOT NULL CHECK (char_length(trim(role)) > 0),
  cpf text,
  email text,
  phone text,
  term_start date,
  term_end date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS council_members_org_condo_idx
  ON public.condominium_council_members (organization_id, condominium_id)
  WHERE deleted_at IS NULL;

CREATE TRIGGER council_members_set_updated_at
  BEFORE UPDATE ON public.condominium_council_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER council_members_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.condominium_council_members
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

ALTER TABLE public.condominium_council_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.condominium_council_members FORCE ROW LEVEL SECURITY;

CREATE POLICY council_members_select_org
  ON public.condominium_council_members
  FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
  );

CREATE POLICY council_members_insert_admin_gestor
  ON public.condominium_council_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

CREATE POLICY council_members_update_admin_gestor
  ON public.condominium_council_members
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
