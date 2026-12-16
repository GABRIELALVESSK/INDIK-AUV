-- Script completo e idempotente:
-- 1) Adiciona colunas de Síndico em public.condominiums e cria public.condominium_council_members
-- 2) Importa todos os Síndicos, Conselheiros e Subsíndicos da planilha de Responsáveis Legais

-- ============================================================================
-- PARTE 1: Estrutura (Migration 00015)
-- ============================================================================
ALTER TABLE public.condominiums
  ADD COLUMN IF NOT EXISTS sindico_name text,
  ADD COLUMN IF NOT EXISTS sindico_cpf text,
  ADD COLUMN IF NOT EXISTS sindico_email text,
  ADD COLUMN IF NOT EXISTS sindico_phone text,
  ADD COLUMN IF NOT EXISTS sindico_term_start date,
  ADD COLUMN IF NOT EXISTS sindico_term_end date,
  ADD COLUMN IF NOT EXISTS sindico_is_professional boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.condominium_council_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  condominium_id uuid NOT NULL REFERENCES public.condominiums(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  role text NOT NULL CHECK (char_length(trim(role)) > 0),
  cpf text,
  email text,
  phone text,
  term_start date,
  term_end date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS council_members_org_condo_idx
  ON public.condominium_council_members (organization_id, condominium_id)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS council_members_set_updated_at ON public.condominium_council_members;
CREATE TRIGGER council_members_set_updated_at
  BEFORE UPDATE ON public.condominium_council_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS council_members_audit ON public.condominium_council_members;
CREATE TRIGGER council_members_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.condominium_council_members
  FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_fn();

ALTER TABLE public.condominium_council_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.condominium_council_members FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS council_members_select_org ON public.condominium_council_members;
CREATE POLICY council_members_select_org
  ON public.condominium_council_members
  FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
  );

DROP POLICY IF EXISTS council_members_insert_admin_gestor ON public.condominium_council_members;
CREATE POLICY council_members_insert_admin_gestor
  ON public.condominium_council_members
  FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

DROP POLICY IF EXISTS council_members_update_admin_gestor ON public.condominium_council_members;
CREATE POLICY council_members_update_admin_gestor
  ON public.condominium_council_members
  FOR UPDATE
  TO authenticated
  USING (
    organization_id = public.current_org_id()
    AND deleted_at IS NULL
    AND public."current_role"() IN ('admin', 'gestor')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    AND public."current_role"() IN ('admin', 'gestor')
  );

-- ============================================================================
-- PARTE 2: Atualização dos Síndicos em public.condominiums
-- Regra da planilha: Endereço vazio => sindico_is_professional = true
-- ============================================================================
DO $$
DECLARE
  v_org_id uuid := '11111111-1111-4111-8111-111111111111';
BEGIN
  UPDATE public.condominiums SET sindico_name = 'Cesar de Mello Lira', sindico_phone = '+55 21 996124340', sindico_term_start = '2026-05-18', sindico_term_end = '2027-05-18', sindico_cpf = '634.626.567-91', sindico_email = 'smellol@yahoo.com.br', sindico_is_professional = true WHERE id = '3a7bdc75-a60d-4116-b68e-a753eb5dc91c';
  UPDATE public.condominiums SET sindico_name = 'GUILHERME CUDMORE GOWMAN RUAS SANTOS', sindico_phone = '+55 21 976391900', sindico_term_start = '2026-01-27', sindico_term_end = '2028-01-27', sindico_cpf = '09516293794', sindico_email = 'condominiocerejeira188@gmail.com', sindico_is_professional = true WHERE id = '3dbf4a4c-68c8-457c-a30b-33d8199d3fe2';
  UPDATE public.condominiums SET sindico_name = 'CESAR DE MELLO LIRA', sindico_phone = '+55 2138137683 / +55 21996124340', sindico_term_start = '2026-03-09', sindico_term_end = '2027-03-09', sindico_cpf = '63462656791', sindico_email = 'cesarmlira60@gmail.com', sindico_is_professional = false WHERE id = '19d45f31-0c62-4969-a9f8-7bb3812cdbf1';
  UPDATE public.condominiums SET sindico_name = 'Carlos Gustavo Ribeiro Mesquita', sindico_phone = '+55 21982029282', sindico_term_start = '2026-04-16', sindico_term_end = '2027-04-16', sindico_cpf = '09155629792', sindico_email = 'gustavo@indik.com.br', sindico_is_professional = true WHERE id = '129643b1-3100-4d89-b4ac-34270cf0045b';
  UPDATE public.condominiums SET sindico_name = 'Almerinda Dino Amaral', sindico_phone = '+55 21 996448864', sindico_term_start = '2026-08-19', sindico_term_end = '2027-08-19', sindico_cpf = '784.811.557-72', sindico_email = 'condominiodoedificiologan@gmail.com', sindico_is_professional = true WHERE id = 'd6d90da3-6eb0-4e90-93ae-1dec49da9b50';
  UPDATE public.condominiums SET sindico_name = 'Ivo Guimarães Magdaleno (202)', sindico_phone = '+55 21 985262685', sindico_term_start = '2025-08-28', sindico_term_end = '2027-08-28', sindico_cpf = '38959585734', sindico_email = 'ivomagdaleno@gmail.com', sindico_is_professional = true WHERE id = '808eb33c-bf72-4c05-855c-fe179d0be222';
  UPDATE public.condominiums SET sindico_name = 'Luiz Emygdío de Oliveira', sindico_phone = '+55 21 22361015 / +55 21 985346946', sindico_term_start = '2026-01-27', sindico_term_end = '2028-01-27', sindico_cpf = '37644467734', sindico_email = 'luizemol@gmail.com', sindico_is_professional = false WHERE id = '945ca092-f4b9-4486-856a-f7754cc18396';
  UPDATE public.condominiums SET sindico_name = 'Carlos Vinícius Nejaim Ribeiro', sindico_phone = '+55 21999153133', sindico_term_start = '2025-12-17', sindico_term_end = '2027-12-17', sindico_cpf = '08807889765', sindico_email = 'carlos@nejain.adv.br', sindico_is_professional = false WHERE id = '49715f6b-e3a0-4528-b0f0-31c3abe93071';
  UPDATE public.condominiums SET sindico_name = 'ALICE MARIA DOS SANTOS', sindico_phone = '+55 21 996079591', sindico_term_start = '2026-12-03', sindico_term_end = '2027-12-03', sindico_cpf = '435.921.397-20', sindico_email = 'alice.sindica@gmail.com', sindico_is_professional = true WHERE id = '26a62144-4735-4ca6-966f-198ccce6e4fa';
  UPDATE public.condominiums SET sindico_name = 'EDUARDO JOSÉ STASZCZAK', sindico_phone = '+55 21976437273', sindico_term_start = '2026-03-25', sindico_term_end = '2027-03-25', sindico_cpf = '01223176703', sindico_email = 'edustaszczak@yahoo.com.br', sindico_is_professional = false WHERE id = '41be95da-261e-4b30-8a1e-8195a5e01199';
  UPDATE public.condominiums SET sindico_name = 'Guilherme Cudmore G. Ruas Santos', sindico_phone = '+55 21 976391900', sindico_term_start = '2026-09-15', sindico_term_end = '2027-09-15', sindico_cpf = '09516293794', sindico_email = 'condominioroyalstar155@gmail.com', sindico_is_professional = false WHERE id = 'd209e2f9-24ab-4f16-95e3-a2c747db5793';
  UPDATE public.condominiums SET sindico_name = 'Cesar de Mello Lira', sindico_phone = '+55 21 996124340', sindico_term_start = '2026-04-28', sindico_term_end = '2027-04-28', sindico_cpf = '634.626.567-91', sindico_email = 'cesarmlira60@gmail.com', sindico_is_professional = true WHERE id = 'db747acc-7e2d-4de2-83a6-4d3fdc7d5a15';
  UPDATE public.condominiums SET sindico_name = 'Fernando Jorge Souza de Araújo', sindico_phone = '+55 21996132936', sindico_term_start = '2026-11-17', sindico_term_end = '2028-11-17', sindico_cpf = '62610473753', sindico_email = 'fe.jaraujo@hotmail.com', sindico_is_professional = true WHERE id = 'b807c76b-ea14-454c-a1f4-6fd30c63dfdb';
  UPDATE public.condominiums SET sindico_name = 'Maria Celeste Mendonça Viana (302)', sindico_phone = '+55 21 998127708', sindico_term_start = '2024-03-27', sindico_term_end = NULL, sindico_cpf = '26078902768', sindico_email = 'coramar1944@outlook.com', sindico_is_professional = true WHERE id = 'cd440c12-a8a8-4dbf-8711-36c17b1dda73';
  UPDATE public.condominiums SET sindico_name = 'Tania de Oliveira V. Lundberg', sindico_phone = '+55 21 998884221', sindico_term_start = '2025-02-06', sindico_term_end = NULL, sindico_cpf = '74035150720', sindico_email = 'tanialundberg1@gmail.com', sindico_is_professional = true WHERE id = 'c22dd414-6158-48f3-a843-89b0eb21b18d';
  UPDATE public.condominiums SET sindico_name = 'Patricia Canseco de Brito (1001)', sindico_phone = '+55 21 998557772', sindico_term_start = '2024-02-07', sindico_term_end = NULL, sindico_cpf = '01472894758', sindico_email = 'patcanseco@gmail.com', sindico_is_professional = true WHERE id = '86e48888-e904-4ddf-8c7e-de431d0277ec';
  UPDATE public.condominiums SET sindico_name = 'GUILHERME CUDMORE GOEMAN RUAS SANTOS', sindico_phone = '+55 21 976391900', sindico_term_start = '2026-12-14', sindico_term_end = '2027-12-15', sindico_cpf = '09516293794', sindico_email = 'condominionicacio@gmail.com', sindico_is_professional = true WHERE id = 'dd8abf89-375e-48ba-9535-98ee6a4872e6';
  UPDATE public.condominiums SET sindico_name = 'José Leonardo Guaraná', sindico_phone = '+55 21 996236965', sindico_term_start = '2025-04-10', sindico_term_end = '2027-05-31', sindico_cpf = '05184659773', sindico_email = 'Leoguarana@hotmail.com', sindico_is_professional = true WHERE id = '7b103ce0-e196-49cd-82d3-d63e1825351b';
  UPDATE public.condominiums SET sindico_name = 'Luiz Claudio Nunes dos Santos', sindico_phone = '+55 21 992819333', sindico_term_start = '2026-03-18', sindico_term_end = '2028-03-18', sindico_cpf = '012.536.537-39', sindico_email = 'gestor.sindico@gmail.com', sindico_is_professional = true WHERE id = '09cc7836-92ee-4821-b2fa-bf13108f5c8a';
  UPDATE public.condominiums SET sindico_name = 'Marcia Magno de Carvalho Zambrano', sindico_phone = '+55 21 996351082', sindico_term_start = '2025-02-25', sindico_term_end = '2028-02-25', sindico_cpf = '016.769.447-29', sindico_email = 'zambratuca@yahoo.com.br', sindico_is_professional = true WHERE id = '364c2f67-5eaf-4768-8d87-a5fc3f324636';
  UPDATE public.condominiums SET sindico_name = 'Paulo Khouri Silva (Apto. 702)', sindico_phone = '+55 21 982193433', sindico_term_start = '2024-11-14', sindico_term_end = NULL, sindico_cpf = '610794487-72', sindico_email = 'pkhouri57@gmail.com', sindico_is_professional = false WHERE id = 'b74c23fa-d34d-4c58-840d-f696873b4d37';
  UPDATE public.condominiums SET sindico_name = 'Cesar Mello Lira', sindico_phone = '+55 21996124340', sindico_term_start = '2026-10-27', sindico_term_end = '2027-10-27', sindico_cpf = '63462656791', sindico_email = 'cesarmlira60@gmail.com', sindico_is_professional = true WHERE id = '530808d7-ad7b-40d9-9ec1-bd7e54018804';
  UPDATE public.condominiums SET sindico_name = 'Claudio André P. de Castro (402)', sindico_phone = '+55 21 964603819', sindico_term_start = '2022-01-07', sindico_term_end = NULL, sindico_cpf = '084.125.777-95', sindico_email = 'adriano.nascimento@sergiocastro.com.br', sindico_is_professional = true WHERE id = 'bd5b75ba-2d4d-4048-87ad-86edc0bee234';
  UPDATE public.condominiums SET sindico_name = 'LUIZ CARLOS FREDERICO SILVA', sindico_phone = '+55 21 972002707', sindico_term_start = '2026-04-16', sindico_term_end = '2027-04-16', sindico_cpf = '01245446738', sindico_email = 'fredericosilva.sindico@gmail.com', sindico_is_professional = true WHERE id = 'bb144c17-dd30-45e3-b983-1074280dee23';
  UPDATE public.condominiums SET sindico_name = 'Marcia da Rocha Clericuzi', sindico_phone = '+55 21 99883868', sindico_term_start = '2025-04-05', sindico_term_end = '2027-04-05', sindico_cpf = '66767180734', sindico_email = 'sindicacondurary@gmail.com', sindico_is_professional = true WHERE id = 'c299e65a-2e65-4433-b8af-0d9afb352938';
  UPDATE public.condominiums SET sindico_name = 'Isnaldo Francisco da Silva Junior', sindico_phone = '+55 21 996832428', sindico_term_start = '2025-05-30', sindico_term_end = '2027-03-26', sindico_cpf = '021.041.594-07', sindico_email = 'condominioparagon@gmail.com', sindico_is_professional = true WHERE id = '89be0436-c44b-4f7a-b8da-2778bd880f78';
  UPDATE public.condominiums SET sindico_name = 'Lucia de Fátima Abu Alla', sindico_phone = '+55 21 981198911', sindico_term_start = '2026-06-15', sindico_term_end = '2027-06-15', sindico_cpf = '076.473.407-51', sindico_email = 'LL-B@hotmail.com', sindico_is_professional = true WHERE id = 'bc2ab36b-38f0-451e-98db-67fc28646207';
  UPDATE public.condominiums SET sindico_name = 'Caroline Cristina Nunes Correa', sindico_phone = '+55 21974822183', sindico_term_start = '2026-03-31', sindico_term_end = '2027-03-31', sindico_cpf = '13167628740', sindico_email = 'condominio3@indik.com.br', sindico_is_professional = true WHERE id = 'cb3319fb-8309-4bb1-8bf0-a2b321193a4a';
  UPDATE public.condominiums SET sindico_name = 'Sheila Maria de Souza C. Sansone (501)', sindico_phone = '+55 21 970305299', sindico_term_start = '2025-01-14', sindico_term_end = '2027-06-14', sindico_cpf = '63488167704', sindico_email = 'sheilasansone1@gmail.com', sindico_is_professional = false WHERE id = 'a5a6eb30-ebe8-4170-b662-58e5a0813eb1';
  UPDATE public.condominiums SET sindico_name = 'Cesar de Mello Lira', sindico_phone = '+55 21 996124340', sindico_term_start = '2026-03-17', sindico_term_end = '2027-03-17', sindico_cpf = '634626567-91', sindico_email = 'cesarmlira60@gmail.com', sindico_is_professional = true WHERE id = '1004bfa1-7df6-4ef3-90ec-97b1b5ca231a';
  UPDATE public.condominiums SET sindico_name = 'SHEILA DE OLIVEIRA VIEIRA', sindico_phone = '+55 21 964388766', sindico_term_start = '2026-03-30', sindico_term_end = '2027-03-30', sindico_cpf = '93063270563', sindico_email = 'edyligia@gmail.com', sindico_is_professional = true WHERE id = '8c8ed942-e279-419f-9d33-21c8e471245f';
  UPDATE public.condominiums SET sindico_name = 'Leonor Barbosa Reis', sindico_phone = '+55 21 936789280', sindico_term_start = '2025-07-17', sindico_term_end = '2027-07-17', sindico_cpf = '61133680763', sindico_email = 'leobareis@gmail.com', sindico_is_professional = false WHERE id = '22507166-14ca-4224-91f5-d00744ba79d6';
  UPDATE public.condominiums SET sindico_name = 'GUILHERME CUDMORE GOWMAN RUAS SANTOS', sindico_phone = '+55 21 976391900', sindico_term_start = '2026-04-30', sindico_term_end = '2027-04-30', sindico_cpf = '095.162.937-94', sindico_email = 'condominioanabastos@gmail.com', sindico_is_professional = true WHERE id = '3f704d28-0f17-4900-b7af-2905c9431936';
  UPDATE public.condominiums SET sindico_name = 'Sylvio Heitor Alves Ramos', sindico_phone = '+55 21 969507718', sindico_term_start = '2024-01-31', sindico_term_end = NULL, sindico_cpf = '05457840000', sindico_email = 'condominio.camargo@gmail.com', sindico_is_professional = true WHERE id = '40ddc5d8-e4e6-49af-b9ba-1934397553a1';
  UPDATE public.condominiums SET sindico_name = 'André Luigi Nunes Bazolli', sindico_phone = '+55 21970182366', sindico_term_start = '2026-04-15', sindico_term_end = '2027-04-15', sindico_cpf = '07510953707', sindico_email = 'luigibazolli2211@gmail.com', sindico_is_professional = true WHERE id = 'cd0c4406-9184-42e2-b32a-7493de18ae87';
  UPDATE public.condominiums SET sindico_name = 'Rogério Herculano B. de Mattos (201)', sindico_phone = '+55 21 999941678', sindico_term_start = '2026-01-26', sindico_term_end = '2028-01-26', sindico_cpf = '54044693749', sindico_email = 'rogerioherculano@uol.com.br', sindico_is_professional = true WHERE id = 'fe1b61cc-f713-48ec-9b08-a7ccf7e0b95e';
  UPDATE public.condominiums SET sindico_name = 'Ana Paula de Oliveira Bergamin', sindico_phone = '+55 21969638516', sindico_term_start = '2025-09-03', sindico_term_end = '2027-09-03', sindico_cpf = '37093223087', sindico_email = 'apbergamin@uol.com.br', sindico_is_professional = false WHERE id = 'e7cdbc1f-d685-4ad4-bb08-7f34ac9509c4';
  UPDATE public.condominiums SET sindico_name = 'Flávia Silva P. Nascimento (apto 101)', sindico_phone = '+55 21 969142250', sindico_term_start = '2024-08-20', sindico_term_end = NULL, sindico_cpf = '50555464172', sindico_email = 'flavianascimento2005@yahoo.com.br', sindico_is_professional = true WHERE id = 'a8a3dcd2-f7c9-4824-a52b-eab1b68ad9b8';
  UPDATE public.condominiums SET sindico_name = 'Isabela de Oliveira Carmo', sindico_phone = '+55 21 987410087', sindico_term_start = '2026-07-14', sindico_term_end = '2027-07-14', sindico_cpf = '87247003715', sindico_email = 'isabela.carmo@gmail.com', sindico_is_professional = true WHERE id = '501d4a6f-b572-4ed5-b859-9fe93dbfad23';
  UPDATE public.condominiums SET sindico_name = 'José Ricardo Parreira de Castro', sindico_phone = '+55 21 970279730', sindico_term_start = '2024-01-31', sindico_term_end = NULL, sindico_cpf = '08987222764', sindico_email = 'jrpcastro30@gmail.com', sindico_is_professional = true WHERE id = '26a821e4-7d9c-4fc7-b517-86ec1ae28d2c';
  UPDATE public.condominiums SET sindico_name = 'Denise Siqueira Del Negro', sindico_phone = '+55 6191486018', sindico_term_start = '2026-01-01', sindico_term_end = '2028-07-01', sindico_cpf = '18570364172', sindico_email = 'ddnegro@gmail.com', sindico_is_professional = false WHERE id = '81d8111d-d100-47cf-a5bc-fe3f7935c5a3';
  UPDATE public.condominiums SET sindico_name = 'Luiz Carlos Frederico Silva', sindico_phone = '+55 21972002707', sindico_term_start = '2023-12-11', sindico_term_end = NULL, sindico_cpf = '01245446738', sindico_email = 'fredericosilva.sindico@gmail.com', sindico_is_professional = true WHERE id = '88a9326e-c293-477d-ba95-97039103961b';
  UPDATE public.condominiums SET sindico_name = 'Luiz Carlos Frederico Silva', sindico_phone = '+55 21 972002707', sindico_term_start = '2023-12-07', sindico_term_end = NULL, sindico_cpf = '01245446738', sindico_email = 'fredericosilva.sindico@gmail.com', sindico_is_professional = true WHERE id = '96c9ae6e-1b24-4459-b302-e08b9cbc6db4';
  UPDATE public.condominiums SET sindico_name = 'Liliam Sá de Paula', sindico_phone = '+55 21 971636040', sindico_term_start = '2025-01-22', sindico_term_end = '2026-12-22', sindico_cpf = '634.405.477-87', sindico_email = 'liliamsa14@gmail.com', sindico_is_professional = true WHERE id = 'db819609-7aa8-4ec3-9b6c-5fcc220de14b';
  UPDATE public.condominiums SET sindico_name = 'Ruth Maria Centeio Gavinho', sindico_phone = '+55 21 996968765', sindico_term_start = '2026-01-28', sindico_term_end = '2027-01-28', sindico_cpf = '530558707-78', sindico_email = 'ruthcgavinho@gmail.com', sindico_is_professional = false WHERE id = '91d89dc3-76d4-4594-bc9b-e32720890ac3';
  UPDATE public.condominiums SET sindico_name = 'Lucia de Fatima Abu Alla', sindico_phone = '+55 21 981198911', sindico_term_start = '2026-08-20', sindico_term_end = '2028-08-20', sindico_cpf = '076.473.407-51', sindico_email = 'LL-B@hotmail.com', sindico_is_professional = true WHERE id = 'eeff9055-03e9-4e9d-9245-78b81f05bdb8';
  UPDATE public.condominiums SET sindico_name = 'Cesar de Mello Lira', sindico_phone = '+55 21 996124340', sindico_term_start = '2026-11-01', sindico_term_end = '2027-11-01', sindico_cpf = '634.626.567-91', sindico_email = 'cesarmlira60@gmail.com', sindico_is_professional = true WHERE id = 'd655aa78-8f53-4ae1-9367-b523f73203ad';

  -- ==========================================================================
  -- PARTE 3: Conselheiros e Subsíndicos em public.condominium_council_members
  -- ==========================================================================
  DELETE FROM public.condominium_council_members WHERE organization_id = v_org_id;

  INSERT INTO public.condominium_council_members (organization_id, condominium_id, name, role, term_start, term_end, cpf, phone, email, notes) VALUES
  -- ARAÇATUBA
  (v_org_id, '3a7bdc75-a60d-4116-b68e-a753eb5dc91c', 'Sonia Cruz Resenail', 'Conselho Fiscal - primeiro', '2026-05-18', '2027-05-18', NULL, NULL, NULL, NULL),
  (v_org_id, '3a7bdc75-a60d-4116-b68e-a753eb5dc91c', 'Arthur Flávio Rodrigues Tibau', 'Conselho Fiscal - segunda', '2026-05-18', '2027-05-18', '62229958704', NULL, 'atibau@gmail.com', NULL),
  (v_org_id, '3a7bdc75-a60d-4116-b68e-a753eb5dc91c', 'Jorceley de Moraes Filho', 'Conselho Fiscal - terceiro', '2026-05-18', '2027-05-18', '92386016749', NULL, 'jorceleymoraes@gmail.com', NULL),
  -- CEREJEIRA
  (v_org_id, '3dbf4a4c-68c8-457c-a30b-33d8199d3fe2', 'RAFAEL KANT COLUNGA ROTHIER', 'Conselho Fiscal - primeiro', '2026-01-27', '2028-01-27', '09269799735', NULL, 'rrothier@yahoo.com.br', NULL),
  (v_org_id, '3dbf4a4c-68c8-457c-a30b-33d8199d3fe2', 'KIM FREIRE ADAM', 'Conselho Fiscal - segunda', '2026-01-27', '2028-01-27', '11687023727', NULL, NULL, NULL),
  -- SANTA BARBARA
  (v_org_id, '89e3a816-2355-4608-ad03-03c09a3c58d6', 'Anna Carolina Kalache (301)', 'Conselho Fiscal', '2024-05-21', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '89e3a816-2355-4608-ad03-03c09a3c58d6', 'Vinicius Bersalli (201)', 'Conselho Fiscal', '2024-05-21', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '89e3a816-2355-4608-ad03-03c09a3c58d6', 'Marina Couto (301)', 'Conselho Fiscal', '2024-05-21', NULL, NULL, NULL, NULL, NULL),
  -- SISALTLANTICO
  (v_org_id, '19d45f31-0c62-4969-a9f8-7bb3812cdbf1', 'Marco Aurélio do Couto Coelho (302)', 'Conselho Fiscal', '2026-03-09', '2027-03-09', NULL, NULL, NULL, NULL),
  (v_org_id, '19d45f31-0c62-4969-a9f8-7bb3812cdbf1', 'Jose Jorge Vieira', 'Conselho Fiscal', '2026-03-09', '2027-03-09', NULL, NULL, NULL, NULL),
  (v_org_id, '19d45f31-0c62-4969-a9f8-7bb3812cdbf1', 'Paulo Cezar Guimarães Toledo e outra', 'Conselho Fiscal', '2026-03-09', '2027-03-09', '43315895015', '+55 51998414196', 'guimaraescezar@yahoo.com.br', NULL),
  (v_org_id, '19d45f31-0c62-4969-a9f8-7bb3812cdbf1', 'Gilson Aberlado da Silva', 'Subsíndico', '2026-03-09', '2027-03-09', NULL, NULL, NULL, NULL),
  -- LOGAN
  (v_org_id, 'd6d90da3-6eb0-4e90-93ae-1dec49da9b50', 'Leonardo Castelo Branco Fonseca', 'Conselho Fiscal - primeiro', '2026-08-19', '2027-08-19', '10262858797', '+55 21 988323031', 'leonardocastelo@hotmail.com', NULL),
  (v_org_id, 'd6d90da3-6eb0-4e90-93ae-1dec49da9b50', 'Aurelio Medina Dubois', 'Conselho Fiscal - segunda', '2026-08-19', '2027-08-19', '21031320091', NULL, NULL, NULL),
  (v_org_id, 'd6d90da3-6eb0-4e90-93ae-1dec49da9b50', 'Lucia Maria Kretzmann', 'Conselho Fiscal - terceiro', '2026-08-19', '2027-08-19', '40323226787', NULL, 'lucia.kretz@gmail.com', NULL),
  -- JOAQUIM FERNANDES BRAGA
  (v_org_id, '808eb33c-bf72-4c05-855c-fe179d0be222', 'Paulo Cezar Teixeira (803)', 'Conselho Fiscal', '2024-08-31', '2027-08-31', NULL, NULL, NULL, NULL),
  (v_org_id, '808eb33c-bf72-4c05-855c-fe179d0be222', 'José Antônio Gonçalves Neto (703)', 'Conselho Fiscal', '2024-08-31', '2027-08-31', NULL, NULL, NULL, NULL),
  (v_org_id, '808eb33c-bf72-4c05-855c-fe179d0be222', 'Yuri Mancebo (1003)', 'Conselho Fiscal', '2024-08-31', '2027-08-31', NULL, NULL, NULL, NULL),
  (v_org_id, '808eb33c-bf72-4c05-855c-fe179d0be222', 'Norma Junqueira de Araujo Zimmer (1001)', 'Sub-Síndica', '2024-08-28', '2027-08-28', NULL, NULL, NULL, NULL),
  -- THEMIS
  (v_org_id, '49715f6b-e3a0-4528-b0f0-31c3abe93071', 'Carlos Eduardo Cardoso Goulart Machado', 'Conselho Fiscal - primeiro', '2025-12-17', '2027-12-17', '70682003700', '+55 21988806090', 'ce.gm@uol.com.br', NULL),
  (v_org_id, '49715f6b-e3a0-4528-b0f0-31c3abe93071', 'BEATRIZ VERGARA', 'Conselho Fiscal - segunda', '2025-12-17', '2027-12-17', NULL, NULL, NULL, NULL),
  (v_org_id, '49715f6b-e3a0-4528-b0f0-31c3abe93071', 'VERA LUCIA DE P. M. FERREIRA', 'Conselho Fiscal - terceiro', '2025-12-17', '2027-12-17', NULL, NULL, NULL, NULL),
  -- DOM PEDRO II
  (v_org_id, '26a62144-4735-4ca6-966f-198ccce6e4fa', 'Paulo Mário Hazan da Fonseca', 'Conselho Fiscal - primeiro', '2026-12-03', '2027-12-03', '67615708753', '+55 2130379333 / +55 21981211414', 'fonseca@actnet.com.br', NULL),
  -- ITAOCA
  (v_org_id, '41be95da-261e-4b30-8a1e-8195a5e01199', 'Maria Aparecida Vasconcelos Moura', 'Conselho', '2026-03-25', '2027-03-25', '23097299491', NULL, NULL, NULL),
  (v_org_id, '41be95da-261e-4b30-8a1e-8195a5e01199', 'Fabio da Silva Golçalves (705)', 'Conselho Fiscal', '2026-03-25', '2027-03-25', NULL, NULL, NULL, NULL),
  (v_org_id, '41be95da-261e-4b30-8a1e-8195a5e01199', 'Catherine Kiselar', 'Conselho Fiscal', '2026-03-25', '2027-03-25', NULL, NULL, NULL, NULL),
  (v_org_id, '41be95da-261e-4b30-8a1e-8195a5e01199', 'Ana Elisa Yasmin C. de Araujo Aquino', 'Conselho Fiscal', '2026-03-25', '2027-03-25', '02804542793', NULL, NULL, NULL),
  -- ROYAL STAR
  (v_org_id, 'd209e2f9-24ab-4f16-95e3-a2c747db5793', 'João Alberto Ferreira', 'Conselho Fiscal - primeiro', '2026-09-15', '2027-09-15', '71479368768', '+55 986911962', 'joalferreira@gmail.com', NULL),
  (v_org_id, 'd209e2f9-24ab-4f16-95e3-a2c747db5793', 'Daniel Richard Mercante', 'Conselho Fiscal - segunda', '2026-09-15', '2027-09-15', '08440963777', NULL, 'drmercante@uol.com.br', NULL),
  (v_org_id, 'd209e2f9-24ab-4f16-95e3-a2c747db5793', 'Cecília Mendes de Almeida', 'Conselho Fiscal - terceiro', '2026-09-15', '2027-09-15', '79746705768', '+55 24938293 / +55 999878650', 'ceciliajpma@hotmail.com', NULL),
  -- AIUKA
  (v_org_id, 'db747acc-7e2d-4de2-83a6-4d3fdc7d5a15', 'Carmen Lucia Braga F. C. Tolomei', 'Conselho Fiscal - primeiro', '2026-04-28', '2027-04-28', '65748891700', '+55 24 999689078; +55 21 989419752', 'joaotolomei1989@gmail.com', NULL),
  (v_org_id, 'db747acc-7e2d-4de2-83a6-4d3fdc7d5a15', 'Manuel Marques da Silva', 'Conselho Fiscal - segunda', '2026-04-28', '2027-04-28', NULL, NULL, NULL, NULL),
  (v_org_id, 'db747acc-7e2d-4de2-83a6-4d3fdc7d5a15', 'Marcio Alexandre Cardoso', 'Conselho Fiscal - terceiro', '2026-04-28', '2027-04-28', '91013283953', '+55 971111515', 'pagamentos@doutormarcio.com.br', NULL),
  -- CORAMAR
  (v_org_id, 'cd440c12-a8a8-4dbf-8711-36c17b1dda73', 'Clara (apto 502)', 'Conselho Fiscal', '2024-03-27', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'cd440c12-a8a8-4dbf-8711-36c17b1dda73', 'Mario Sergio (apto 401)', 'Conselho Fiscal', '2024-03-27', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'cd440c12-a8a8-4dbf-8711-36c17b1dda73', 'Mari langen (apto 802)', 'Conselho Fiscal', '2024-03-27', NULL, NULL, NULL, NULL, NULL),
  -- ALAGOINHAS
  (v_org_id, 'c22dd414-6158-48f3-a843-89b0eb21b18d', 'Maria Sálida da S. Paulo (apto 301)', 'Conselho Fiscal', '2025-02-06', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'c22dd414-6158-48f3-a843-89b0eb21b18d', 'Marcelo Antonio Ferreira da Silva (apto 601)', 'Conselho Fiscal', '2025-02-06', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'c22dd414-6158-48f3-a843-89b0eb21b18d', 'Alaor Valente Tavares (apto 201)', 'Conselho Fiscal', '2025-02-06', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'c22dd414-6158-48f3-a843-89b0eb21b18d', 'Sérgio V. M. do Nascimento (apto 701)', 'Subsíndico', '2025-02-06', NULL, NULL, NULL, NULL, NULL),
  -- ROMULO
  (v_org_id, '86e48888-e904-4ddf-8c7e-de431d0277ec', 'Jacob Cukier (701)', 'Conselho Fiscal', '2024-02-07', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '86e48888-e904-4ddf-8c7e-de431d0277ec', 'Milton Luiz Santana Soares (301)', 'Conselho Fiscal', '2024-02-07', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '86e48888-e904-4ddf-8c7e-de431d0277ec', 'Leonardo de Miranda Braga (801)', 'Sub-Sindico', '2024-02-07', NULL, NULL, NULL, NULL, NULL),
  -- IBIAPABA
  (v_org_id, '09cc7836-92ee-4821-b2fa-bf13108f5c8a', 'Julyana Gonçalves Caldas', 'Conselho Fiscal', '2026-03-18', '2028-03-18', '03742683713', '+55 21 981266211', 'julycaldas@yahoo.com.br', NULL),
  (v_org_id, '09cc7836-92ee-4821-b2fa-bf13108f5c8a', 'Josemar Silva Braga - AP 501', 'Conselho Fiscal', '2026-03-18', '2028-03-18', NULL, '+55 21974886914', 'bjjb74@yahoo.com.br', NULL),
  -- MACAUBAS
  (v_org_id, '364c2f67-5eaf-4768-8d87-a5fc3f324636', 'Sonia Correa', 'Conselho Fiscal', '2026-02-25', '2028-02-25', '27751945753', '+55 21 966121036', 'scorrea38@gmail.com', 'Sonia Correa'),
  (v_org_id, '364c2f67-5eaf-4768-8d87-a5fc3f324636', 'Marcio Duchovny Grinberg', 'Conselho Fiscal', '2026-02-25', '2028-02-25', '00382224779', '+55 21 987503330', 'marcio.grinberg@gmail.com', NULL),
  (v_org_id, '364c2f67-5eaf-4768-8d87-a5fc3f324636', 'Cid Pombo Viana', 'Conselho Fiscal', '2026-02-25', '2028-02-25', NULL, NULL, NULL, NULL),
  -- SOLAR PRINCESA PATRÍCIA
  (v_org_id, 'b74c23fa-d34d-4c58-840d-f696873b4d37', 'Rosemar da Silva Maia (Apto. 602)', 'Conselho Fiscal', '2024-11-14', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'b74c23fa-d34d-4c58-840d-f696873b4d37', 'Angela Maria Bandeira de Melo Paiva (Apto. 101)', 'Conselho Fiscal', '2024-11-14', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'b74c23fa-d34d-4c58-840d-f696873b4d37', 'Alexandre Araujo Lessa (Apto. 802)', 'Conselho Fiscal', '2024-11-14', NULL, NULL, NULL, NULL, NULL),
  -- VIVENDAS DA PRAÇA
  (v_org_id, '530808d7-ad7b-40d9-9ec1-bd7e54018804', 'Marcelo Alves Raposo da Câmara', 'Conselho Fiscal - primeiro', '2026-10-27', '2027-10-27', '37053140768', '+55 21999816109', 'mrcamara@globo.com', NULL),
  (v_org_id, '530808d7-ad7b-40d9-9ec1-bd7e54018804', 'Regina Lucia C. de Magalhães', 'Conselho Fiscal - segunda', '2026-10-27', '2027-10-27', '50483110787', '+55 2122364148 / +55 21999695431', 'rlcacholas@gmail.com', NULL),
  (v_org_id, '530808d7-ad7b-40d9-9ec1-bd7e54018804', 'Gisele Kreimer', 'Conselho Fiscal - terceiro', '2026-10-27', '2027-10-27', NULL, '+55 21 996194002', NULL, NULL),
  -- LELLIS
  (v_org_id, 'bd5b75ba-2d4d-4048-87ad-86edc0bee234', 'Alcinda Rocha Ferreira (101)', 'Conselho Fiscal', '2022-01-07', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'bd5b75ba-2d4d-4048-87ad-86edc0bee234', 'Verbena Duarte (702)', 'Conselho Fiscal', '2022-01-07', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'bd5b75ba-2d4d-4048-87ad-86edc0bee234', 'Artur Luiz Santana Moreira (102)', 'Conselho Fiscal', '2022-01-07', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'bd5b75ba-2d4d-4048-87ad-86edc0bee234', 'Alcinda Rocha Ferreira (101)', 'Sub-Síndica', '2022-01-07', NULL, NULL, NULL, NULL, NULL),
  -- MIRANTE
  (v_org_id, 'bb144c17-dd30-45e3-b983-1074280dee23', 'Tania Maria Valente Pacheco', 'Conselho Fiscal - primeiro', '2026-04-16', '2027-04-16', '72152630700', NULL, 'tpschu@yahoo.com.br', NULL),
  (v_org_id, 'bb144c17-dd30-45e3-b983-1074280dee23', 'Ana Luiza Silva de Castro', 'Conselho Fiscal - segunda', '2026-04-16', '2027-04-16', '02233253175', '+55 44 7926 473369', 'analuiza_j@hotmail.com', NULL),
  (v_org_id, 'bb144c17-dd30-45e3-b983-1074280dee23', 'Luiz Gustavo Teixeira', 'Conselho Fiscal - terceiro', '2026-04-16', '2027-04-16', NULL, NULL, NULL, NULL),
  -- URARY
  (v_org_id, 'c299e65a-2e65-4433-b8af-0d9afb352938', 'Francisco Guilherme Pratos Fromm (801)', 'Conselho Fiscal', '2025-04-05', '2027-04-05', NULL, NULL, NULL, NULL),
  (v_org_id, 'c299e65a-2e65-4433-b8af-0d9afb352938', 'Maria Reis (802)', 'Conselho Fiscal', '2025-04-05', '2027-04-05', NULL, NULL, NULL, NULL),
  (v_org_id, 'c299e65a-2e65-4433-b8af-0d9afb352938', 'Marise Barbosa de Souza (202)', 'Conselho Fiscal', '2025-04-05', '2027-04-05', NULL, NULL, NULL, NULL),
  -- PARAGON
  (v_org_id, '89be0436-c44b-4f7a-b8da-2778bd880f78', 'Michel Misse (901)', 'Conselho Fiscal', '2024-03-07', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '89be0436-c44b-4f7a-b8da-2778bd880f78', 'Regina Serpa (902)', 'Conselho Fiscal', '2024-03-07', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '89be0436-c44b-4f7a-b8da-2778bd880f78', 'Pollyane Perissé (101)', 'Conselho Fiscal', '2024-03-07', NULL, NULL, NULL, NULL, NULL),
  -- SOLAR 435
  (v_org_id, 'cb3319fb-8309-4bb1-8bf0-a2b321193a4a', 'Sloime Zylberberg (101)', 'Conselho Fiscal', '2024-03-26', NULL, NULL, NULL, NULL, NULL),
  -- ARUANA
  (v_org_id, 'a5a6eb30-ebe8-4170-b662-58e5a0813eb1', 'Kristiane Valéria Gonçalves (apto 201)', 'Sub-Síndica', '2025-01-14', NULL, NULL, NULL, NULL, NULL),
  -- JUPIA
  (v_org_id, '1004bfa1-7df6-4ef3-90ec-97b1b5ca231a', 'Roberto Alves Bromona', 'Conselho Fiscal', '2026-03-17', '2027-03-17', NULL, NULL, NULL, NULL),
  (v_org_id, '1004bfa1-7df6-4ef3-90ec-97b1b5ca231a', 'Regina Lucia de Souza Vasconcelos', 'Conselho Fiscal', '2026-03-17', '2027-03-17', '62915487715', '+55 22886878', NULL, NULL),
  (v_org_id, '1004bfa1-7df6-4ef3-90ec-97b1b5ca231a', 'Maria Cristina Correa Dias', 'Conselho Fiscal - primeiro', '2026-03-17', '2027-03-17', '54884411749', '+55 981117823; +55 21 994137066', 'mcdias1111@gmail.com', NULL),
  (v_org_id, '1004bfa1-7df6-4ef3-90ec-97b1b5ca231a', 'Maria das Graças da Silva Soares', 'Conselho Fiscal - segunda', '2026-03-17', '2027-03-17', '01122473427', NULL, NULL, NULL),
  -- LYGIA
  (v_org_id, '8c8ed942-e279-419f-9d33-21c8e471245f', 'Rebecca Frances Atkinson', 'Conselho', '2026-03-30', '2027-03-30', '01229122761', '+55 2125574345 / +55 21991405642', 'rebecca.f.atkinson@gmail.com', NULL),
  (v_org_id, '8c8ed942-e279-419f-9d33-21c8e471245f', 'Maria de Fátima Oliva do Coutto', 'Conselho', '2026-03-30', '2027-03-30', '38564149753', NULL, 'mfctto@yahoo.com.br', NULL),
  (v_org_id, '8c8ed942-e279-419f-9d33-21c8e471245f', 'Túlio Romano de A. M. Klein', 'Conselho', '2026-03-30', '2027-03-30', '59233206734', '+55 32377575 / +55 981219252', 'sandramarialopesklein@gmail.com', NULL),
  -- OURO NEGRO AA
  (v_org_id, '22507166-14ca-4224-91f5-d00744ba79d6', 'Solange Maria Sálvio Saraiva', 'Conselho Fiscal', '2025-07-17', '2027-07-17', NULL, NULL, NULL, NULL),
  (v_org_id, '22507166-14ca-4224-91f5-d00744ba79d6', 'Raquel Garcia Carvalho', 'Conselho Fiscal', '2025-07-17', '2027-07-17', '07695014605', '+55 21999013474', 'raquelgarciacarvalho@yahoo.com.br', NULL),
  (v_org_id, '22507166-14ca-4224-91f5-d00744ba79d6', 'Tiago Coutinho Mello', 'Conselho Fiscal', '2025-07-17', '2027-07-17', NULL, NULL, NULL, NULL),
  (v_org_id, '22507166-14ca-4224-91f5-d00744ba79d6', 'Maria Cristina Bello', 'Conselho Fiscal', '2025-07-17', '2027-07-17', '83416820797', '+55 22126732 / +55 988996056', 'actucuma@gmail.com', NULL),
  (v_org_id, '22507166-14ca-4224-91f5-d00744ba79d6', 'Fabio Alexandre R. de Miranda', 'Subsíndico', '2025-07-17', '2027-07-17', NULL, NULL, NULL, NULL),
  -- ANA BASTOS
  (v_org_id, '3f704d28-0f17-4900-b7af-2905c9431936', 'Alexandre Brocchi (501)', 'Conselho Fiscal - primeiro', '2026-04-30', '2027-04-30', '03394227770', '+55 21 983210011', 'albrocchi@gmail.com', NULL),
  (v_org_id, '3f704d28-0f17-4900-b7af-2905c9431936', 'Jorge Azize Maia', 'Conselho Fiscal - terceiro', '2026-04-30', '2027-04-30', '03482316287', '+55 9232344220 / 92813492432183436314', 'jorgeazize@hotmail.com', NULL),
  (v_org_id, '3f704d28-0f17-4900-b7af-2905c9431936', 'LUCIANA QUINET DE OLIVEIRA', 'Sub-Síndica', '2026-04-30', '2027-04-30', '06966524719', NULL, NULL, NULL),
  -- CAMARGO
  (v_org_id, '40ddc5d8-e4e6-49af-b9ba-1934397553a1', 'Júlio Cesar Alonso Mucci (501)', 'Conselho Fiscal', '2024-01-31', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '40ddc5d8-e4e6-49af-b9ba-1934397553a1', 'Ricardo Sposina Sobral Texeira (302)', 'Conselho Fiscal', '2024-01-31', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '40ddc5d8-e4e6-49af-b9ba-1934397553a1', 'Martinho Cesar Garcez (1001)', 'Conselho Fiscal', '2024-01-31', NULL, NULL, NULL, NULL, NULL),
  -- SALVATERRA
  (v_org_id, 'cd0c4406-9184-42e2-b32a-7493de18ae87', 'Jocyleide de Lima Silva', 'Conselho', '2026-04-15', '2027-04-15', '38219972734', NULL, 'jolima1506@gmail.com', NULL),
  (v_org_id, 'cd0c4406-9184-42e2-b32a-7493de18ae87', 'Paulo Cesar Motta Maciel', 'Conselho', '2026-04-15', '2027-04-15', '62605348768', '+55 21 981144514', 'paulomaciel@tvebrasil.com.br', NULL),
  -- SANDRA
  (v_org_id, 'fe1b61cc-f713-48ec-9b08-a7ccf7e0b95e', 'José Alves dos Reis (301)', 'Conselho Fiscal', '2024-01-26', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'fe1b61cc-f713-48ec-9b08-a7ccf7e0b95e', 'Luiza Macahyba (401)', 'Conselho Fiscal', '2024-01-26', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'fe1b61cc-f713-48ec-9b08-a7ccf7e0b95e', 'Valter Inácio (102)', 'Conselho Fiscal', '2024-01-26', NULL, NULL, NULL, NULL, NULL),
  -- CIPALOS
  (v_org_id, 'e7cdbc1f-d685-4ad4-bb08-7f34ac9509c4', 'Sônia Ribeiro Montadom (301)', 'Conselho Fiscal', '2025-09-03', '2027-09-03', NULL, NULL, NULL, NULL),
  -- RONY
  (v_org_id, 'a8a3dcd2-f7c9-4824-a52b-eab1b68ad9b8', 'Daniela de Souza (apto 103)', 'Conselho Fiscal', '2024-08-20', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'a8a3dcd2-f7c9-4824-a52b-eab1b68ad9b8', 'Alcyone Barboza (apto 108)', 'Conselho Fiscal', '2024-08-20', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'a8a3dcd2-f7c9-4824-a52b-eab1b68ad9b8', 'Lilian Sodré (apto. 302)', 'Conselho Fiscal', '2024-08-20', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, 'a8a3dcd2-f7c9-4824-a52b-eab1b68ad9b8', 'José Carlos Maciel de Souza (aptos 106/107)', 'Sub-Sindico', '2024-08-20', NULL, NULL, NULL, NULL, NULL),
  -- TOULON
  (v_org_id, '501d4a6f-b572-4ed5-b859-9fe93dbfad23', 'Marcelo Martino (apto 102)', 'Conselho Fiscal', '2023-07-26', '2027-07-14', '59877448734', '+55 21 981446600', 'marcelo.martino@uol.com.br', NULL),
  (v_org_id, '501d4a6f-b572-4ed5-b859-9fe93dbfad23', 'José Roberto Zimmmerma (apto Cobertura 01)', 'Conselho Fiscal', '2023-07-26', '2027-07-14', NULL, NULL, NULL, NULL),
  -- AYRES SALDANHA
  (v_org_id, '26a821e4-7d9c-4fc7-b517-86ec1ae28d2c', 'Luciene Poubel Franco (601)', 'Conselho Fiscal', '2024-01-31', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '26a821e4-7d9c-4fc7-b517-86ec1ae28d2c', 'Luciana Muniz Paes (901)', 'Conselho Fiscal', '2024-01-31', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '26a821e4-7d9c-4fc7-b517-86ec1ae28d2c', 'Anna Dachis Szenkier (602)', 'Conselho Fiscal', '2024-01-31', NULL, NULL, NULL, NULL, NULL),
  -- WATKINS
  (v_org_id, '88a9326e-c293-477d-ba95-97039103961b', 'Marceli Ribeiro C. Lopes (502)', 'Conselho Fiscal', '2023-12-11', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '88a9326e-c293-477d-ba95-97039103961b', 'Ângela Maria S. de Oliveira (302)', 'Conselho Fiscal', '2023-12-11', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '88a9326e-c293-477d-ba95-97039103961b', 'Ivone Leão de Souza (402)', 'Conselho Fiscal', '2023-12-11', NULL, NULL, NULL, NULL, NULL),
  -- DOIS DE AGOSTO
  (v_org_id, '96c9ae6e-1b24-4459-b302-e08b9cbc6db4', 'Ana Lúcia de Oliveira Messias (302)', 'Conselho Fiscal', '2024-12-07', NULL, NULL, NULL, NULL, NULL),
  (v_org_id, '96c9ae6e-1b24-4459-b302-e08b9cbc6db4', 'Carlos Affonso Ribeiro (402)', 'Conselho Fiscal', '2023-12-07', NULL, NULL, NULL, NULL, NULL),
  -- RIO ALTO
  (v_org_id, 'db819609-7aa8-4ec3-9b6c-5fcc220de14b', 'Flavia Maria Galvão Costa', 'Conselho Consultivo', '2025-12-22', '2026-12-22', NULL, NULL, NULL, NULL),
  (v_org_id, 'db819609-7aa8-4ec3-9b6c-5fcc220de14b', 'Isaac Avigdor (901)', 'Conselho Fiscal', '2025-12-22', '2026-12-22', '719.130.177-53', NULL, 'isavig@gmail.com', NULL),
  (v_org_id, 'db819609-7aa8-4ec3-9b6c-5fcc220de14b', 'Nicholas Paul Wheeler', 'Conselho Fiscal', '2025-12-22', '2026-12-22', '74867130125', NULL, 'nicholaspaulwheeler@gmail.com', NULL),
  (v_org_id, 'db819609-7aa8-4ec3-9b6c-5fcc220de14b', 'Marilena Perroni (101)', 'Sub-Síndica', '2025-12-22', '2026-12-22', NULL, NULL, NULL, NULL),
  -- BOLIVAR
  (v_org_id, '91d89dc3-76d4-4594-bc9b-e32720890ac3', 'Regina Gallardo', 'Conselho Fiscal', '2026-01-28', '2027-01-28', NULL, NULL, NULL, NULL),
  (v_org_id, '91d89dc3-76d4-4594-bc9b-e32720890ac3', 'CARLOS GUSTAVO RIBEIRO', 'Conselho Fiscal', '2026-01-28', '2027-01-28', '09155629792', NULL, 'locacao@indik.com.br', NULL),
  (v_org_id, '91d89dc3-76d4-4594-bc9b-e32720890ac3', 'Dirce de Jesus dos S. Souza', 'Conselho Fiscal', '2026-01-28', '2027-01-28', NULL, NULL, NULL, NULL),
  (v_org_id, '91d89dc3-76d4-4594-bc9b-e32720890ac3', 'Alessandra Fontes Lyra', 'Conselho Fiscal - segunda', '2026-01-28', '2027-01-28', NULL, NULL, NULL, NULL);
END $$;
