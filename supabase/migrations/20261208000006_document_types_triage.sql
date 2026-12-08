-- Migration 00006: Adiciona tipos de documento usados na triagem do malote (nota, boleto_nota, recibo)

ALTER TYPE public.document_type ADD VALUE IF NOT EXISTS 'nota';
ALTER TYPE public.document_type ADD VALUE IF NOT EXISTS 'boleto_nota';
ALTER TYPE public.document_type ADD VALUE IF NOT EXISTS 'recibo';
