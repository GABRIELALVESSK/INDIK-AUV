-- Migration 00014: Modalidade (presencial/online), link do Google Meet e vínculo com Google Calendar em assemblies

ALTER TABLE public.assemblies
  ADD COLUMN IF NOT EXISTS meeting_mode text NOT NULL DEFAULT 'presencial'
    CHECK (meeting_mode IN ('presencial', 'online')),
  ADD COLUMN IF NOT EXISTS meet_url text,
  ADD COLUMN IF NOT EXISTS google_calendar_event_id text,
  ADD COLUMN IF NOT EXISTS google_calendar_event_url text;
