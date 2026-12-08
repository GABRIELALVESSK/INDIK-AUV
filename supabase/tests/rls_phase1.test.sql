-- Testes pgTAP da Fase 1: Isolamento multiempresa (RLS), perfis, constraints e auditoria
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(12);

-- Setup de duas organizações e usuários dentro da transação de teste (revertida no ROLLBACK)
INSERT INTO public.organizations (id, name, slug, cnpj)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Org A', 'org-a', '11111111000111'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Org B', 'org-b', '22222222000122');

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at)
VALUES
  ('a1111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin-a@test.local', 'x', now()),
  ('a2222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'operador-a@test.local', 'x', now()),
  ('b1111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin-b@test.local', 'x', now());

INSERT INTO public.profiles (id, organization_id, full_name, email, role)
VALUES
  ('a1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Admin A', 'admin-a@test.local', 'admin'),
  ('a2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Operador A', 'operador-a@test.local', 'operador'),
  ('b1111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Admin B', 'admin-b@test.local', 'admin');

INSERT INTO public.condominiums (id, organization_id, name, cnpj, manager_name, manager_email, address)
VALUES
  ('c1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Condomínio A1', '12345678000195', 'Gestor A', 'gestor-a@test.local', 'Rua A, 10'),
  ('c2222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Condomínio B1', '12345678000195', 'Gestor B', 'gestor-b@test.local', 'Rua B, 20');

-- 1. Mesmo CNPJ em organizações diferentes deve ser permitido; duplicado na mesma org deve falhar
SELECT throws_ok(
  $$INSERT INTO public.condominiums (organization_id, name, cnpj, manager_name, manager_email, address)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Condomínio Duplicado', '12345678000195', 'G', 'g@test.local', 'Rua X')$$,
  '23505',
  NULL,
  'Impede CNPJ duplicado ativo na mesma organização'
);

-- 2. Auditoria registrou os inserts iniciais
SELECT ok(
  (SELECT count(*) >= 2 FROM public.audit_log WHERE table_name = 'condominiums' AND action = 'INSERT'),
  'Trigger de audit_log registra inserções em condominiums'
);

-- Simula sessão como Admin A
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', true);

-- 3. Admin A vê apenas sua própria organização
SELECT is(
  (SELECT count(*)::int FROM public.organizations),
  1,
  'Admin A enxerga exatamente 1 organização'
);

-- 4. Admin A vê apenas condomínios da Org A
SELECT is(
  (SELECT count(*)::int FROM public.condominiums),
  1,
  'Admin A enxerga apenas condomínios da Org A'
);

-- 5. Admin A não consegue ler condomínio da Org B por ID
SELECT is(
  (SELECT count(*)::int FROM public.condominiums WHERE id = 'c2222222-2222-4222-8222-222222222222'),
  0,
  'Admin A não lê condomínio da Org B'
);

-- 6. Admin A não consegue inserir condomínio na Org B
SELECT throws_ok(
  $$INSERT INTO public.condominiums (organization_id, name, cnpj, manager_name, manager_email, address)
    VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Invasão', '99999999000199', 'X', 'x@test.local', 'Rua X')$$,
  '42501',
  NULL,
  'Admin A não pode inserir condomínio em outra organização'
);

-- 7. Admin A não consegue alterar condomínio da Org B
UPDATE public.condominiums SET name = 'Hackeado' WHERE id = 'c2222222-2222-4222-8222-222222222222';
RESET ROLE;
SELECT is(
  (SELECT name FROM public.condominiums WHERE id = 'c2222222-2222-4222-8222-222222222222'),
  'Condomínio B1',
  'Admin A não alterou condomínio da Org B'
);

-- Simula sessão como Operador A
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a2222222-2222-4222-8222-222222222222', true);

-- 8. Operador A lê condomínios da Org A
SELECT is(
  (SELECT count(*)::int FROM public.condominiums),
  1,
  'Operador A lê condomínio da própria org'
);

-- 9. Operador A não pode inserir condomínio
SELECT throws_ok(
  $$INSERT INTO public.condominiums (organization_id, name, cnpj, manager_name, manager_email, address)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Condomínio Op', '33333333000133', 'Op', 'op@test.local', 'Rua Op')$$,
  '42501',
  NULL,
  'Operador não pode cadastrar condomínio'
);

-- 10. Operador A não pode apagar logicamente (UPDATE deleted_at) condomínio
UPDATE public.condominiums SET deleted_at = now() WHERE id = 'c1111111-1111-4111-8111-111111111111';
RESET ROLE;
SELECT is(
  (SELECT deleted_at IS NULL FROM public.condominiums WHERE id = 'c1111111-1111-4111-8111-111111111111'),
  true,
  'Operador não consegue apagar logicamente um condomínio'
);

-- 11. Operador A não pode promover o próprio role para admin
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a2222222-2222-4222-8222-222222222222', true);
SELECT throws_ok(
  $$UPDATE public.profiles SET role = 'admin' WHERE id = 'a2222222-2222-4222-8222-222222222222'$$,
  NULL,
  NULL,
  'Operador não pode elevar o próprio perfil para admin'
);

-- 12. Operador A não lê audit_log
SELECT is(
  (SELECT count(*)::int FROM public.audit_log),
  0,
  'Operador não lê audit_log'
);

SELECT * FROM finish();
ROLLBACK;
