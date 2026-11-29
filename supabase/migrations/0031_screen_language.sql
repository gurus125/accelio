-- Screen language for staff and owners (Settings -> Screen language).
-- Screens are English; a salon can add Hindi or Bengali next to it.
-- 'en' = English only (default). Customer WhatsApp messages keep using
-- businesses.whatsapp_language.
--
-- Idempotent: safe to re-run.

alter table public.businesses add column if not exists screen_language text not null default 'en';
alter table public.businesses drop constraint if exists businesses_screen_language_check;
alter table public.businesses add constraint businesses_screen_language_check
  check (screen_language in ('en', 'hi', 'bn'));
