-- Migration 00021: Histórico de síndicos e módulo Certificado Digital

-- Novo tipo de alerta para vencimento de certificado digital
ALTER TYPE public.notification_event_type ADD VALUE IF NOT EXISTS 'certificate_expiring';

-- Enums do módulo Certificado Digital
DO $$ BEGIN
  CREATE TYPE public.digital_certificate_status AS ENUM (
    'pendente',
    'emitido',
    'a_vencer',
    'vencido',
    'em_renovacao'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.certificate_document_kind AS ENUM (
    'rg_cnh',
    'ata_registrada',
    'pgr',
    'pcmso',
    'ltcat'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.certificate_transmission_status AS ENUM (
    'nao_enviado',
    'enviado',
    'confirmado',
    'rejeitado'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Histórico de síndicos por condomínio (preserva anteriores ao eleger novo)
CREATE TABLE IF NOT EXISTS public.sindico_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  assembly_id uuid REFERENCES public.assemblies(id) ON DELETE SET NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) > 0),
  doc_type text CHECK (doc_type IS NULL OR doc_type IN ('RG', 'CNH')),
  doc_number text,
  cpf text,
  email text,
  phone text,
  is_professional boolean NOT NULL DEFAULT false,
  term_start date,
  term_end date,
  is_current boolean NOT NULL DEFAULT true,
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS sindico_history_org_condo_idx
  ON public.sindico_history (organization_id, condominium_id)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS sindico_history_one_current_per_condo_idx
  ON public.sindico_history (organization_id, condominium_id)
  WHERE deleted_at IS NULL AND is_current = true;

-- Certificados Digitais (atrelados ao condomínio, AGO de origem e síndico)
CREATE TABLE IF NOT EXISTS public.digital_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  assembly_id uuid REFERENCES public.assemblies(id) ON DELETE SET NULL,
  sindico_id uuid REFERENCES public.sindico_history(id) ON DELETE SET NULL,
  sindico_name text NOT NULL CHECK (char_length(trim(sindico_name)) > 0),
  sindico_doc_type text CHECK (sindico_doc_type IS NULL OR sindico_doc_type IN ('RG', 'CNH')),
  sindico_doc_number text,
  sindico_cpf text,
  sindico_email text,
  sindico_phone text,
  mandate_start date,
  mandate_end date,
  issued_at date,
  expires_at date,
  status public.digital_certificate_status NOT NULL DEFAULT 'pendente',
  notes text,
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz,
  CONSTRAINT digital_certificates_dates_chk
    CHECK (issued_at IS NULL OR expires_at IS NULL OR expires_at >= issued_at)
);

CREATE INDEX IF NOT EXISTS digital_certificates_condo_idx
  ON public.digital_certificates (condominium_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS digital_certificates_expires_idx
  ON public.digital_certificates (organization_id, expires_at)
  WHERE deleted_at IS NULL;

-- No máximo um certificado vigente (emitido / a_vencer) por condomínio
CREATE UNIQUE INDEX IF NOT EXISTS digital_certificates_one_active_per_condo_idx
  ON public.digital_certificates (organization_id, condominium_id)
  WHERE deleted_at IS NULL AND status IN ('emitido', 'a_vencer');

-- Documentos do Certificado Digital
CREATE TABLE IF NOT EXISTS public.certificate_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  certificate_id uuid NOT NULL REFERENCES public.digital_certificates(id) ON DELETE CASCADE,
  kind public.certificate_document_kind NOT NULL,
  assembly_id uuid REFERENCES public.assemblies(id) ON DELETE SET NULL,
  nextcloud_path text,
  share_url text,
  file_name text NOT NULL CHECK (char_length(trim(file_name)) > 0),
  valid_until date,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  uploaded_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS certificate_documents_unique_kind_idx
  ON public.certificate_documents (certificate_id, kind)
  WHERE deleted_at IS NULL;

-- Histórico de transmissões ao governo
CREATE TABLE IF NOT EXISTS public.certificate_transmissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  certificate_id uuid NOT NULL REFERENCES public.digital_certificates(id) ON DELETE CASCADE,
  status public.certificate_transmission_status NOT NULL DEFAULT 'nao_enviado',
  transmitted_at timestamptz,
  protocol_number text,
  responsible_user_id uuid REFERENCES auth.users(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS certificate_transmissions_cert_idx
  ON public.certificate_transmissions (certificate_id, created_at DESC);

-- Triggers de updated_at e auditoria
CREATE TRIGGER sindico_history_set_updated_at
  BEFORE UPDATE ON public.sindico_history
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER sindico_history_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.sindico_history
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER digital_certificates_set_updated_at
  BEFORE UPDATE ON public.digital_certificates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER digital_certificates_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.digital_certificates
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER certificate_documents_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.certificate_documents
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER certificate_transmissions_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.certificate_transmissions
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

-- RLS multiempresa
ALTER TABLE public.sindico_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sindico_history FORCE ROW LEVEL SECURITY;

CREATE POLICY sindico_history_select_org
  ON public.sindico_history FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY sindico_history_insert_roles
  ON public.sindico_history FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );

CREATE POLICY sindico_history_update_roles
  ON public.sindico_history FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (deleted_at IS NULL OR public."current_role"() IN ('admin', 'gestor'))
  );

ALTER TABLE public.digital_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_certificates FORCE ROW LEVEL SECURITY;

CREATE POLICY digital_certificates_select_org
  ON public.digital_certificates FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY digital_certificates_insert_roles
  ON public.digital_certificates FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );

CREATE POLICY digital_certificates_update_roles
  ON public.digital_certificates FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (deleted_at IS NULL OR public."current_role"() IN ('admin', 'gestor'))
  );

ALTER TABLE public.certificate_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_documents FORCE ROW LEVEL SECURITY;

CREATE POLICY certificate_documents_select_org
  ON public.certificate_documents FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY certificate_documents_insert_roles
  ON public.certificate_documents FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );

CREATE POLICY certificate_documents_update_roles
  ON public.certificate_documents FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (deleted_at IS NULL OR public."current_role"() IN ('admin', 'gestor'))
  );

ALTER TABLE public.certificate_transmissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_transmissions FORCE ROW LEVEL SECURITY;

CREATE POLICY certificate_transmissions_select_org
  ON public.certificate_transmissions FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id());

CREATE POLICY certificate_transmissions_insert_roles
  ON public.certificate_transmissions FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );
