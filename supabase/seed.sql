-- Seed idempotente para ambiente inicial (1ª organização e 1º usuário admin)
-- Em produção/remoto, ajuste o e-mail e gere a senha com segurança antes de executar.

DO $$
DECLARE
  v_org_id uuid := '11111111-1111-4111-8111-111111111111';
  v_admin_id uuid := '22222222-2222-4222-8222-222222222222';
  v_admin_email text := 'gabriel23900@gmail.com';
BEGIN
  INSERT INTO public.organizations (id, name, slug, cnpj, active)
  VALUES (v_org_id, 'Administradora Matriz', 'administradora-matriz', '11222333000181', true)
  ON CONFLICT (id) DO NOTHING;

  -- Cria o usuário no Supabase Auth apenas se ainda não existir
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = v_admin_email) THEN
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_admin_id,
      'authenticated',
      'authenticated',
      v_admin_email,
      crypt('239020', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Gabriel"}'::jsonb,
      now(),
      now(),
      '',
      ''
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      gen_random_uuid(),
      v_admin_id,
      jsonb_build_object('sub', v_admin_id::text, 'email', v_admin_email),
      'email',
      v_admin_id::text,
      now(),
      now(),
      now()
    );
  ELSE
    SELECT id INTO v_admin_id FROM auth.users WHERE email = v_admin_email LIMIT 1;
  END IF;

  INSERT INTO public.profiles (id, organization_id, full_name, email, role, active)
  VALUES (v_admin_id, v_org_id, 'Gabriel', v_admin_email, 'admin', true)
  ON CONFLICT (id) DO NOTHING;

  -- Condomínios de exemplo da organização inicial
  INSERT INTO public.condominiums (organization_id, name, cnpj, manager_name, manager_email, address, active, created_by)
  VALUES
    (v_org_id, 'Condomínio Residencial Horizonte', '12345678000195', 'Carlos Eduardo', 'carlos@horizonte.local', 'Av. Paulista, 1000 - São Paulo/SP', true, v_admin_id),
    (v_org_id, 'Edifício Parque das Flores', '98765432000198', 'Mariana Silva', 'mariana@parqueflores.local', 'Rua Augusta, 450 - São Paulo/SP', true, v_admin_id)
  ON CONFLICT DO NOTHING;
END
$$;
