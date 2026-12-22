-- Code review SB-008 and decision D-04: the leads inbox WhatsApp button only
-- opens a prefilled chat, which doesn't prove a message was sent. Record it
-- as initiated. No row held 'whatsapp_sent' when this was written; any that
-- appear before it is applied were also only openings.

update public.visitor_profiles
   set lead_status = 'whatsapp_initiated'
 where lead_status = 'whatsapp_sent';

alter table public.visitor_profiles
  drop constraint if exists visitor_profiles_lead_status_check;
alter table public.visitor_profiles
  add constraint visitor_profiles_lead_status_check
  check (lead_status in ('new', 'contacted', 'whatsapp_initiated', 'converted', 'lost'));

update public.notification_logs
   set status = 'initiated'
 where channel = 'whatsapp'
   and status = 'sent'
   and payload ->> 'source' = 'leads_inbox_quick_connect';

alter table public.notification_logs
  drop constraint if exists notification_logs_status_check;
alter table public.notification_logs
  add constraint notification_logs_status_check
  check (status in ('sent', 'failed', 'initiated'));
