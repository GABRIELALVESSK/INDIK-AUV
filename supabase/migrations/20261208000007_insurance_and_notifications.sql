-- Migration 00007: Seguros (insurance_policies, policy_installments) e Motor de Avisos

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'attachment_status') THEN
    CREATE TYPE public.attachment_status AS ENUM ('sem_anexo', 'pendente_anexo', 'ok');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_event_type') THEN
    CREATE TYPE public.notification_event_type AS ENUM (
      'insurance_due',
      'quota_overdue',
      'assembly_notice'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_queue_status') THEN
    CREATE TYPE public.notification_queue_status AS ENUM (
      'pending',
      'sent',
      'logged_test',
      'failed'
    );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.insurance_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  insurer text NOT NULL CHECK (char_length(trim(insurer)) > 0),
  policy_number text NOT NULL CHECK (char_length(trim(policy_number)) > 0),
  start_date date NOT NULL,
  end_date date NOT NULL,
  effective_due_date date NOT NULL,
  premium numeric(14,2) NOT NULL DEFAULT 0 CHECK (premium >= 0),
  installments_count integer NOT NULL DEFAULT 1 CHECK (installments_count >= 1),
  attachment_path text,
  attachment_share_url text,
  attachment_status public.attachment_status NOT NULL DEFAULT 'sem_anexo',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz,
  CONSTRAINT insurance_policies_dates_chk CHECK (end_date > start_date)
);

CREATE INDEX IF NOT EXISTS insurance_policies_org_idx ON public.insurance_policies (organization_id);
CREATE INDEX IF NOT EXISTS insurance_policies_condo_idx ON public.insurance_policies (condominium_id);
CREATE INDEX IF NOT EXISTS insurance_policies_due_idx ON public.insurance_policies (effective_due_date) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.policy_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  policy_id uuid NOT NULL REFERENCES public.insurance_policies(id) ON DELETE RESTRICT,
  installment_number integer NOT NULL CHECK (installment_number >= 1),
  due_date date NOT NULL,
  amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  paid_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS policy_installments_unique_num_uidx
  ON public.policy_installments (policy_id, installment_number)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS policy_installments_org_idx ON public.policy_installments (organization_id);
CREATE INDEX IF NOT EXISTS policy_installments_due_idx ON public.policy_installments (due_date);

-- Mantém effective_due_date = maior due_date das parcelas ativas, ou end_date se não houver parcelas
CREATE OR REPLACE FUNCTION public.refresh_policy_effective_due_date()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_policy_id uuid;
  v_last_due date;
BEGIN
  v_policy_id := COALESCE(NEW.policy_id, OLD.policy_id);

  SELECT max(due_date)
  INTO v_last_due
  FROM public.policy_installments
  WHERE policy_id = v_policy_id
    AND deleted_at IS NULL;

  UPDATE public.insurance_policies
  SET effective_due_date = COALESCE(v_last_due, end_date),
      updated_at = now()
  WHERE id = v_policy_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Regras de aviso configuráveis pelo admin
CREATE TABLE IF NOT EXISTS public.notification_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  event_type public.notification_event_type NOT NULL,
  days_before integer[] NOT NULL DEFAULT ARRAY[60, 30, 15],
  target_role public.app_role NOT NULL DEFAULT 'seguros',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS notification_rules_org_event_uidx
  ON public.notification_rules (organization_id, event_type)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.notification_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  rule_id uuid NOT NULL REFERENCES public.notification_rules(id) ON DELETE RESTRICT,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  days_before integer NOT NULL,
  target_emails text[] NOT NULL DEFAULT '{}',
  subject text NOT NULL,
  body_html text NOT NULL,
  status public.notification_queue_status NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_queue_pending_idx
  ON public.notification_queue (status, next_attempt_at)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.notification_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  rule_id uuid NOT NULL REFERENCES public.notification_rules(id) ON DELETE RESTRICT,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  days_before integer NOT NULL,
  recipients text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'sent',
  sent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Idempotência estrita: nunca duplica aviso para a mesma regra, entidade e days_before
CREATE UNIQUE INDEX IF NOT EXISTS notification_log_idempotency_uidx
  ON public.notification_log (organization_id, rule_id, entity_type, entity_id, days_before);

-- Triggers
CREATE TRIGGER insurance_policies_set_updated_at
  BEFORE UPDATE ON public.insurance_policies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER insurance_policies_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.insurance_policies
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER policy_installments_set_updated_at
  BEFORE UPDATE ON public.policy_installments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER policy_installments_refresh_due
  AFTER INSERT OR UPDATE OR DELETE ON public.policy_installments
  FOR EACH ROW EXECUTE FUNCTION public.refresh_policy_effective_due_date();

CREATE TRIGGER policy_installments_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.policy_installments
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER notification_rules_set_updated_at
  BEFORE UPDATE ON public.notification_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER notification_rules_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.notification_rules
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

CREATE TRIGGER notification_queue_set_updated_at
  BEFORE UPDATE ON public.notification_queue
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS: insurance_policies
ALTER TABLE public.insurance_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.insurance_policies FORCE ROW LEVEL SECURITY;

CREATE POLICY insurance_policies_select_roles
  ON public.insurance_policies FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'seguros')
  );

CREATE POLICY insurance_policies_insert_roles
  ON public.insurance_policies FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'seguros')
  );

CREATE POLICY insurance_policies_update_roles
  ON public.insurance_policies FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'seguros')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'seguros')
  );

-- RLS: policy_installments
ALTER TABLE public.policy_installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_installments FORCE ROW LEVEL SECURITY;

CREATE POLICY policy_installments_all_roles
  ON public.policy_installments FOR ALL TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'seguros')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor', 'seguros')
  );

-- RLS: notification_rules
ALTER TABLE public.notification_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_rules FORCE ROW LEVEL SECURITY;

CREATE POLICY notification_rules_select_org
  ON public.notification_rules FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor', 'seguros')
  );

CREATE POLICY notification_rules_manage_admin
  ON public.notification_rules FOR ALL TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND public."current_role"() = 'admin'
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() = 'admin'
  );

-- RLS: notification_queue e notification_log (somente admin e gestor leem)
ALTER TABLE public.notification_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_queue FORCE ROW LEVEL SECURITY;

CREATE POLICY notification_queue_select_admin_gestor
  ON public.notification_queue FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_log FORCE ROW LEVEL SECURITY;

CREATE POLICY notification_log_select_admin_gestor
  ON public.notification_log FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

-- Função de enfileiramento diário (rodada às 07:00 via pg_cron)
CREATE OR REPLACE FUNCTION public.enqueue_due_notifications()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_rule record;
  v_policy record;
  v_day int;
  v_emails text[];
  v_enqueued int := 0;
BEGIN
  FOR v_rule IN
    SELECT * FROM public.notification_rules
    WHERE active = true AND deleted_at IS NULL
  LOOP
    SELECT COALESCE(array_agg(DISTINCT lower(email)), '{}')
    INTO v_emails
    FROM public.profiles
    WHERE organization_id = v_rule.organization_id
      AND role = v_rule.target_role
      AND active = true
      AND deleted_at IS NULL;

    IF array_length(v_emails, 1) IS NULL THEN
      CONTINUE;
    END IF;

    IF v_rule.event_type = 'insurance_due' THEN
      FOR v_policy IN
        SELECT p.id, p.policy_number, p.insurer, p.effective_due_date, c.name AS condo_name
        FROM public.insurance_policies p
        JOIN public.condominiums c ON c.id = p.condominium_id
        WHERE p.organization_id = v_rule.organization_id
          AND p.deleted_at IS NULL
      LOOP
        FOREACH v_day IN ARRAY v_rule.days_before LOOP
          IF (v_policy.effective_due_date - v_today) = v_day THEN
            IF NOT EXISTS (
              SELECT 1 FROM public.notification_log
              WHERE organization_id = v_rule.organization_id
                AND rule_id = v_rule.id
                AND entity_type = 'insurance_policy'
                AND entity_id = v_policy.id
                AND days_before = v_day
            ) AND NOT EXISTS (
              SELECT 1 FROM public.notification_queue
              WHERE organization_id = v_rule.organization_id
                AND rule_id = v_rule.id
                AND entity_type = 'insurance_policy'
                AND entity_id = v_policy.id
                AND days_before = v_day
                AND status = 'pending'
            ) THEN
              INSERT INTO public.notification_queue (
                organization_id, rule_id, entity_type, entity_id, days_before,
                target_emails, subject, body_html
              ) VALUES (
                v_rule.organization_id,
                v_rule.id,
                'insurance_policy',
                v_policy.id,
                v_day,
                v_emails,
                format('[Seguro] %s vence em %s dias (Apólice %s)', v_policy.condo_name, v_day, v_policy.policy_number),
                format('<p>O seguro do condomínio <strong>%s</strong> (Seguradora: %s, Apólice: %s) vence em <strong>%s</strong> (%s dias).</p>',
                  v_policy.condo_name, v_policy.insurer, v_policy.policy_number, to_char(v_policy.effective_due_date, 'DD/MM/YYYY'), v_day)
              );
              v_enqueued := v_enqueued + 1;
            END IF;
          END IF;
        END LOOP;
      END LOOP;
    END IF;
  END LOOP;

  RETURN v_enqueued;
END;
$$;
