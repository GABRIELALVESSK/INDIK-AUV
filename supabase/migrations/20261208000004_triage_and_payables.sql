-- Migration 00004: Triagem diária (triage_batches, documents) e contas a pagar (payables)

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'document_type') THEN
    CREATE TYPE public.document_type AS ENUM (
      'balancete',
      'cota',
      'boleto',
      'seguro',
      'outro'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'triage_batch_status') THEN
    CREATE TYPE public.triage_batch_status AS ENUM ('aberto', 'fechado');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'document_status') THEN
    CREATE TYPE public.document_status AS ENUM (
      'recebido',
      'em_expedicao',
      'entregue',
      'arquivado'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payable_status') THEN
    CREATE TYPE public.payable_status AS ENUM (
      'pendente',
      'aprovado',
      'pago',
      'cancelado'
    );
  END IF;
END
$$;

-- Lotes diários de triagem (1 lote por dia por organização)
CREATE TABLE IF NOT EXISTS public.triage_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  batch_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  status public.triage_batch_status NOT NULL DEFAULT 'aberto',
  closed_at timestamptz,
  closed_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS triage_batches_org_date_uidx
  ON public.triage_batches (organization_id, batch_date)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS triage_batches_org_status_idx
  ON public.triage_batches (organization_id, status)
  WHERE deleted_at IS NULL;

-- Documentos recebidos na triagem
CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  triage_batch_id uuid NOT NULL REFERENCES public.triage_batches(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  type public.document_type NOT NULL,
  reference_month text CHECK (reference_month IS NULL OR reference_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  received_on date NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Sao_Paulo')::date),
  due_date date NOT NULL,
  amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  status public.document_status NOT NULL DEFAULT 'recebido',
  sent_on date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz,
  CONSTRAINT documents_due_after_received_chk CHECK (due_date >= received_on)
);

CREATE INDEX IF NOT EXISTS documents_org_idx ON public.documents (organization_id);
CREATE INDEX IF NOT EXISTS documents_condo_idx ON public.documents (condominium_id);
CREATE INDEX IF NOT EXISTS documents_due_date_idx ON public.documents (due_date);
CREATE INDEX IF NOT EXISTS documents_status_idx ON public.documents (status);
CREATE INDEX IF NOT EXISTS documents_batch_idx ON public.documents (triage_batch_id) WHERE deleted_at IS NULL;

-- Contas a pagar geradas automaticamente ou lançadas
CREATE TABLE IF NOT EXISTS public.payables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  document_id uuid UNIQUE REFERENCES public.documents(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  due_date date NOT NULL,
  status public.payable_status NOT NULL DEFAULT 'pendente',
  paid_on date,
  approved_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS payables_org_idx ON public.payables (organization_id);
CREATE INDEX IF NOT EXISTS payables_condo_idx ON public.payables (condominium_id);
CREATE INDEX IF NOT EXISTS payables_due_date_idx ON public.payables (due_date);
CREATE INDEX IF NOT EXISTS payables_status_idx ON public.payables (status);

-- Trigger SECURITY DEFINER: gera payable pendente idempotente quando documento tem valor > 0 e vencimento
CREATE OR REPLACE FUNCTION public.sync_payable_from_document()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.deleted_at IS NULL AND NEW.amount > 0 AND NEW.due_date IS NOT NULL THEN
    INSERT INTO public.payables (
      organization_id,
      document_id,
      condominium_id,
      amount,
      due_date,
      status,
      created_by
    ) VALUES (
      NEW.organization_id,
      NEW.id,
      NEW.condominium_id,
      NEW.amount,
      NEW.due_date,
      'pendente',
      NEW.created_by
    )
    ON CONFLICT (document_id) DO UPDATE
      SET amount = EXCLUDED.amount,
          due_date = EXCLUDED.due_date,
          condominium_id = EXCLUDED.condominium_id,
          updated_at = now()
      WHERE public.payables.status = 'pendente';
  END IF;

  RETURN NEW;
END;
$$;

-- Valida fechamento do lote: impede fechar se vazio ou com itens inválidos
CREATE OR REPLACE FUNCTION public.validate_triage_batch_close()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_items int;
  v_invalid_items int;
BEGIN
  IF OLD.status = 'aberto' AND NEW.status = 'fechado' THEN
    SELECT
      count(*),
      count(*) FILTER (WHERE condominium_id IS NULL OR due_date IS NULL)
    INTO v_total_items, v_invalid_items
    FROM public.documents
    WHERE triage_batch_id = NEW.id
      AND deleted_at IS NULL;

    IF v_total_items = 0 THEN
      RAISE EXCEPTION 'Não é possível fechar um lote sem documentos.';
    END IF;

    IF v_invalid_items > 0 THEN
      RAISE EXCEPTION 'Todos os itens do lote devem ter condomínio e vencimento válidos antes do fechamento.';
    END IF;

    NEW.closed_at := COALESCE(NEW.closed_at, now());
    NEW.closed_by := COALESCE(NEW.closed_by, auth.uid());
  END IF;

  RETURN NEW;
END;
$$;

-- Triggers de updated_at, auditoria e regras
CREATE TRIGGER triage_batches_set_updated_at
  BEFORE UPDATE ON public.triage_batches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER triage_batches_validate_close
  BEFORE UPDATE ON public.triage_batches
  FOR EACH ROW EXECUTE FUNCTION public.validate_triage_batch_close();

CREATE TRIGGER triage_batches_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.triage_batches
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER documents_set_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER documents_sync_payable
  AFTER INSERT OR UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.sync_payable_from_document();

CREATE TRIGGER documents_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER payables_set_updated_at
  BEFORE UPDATE ON public.payables
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER payables_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.payables
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

-- RLS: triage_batches
ALTER TABLE public.triage_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.triage_batches FORCE ROW LEVEL SECURITY;

CREATE POLICY triage_batches_select_org
  ON public.triage_batches FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY triage_batches_insert_roles
  ON public.triage_batches FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );

CREATE POLICY triage_batches_update_roles
  ON public.triage_batches FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (
      deleted_at IS NULL
      OR public."current_role"() IN ('admin', 'gestor')
    )
  );

-- RLS: documents
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents FORCE ROW LEVEL SECURITY;

CREATE POLICY documents_select_org
  ON public.documents FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() AND deleted_at IS NULL);

CREATE POLICY documents_insert_roles
  ON public.documents FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  );

CREATE POLICY documents_update_roles
  ON public.documents FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'operador')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND (
      deleted_at IS NULL
      OR public."current_role"() IN ('admin', 'gestor')
    )
  );

-- RLS: payables (operador NÃO vê nem altera)
ALTER TABLE public.payables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payables FORCE ROW LEVEL SECURITY;

CREATE POLICY payables_select_admin_gestor
  ON public.payables FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor')
  );

CREATE POLICY payables_insert_admin_gestor
  ON public.payables FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

CREATE POLICY payables_update_admin_gestor
  ON public.payables FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );
