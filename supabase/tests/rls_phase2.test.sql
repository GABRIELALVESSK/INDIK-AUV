-- Testes pgTAP da Fase 2: Triagem, geração automática de payables, RLS e idempotência de relatórios
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(8);

INSERT INTO public.organizations (id, name, slug, cnpj)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Org A', 'org-a', '11111111000111');

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at)
VALUES
  ('a1111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin-a@test.local', 'x', now()),
  ('a2222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'operador-a@test.local', 'x', now());

INSERT INTO public.profiles (id, organization_id, full_name, email, role)
VALUES
  ('a1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Admin A', 'admin-a@test.local', 'admin'),
  ('a2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Operador A', 'operador-a@test.local', 'operador');

INSERT INTO public.condominiums (id, organization_id, name, cnpj, manager_name, manager_email, address)
VALUES
  ('c1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Condomínio A1', '12345678000195', 'Gestor A', 'gestor-a@test.local', 'Rua A, 10');

-- Operador abre lote do dia
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a2222222-2222-4222-8222-222222222222', true);

INSERT INTO public.triage_batches (id, organization_id, batch_date)
VALUES ('d1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '2026-12-07');

-- 1. Impede segundo lote no mesmo dia na mesma organização
SELECT throws_ok(
  $$INSERT INTO public.triage_batches (organization_id, batch_date)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '2026-12-07')$$,
  '23505',
  NULL,
  'Apenas um lote por dia por organização'
);

-- 2. Impede fechar lote vazio
SELECT throws_ok(
  $$UPDATE public.triage_batches SET status = 'fechado'
    WHERE id = 'd1111111-1111-4111-8111-111111111111'$$,
  NULL,
  NULL,
  'Impede fechar lote sem documentos'
);

-- 3. Impede due_date anterior a received_on
SELECT throws_ok(
  $$INSERT INTO public.documents (organization_id, triage_batch_id, condominium_id, type, received_on, due_date, amount)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'd1111111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111', 'boleto', '2026-12-07', '2026-12-01', 100)$$,
  '23514',
  NULL,
  'Check impede due_date anterior a received_on'
);

-- Operador insere documento válido com valor > 0
INSERT INTO public.documents (id, organization_id, triage_batch_id, condominium_id, type, received_on, due_date, amount)
VALUES ('e1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'd1111111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111', 'boleto', '2026-12-07', '2026-12-15', 350.00);

-- 4. Operador NÃO vê payables
SELECT is(
  (SELECT count(*)::int FROM public.payables),
  0,
  'Operador não lê tabela payables'
);

-- 5. Admin vê payable gerada automaticamente pela trigger SECURITY DEFINER
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', true);

SELECT is(
  (SELECT count(*)::int FROM public.payables WHERE document_id = 'e1111111-1111-4111-8111-111111111111' AND status = 'pendente'),
  1,
  'Trigger SECURITY DEFINER gera conta a pagar pendente automaticamente'
);

-- 6. Atualização do documento mantém idempotência em payables (sem duplicar)
UPDATE public.documents SET amount = 400.00 WHERE id = 'e1111111-1111-4111-8111-111111111111';
SELECT is(
  (SELECT amount::numeric(14,2) FROM public.payables WHERE document_id = 'e1111111-1111-4111-8111-111111111111'),
  400.00,
  'Atualização do documento atualiza payable pendente sem duplicar'
);

-- 7. Fechar lote com documento válido funciona
UPDATE public.triage_batches SET status = 'fechado' WHERE id = 'd1111111-1111-4111-8111-111111111111';
SELECT is(
  (SELECT status::text FROM public.triage_batches WHERE id = 'd1111111-1111-4111-8111-111111111111'),
  'fechado',
  'Lote fecha corretamente quando possui documentos válidos'
);

-- 8. Índice único impede envio automático duplicado no mesmo dia
RESET ROLE;
INSERT INTO public.report_runs (organization_id, report_date, report_type, recipients, total_items, total_amount, triggered_by, status)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '2026-12-07', 'daily_triage', ARRAY['g@test.local'], 1, 400.00, 'cron', 'sent');

SELECT throws_ok(
  $$INSERT INTO public.report_runs (organization_id, report_date, report_type, recipients, total_items, total_amount, triggered_by, status)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '2026-12-07', 'daily_triage', ARRAY['g@test.local'], 1, 400.00, 'cron', 'sent')$$,
  '23505',
  NULL,
  'Impede envio automático duplicado no mesmo dia'
);

SELECT * FROM finish();
ROLLBACK;
