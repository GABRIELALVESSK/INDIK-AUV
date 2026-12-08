-- Migration 00002: Organizações, Perfis, funções auxiliares de RLS e políticas

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  cnpj text CHECK (cnpj IS NULL OR cnpj ~ '^[0-9]{14}$'),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS organizations_active_idx
  ON public.organizations (active)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) > 0),
  email text NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.app_role NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS profiles_org_idx
  ON public.profiles (organization_id);

CREATE INDEX IF NOT EXISTS profiles_org_role_idx
  ON public.profiles (organization_id, role)
  WHERE deleted_at IS NULL;

-- Funções auxiliares de RLS
CREATE OR REPLACE FUNCTION public.current_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.organization_id
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.deleted_at IS NULL
    AND p.active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public."current_role"()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.deleted_at IS NULL
    AND p.active = true
  LIMIT 1;
$$;

-- Impede que usuário não-admin altere o próprio role, organization_id ou deleted_at
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public."current_role"() <> 'admin' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
       OR NEW.active IS DISTINCT FROM OLD.active THEN
      RAISE EXCEPTION 'Apenas administradores podem alterar perfil, organização ou status de usuário.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Triggers
CREATE TRIGGER organizations_set_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER organizations_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER profiles_protect_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_columns();

CREATE TRIGGER profiles_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

-- RLS: organizations
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations FORCE ROW LEVEL SECURITY;

CREATE POLICY organizations_select_own
  ON public.organizations
  FOR SELECT
  TO authenticated
  USING (
    id = public.current_org_id()
    AND deleted_at IS NULL
  );

CREATE POLICY organizations_update_admin
  ON public.organizations
  FOR UPDATE
  TO authenticated
  USING (
    id = public.current_org_id()
    AND public."current_role"() = 'admin'
    AND deleted_at IS NULL
  )
  WITH CHECK (
    id = public.current_org_id()
    AND public."current_role"() = 'admin'
  );

-- RLS: profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;

CREATE POLICY profiles_select_policy
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND (
      id = auth.uid()
      OR public."current_role"() IN ('admin', 'gestor')
    )
  );

CREATE POLICY profiles_insert_admin
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() = 'admin'
  );

CREATE POLICY profiles_update_policy
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND (
      id = auth.uid()
      OR public."current_role"() = 'admin'
    )
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (
      id = auth.uid()
      OR public."current_role"() = 'admin'
    )
  );

-- RLS: audit_log (somente leitura para admin e gestor da própria org)
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log FORCE ROW LEVEL SECURITY;

CREATE POLICY audit_log_select_admin_gestor
  ON public.audit_log
  FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );
