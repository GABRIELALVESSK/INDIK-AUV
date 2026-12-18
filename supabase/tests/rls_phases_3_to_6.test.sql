-- Testes pgTAP das Fases 3 a 6: Seguros, Motor de Avisos, Cotas, Balancetes, Assembleias e Expedição
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(9);

INSERT INTO public.organizations (id, name, slug, cnpj)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Org A', 'org-a', '11111111000111');

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at)
VALUES
  ('a1111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'seguros@test.local', 'x', now()),
  ('a2222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'entregador1@test.local', 'x', now()),
  ('a3333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'entregador2@test.local', 'x', now());

INSERT INTO public.profiles (id, organization_id, full_name, email, role)
VALUES
  ('a1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Seguros', 'seguros@test.local', 'seguros'),
  ('a2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Entregador 1', 'entregador1@test.local', 'entregador'),
  ('a3333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Entregador 2', 'entregador2@test.local', 'entregador');

INSERT INTO public.condominiums (id, organization_id, name, cnpj, manager_name, manager_email, address)
VALUES ('c1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Condo A', '12345678000195', 'Gestor', 'g@test.local', 'Rua A, 10');

-- 1. Apólice com end_date <= start_date falha
SELECT throws_ok(
  $$INSERT INTO public.insurance_policies (organization_id, condominium_id, insurer, policy_number, start_date, end_date, effective_due_date, premium)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'Porto', 'P1', '2026-12-01', '2026-11-01', '2026-11-01', 1000)$$,
  '23514',
  NULL,
  'Check impede end_date <= start_date em insurance_policies'
);

-- 2. Parcela atualiza effective_due_date da apólice automaticamente
INSERT INTO public.insurance_policies (id, organization_id, condominium_id, insurer, policy_number, start_date, end_date, effective_due_date, premium)
VALUES ('f1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'Porto', 'P2', '2026-01-01', '2027-01-01', '2027-01-01', 1200);

INSERT INTO public.policy_installments (organization_id, policy_id, installment_number, due_date, amount)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'f1111111-1111-4111-8111-111111111111', 1, '2027-02-15', 600);

SELECT is(
  (SELECT effective_due_date FROM public.insurance_policies WHERE id = 'f1111111-1111-4111-8111-111111111111'),
  '2027-02-15'::date,
  'effective_due_date atualizado pela data da última parcela'
);

-- 3. Cota única por condomínio e mês
INSERT INTO public.quota_controls (organization_id, condominium_id, reference_month, expected_qty, received_qty, due_date, status)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', '2026-12', 50, 20, '2026-12-10', 'parcial');

SELECT throws_ok(
  $$INSERT INTO public.quota_controls (organization_id, condominium_id, reference_month, expected_qty, received_qty, due_date, status)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', '2026-12', 50, 50, '2026-12-10', 'completo')$$,
  '23505',
  NULL,
  'Cota única por condomínio e mês'
);

-- 4. Assembleia exige notice_deadline <= assembly_date
SELECT throws_ok(
  $$INSERT INTO public.assemblies (organization_id, condominium_id, type, assembly_date, notice_deadline)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'AGO', '2026-12-10', '2026-12-15')$$,
  '23514',
  NULL,
  'Prazo do edital não pode ser posterior à assembleia'
);

-- 4b. Mandato exige mandate_months > 0, mandate_end >= mandate_start e status = realizada
SELECT throws_ok(
  $$INSERT INTO public.assemblies (organization_id, condominium_id, type, assembly_date, notice_deadline, status, mandate_months)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'AGO', '2026-12-10', '2026-12-01', 'realizada', 0)$$,
  '23514',
  NULL,
  'Mandato exige mandate_months > 0'
);

SELECT throws_ok(
  $$INSERT INTO public.assemblies (organization_id, condominium_id, type, assembly_date, notice_deadline, status, mandate_months, mandate_start, mandate_end)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'AGO', '2026-12-10', '2026-12-01', 'realizada', 12, '2026-12-10', '2026-12-01')$$,
  '23514',
  NULL,
  'Mandato exige mandate_end >= mandate_start'
);

SELECT throws_ok(
  $$INSERT INTO public.assemblies (organization_id, condominium_id, type, assembly_date, notice_deadline, status, mandate_months)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'AGO', '2026-12-10', '2026-12-01', 'agendada', 12)$$,
  '23514',
  NULL,
  'Mandato só pode ser preenchido quando assembleia estiver realizada'
);

-- 5 e 6. Entregador vê apenas as próprias entregas
INSERT INTO public.shipments (organization_id, condominium_id, description, assigned_to)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'Entrega E1', 'a2222222-2222-4222-8222-222222222222'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'Entrega E2', 'a3333333-3333-4333-8333-333333333333');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a2222222-2222-4222-8222-222222222222', true);

SELECT is(
  (SELECT count(*)::int FROM public.shipments),
  1,
  'Entregador 1 vê apenas 1 entrega (a sua)'
);

SELECT is(
  (SELECT description FROM public.shipments LIMIT 1),
  'Entrega E1',
  'Entrega visível pertence ao Entregador 1'
);

SELECT * FROM finish();
ROLLBACK;
