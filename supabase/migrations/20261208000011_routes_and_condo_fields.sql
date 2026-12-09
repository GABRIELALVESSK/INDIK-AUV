-- Migration 00011: Rotas de entrega (delivery_routes, delivery_route_stops) e campos opcionais em condominiums

-- Permite importar condomínios sem CNPJ ou e-mail do gestor já preenchidos, mantendo validação quando informados
ALTER TABLE public.condominiums ALTER COLUMN cnpj DROP NOT NULL;
ALTER TABLE public.condominiums ALTER COLUMN manager_email DROP NOT NULL;
ALTER TABLE public.condominiums ALTER COLUMN manager_name DROP NOT NULL;

ALTER TABLE public.condominiums DROP CONSTRAINT IF EXISTS condominiums_cnpj_check;
ALTER TABLE public.condominiums
  ADD CONSTRAINT condominiums_cnpj_check
  CHECK (cnpj IS NULL OR cnpj ~ '^[0-9]{14}$');

ALTER TABLE public.condominiums DROP CONSTRAINT IF EXISTS condominiums_manager_email_check;
ALTER TABLE public.condominiums
  ADD CONSTRAINT condominiums_manager_email_check
  CHECK (manager_email IS NULL OR manager_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

ALTER TABLE public.condominiums DROP CONSTRAINT IF EXISTS condominiums_manager_name_check;
ALTER TABLE public.condominiums
  ADD CONSTRAINT condominiums_manager_name_check
  CHECK (manager_name IS NULL OR char_length(trim(manager_name)) > 0);

DROP INDEX IF EXISTS public.condominiums_org_cnpj_active_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS condominiums_org_cnpj_active_uidx
  ON public.condominiums (organization_id, cnpj)
  WHERE deleted_at IS NULL AND cnpj IS NOT NULL;

ALTER TABLE public.condominiums
  ADD COLUMN IF NOT EXISTS external_code text;

ALTER TABLE public.condominiums
  ADD COLUMN IF NOT EXISTS units_count integer CHECK (units_count IS NULL OR units_count >= 0);

-- Rotas fixas de expedição (ex.: Rota 1, Rota 2)
CREATE TABLE IF NOT EXISTS public.delivery_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  default_courier_id uuid REFERENCES auth.users(id),
  default_courier_name text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS delivery_routes_org_name_uidx
  ON public.delivery_routes (organization_id, lower(name))
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.delivery_route_stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  route_id uuid NOT NULL REFERENCES public.delivery_routes(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  stop_order integer NOT NULL CHECK (stop_order >= 1),
  scheduled_time text NOT NULL CHECK (scheduled_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS delivery_route_stops_unique_uidx
  ON public.delivery_route_stops (route_id, condominium_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS delivery_route_stops_route_order_idx
  ON public.delivery_route_stops (route_id, stop_order)
  WHERE deleted_at IS NULL;

-- Vincula entregas à rota (opcional para envios avulsos)
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS route_id uuid REFERENCES public.delivery_routes(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS shipments_route_idx
  ON public.shipments (route_id)
  WHERE deleted_at IS NULL;

-- Triggers
CREATE TRIGGER delivery_routes_set_updated_at
  BEFORE UPDATE ON public.delivery_routes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER delivery_routes_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.delivery_routes
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER delivery_route_stops_set_updated_at
  BEFORE UPDATE ON public.delivery_route_stops
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER delivery_route_stops_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.delivery_route_stops
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

-- RLS: delivery_routes
ALTER TABLE public.delivery_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_routes FORCE ROW LEVEL SECURITY;

CREATE POLICY delivery_routes_select_org
  ON public.delivery_routes FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY delivery_routes_manage_admin_gestor
  ON public.delivery_routes FOR ALL TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

-- RLS: delivery_route_stops
ALTER TABLE public.delivery_route_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_route_stops FORCE ROW LEVEL SECURITY;

CREATE POLICY delivery_route_stops_select_org
  ON public.delivery_route_stops FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY delivery_route_stops_manage_admin_gestor
  ON public.delivery_route_stops FOR ALL TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );
