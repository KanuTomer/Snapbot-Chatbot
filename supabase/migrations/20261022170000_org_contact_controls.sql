-- Contact list controls on the org Assistant page: a WhatsApp number, up to
-- five labelled extra contacts, and whether numbers found in the knowledge
-- are added to the "reach us directly" list. Null keeps today's behaviour.
-- private.load_assistant_settings returns whole rows, so the prepare RPCs
-- pass these columns on without changes.

alter table public.organization_assistant_settings
  add column if not exists primary_whatsapp text
    check (char_length(primary_whatsapp) <= 30),
  add column if not exists extra_contacts jsonb
    check (
      extra_contacts is null
      or (jsonb_typeof(extra_contacts) = 'array' and jsonb_array_length(extra_contacts) <= 5)
    ),
  add column if not exists contact_source text
    check (contact_source in ('configured_and_knowledge', 'configured_only'));
