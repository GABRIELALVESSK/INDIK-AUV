-- Adiciona seleção de assuntos/tipos de e-mail por destinatário
alter table public.report_recipients
  add column if not exists topics text[] not null default array['daily_triage']::text[];

-- Garante que registros existentes tenham pelo menos o relatório diário marcado
update public.report_recipients
set topics = array['daily_triage']::text[]
where topics is null or cardinality(topics) = 0;
