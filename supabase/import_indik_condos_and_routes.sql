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


-- Importação dos condomínios reais (Auvo) e Rotas 1 e 2 (Gaspar)
DO $$
DECLARE
  v_org_id uuid := '11111111-1111-4111-8111-111111111111';
  v_route1_id uuid;
  v_route2_id uuid;
  v_condo_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('AIUKA [ 10176 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'AIUKA [ 10176 ]', '10176', NULL, 'CAROLINE NUNES', NULL, 'Rua Domingos Ferreira, 67 - Copacabana - RJ - 22050-011', 14, '10:05', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ALAGOINHAS [ 10179 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'ALAGOINHAS [ 10179 ]', '10179', NULL, 'Jessica Souza', NULL, 'Rua Miguel Lemos, 57 - Copacabana - RJ - 22071-000', 10, '10:25', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ANA BASTOS [ 12129 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'ANA BASTOS [ 12129 ]', '12129', NULL, 'Marcelo', NULL, 'Rua Leopoldo Miguez, 157 - Copacabana - RJ - 22060-021', 10, '09:25', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ARAÇATUBA [10110]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'ARAÇATUBA [10110]', '10110', NULL, 'Jessica Souza', NULL, 'Rua Souza Lima, 338 - Copacabana - RJ - 22081-010', 20, '10:50', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ARUANA [ 12102 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'ARUANA [ 12102 ]', '12102', NULL, 'Marcelo', NULL, 'Avenida Atlântica, 3502 - Copacabana - RJ - 22070-001', 12, '09:20', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('AYRES SALDANHA [ 12170 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'AYRES SALDANHA [ 12170 ]', '12170', '72571011000132', 'Jessica Souza', NULL, 'Rua Aires Saldanha, 92 - Copacabana - RJ - 22060-030', 25, '09:10', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('BARBACENA [ 12114 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'BARBACENA [ 12114 ]', '12114', NULL, 'Marcelo', NULL, 'Avenida Erasmo Braga, 277 - Centro - RJ - 20020-000', 108, NULL, true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('BOLIVAR 35 [ 12165 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'BOLIVAR 35 [ 12165 ]', '12165', NULL, 'Jessica Souza', NULL, 'Rua Bolivar, 35 - Copacabana - RJ - 22061-021', 26, NULL, true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('BRIGITE [ 10171 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'BRIGITE [ 10171 ]', '10171', NULL, 'Jessica Souza', NULL, 'Rua Raimundo Correa, 35 - Copacabana - RJ - 22040-041', 39, '10:10', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CAMARGO [ 12136 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'CAMARGO [ 12136 ]', '12136', NULL, 'Jessica Souza', NULL, 'Rua Barão de Ipanema, 59 - Copacabana - RJ - 22050-031', 18, '09:50', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CEREJEIRA [10185 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'CEREJEIRA [10185 ]', '10185', NULL, 'Marcelo', NULL, 'Rua Cinco de Julho, 188 - Copacabana - RJ - 22051-030', 41, '10:25', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CIPALOS [ 12158 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'CIPALOS [ 12158 ]', '12158', NULL, 'CAROLINE NUNES', NULL, 'Rua Joaquim Nabuco, 195 - Ipanema - RJ - 22080-060', 9, '11:10', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CONDADO DE LUZERNE [ 10116 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'CONDADO DE LUZERNE [ 10116 ]', '10116', NULL, 'Marcelo', NULL, 'Avenida N. S. de Copacabana, 1018 - Copacabana - RJ - 22060-002', 85, NULL, true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CONDOMINIO DO EDIFICIO BOLIVAR -10190') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'CONDOMINIO DO EDIFICIO BOLIVAR -10190', '10190', '32361958000102', NULL, NULL, 'R BOLIVAR, 154, COPACABANA, RIO DE JANEIRO, RJ, 22.061-020', NULL, '09:45', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CONDOMINIO DO EDIFICIO SHALIMAR - [10192]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'CONDOMINIO DO EDIFICIO SHALIMAR - [10192]', '10192', '68554716000174', 'CAROLINE NUNES', NULL, 'RUA DOMINGOS FERREIRA, 192, COPACABANA, RIO DE JANEIRO, RJ, 22.050-010', NULL, '11:35', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CONDOMNIO DO EDIFCIO CYLA') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'CONDOMNIO DO EDIFCIO CYLA', NULL, '03828668000110', NULL, NULL, 'RUA LEOPOLDO MIGUEZ, 92, COPACABANA, RIO DE JANEIRO, RJ, 22.060-020', NULL, '11:30', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CORAMAR [ 10170 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'CORAMAR [ 10170 ]', '10170', NULL, 'Jessica Souza', NULL, 'Rua Barata Ribeiro 587, Copacabana - RJ - 22051-001', 20, '10:30', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('DOIS DE AGOSTO [ 12184 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'DOIS DE AGOSTO [ 12184 ]', '12184', '73414500000143', 'Marcelo', NULL, 'Rua Major Rubens Vaz, 217 - Gávea - RJ - 22470-070', 10, '09:30', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('DOM PEDRO II [ 10172 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'DOM PEDRO II [ 10172 ]', '10172', NULL, 'Marcelo', NULL, 'Rua Humaitá, 85 - Humaitá - RJ - 22261-000', 8, '09:50', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ESTER LANDES [ 12173 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'ESTER LANDES [ 12173 ]', '12173', NULL, 'Marcelo', NULL, 'Rua Artur Araripe, 60 - Gávea - RJ - 22451-020', 20, NULL, true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('FRANCO [10191]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'FRANCO [10191]', '10191', NULL, NULL, NULL, 'RUA REDENTOR, 131', NULL, '09:10', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('HAYA [ 12108 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'HAYA [ 12108 ]', '12108', NULL, 'Jessica Souza', NULL, 'Av. Rui Barbosa, 560 - Flamengo - RJ - 22250-020', 64, NULL, true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('IBIAPABA [ 10107 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'IBIAPABA [ 10107 ]', '10107', NULL, 'CAROLINE NUNES', NULL, 'Rua Barata Ribeiro, 539 - Copacabana - RJ - 22040-001', 18, '10:20', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ITAOBI [ 12115 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'ITAOBI [ 12115 ]', '12115', NULL, 'CAROLINE NUNES', NULL, 'Rua Barata Ribeiro, 582 - Copacabana - RJ - 22051-002', 21, NULL, true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ITAOCA [ 10123 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'ITAOCA [ 10123 ]', '10123', NULL, 'CAROLINE NUNES', NULL, 'Rua Duvivier, 43 - Copacaba - RJ - 22020-020', 51, '10:15', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('JOAQUIM F. BRAGA [ 10162 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'JOAQUIM F. BRAGA [ 10162 ]', '10162', NULL, 'Jessica Souza', NULL, 'Rua Raimundo Correa, 40 - Copacabana - RJ - 22040-042', 37, '10:15', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('JUPIA [ 12117 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'JUPIA [ 12117 ]', '12117', NULL, 'CAROLINE NUNES', NULL, 'Rua Miguel Lemos, 124 - Copacabana - RJ - 22071-001', 36, '11:20', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('LELLIS [ 10157 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'LELLIS [ 10157 ]', '10157', NULL, 'Jessica Souza', NULL, 'Rua Barão de Ipanema, 8 - Copacabana - RJ - 22050-032', 18, '09:55', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('LOGAN [ 10175 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'LOGAN [ 10175 ]', '10175', NULL, 'Marcelo', NULL, 'Rua Xavier da Silveira, 80 - Copacabana - RJ - 22061-011', 20, '10:45', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('LYGIA [ 12118 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'LYGIA [ 12118 ]', '12118', NULL, 'Marcelo', NULL, 'Rua Honório de Barros, 25 - Flamengo - RJ - 22250-120', 24, '10:00', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('MACAUBAS [ 10126 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'MACAUBAS [ 10126 ]', '10126', NULL, 'Jessica Souza', NULL, 'Rua Santa Clara, 195 - Copacabana - RJ - 22041-011', 21, '10:20', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('MIRANTE [ 10180 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'MIRANTE [ 10180 ]', '10180', NULL, 'Marcelo', NULL, 'Rua Emilio Berla, 116 - Copacabana - RJ - 22061-060', 13, '10:30', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('NICÁCIO [ 10140 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'NICÁCIO [ 10140 ]', '10140', NULL, 'Marcelo', NULL, 'Av. NS de Copacabana, 1226 - Copacabana - RJ - 22070-012', 22, '10:40', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('OURO NEGRO AA [ 12127 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'OURO NEGRO AA [ 12127 ]', '12127', NULL, 'CAROLINE NUNES', NULL, 'Avenida Atlântica, 3318 - Copacabana - RJ - 22070-001', 70, '09:15', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('PARAGON [ 10186 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'PARAGON [ 10186 ]', '10186', NULL, 'Jessica Souza', NULL, 'Rua Leopoldo Miguez, 116 - Copacabana - RJ - 22060-020', 20, '09:40', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('PORTO BELLO [10188 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'PORTO BELLO [10188 ]', '10188', NULL, 'Marcelo', NULL, 'Rua Adolfo Lutz, 103 - Gávea - RJ - 22451-120', 20, '09:25', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('RES. MARIA ANGÉLICA [12121 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'RES. MARIA ANGÉLICA [12121 ]', '12121', NULL, 'CAROLINE NUNES', NULL, 'Rua Maria Angélica, 401 - j - 22461-151', 6, '09:40', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('RESIDENCIAL ASSUNÇÃO [ 12171 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'RESIDENCIAL ASSUNÇÃO [ 12171 ]', '12171', NULL, 'Jessica Souza', NULL, 'Rua Assunção, 162 - Botafogo - RJ - 22251-030', 20, NULL, true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('RIO ALTO [10189]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'RIO ALTO [10189]', '10189', NULL, 'Marcelo', NULL, 'Rua Sá Ferreira, 204 - Copacabana - RJ - 22071-100', 11, '10:55', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ROMULO [ 10138 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'ROMULO [ 10138 ]', '10138', NULL, 'Jessica Souza', NULL, 'R. Bulhões de Carvalho, 356 - Copacabana - RJ - 22081-001', 10, '11:00', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('RONY [ 12159 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'RONY [ 12159 ]', '12159', NULL, 'Jessica Souza', NULL, 'Rua Xavier da Silveira, 46, Copacabana, Rio de Janeiro - RJ, 22061-011, Brasil', 26, '09:35', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ROYAL STAR [ 10173 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'ROYAL STAR [ 10173 ]', '10173', NULL, 'Marcelo', NULL, 'Rua bolivar, 155 - Copacabana - RJ - 22061-021', 9, '10:45', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SALVATERRA [ 12137 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'SALVATERRA [ 12137 ]', '12137', NULL, 'CAROLINE NUNES', NULL, 'Rua Barata Ribeiro, 659 - Copacabana - RJ - 22051-001', 18, '10:40', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SANDRA [ 12138 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'SANDRA [ 12138 ]', '12138', NULL, 'Jessica Souza', NULL, 'Rua Leopoldo Miguez, 144 - Copacabana - RJ - 22060-020', 19, '09:35', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SANTA BARBARA [ 10183 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'SANTA BARBARA [ 10183 ]', '10183', NULL, 'Jessica Souza', NULL, 'Rua Viuva Lacerda, 396 - Humaita - RJ - 22261-050', 5, '09:45', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SISALTLANTICO [ 10174 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'SISALTLANTICO [ 10174 ]', '10174', NULL, 'CAROLINE NUNES', NULL, 'Rua Miguel Lemos, 8 - Copacabana - RJ - 22071-001', 87, '09:05', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SOL DA LAGOA [10184 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'SOL DA LAGOA [10184 ]', '10184', '36709534000139', 'CAROLINE NUNES', NULL, 'R. Cons. Macedo Soares, 39 - Lagoa - rj - 22471-120', 6, '10:50', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SOLAR 435 [ 12101 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'SOLAR 435 [ 12101 ]', '12101', NULL, 'CAROLINE NUNES', NULL, 'Rua Nascimento Silva, 435 - Ipanema - RJ - 22421-027', 5, '09:05', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SOLAR B. DE MINAS GERAIS [ 10124 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'SOLAR B. DE MINAS GERAIS [ 10124 ]', '10124', NULL, 'Jessica Souza', NULL, 'Rua Domingos Ferreira, 146 - Copacabana - RJ - 22050-012', 49, '10:00', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SOLAR PRINCESA PATRÍCIA [ 10145 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'SOLAR PRINCESA PATRÍCIA [ 10145 ]', '10145', NULL, 'Jessica Souza', NULL, 'Rua Prudente de Morais, 937 - Ipanema - RJ - 22420-041', 18, '09:00', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('THEMIS [ 10148 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'THEMIS [ 10148 ]', '10148', NULL, 'CAROLINE NUNES', NULL, 'Praça Eugênio Jardim, 22 - Copacabana - RJ - 22061-040', 10, '10:40', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('TOULON [ 12161 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'TOULON [ 12161 ]', '12161', NULL, 'Marcelo', NULL, 'Rua José Linhares, 219 - Leblon - RJ - 22430-220', 9, '09:15', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('URARY [ 10182 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'URARY [ 10182 ]', '10182', NULL, 'Jessica Souza', NULL, 'Av. NS. de Copacabana, 95 - Copacabana - RJ - 22020-002', 21, '11:25', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('VESTA [ 10159 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'VESTA [ 10159 ]', '10159', NULL, 'CAROLINE NUNES', NULL, 'Rua Leopoldo Miguez, 150 - Copacabana - RJ - 22060-020', 20, '09:30', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('VIVENDAS DA PRAÇA [ 10146 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'VIVENDAS DA PRAÇA [ 10146 ]', '10146', NULL, 'CAROLINE NUNES', NULL, 'Praça Eugênio Jardim, 18 - Copacabana - RJ - 22061-040', 11, '10:35', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('WASHINGTON P. ALMEIDA [ 12111 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'WASHINGTON P. ALMEIDA [ 12111 ]', '12111', NULL, 'Jessica Souza', NULL, 'Rua General Severiano, 207 - Botafogo - RJ - 22290-040', 6, NULL, true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('WATKINS [ 12182 ]') AND deleted_at IS NULL) THEN
    INSERT INTO public.condominiums (organization_id, name, external_code, cnpj, manager_name, manager_email, address, units_count, default_visit_time, active)
    VALUES (v_org_id, 'WATKINS [ 12182 ]', '12182', NULL, 'Marcelo', NULL, 'Av. Rainha Elizabeth, 675 - Copacabana - RJ - 22081-041', 15, '11:05', true);
  END IF;

  INSERT INTO public.delivery_routes (organization_id, name, default_courier_name, active)
  VALUES (v_org_id, 'Rota 1', 'Gaspar', true) ON CONFLICT DO NOTHING;
  SELECT id INTO v_route1_id FROM public.delivery_routes WHERE organization_id = v_org_id AND lower(name) = 'rota 1' AND deleted_at IS NULL LIMIT 1;

  INSERT INTO public.delivery_routes (organization_id, name, default_courier_name, active)
  VALUES (v_org_id, 'Rota 2', 'Gaspar', true) ON CONFLICT DO NOTHING;
  SELECT id INTO v_route2_id FROM public.delivery_routes WHERE organization_id = v_org_id AND lower(name) = 'rota 2' AND deleted_at IS NULL LIMIT 1;

  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SISALTLANTICO [ 10174 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 1, '09:05', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('AYRES SALDANHA [ 12170 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 2, '09:10', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('OURO NEGRO AA [ 12127 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 3, '09:15', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ARUANA [ 12102 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 4, '09:20', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ANA BASTOS [ 12129 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 5, '09:25', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('VESTA [ 10159 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 6, '09:30', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SANDRA [ 12138 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 7, '09:35', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('PARAGON [ 10186 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 8, '09:40', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CONDOMINIO DO EDIFICIO BOLIVAR -10190') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 9, '09:45', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CAMARGO [ 12136 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 10, '09:50', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('LELLIS [ 10157 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 11, '09:55', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SOLAR B. DE MINAS GERAIS [ 10124 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 12, '10:00', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('AIUKA [ 10176 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 13, '10:05', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('BRIGITE [ 10171 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 14, '10:10', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('JOAQUIM F. BRAGA [ 10162 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 15, '10:15', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('IBIAPABA [ 10107 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 16, '10:20', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CEREJEIRA [10185 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 17, '10:25', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CORAMAR [ 10170 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 18, '10:30', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('NICÁCIO [ 10140 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 19, '10:40', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SALVATERRA [ 12137 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 20, '10:40', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ROYAL STAR [ 10173 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 21, '10:45', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ARAÇATUBA [10110]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 22, '10:50', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('RIO ALTO [10189]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 23, '10:55', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ROMULO [ 10138 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 24, '11:00', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('WATKINS [ 12182 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 25, '11:05', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CIPALOS [ 12158 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 26, '11:10', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('JUPIA [ 12117 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 27, '11:20', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('URARY [ 10182 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 28, '11:25', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CONDOMNIO DO EDIFCIO CYLA') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 29, '11:30', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CONDOMINIO DO EDIFICIO SHALIMAR - [10192]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route1_id, v_condo_id, 30, '11:35', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SOLAR PRINCESA PATRÍCIA [ 10145 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 1, '09:00', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SOLAR 435 [ 12101 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 2, '09:05', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('FRANCO [10191]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 3, '09:10', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('TOULON [ 12161 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 4, '09:15', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('PORTO BELLO [10188 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 5, '09:25', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('DOIS DE AGOSTO [ 12184 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 6, '09:30', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('RONY [ 12159 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 7, '09:35', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('RES. MARIA ANGÉLICA [12121 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 8, '09:40', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SANTA BARBARA [ 10183 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 9, '09:45', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('DOM PEDRO II [ 10172 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 10, '09:50', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('LYGIA [ 12118 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 11, '10:00', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ITAOCA [ 10123 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 12, '10:15', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('MACAUBAS [ 10126 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 13, '10:20', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('ALAGOINHAS [ 10179 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 14, '10:25', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('MIRANTE [ 10180 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 15, '10:30', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('VIVENDAS DA PRAÇA [ 10146 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 16, '10:35', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('THEMIS [ 10148 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 17, '10:40', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('LOGAN [ 10175 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 18, '10:45', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('SOL DA LAGOA [10184 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 19, '10:50', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('URARY [ 10182 ]') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 20, '10:55', true) ON CONFLICT DO NOTHING;
  END IF;
  SELECT id INTO v_condo_id FROM public.condominiums WHERE organization_id = v_org_id AND lower(name) = lower('CONDOMNIO DO EDIFCIO CYLA') AND deleted_at IS NULL LIMIT 1;
  IF v_condo_id IS NOT NULL THEN
    INSERT INTO public.delivery_route_stops (organization_id, route_id, condominium_id, stop_order, scheduled_time, active)
    VALUES (v_org_id, v_route2_id, v_condo_id, 21, '11:00', true) ON CONFLICT DO NOTHING;
  END IF;
END
$$;
