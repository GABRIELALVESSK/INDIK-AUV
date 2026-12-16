-- Script de Verificação Manual em Staging: alert_dispatches, reserve_alert_dispatch, permissões e RLS
-- Execute bloco a bloco em uma transação de teste (ou remova os registros de teste ao final).
-- Substitua os UUIDs de organização abaixo pelos IDs reais do ambiente de staging se necessário.

BEGIN;

-- Preparação: duas organizações para testar isolamento RLS
INSERT INTO public.organizations (id, name, slug)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Org Teste A', 'org-teste-a'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Org Teste B', 'org-teste-b')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- CENÁRIO 1: Concorrência / Dupla reserva no mesmo ciclo
-- A primeira chamada retorna UUID; a segunda (simulando cron concorrente) retorna NULL.
-- ============================================================================
DO $$
DECLARE
  v_first uuid;
  v_second uuid;
BEGIN
  v_first := public.reserve_alert_dispatch(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'insurance_due',
    'entity-conc-1',
    '2027-01-15',
    '2026-12-16',
    30,
    ARRAY['teste@indik.com.br'],
    false
  );
  v_second := public.reserve_alert_dispatch(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'insurance_due',
    'entity-conc-1',
    '2027-01-15',
    '2026-12-16',
    30,
    ARRAY['teste@indik.com.br'],
    false
  );
  IF v_first IS NULL OR v_second IS NOT NULL THEN
    RAISE EXCEPTION 'FALHA CENÁRIO 1: esperado (UUID, NULL), obtido (%, %)', v_first, v_second;
  END IF;
  RAISE NOTICE 'OK CENÁRIO 1: primeira reserva %, segunda bloqueada (NULL).', v_first;
END $$;

-- ============================================================================
-- CENÁRIO 2: Registro já com status = 'sent' retorna NULL
-- ============================================================================
DO $$
DECLARE
  v_retry uuid;
BEGIN
  UPDATE public.alert_dispatches
  SET status = 'sent'
  WHERE organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    AND entity_id = 'entity-conc-1';

  v_retry := public.reserve_alert_dispatch(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'insurance_due',
    'entity-conc-1',
    '2027-01-15',
    '2026-12-16',
    30,
    ARRAY['teste@indik.com.br'],
    false
  );
  IF v_retry IS NOT NULL THEN
    RAISE EXCEPTION 'FALHA CENÁRIO 2: registro sent não deveria ser reservado novamente.';
  END IF;
  RAISE NOTICE 'OK CENÁRIO 2: registro sent ignorado (NULL).';
END $$;

-- ============================================================================
-- CENÁRIO 3: Registro com status = 'failed' permite retentativa e volta para 'pending'
-- ============================================================================
DO $$
DECLARE
  v_retry uuid;
  v_status public.notification_queue_status;
BEGIN
  UPDATE public.alert_dispatches
  SET status = 'failed', error_message = 'Timeout SMTP'
  WHERE organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    AND entity_id = 'entity-conc-1';

  v_retry := public.reserve_alert_dispatch(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'insurance_due',
    'entity-conc-1',
    '2027-01-15',
    '2026-12-16',
    30,
    ARRAY['teste@indik.com.br'],
    false
  );
  SELECT status INTO v_status FROM public.alert_dispatches WHERE id = v_retry;
  IF v_retry IS NULL OR v_status <> 'pending' THEN
    RAISE EXCEPTION 'FALHA CENÁRIO 3: retentativa failed não retornou pending.';
  END IF;
  RAISE NOTICE 'OK CENÁRIO 3: failed reaberto para pending (%).', v_retry;
END $$;

-- ============================================================================
-- CENÁRIO 4: Registro 'pending' travado há > 15 minutos é recuperado para retentativa
-- (Desabilita temporariamente o trigger set_updated_at apenas para simular o relógio -20min dentro do ROLLBACK)
-- ============================================================================
ALTER TABLE public.alert_dispatches DISABLE TRIGGER alert_dispatches_set_updated_at;

UPDATE public.alert_dispatches
SET status = 'pending', updated_at = now() - interval '20 minutes'
WHERE organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  AND entity_id = 'entity-conc-1';

ALTER TABLE public.alert_dispatches ENABLE TRIGGER alert_dispatches_set_updated_at;

DO $$
DECLARE
  v_stale uuid;
BEGIN
  v_stale := public.reserve_alert_dispatch(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'insurance_due',
    'entity-conc-1',
    '2027-01-15',
    '2026-12-16',
    30,
    ARRAY['teste@indik.com.br'],
    false
  );
  IF v_stale IS NULL THEN
    RAISE EXCEPTION 'FALHA CENÁRIO 4: pending travado > 15min deveria permitir nova reserva.';
  END IF;
  RAISE NOTICE 'OK CENÁRIO 4: pending travado recuperado (%).', v_stale;
END $$;

-- ============================================================================
-- CENÁRIO 5: Permissão negada para PUBLIC / anon / authenticated em reserve_alert_dispatch
-- ============================================================================
DO $$
DECLARE
  v_anon_can boolean;
  v_auth_can boolean;
  v_service_can boolean;
BEGIN
  SELECT has_function_privilege('anon', 'public.reserve_alert_dispatch(uuid,text,text,date,date,integer,text[],boolean)', 'EXECUTE') INTO v_anon_can;
  SELECT has_function_privilege('authenticated', 'public.reserve_alert_dispatch(uuid,text,text,date,date,integer,text[],boolean)', 'EXECUTE') INTO v_auth_can;
  SELECT has_function_privilege('service_role', 'public.reserve_alert_dispatch(uuid,text,text,date,date,integer,text[],boolean)', 'EXECUTE') INTO v_service_can;

  IF v_anon_can OR v_auth_can OR NOT v_service_can THEN
    RAISE EXCEPTION 'FALHA CENÁRIO 5: privilégios incorretos (anon=%, auth=%, service_role=%).', v_anon_can, v_auth_can, v_service_can;
  END IF;
  RAISE NOTICE 'OK CENÁRIO 5: somente service_role pode executar reserve_alert_dispatch.';
END $$;

-- ============================================================================
-- CENÁRIO 6: Isolamento RLS entre organizações (Org A não vê registros da Org B)
-- ============================================================================
DO $$
DECLARE
  v_count_a integer;
  v_count_b integer;
BEGIN
  INSERT INTO public.alert_dispatches (
    organization_id, alert_type, entity_id, due_date, dispatch_date, milestone_days, status
  ) VALUES (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'insurance_due', 'entity-org-b', '2027-02-01', '2026-12-16', 30, 'sent'
  );

  -- Simula sessão autenticada da Org A via claims JWT
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001"}', true);

  SELECT count(*) INTO v_count_a FROM public.alert_dispatches WHERE organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  SELECT count(*) INTO v_count_b FROM public.alert_dispatches WHERE organization_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  RESET ROLE;

  -- Nota: em ambiente onde current_org_id() retorna NULL sem perfil vinculado, ambos devem ser 0;
  -- se vinculado à Org A, v_count_b deve ser 0.
  IF v_count_b > 0 THEN
    RAISE EXCEPTION 'FALHA CENÁRIO 6: vazamento RLS entre organizações (v_count_b=%).', v_count_b;
  END IF;
  RAISE NOTICE 'OK CENÁRIO 6: isolamento RLS verificado (v_count_a=%, v_count_b=%).', v_count_a, v_count_b;
END $$;

ROLLBACK;
