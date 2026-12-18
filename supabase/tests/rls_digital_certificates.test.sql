-- Testes pgTAP: Certificado Digital e Histórico de Síndicos (constraints e RLS multiempresa)
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(5);

INSERT INTO public.organizations (id, name, slug, cnpj)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Org A', 'org-a', '11111111000111'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Org B', 'org-b', '22222222000122');

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at)
VALUES
  ('a1111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin_a@test.local', 'x', now()),
  ('b1111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin_b@test.local', 'x', now());

INSERT INTO public.profiles (id, organization_id, full_name, email, role)
VALUES
  ('a1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Admin A', 'admin_a@test.local', 'admin'),
  ('b1111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Admin B', 'admin_b@test.local', 'admin');

INSERT INTO public.condominiums (id, organization_id, name, cnpj, manager_name, manager_email, address)
VALUES
  ('c1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Condo A', '12345678000195', 'Gestor A', 'ga@test.local', 'Rua A, 10'),
  ('c2222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Condo B', '98765432000195', 'Gestor B', 'gb@test.local', 'Rua B, 20');

-- 1. Check impede expires_at < issued_at
SELECT throws_ok(
  $$INSERT INTO public.digital_certificates (organization_id, condominium_id, sindico_name, issued_at, expires_at, status)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'João', '2026-12-10', '2026-12-01', 'emitido')$$,
  '23514',
  NULL,
  'Check impede expires_at < issued_at em digital_certificates'
);

-- 2. No máximo 1 certificado vigente (emitido/a_vencer) por condomínio
INSERT INTO public.digital_certificates (id, organization_id, condominium_id, sindico_name, issued_at, expires_at, status)
VALUES ('d1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'João', '2026-12-01', '2027-12-01', 'emitido');

SELECT throws_ok(
  $$INSERT INTO public.digital_certificates (organization_id, condominium_id, sindico_name, issued_at, expires_at, status)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'Maria', '2026-12-10', '2027-12-10', 'a_vencer')$$,
  '23505',
  NULL,
  'Índice único impede dois certificados vigentes no mesmo condomínio'
);

-- 3. No máximo 1 síndico atual por condomínio
INSERT INTO public.sindico_history (organization_id, condominium_id, full_name, is_current)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'João', true);

SELECT throws_ok(
  $$INSERT INTO public.sindico_history (organization_id, condominium_id, full_name, is_current)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111', 'Maria', true)$$,
  '23505',
  NULL,
  'Índice único impede dois síndicos atuais no mesmo condomínio'
);

-- 4 e 5. RLS multiempresa em digital_certificates
INSERT INTO public.digital_certificates (id, organization_id, condominium_id, sindico_name, status)
VALUES ('d2222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'c2222222-2222-4222-8222-222222222222', 'Carlos', 'pendente');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'a1111111-1111-4111-8111-111111111111', true);

SELECT is(
  (SELECT count(*)::int FROM public.digital_certificates),
  1,
  'Admin A vê apenas o certificado da Org A'
);

SELECT is(
  (SELECT sindico_name FROM public.digital_certificates LIMIT 1),
  'João',
  'Certificado visível pertence à Org A'
);

SELECT * FROM finish();
ROLLBACK;
