# Gestão Condominial — Operação, Expedição e Financeiro

Sistema web multiempresa para administradoras de condomínios: triagem diária de documentos, controle de seguros com anexo no Nextcloud, cotas mensais, balancetes, contas a pagar, expedição com baixa em PWA e relatório diário por e-mail via Gmail API.

---

## Stack

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, componentes estilo shadcn/ui, PWA
- **Banco e Autenticação:** Supabase (Postgres, Auth, RLS, Edge Functions, `pg_cron`, `pg_net`)
- **Validação e Tipagem:** Zod + tipos gerados pela Supabase CLI
- **Testes e CI:** Vitest, pgTAP, Playwright, GitHub Actions
- **Deploy:** Docker (`output: "standalone"`) no EasyPanel

---

## Como rodar localmente

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Configure o `.env.local` a partir do `.env.example` com as chaves do seu projeto Supabase:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`

3. Conecte e aplique as migrations no Supabase:
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase db push
   npm run supabase:types
   ```

4. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```
   Acesse `http://localhost:3000`.

---

## Como testar

- **Lint e tipos:**
  ```bash
  npm run lint
  npm run typecheck
  ```
- **Testes unitários (Vitest):**
  ```bash
  npm test
  ```
- **Testes de RLS no banco (pgTAP):**
  ```bash
  npx supabase test db
  ```
- **Testes E2E (Playwright):**
  ```bash
  npm run test:e2e
  ```

---

## Deploy no EasyPanel (Docker)

1. Crie um serviço **App** no EasyPanel apontando para o repositório (build via `Dockerfile`).
2. Defina os **Build Args** e **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (apenas runtime, nunca exposta no browser)
   - `NEXT_PUBLIC_APP_URL` (URL pública do app)
   - `TZ=America/Sao_Paulo`
3. Porta exposta do container: `3000`.

---

## Status das Fases

Todas as **7 fases** (incluindo o módulo de **Assembleias**) foram implementadas:

- **Fase 1 (Fundação):** Migrations `00001`–`00003`, RLS multiempresa, perfis, auditoria, login e `/condominios`.
- **Fase 2 (Triagem e Relatório Diário):** Migrations `00004`–`00006`, `/triagem` (malote do dia com Boleto, Nota, Boleto e Nota, Recibo), `/relatorios`, `/configuracoes`, Edge Function `send-daily-report` (Gmail API + modo teste).
- **Fase 3 (Seguros, Nextcloud e Motor de Avisos):** Migration `00007`, `/seguros`, cliente WebDAV Nextcloud (`/api/nextcloud/upload`) com validação de magic bytes até 20 MB e fallback `pendente_anexo`, `enqueue_due_notifications()` e Edge Function `process-notifications` (lotes de 20, limite diário 400, backoff 5/15/60 min).
- **Fase 4 (Cotas, Balancetes e Assembleias):** Migration `00008`, `/cotas`, `/balancetes` (sem arquivo) e `/assembleias` (AGO/AGE com prazo de edital).
- **Fase 5 (Contas a Pagar):** `/contas-a-pagar` com visão semanal/mensal, aprovação pelo gestor e baixa (isolado de `operador` via RLS).
- **Fase 6 (Expedição PWA):** Migration `00009`, `/expedicao` com baixa pelo celular e fila offline (`localStorage`) + sincronização automática ao reconectar (`/api/shipments/deliver`).
- **Fase 7 (Produto e Segurança):** `organization_settings`, regras de aviso editáveis em `/configuracoes`, cabeçalhos de segurança em `next.config.ts`, `Dockerfile` standalone para EasyPanel e CI em `.github/workflows/ci.yml`.

### Pendências de infraestrutura (quando for subir para produção)
1. Aplicar as migrations `00007`, `00008` e `00009` no Supabase (`npx supabase db push` ou SQL Editor).
2. Publicar as Edge Functions `send-daily-report` e `process-notifications` e configurar os secrets do Gmail OAuth2 e Nextcloud WebDAV.
3. Habilitar `pg_cron` e `pg_net` no Supabase para agendar `enqueue_due_notifications()` (07:00) e `send-daily-report` (18:00).
